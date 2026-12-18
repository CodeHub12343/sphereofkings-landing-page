import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentPlayer } from "@/lib/auth/player-session";
import { loadTrustState } from "@/lib/trust/state";
import { hasPersona } from "@/lib/verification/persona";
import type { VerificationStatus } from "@/lib/db/collections/trust";
import FeaturePage from "@/components/feature/FeaturePage";
import VerifyClient from "./VerifyClient";

export const metadata: Metadata = {
  title: "Verify your identity · Sphere of Kings",
  description:
    "Verify your identity to unlock video calling, paid tournaments and prize payouts on Sphere of Kings.",
};
export const dynamic = "force-dynamic";

export default async function VerifyPage() {
  const me = await currentPlayer();
  if (!me) redirect("/signin?next=/me/verify");

  const trust = await loadTrustState(me);

  return (
    <FeaturePage
      eyebrow="Trust & safety"
      title="Verify your identity"
      narrow
      subtitle="One check, handled by our verification partner, unlocks the parts of the platform where trust matters most."
    >
      <VerifyClient
        level={trust.level}
        isMinor={trust.isMinor}
        attempt={
          trust.latestAttempt
            ? {
                status: trust.latestAttempt.status as VerificationStatus,
                reason: trust.latestAttempt.reason ?? null,
                createdAt: trust.latestAttempt.createdAt,
              }
            : null
        }
        approved={
          trust.verification
            ? {
                approvedAt: trust.verification.approvedAt ?? null,
                expiresAt: trust.verification.expiresAt ?? null,
                countryCode: trust.verification.derived?.countryCode ?? null,
              }
            : null
        }
        restricted={trust.sanctions.some((s) => s.kind === "ban" || s.kind === "suspension")}
        providerLive={hasPersona()}
      />
    </FeaturePage>
  );
}
