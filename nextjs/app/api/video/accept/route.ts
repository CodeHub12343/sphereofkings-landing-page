import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { acceptCall } from "@/lib/video/sessions";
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
  let body: { sessionId?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  if (!body.sessionId) return NextResponse.json({ error: "sessionId required" }, { status: 400 });

  const result = await acceptCall({
    sessionId: body.sessionId,
    playerId: me.id,
    ip: clientIp(req),
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });
  return NextResponse.json({ ok: true, bothConsented: result.bothConsented });
}
