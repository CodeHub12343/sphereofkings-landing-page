import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner } from "@/components/feature/primitives";
import { MTitle } from "@/components/feature/mobile";
import ConceptVote from "./ConceptVote";
import { entryGate } from "@/lib/contests/service";
import { INVENTION_CONTEST_ID, formatContestDate, contestClosesAt } from "@/lib/contests/config";
import { listPublicConcepts, type PublicConcept } from "@/lib/db/collections/contests";
import { flag } from "@/lib/feature-flags";

export const metadata: Metadata = {
  alternates: { canonical: "/contests/concepts" },
  title: "Vote for the best game board idea · Sphere of Kings",
  description:
    "Browse the shortlisted spherical game board concepts sent in by inventors " +
    "and vote for your favourite. Free to take part, one vote per person.",
};
export const dynamic = "force-dynamic";

export default async function ConceptsPage() {
  const gate = await entryGate(INVENTION_CONTEST_ID);
  const votingOn = flag("conceptVoting");

  // The gallery must still render if the database is unreachable: an
  // empty gallery is honest, a 500 is not.
  let concepts: PublicConcept[] = [];
  let unavailable = false;
  try {
    concepts = await listPublicConcepts(INVENTION_CONTEST_ID);
  } catch {
    unavailable = true;
  }

  return (
    <FeaturePage
      eyebrow="Contest #2 · The people's shortlist"
      title="Vote for the best game board idea"
      subtitle={
        <>These are the spherical game board concepts sent in by inventors and
        cleared for publication. Pick the one you would most like to see built.</>
      }
      centered
    >
      <FBanner $tone="info" style={{ marginBottom: 26 }}>
        <strong>Concepts are published, not posted automatically.</strong> Every
        entry is read before it appears here, and an inventor&apos;s personal
        details are never shown. Inventors keep ownership of their ideas —{" "}
        <Link href="/contests/rules" style={{ color: "var(--gold-light,#f0c040)" }}>
          the official rules
        </Link>{" "}
        set out exactly what entering does and does not grant.
      </FBanner>

      {unavailable ? (
        <FBanner $tone="warn">
          <strong>The gallery is briefly unavailable.</strong> Please try again in
          a moment — no vote has been lost.
        </FBanner>
      ) : (
        <ConceptVote
          concepts={concepts}
          open={votingOn && gate.open}
          closedReason={
            !votingOn
              ? "Voting on the concepts opens once the shortlist is published."
              : gate.open ? undefined : gate.reason
          }
        />
      )}

      <section style={{ marginTop: 44 }}>
        <MTitle>How this contest is decided</MTitle>
        <p style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.7, fontSize: "0.96rem" }}>
          Public votes show which concepts people most want to see made. Entries
          are also scored by our judges against the six published criteria —
          originality, 3D-printing feasibility, gameplay, commercial potential,
          spherical design integration and ease of assembly. Both contests close{" "}
          <strong>{formatContestDate(contestClosesAt())}</strong>, and winners are
          selected fifteen days later.
        </p>
        <p style={{ color: "var(--text-muted,#a89880)", lineHeight: 1.7,
                     fontSize: "0.96rem", marginTop: 12 }}>
          Have an idea of your own?{" "}
          <Link href="/contests/invent" style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
            Submit it to the invention challenge →
          </Link>
        </p>
      </section>
    </FeaturePage>
  );
}
