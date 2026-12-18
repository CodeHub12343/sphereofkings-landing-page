import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { markLive } from "@/lib/video/sessions";
import { flag } from "@/lib/feature-flags";

export const runtime = "nodejs";

/** The client calls this once media is actually flowing both ways. */
export async function POST(req: Request) {
  // ADR gate: no A/V endpoint answers until the child-safety policy
  // covers calling. See docs/IMPLEMENTATION_PLAN.md Phase 5.
  if (!flag("videoCalls")) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });
  let body: { sessionId?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  if (!body.sessionId) return NextResponse.json({ error: "sessionId required" }, { status: 400 });
  // Refused when the session is not in "connecting" — i.e. when 2/2
  // consent has not been recorded. The client must not be able to
  // declare media flowing before the other side agreed.
  const live = await markLive(body.sessionId, me.id);
  if (!live) {
    return NextResponse.json(
      { error: "That call is not ready for media.", code: "not-connecting" },
      { status: 409 },
    );
  }
  return NextResponse.json({ ok: true });
}
