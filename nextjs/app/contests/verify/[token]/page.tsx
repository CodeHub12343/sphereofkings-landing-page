import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FCard, FBanner } from "@/components/feature/primitives";
import { verifyEntrantEmail, getContest } from "@/lib/db/collections/contests";
import { VOTE_CONTEST_ID } from "@/lib/contests/config";

export const metadata: Metadata = {
  title: "Confirm your contest entry · Sphere of Kings",
  robots: { index: false },
};
export const dynamic = "force-dynamic";

/**
 * The confirmation link from the entry email lands here. Clicking it is
 * what turns a recorded entry into a counted one: every public tally
 * and the winner draw filter on a verified email.
 */
export default async function ContestVerifyPage(
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const entrant = await verifyEntrantEmail(token).catch(() => null);
  const contest = entrant ? await getContest(entrant.contestId).catch(() => null) : null;
  const isVote = entrant?.contestId === VOTE_CONTEST_ID;

  return (
    <FeaturePage
      eyebrow="The Ultimate Spherical Game Board Challenge"
      title={entrant ? "Your entry is confirmed." : "This link has already been used."}
      centered
      narrow
    >
      {entrant ? (
        <>
          <FBanner $tone="success" style={{ marginBottom: 24 }}>
            <strong>Confirmed.</strong> {contest?.title ?? "Your entry"} — your entry now counts.
          </FBanner>
          <FCard>
            <p>
              {isVote
                ? "Your vote has been added to the public tally, and you are in the pool for the random draw of 50 free game boards after entries close."
                : "Your invention is now in front of the judges. Entries are scored against the published criteria after the contest closes."}
            </p>
            <p style={{ marginTop: 12 }}>
              One entry per person. Winners are drawn or selected 15 days after our
              Kickstarter campaign ends, and we will email you either way.
            </p>
            <p style={{ marginTop: 16 }}>
              <Link href="/contests" style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
                Back to the contests →
              </Link>
            </p>
          </FCard>
        </>
      ) : (
        <FCard>
          <p>
            This confirmation link is not valid. It may already have been used —
            a link works once — or the entry may have been removed.
          </p>
          <p style={{ marginTop: 12 }}>
            If you think your entry is still unconfirmed, enter again with the same
            email address and we will send a fresh link. Entering twice does not
            create a second entry.
          </p>
          <p style={{ marginTop: 16 }}>
            <Link href="/contests" style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
              Back to the contests →
            </Link>
          </p>
        </FCard>
      )}
    </FeaturePage>
  );
}
