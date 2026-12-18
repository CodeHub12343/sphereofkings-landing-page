import Link from "next/link";
import {
  ensureContestIndexes, listContests, countEntrants, countEligibleEntrants,
  countSubmissions, latestDraw, tally,
} from "@/lib/db/collections/contests";
import { flag } from "@/lib/feature-flags";
import { VOTE_CONTEST_ID, INVENTION_CONTEST_ID } from "@/lib/contests/config";
import { bootstrapContests } from "@/lib/contests/service";
import ContestControls from "./ContestControls";
import type { ContestRow } from "./ContestControls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contests · Admin" };

export default async function AdminContestsPage() {
  await ensureContestIndexes().catch(() => {});
  await bootstrapContests().catch(() => {});

  const contests = await listContests();
  const rows: ContestRow[] = await Promise.all(contests.map(async (c) => {
    const [entrants, eligible, submissions, draw] = await Promise.all([
      countEntrants(c.id).catch(() => 0),
      countEligibleEntrants(c.id).catch(() => 0),
      c.kind === "invention" ? countSubmissions(c.id).catch(() => 0) : Promise.resolve(0),
      latestDraw(c.id).catch(() => null),
    ]);
    return {
      id: c.id, kind: c.kind, title: c.title, status: c.status,
      closesAt: c.closesAt ?? null, selectionAt: c.selectionAt ?? null,
      winnerCount: c.winnerCount, rulesVersion: c.rulesVersion,
      entrants, eligible, submissions,
      draw: draw ? {
        id: draw.id, drawnAt: draw.drawnAt ?? draw.sealedAt, poolSize: draw.poolSize,
        poolHash: draw.poolHash, winners: draw.winnerEntrantIds.length,
        method: draw.method, shortfall: draw.shortfall ?? 0,
        notifiedAt: draw.notifiedAt ?? null, notifiedCount: draw.notifiedCount ?? null,
        runBy: draw.runBy ?? "unknown",
      } : null,
    };
  }));

  const leaderboard = await tally(VOTE_CONTEST_ID).catch(() => []);
  const cronConfigured = Boolean(process.env.CRON_SECRET);

  return (
    <main style={{ padding: "100px 20px 60px", maxWidth: 1040, margin: "0 auto" }}>
      <p style={{ color: "var(--gold,#c9a227)", fontSize: 12, letterSpacing: ".12em",
                  textTransform: "uppercase", margin: "0 0 6px" }}>Admin</p>
      <h1 style={{ margin: "0 0 6px", color: "var(--text,#f5f0e8)", fontSize: 24 }}>
        The Ultimate Spherical Game Board Challenge
      </h1>
      <p style={{ color: "var(--text-muted,#a89880)", fontSize: 14, margin: "0 0 22px" }}>
        Both contests close on the day the Kickstarter campaign ends. Winners are selected
        15 days after that. ·{" "}
        <Link href="/admin/contests/judging" style={{ color: "var(--gold-light,#f0c040)" }}>
          Judging dashboard →
        </Link>
      </p>

      {!flag("contestEntries") && (
        <Banner tone="warn">
          <strong>Public entry is closed by the kill switch.</strong> The pages render but
          refuse entries until <code>FEATURE_CONTEST_ENTRIES=1</code>. The controls below
          still work, so the whole flow can be rehearsed before the rules are approved.
        </Banner>
      )}
      {!cronConfigured && (
        <Banner tone="warn">
          <strong>The scheduler is not armed.</strong> <code>CRON_SECRET</code> is unset, so
          <code> /api/cron/contests</code> refuses every request and nothing will close, draw
          or notify on its own. Set it, or run each step by hand below.
        </Banner>
      )}

      {!flag("contestWinnerEmails") && (
        <Banner tone="info">
          <strong>Winner emails are switched off.</strong> The draw can be rehearsed end to end
          without anyone being emailed; a notification run marks the draw done and sends nothing.
          Set <code>FEATURE_CONTEST_WINNER_EMAILS=1</code> when you mean it for real.
        </Banner>
      )}

      <ContestControls rows={rows} />

      {leaderboard.length > 0 && (
        <section style={{ marginTop: 36 }}>
          <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)", margin: "0 0 10px" }}>
            People&apos;s Choice standings
          </h2>
          <p style={{ color: "var(--text-muted,#a89880)", fontSize: 13, margin: "0 0 12px" }}>
            Confirmed votes only. The leader is crowned Champion; it does not affect who wins
            a board, which is a separate random draw from the whole eligible pool.
          </p>
          <ol style={{ margin: 0, paddingLeft: 20, color: "var(--text,#f5f0e8)", fontSize: 14 }}>
            {leaderboard.map((b) => (
              <li key={b.boardId} style={{ marginBottom: 4 }}>
                {b.boardId} — <strong>{b.votes.toLocaleString()}</strong>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section style={{ marginTop: 36, color: "var(--text-muted,#a89880)", fontSize: 13,
                        lineHeight: 1.6 }}>
        <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)", margin: "0 0 8px" }}>
          How the draw works
        </h2>
        <p style={{ margin: "0 0 8px" }}>
          At selection the eligible pool is frozen and fingerprinted — SHA-256 over its sorted
          entrant keys — and that hash is stored with the draw, so the exact pool can be proven
          afterwards. The {rows.find((r) => r.id === VOTE_CONTEST_ID)?.winnerCount ?? 50} board
          winners are then drawn without replacement using <code>crypto.randomBytes</code> with
          rejection sampling. Entering early confers no advantage; the superseded
          &ldquo;first 50 voters&rdquo; rule is implemented nowhere.
        </p>
        <p style={{ margin: 0 }}>
          The {rows.find((r) => r.id === INVENTION_CONTEST_ID)?.winnerCount ?? 10} invention
          winners are the highest-scoring eligible entries against the six published criteria.
          An unscored entry cannot win. Both write the same audit row.
        </p>
      </section>
    </main>
  );
}

function Banner({ tone, children }: { tone: "warn" | "info"; children: React.ReactNode }) {
  const colour = tone === "warn" ? "#e0a94a" : "#6ba3e0";
  return (
    <div style={{
      padding: "12px 14px", marginBottom: 16, borderRadius: 8,
      background: "rgba(224,169,74,.07)", border: `1px solid ${colour}55`,
      color: "var(--text,#f5f0e8)", fontSize: 13, lineHeight: 1.6,
    }}>{children}</div>
  );
}
