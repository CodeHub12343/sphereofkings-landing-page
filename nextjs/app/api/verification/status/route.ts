import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { loadTrustState } from "@/lib/trust/state";

export const runtime = "nodejs";

/** Poll target for the /me/verify page while an inquiry is in flight. */
export async function GET() {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });
  const trust = await loadTrustState(me);
  return NextResponse.json({
    level: trust.level,
    status: trust.latestAttempt?.status ?? null,
    reason: trust.latestAttempt?.reason ?? null,
    approvedAt: trust.verification?.approvedAt ?? null,
    expiresAt: trust.verification?.expiresAt ?? null,
    countryCode: trust.verification?.derived?.countryCode ?? null,
  });
}
