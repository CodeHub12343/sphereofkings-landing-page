import { NextResponse } from "next/server";
import { currentPlayerIncludingRestricted } from "@/lib/auth/player-session";
import { fileAppeal } from "@/lib/trust/sanctions";

export const runtime = "nodejs";

/**
 * File an appeal. Uses currentPlayerIncludingRestricted deliberately:
 * a banned account must still be able to reply to the decision that
 * banned it, or the appeal right is theoretical.
 */
export async function POST(req: Request) {
  const me = await currentPlayerIncludingRestricted();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });

  let body: { sanctionId?: string; body?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  if (!body.sanctionId) return NextResponse.json({ error: "sanctionId required" }, { status: 400 });
  if (!body.body) return NextResponse.json({ error: "Tell us why you think this is wrong." }, { status: 400 });

  const result = await fileAppeal({
    sanctionId: body.sanctionId,
    playerId: me.id,
    body: body.body,
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });
  return NextResponse.json({ ok: true, appealId: result.appeal.id });
}
