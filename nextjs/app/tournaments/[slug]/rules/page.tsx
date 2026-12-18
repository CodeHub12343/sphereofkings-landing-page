import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTournamentBySlug } from "@/lib/db/collections/tournaments";
import {
  defaultEligibility, isPaidEvent, money, rulesDocument,
} from "@/lib/tournaments/legal";
import FeaturePage from "@/components/feature/FeaturePage";
import { FCard, FChip } from "@/components/feature/primitives";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> },
): Promise<Metadata> {
  const { slug } = await params;
  const t = await getTournamentBySlug(slug);
  return {
    title: t ? `${t.name} · Rules · Sphere of Kings` : "Tournament rules",
    description: t
      ? `The official rules, eligibility and prize structure for ${t.name}.`
      : undefined,
  };
}

export default async function TournamentRulesPage(
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const t = await getTournamentBySlug(slug);
  if (!t) notFound();

  const doc = rulesDocument(t);
  const paid = isPaidEvent(t);
  const rules = t.eligibility ?? defaultEligibility({ paid });

  return (
    <FeaturePage
      eyebrow="Official rules"
      title={t.name}
      narrow
      subtitle={
        <>
          Version {doc.version} ·{" "}
          <Link href={`/tournaments/${slug}`} style={{ color: "var(--gold-light,#f0c040)" }}>
            back to the event
          </Link>
        </>
      }
    >
      <FCard style={{ marginBottom: 26 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <FChip $tone={paid ? "gold" : "success"}>
            {paid ? `Entry ${money(t.entryFeeMinor ?? 0)}` : "Free entry"}
          </FChip>
          {(t.prizePoolMinor ?? 0) > 0 && (
            <FChip $tone="gold">Prize pool {money(t.prizePoolMinor ?? 0)}</FChip>
          )}
          <FChip $tone="muted">{t.size} players</FChip>
          <FChip $tone="muted">Single elimination</FChip>
          <FChip $tone="info">{rules.minAge}+</FChip>
          {rules.verifiedOnly && <FChip $tone="info">Verified players</FChip>}
          {t.freeEntryAvailable && <FChip $tone="success">Free entry route available</FChip>}
        </div>
        <p style={{ margin: "14px 0 0", fontSize: 12.5, lineHeight: 1.65,
                    color: "var(--text-muted)" }}>
          This page is generated from the event&rsquo;s own configuration, so the published rules and
          the rules the software enforces are always the same text. The version string above is
          recorded against your entry when you register.
        </p>
      </FCard>

      {doc.sections.map((s) => (
        <section key={s.heading} style={{ marginBottom: 26 }}>
          <h2 style={{ margin: "0 0 10px", fontFamily: "'Cinzel',serif", fontSize: 17,
                       color: "var(--gold-light,#f0c040)" }}>
            {s.heading}
          </h2>
          {s.body.map((p, i) => (
            <p key={i} style={{ margin: "0 0 10px", fontSize: 13.5, lineHeight: 1.75,
                                color: "var(--text,#f5f0e8)" }}>
              {p}
            </p>
          ))}
        </section>
      ))}
    </FeaturePage>
  );
}
