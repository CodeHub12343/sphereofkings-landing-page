import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentPlayerIncludingRestricted } from "@/lib/auth/player-session";
import { listSanctionsForPlayer, appealForSanction, SANCTION_LABELS } from "@/lib/db/collections/trust";
import FeaturePage from "@/components/feature/FeaturePage";
import AppealClient from "./AppealClient";

export const metadata: Metadata = { title: "Appeal a decision · Sphere of Kings" };
export const dynamic = "force-dynamic";

export default async function AppealPage(
  { searchParams }: { searchParams: Promise<{ sanction?: string }> },
) {
  const { sanction: preselect } = await searchParams;
  const me = await currentPlayerIncludingRestricted();
  if (!me) redirect("/signin?next=/me/appeal");

  const sanctions = await listSanctionsForPlayer(me.id);
  const withAppeals = await Promise.all(
    sanctions.map(async (s) => ({
      id: s.id,
      kind: s.kind,
      label: SANCTION_LABELS[s.kind],
      reason: s.reason,
      issuedAt: s.issuedAt,
      expiresAt: s.expiresAt ?? null,
      lifted: !!s.liftedAt,
      appeal: await appealForSanction(s.id).then((a) =>
        a ? { status: a.status, decisionNote: a.decisionNote ?? null, createdAt: a.createdAt } : null,
      ),
    })),
  );

  return (
    <FeaturePage
      eyebrow="Right of reply"
      title="Appeal a moderation decision"
      narrow
      subtitle="Every restriction on your account is listed here with the reason the moderator gave. Appeals are read by a person."
    >
      <AppealClient sanctions={withAppeals} preselect={preselect ?? null} />
    </FeaturePage>
  );
}
