import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { currentPlayer } from "@/lib/auth/player-session";
import { hasPersona } from "@/lib/verification/persona";
import FeaturePage from "@/components/feature/FeaturePage";
import SimulateClient from "./SimulateClient";

export const metadata: Metadata = { title: "Simulated verification · Sphere of Kings" };
export const dynamic = "force-dynamic";

/**
 * Stand-in for the Persona hosted flow when no credentials are set.
 * Returns 404 the moment real credentials exist, so this can never be
 * reached on production.
 */
export default async function SimulateVerificationPage() {
  if (hasPersona()) notFound();
  const me = await currentPlayer();
  if (!me) redirect("/signin?next=/me/verify");

  return (
    <FeaturePage
      eyebrow="Simulation mode"
      title="Simulated identity check"
      narrow
      subtitle="This environment has no verification provider configured. Choose the outcome you want to test."
    >
      <SimulateClient />
    </FeaturePage>
  );
}
