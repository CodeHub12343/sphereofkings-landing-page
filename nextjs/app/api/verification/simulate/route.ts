import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { hasPersona } from "@/lib/verification/persona";
import { applyOutcome } from "@/lib/verification/service";
import { latestVerification } from "@/lib/db/collections/trust";

export const runtime = "nodejs";

/* Local mock completion endpoint.
 *
 * Hard-disabled whenever real Persona credentials are present, so there
 * is no path to self-approve a verification on production.
 */
export async function POST(req: Request) {
  if (hasPersona()) {
    return NextResponse.json({ error: "not available" }, { status: 404 });
  }
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });

  let body: { outcome?: "approved" | "declined" | "needs-review"; countryCode?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  const outcome = body.outcome ?? "approved";
  if (!["approved", "declined", "needs-review"].includes(outcome)) {
    return NextResponse.json({ error: "bad outcome" }, { status: 400 });
  }

  const row = await latestVerification(me.id);
  if (!row) return NextResponse.json({ error: "no verification in flight" }, { status: 409 });

  await applyOutcome(
    { verificationId: row.id },
    {
      status: outcome,
      reason: outcome === "approved" ? undefined : "simulated outcome (mock provider)",
      derived: {
        ageOver18: true,
        ageOver21: true,
        countryCode: (body.countryCode || "US").toUpperCase().slice(0, 2),
        nameMatchesAccount: true,
      },
    },
  );
  return NextResponse.json({ ok: true, outcome });
}
