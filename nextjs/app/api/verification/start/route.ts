import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { loadTrustState } from "@/lib/trust/state";
import { startVerification } from "@/lib/verification/service";

export const runtime = "nodejs";

/** Begin or resume identity verification for the signed-in player. */
export async function POST(req: Request) {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });

  // A banned or suspended account cannot build trust while sanctioned.
  const trust = await loadTrustState(me);
  if (trust.sanctions.some((s) => s.kind === "ban" || s.kind === "suspension")) {
    return NextResponse.json(
      { error: "Verification is unavailable while your account is restricted.", code: "sanctioned" },
      { status: 403 },
    );
  }
  if (me.isMinor) {
    return NextResponse.json(
      {
        error:
          "Identity verification is only available to players aged 18 and over. Under-18 accounts are protected by parental consent instead.",
        code: "adults-only",
      },
      { status: 403 },
    );
  }

  const origin =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    new URL(req.url).origin;

  try {
    const started = await startVerification({ playerId: me.id, origin });
    return NextResponse.json({
      ok: true,
      hostedUrl: started.hostedUrl,
      mock: started.mock,
      reused: started.reused,
      status: started.verification.status,
    });
  } catch (err) {
    console.error("[verification/start]", err);
    return NextResponse.json(
      { error: "Verification could not be started. Please try again shortly." },
      { status: 502 },
    );
  }
}
