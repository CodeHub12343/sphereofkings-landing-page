import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FCard, FGrid, FSectionTitle, FBanner } from "@/components/feature/primitives";
import { MTitle, MWeights, MWeight, MWeightPct, MWeightBar } from "@/components/feature/mobile";
import InventForm from "./InventForm";
import { entryGate, inventionStats } from "@/lib/contests/service";
import {
  INVENTION_CONTEST_ID, INVENTION_WINNER_COUNT,
  contestClosesAt, formatContestDate,
} from "@/lib/contests/config";
import { JUDGING_CRITERIA } from "@/lib/contests/criteria";

export const metadata: Metadata = {
  alternates: { canonical: "/contests/invent" },
  title: "Invent the next Sphere of Kings · Sphere of Kings",
  description:
    "Submit your original spherical game board concept. Ten winning inventions are designed, developed and 3D printed as physical prototypes at no development cost to the inventor.",
};
export const dynamic = "force-dynamic";

export default async function InventPage() {
  const gate = await entryGate(INVENTION_CONTEST_ID);

  let stats: Awaited<ReturnType<typeof inventionStats>> | null = null;
  try { stats = await inventionStats(); } catch { stats = null; }

  return (
    <FeaturePage
      eyebrow="Contest #2 · Invention Challenge"
      title="Invent the next Sphere of Kings"
      subtitle={
        <>Your imagination, our technology. {INVENTION_WINNER_COUNT} winning concepts
        are designed, developed and turned into physical 3D-printed prototypes at no
        development cost to the inventor.</>
      }
      centered
    >
      <FBanner $tone="info" style={{ marginBottom: 24 }}>
        <strong>You keep your idea.</strong> Entering grants Sphere of Kings permission
        to read and judge your concept — nothing more. If we ever want to produce a
        winning invention commercially, that is a separate written agreement with you.
        Entries close {formatContestDate(contestClosesAt())}.{" "}
        <Link href="/contests/rules" style={{ color: "var(--gold-light,#f0c040)" }}>
          Read the official rules
        </Link>.
      </FBanner>

      {stats && (
        <Counter count={stats.totalSubmissions} />
      )}

      <section style={{ marginBottom: 36 }}>
        <MTitle>How entries are judged</MTitle>
        {/* Shown as proportions rather than six cards each quoting a
            number, so a reader can see what the judges weigh most. */}
        <MWeights>
          {JUDGING_CRITERIA.map((c) => (
            <MWeight key={c.key}>
              <h3>{c.label}</h3>
              <MWeightPct>{c.weight}%</MWeightPct>
              <MWeightBar aria-hidden="true">
                <span style={{ width: `${c.weight}%` }} />
              </MWeightBar>
              <p>{c.question}</p>
            </MWeight>
          ))}
        </MWeights>
      </section>

      <section>
        <MTitle>Your entry</MTitle>
        <InventForm open={gate.open} closedReason={gate.open ? undefined : gate.reason} />
      </section>
    </FeaturePage>
  );
}

function Counter({ count }: { count: number }) {
  return (
    <p style={{ color: "var(--text-muted,#a89880)", fontSize: 15, marginBottom: 28 }}>
      <strong style={{ color: "var(--gold-light,#f0c040)", fontSize: 18 }}>
        {count.toLocaleString()}
      </strong>{" "}
      confirmed {count === 1 ? "invention" : "inventions"} so far. An entry appears
      here once the inventor has clicked the link in their confirmation email.
    </p>
  );
}
