import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { sendConfirmationEmail } from "@/lib/auth/email-confirm";

export const runtime = "nodejs";

/** Ask for a fresh confirmation link. Rate-limited inside the helper. */
export async function POST() {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });

  if (me.emailConfirmedAt) {
    return NextResponse.json({ ok: true, sent: false, alreadyConfirmed: true });
  }

  const out = await sendConfirmationEmail(me);
  if (!out.ok) return NextResponse.json({ error: out.reason }, { status: 503 });

  return NextResponse.json({
    ok: true,
    sent: out.sent,
    // Never reveals whether the address exists or bounced — the caller
    // is the account holder, and the only honest answer is whether we
    // handed it to the mail provider.
    note: out.sent
      ? "Check your inbox for the link."
      : out.reason ?? "No link was sent just now.",
  });
}
