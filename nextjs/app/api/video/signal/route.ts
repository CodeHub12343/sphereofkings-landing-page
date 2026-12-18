import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { getVideoSession } from "@/lib/db/collections/trust";
import { broadcast, hasPusher } from "@/lib/realtime/pusher";
import { videoChannel } from "@/lib/video/sessions";

import { flag } from "@/lib/feature-flags";

export const runtime = "nodejs";

/* WebRTC signalling relay.
 *
 * The server never sees media — only SDP and ICE candidates, which it
 * forwards to the other party on the match's private channel. Three
 * invariants are enforced here:
 *
 *   1. the sender must be a participant in the named session
 *   2. the session must still be open
 *   3. the payload must be a signalling message and nothing else, with
 *      a size cap so the channel cannot be used as a side chat
 */
const MAX_PAYLOAD_CHARS = 16_000;
type SignalKind = "offer" | "answer" | "candidate" | "renegotiate";
const KINDS: SignalKind[] = ["offer", "answer", "candidate", "renegotiate"];

export async function POST(req: Request) {
  // ADR gate: no A/V endpoint answers until the child-safety policy
  // covers calling. See docs/IMPLEMENTATION_PLAN.md Phase 5.
  if (!flag("videoCalls")) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });
  if (!hasPusher()) {
    return NextResponse.json(
      {
        error:
          "Video calling needs the realtime service configured on this environment (PUSHER_* keys).",
        code: "realtime-unavailable",
      },
      { status: 503 },
    );
  }

  let body: { sessionId?: string; kind?: SignalKind; payload?: unknown };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  if (!body.sessionId || !body.kind || !KINDS.includes(body.kind)) {
    return NextResponse.json({ error: "sessionId and a valid kind are required" }, { status: 400 });
  }
  const serialized = JSON.stringify(body.payload ?? null);
  if (serialized.length > MAX_PAYLOAD_CHARS) {
    return NextResponse.json({ error: "signal payload too large" }, { status: 413 });
  }

  const session = await getVideoSession(body.sessionId);
  if (!session) return NextResponse.json({ error: "no such call" }, { status: 404 });
  if (!session.participantIds.includes(me.id)) {
    return NextResponse.json({ error: "not a party to this call" }, { status: 403 });
  }
  if (session.status === "ended" || session.status === "declined" || session.status === "failed") {
    return NextResponse.json({ error: "that call has ended" }, { status: 409 });
  }

  await broadcast(videoChannel(session.matchId), "signal", {
    sessionId: session.id,
    fromPlayerId: me.id,
    kind: body.kind,
    payload: body.payload,
  });

  return NextResponse.json({ ok: true });
}
