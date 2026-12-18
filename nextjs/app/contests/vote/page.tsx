import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner } from "@/components/feature/primitives";
import VoteForm from "./VoteForm";
import { entryGate, voteStats } from "@/lib/contests/service";
import {
  VOTE_CONTEST_ID, BOARD_WINNER_COUNT, ballot,
  contestClosesAt, formatContestDate,
} from "@/lib/contests/config";

export const metadata: Metadata = {
  alternates: { canonical: "/contests/vote" },
  title: "Vote for your favourite game board · Sphere of Kings",
  description:
    "Cast one vote for the Sphere of Kings game board that deserves to be crowned People's Choice Champion. Free entry, no purchase necessary.",
};
export const dynamic = "force-dynamic";

export default async function VotePage() {
  const gate = await entryGate(VOTE_CONTEST_ID);

  // The page must render even if the database is unreachable — a
  // visitor should see the ballot and an honest message, not a 500.
  let stats: Awaited<ReturnType<typeof voteStats>> | null = null;
  try { stats = await voteStats(); } catch { stats = null; }

  const boards = ballot();

  return (
    <FeaturePage
      eyebrow="Contest #1 · People's Choice"
      title="Vote for your favourite game board"
      subtitle={
        <>One vote per person. After entries close, {BOARD_WINNER_COUNT} winners are
        drawn completely at random from everyone who entered — each receives a free
        Sphere of Kings game board.</>
      }
      centered
    >
      <FBanner $tone="info" style={{ marginBottom: 24 }}>
        <strong>How the {BOARD_WINNER_COUNT} winners are picked.</strong> The board with
        the most verified votes is crowned People&apos;s Choice Champion. The free boards
        are a separate, completely random draw from the whole eligible pool — voting early,
        or voting for the winning board, does not improve your odds. Entries close{" "}
        {formatContestDate(contestClosesAt())}.{" "}
        <Link href="/contests/rules" style={{ color: "var(--gold-light,#f0c040)" }}>
          Read the official rules
        </Link>.
      </FBanner>

      {!stats && (
        <FBanner $tone="danger" style={{ marginBottom: 24 }}>
          <strong>Live vote counts are unavailable right now.</strong> You can still
          read the ballot; please try voting again in a few minutes.
        </FBanner>
      )}

      <VoteForm
        boards={boards}
        stats={stats?.boards.map((b) => ({ boardId: b.boardId, votes: b.votes })) ?? []}
        totalVotes={stats?.totalVotes ?? 0}
        open={gate.open && Boolean(stats)}
        closedReason={gate.open ? undefined : gate.reason}
      />
    </FeaturePage>
  );
}
