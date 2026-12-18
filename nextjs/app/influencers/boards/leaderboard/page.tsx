import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner } from "@/components/feature/primitives";
import { leaderboardRows } from "@/lib/db/collections/board-partnerships";
import { BADGES, LEADERBOARD_NOTE, buildLeaderboard } from "@/lib/creator-kingdom/badges";
import LeaderboardTable from "./LeaderboardTable";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  alternates: { canonical: "/influencers/boards/leaderboard" },
  title: "Creator leaderboard · Sphere of Kings",
  description:
    "Who has got furthest through the two-video board programme. Ranked by what creators " +
    "did, not by how many followers they have.",
};

export default async function LeaderboardPage() {
  let entries: ReturnType<typeof buildLeaderboard> = [];
  let offline = false;
  try {
    entries = buildLeaderboard(await leaderboardRows());
  } catch {
    offline = true;
  }

  return (
    <FeaturePage
      eyebrow="Two videos, one board"
      title="Creator leaderboard"
      subtitle={LEADERBOARD_NOTE}
    >
      <FBanner $tone="info" style={{ marginBottom: 24 }}>
        <strong>Handles only.</strong> We show the handle from the public profile a creator
        gave us, their platform, and what they have done. No names, no email addresses, no
        follower counts.
      </FBanner>

      {offline ? (
        <FBanner $tone="warn">
          We cannot reach the board right now. Nothing is lost — try again shortly.
        </FBanner>
      ) : (
        <LeaderboardTable
          entries={entries}
          badges={BADGES.map((b) => ({
            id: b.id, label: b.label, earnedFor: b.earnedFor, accent: b.accent,
          }))}
        />
      )}

      <p style={{ marginTop: 26 }}>
        <Link href="/influencers/boards"
              style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
          ← How the programme works
        </Link>
      </p>
    </FeaturePage>
  );
}
