import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { requestCall } from "@/lib/video/sessions";
import { clientIp } from "@/lib/video/ip";

import { flag } from "@/lib/feature-flags";

export const runtime = "nodejs";

export async function POST(req: Request) {
  // ADR gate: no A/V endpoint answers until the child-safety policy
  // covers calling. See docs/IMPLEMENTATION_PLAN.md Phase 5.
  if (!flag("videoCalls")) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });

  let body: { matchId?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  if (!body.matchId) return NextResponse.json({ error: "matchId required" }, { status: 400 });

  const result = await requestCall({
    matchId: body.matchId,
    callerId: me.id,
    ip: clientIp(req),
  });
  if (!result.ok) {
    const f = result.failure;
    const status =
      f.code === "no-match" ? 404
      : f.code === "already-open" ? 409
      : f.code === "not-a-party" ? 403
      : f.code === "denied" || f.code === "peer-denied" || f.code === "blocked" ? 403
      : 409;
    return NextResponse.json(
      {
        error: f.message,
        code: f.code,
        ...(f.code === "denied" ? { remedyHref: f.remedyHref } : {}),
        ...(f.code === "already-open" ? { sessionId: f.sessionId } : {}),
      },
      { status },
    );
  }
  return NextResponse.json({ ok: true, sessionId: result.session.id, peerId: result.peerId });
}
