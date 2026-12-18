import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { endCall } from "@/lib/video/sessions";

export const runtime = "nodejs";

/* Deliberately NOT behind FEATURE_VIDEO_CALLS. Turning the flag off is
 * an emergency stop, and an emergency stop that leaves people unable to
 * hang up — with sessions stuck open in the database — is not a safety
 * control. See ALWAYS_OPEN_ROUTES in lib/video/policy.ts. */

export async function POST(req: Request) {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });
  let body: { sessionId?: string; reason?: "hangup" | "error" | "timeout" };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  if (!body.sessionId) return NextResponse.json({ error: "sessionId required" }, { status: 400 });
  const out = await endCall({
    sessionId: body.sessionId,
    playerId: me.id,
    reason: body.reason ?? "hangup",
  });
  return NextResponse.json({ ok: out.ok });
}
