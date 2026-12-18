import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner, FCard, FGrid, FSectionTitle } from "@/components/feature/primitives";
import { MTitle, MWeights, MWeight, MWeightPct, MWeightBar, MFacts } from "@/components/feature/mobile";
import { resolveDownloads } from "@/lib/downloads";
import { JUDGING_CRITERIA } from "@/lib/contests/criteria";
import {
  INVENTION_WINNER_COUNT, contestClosesAt, winnerSelectionAt, formatContestDate,
} from "@/lib/contests/config";
import DownloadList from "./DownloadList";

export const metadata: Metadata = {
  alternates: { canonical: "/schools" },
  title: "Student Innovation Challenge · Sphere of Kings",
  description:
    "A free global invention challenge for students. Ten winning concepts are designed, " +
    "engineered and 3D printed at no cost. For schools, homeschool communities, STEM " +
    "programmes, museums, libraries and youth organisations.",
};
export const dynamic = "force-dynamic";

export default async function SchoolsPage() {
  const downloads = await resolveDownloads();
  const closes = contestClosesAt();

  return (
    <FeaturePage
      eyebrow="For schools and educators"
      title="The Global Student Innovation Challenge"
      subtitle={
        <>Students invent a spherical game. We build {INVENTION_WINNER_COUNT} of them —
        designed, engineered and 3D printed — at no cost to the student, the family or
        the school.</>
      }
      narrow
    >
      <FBanner $tone="info">
        <strong>Free, with nothing to buy and nothing to sign.</strong> There is no entry
        fee, no purchase of any kind, and no financial commitment for a school or an
        organisation at any stage.
      </FBanner>

      {/* ------------------------- what it is ------------------------- */}
      <section style={{ marginTop: 36 }}>
        <MTitle>What students are asked to do</MTitle>
        <p style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.7, fontSize: "0.98rem" }}>
          A Sphere of Kings board has no edges and no corners — the whole surface is the
          board. We ask students to imagine what else a sphere could become, and to
          describe it: what the game is called, how it is played, how a player wins, what
          the pieces are, and how it could be made on a 3D printer. No engineering
          experience is needed. An idea, explained clearly, is the whole entry.
        </p>
        <FGrid $min="220px">
          <FCard>
            <h3>Design and engineering</h3>
            <p>Thinking in three dimensions: how parts fit, move and hold together.</p>
          </FCard>
          <FCard>
            <h3>Systems and rules</h3>
            <p>Writing rules complete and fair enough for strangers to play from.</p>
          </FCard>
          <FCard>
            <h3>Manufacture</h3>
            <p>Asking whether an idea can be made, and what a 3D printer can and cannot do.</p>
          </FCard>
        </FGrid>
      </section>

      {/* --------------------- consent and privacy -------------------- */}
      <section style={{ marginTop: 36 }}>
        <MTitle>Before a student enters</MTitle>
        <FBanner $tone="warn">
          <strong>A student under 18 needs a parent or guardian&apos;s agreement.</strong>{" "}
          Where a school, class or youth programme takes part, the programme is responsible
          for obtaining that consent before any student submits an entry. We cannot verify
          consent on your behalf and we do not ask students to prove it — that trust sits
          with the adult who brings the challenge to them.
        </FBanner>
        <FGrid $min="240px">
          <FCard>
            <h3>What we collect</h3>
            <p>
              A name and an email address, and the entry itself. Nothing else — no school
              name is required, no address, no date of birth beyond confirming the entrant
              is 13 or over.
            </p>
          </FCard>
          <FCard>
            <h3>What we do with it</h3>
            <p>
              Run the challenge, contact the entrant about their entry, and deliver prizes.
              It is never sold, rented or passed to anyone for marketing.
            </p>
          </FCard>
          <FCard>
            <h3>Withdrawing an entry</h3>
            <p>
              An entry can be withdrawn and deleted at any time by writing to{" "}
              <a href="mailto:hello@sphereofkings.com"
                 style={{ color: "var(--gold-light,#f0c040)" }}>hello@sphereofkings.com</a>.
              No reason is needed.
            </p>
          </FCard>
        </FGrid>
      </section>

      {/* ----------------------- judging and IP ----------------------- */}
      <section style={{ marginTop: 36 }}>
        <MTitle>How entries are judged</MTitle>
        <p style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.7, fontSize: "0.98rem",
                     marginBottom: 16 }}>
          Every entry is scored against the same six published criteria. Students can see
          them before they decide to enter.
        </p>
        {/* Shown as proportions. Six cards each stating a percentage
            never let a reader see which criterion actually dominates. */}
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
        <FBanner $tone="info" style={{ marginTop: 18 }}>
          <strong>Students keep their ideas.</strong> Entering grants Sphere of Kings
          permission to receive, read and judge an entry, and to contact the entrant about
          it. It grants nothing else — the student keeps ownership of their concept. If we
          ever wished to produce a winning invention
          commercially, that would be arranged separately and in writing with the student
          and their family — never as a condition of entering or of winning.
        </FBanner>
      </section>

      {/* ------------------------- downloads -------------------------- */}
      <section style={{ marginTop: 36 }}>
        <MTitle>Share it with your community</MTitle>
        <p style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.7, fontSize: "0.98rem",
                     marginBottom: 16 }}>
          Print it, pin it, forward it, put it in a newsletter. Everything here is free to
          copy and share.
        </p>
        <DownloadList items={downloads} />
      </section>

      {/* --------------------------- dates ---------------------------- */}
      <section style={{ marginTop: 36 }}>
        <MTitle>Dates</MTitle>
        <FCard>
          <p>
            Entries open when the official rules are published. Both contests close{" "}
            <strong>{formatContestDate(closes)}</strong>, and winning concepts are selected{" "}
            <strong>{formatContestDate(winnerSelectionAt())}</strong> — fifteen days later.
            Every entrant is told the outcome either way.
          </p>
          <p style={{ marginTop: 12 }}>
            Full terms, eligibility and privacy provisions are in the{" "}
            <Link href="/contests/rules" style={{ color: "var(--gold-light,#f0c040)" }}>
              official rules
            </Link>. The challenge itself is at{" "}
            <Link href="/contests/invent" style={{ color: "var(--gold-light,#f0c040)" }}>
              the entry portal
            </Link>.
          </p>
        </FCard>
      </section>

      <section style={{ marginTop: 36 }}>
        <MTitle>Talk to us</MTitle>
        <FCard>
          <p>
            If your organisation would like to help distribute the challenge, or explore an
            educational collaboration, write to{" "}
            <a href="mailto:hello@sphereofkings.com"
               style={{ color: "var(--gold-light,#f0c040)" }}>hello@sphereofkings.com</a>.
            There is no commitment and nothing to sign.
          </p>
        </FCard>
      </section>
    </FeaturePage>
  );
}
