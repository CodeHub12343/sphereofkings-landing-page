import type { Metadata } from "next";
import Link from "next/link";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner, FCard, FGrid, FSectionTitle, FChip } from "@/components/feature/primitives";
import {
  listContests, latestDraw, entrantsByIds, getSubmission, tally,
} from "@/lib/db/collections/contests";
import {
  VOTE_CONTEST_ID, formatContestDate, winnerSelectionAt, ballot,
} from "@/lib/contests/config";

export const metadata: Metadata = {
  alternates: { canonical: "/contests/winners" },
  title: "Contest winners · Sphere of Kings",
  description:
    "The winners of the Sphere of Kings board vote and Spherical Game Invention Challenge, " +
    "with the audit record of the draw they came from.",
};
export const dynamic = "force-dynamic";

/** A winner is shown as a first name and a masked address — enough to
 *  recognise yourself, not enough to identify a stranger. */
function publicName(displayName: string | undefined, email: string): string {
  const first = displayName?.trim().split(/\s+/)[0];
  const [user, domain] = email.split("@");
  const masked = `${user.slice(0, 2)}${"•".repeat(Math.max(user.length - 2, 2))}@${domain ?? ""}`;
  return first ? `${first} · ${masked}` : masked;
}

export default async function WinnersPage() {
  let contests: Awaited<ReturnType<typeof listContests>> = [];
  try { contests = await listContests(); } catch { contests = []; }

  const sections = await Promise.all(contests.map(async (c) => {
    const draw = await latestDraw(c.id).catch(() => null);
    if (!draw) return { contest: c, draw: null, winners: [] as string[], champion: null };

    const entrants = await entrantsByIds(draw.winnerEntrantIds).catch(() => []);
    const byId = new Map(entrants.map((e) => [e.id, e]));

    let winners: string[];
    if (c.kind === "invention" && draw.winnerSubmissionIds) {
      winners = [];
      for (const sid of draw.winnerSubmissionIds) {
        const s = await getSubmission(sid).catch(() => null);
        if (!s) continue;
        const e = byId.get(s.entrantId);
        winners.push(`${s.gameName} — ${publicName(e?.displayName, e?.email ?? "")}`);
      }
    } else {
      // In draw order, so the published list matches the audit record.
      winners = draw.winnerEntrantIds.map((id) => {
        const e = byId.get(id);
        return e ? publicName(e.displayName, e.email) : "(entrant removed)";
      });
    }

    let champion: string | null = null;
    if (c.id === VOTE_CONTEST_ID) {
      const rows = await tally(c.id).catch(() => []);
      const top = rows[0];
      if (top && top.votes > 0) {
        champion = ballot().find((b) => b.boardId === top.boardId)?.name ?? top.boardId;
      }
    }
    return { contest: c, draw, winners, champion };
  }));

  const anyDrawn = sections.some((s) => s.draw);

  return (
    <FeaturePage
      eyebrow="The Ultimate Spherical Game Board Challenge"
      title="Winners"
      subtitle={
        anyDrawn
          ? "Every selection below is published with the fingerprint of the exact pool it came from, so the result can be checked."
          : `Winners are selected 15 days after our Kickstarter campaign ends — ${formatContestDate(winnerSelectionAt())}.`
      }
      narrow
    >
      {!anyDrawn && (
        <FBanner $tone="info">
          <strong>No winners yet.</strong> Both contests close the day the campaign ends, and the
          50 free game boards are drawn at random from everyone who entered 15 days later. This
          page fills in automatically on the day — nothing is announced before the draw happens.
        </FBanner>
      )}

      {sections.map(({ contest, draw, winners, champion }) => (
        <section key={contest.id} style={{ marginTop: 36 }}>
          <FSectionTitle>{contest.title}</FSectionTitle>

          {champion && (
            <FBanner $tone="info" style={{ marginBottom: 16 }}>
              <strong>People&apos;s Choice Champion: {champion}.</strong> It took the most
              confirmed votes. The free boards were drawn separately and at random, so voting
              for the champion did not affect anyone&apos;s odds.
            </FBanner>
          )}

          {!draw ? (
            <p style={{ color: "var(--text-muted,#a89880)", fontSize: 14 }}>
              Not drawn yet.
            </p>
          ) : (
            <>
              <FCard>
                <h3 style={{ marginTop: 0 }}>The audit record</h3>
                <Row k="Selected" v={new Date(draw.drawnAt ?? draw.sealedAt).toUTCString()} />
                <Row k="Winners" v={
                  `${draw.winnerEntrantIds.length} of ${contest.winnerCount}` +
                  (draw.shortfall
                    ? ` — ${draw.shortfall} places unfilled, because the eligible pool was smaller than ${contest.winnerCount}`
                    : "")} />
                <Row k="Pool size" v={`${draw.poolSize.toLocaleString()} eligible entrants`} />
                <Row k="Pool fingerprint" v={draw.poolHash} mono />
                <Row k="Method" v={draw.method} />
                <Row k="Rules version" v={<FChip>{draw.rulesVersion}</FChip>} />
              </FCard>

              <FSectionTitle style={{ marginTop: 28 }}>
                {contest.kind === "vote" ? "The board winners" : "The winning inventions"}
              </FSectionTitle>
              <FGrid $min="240px">
                {winners.map((w, i) => (
                  <FCard key={`${w}-${i}`}>
                    <h3 style={{ marginTop: 0, fontSize: "0.95rem" }}>
                      {contest.kind === "invention" ? `${i + 1}. ${w}` : w}
                    </h3>
                  </FCard>
                ))}
              </FGrid>
              <p style={{ color: "var(--text-muted,#a89880)", fontSize: 13, marginTop: 14,
                          lineHeight: 1.6 }}>
                Names are shown as a first name and a masked email address — enough to recognise
                your own entry, not enough to identify anyone else. Winners are emailed directly.
                Prize fulfilment depends on the campaign funding and on manufacturing, as the{" "}
                <Link href="/contests/rules" style={{ color: "var(--gold-light,#f0c040)" }}>
                  official rules
                </Link>{" "}say.
              </p>
            </>
          )}
        </section>
      ))}

      <p style={{ marginTop: 36 }}>
        <Link href="/contests" style={{ color: "var(--gold-light,#f0c040)", fontWeight: 600 }}>
          Back to the contests →
        </Link>
      </p>
    </FeaturePage>
  );
}

function Row({ k, v, mono }: { k: string; v: React.ReactNode; mono?: boolean }) {
  return (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", padding: "5px 0",
                  borderTop: "1px solid var(--border,#2a2218)", fontSize: 13 }}>
      <span style={{ minWidth: 130, color: "var(--text-muted,#a89880)", fontSize: 11,
                     letterSpacing: ".08em", textTransform: "uppercase", paddingTop: 2 }}>{k}</span>
      <span style={{ flex: 1, color: "var(--text,#f5f0e8)", lineHeight: 1.6,
                     wordBreak: mono ? "break-all" : "normal",
                     fontFamily: mono ? "ui-monospace, monospace" : "inherit" }}>{v}</span>
    </div>
  );
}
