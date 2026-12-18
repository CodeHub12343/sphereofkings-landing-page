import Link from "next/link";
import {
  listSubmissions, entrantsByIds, getContest, scoreTotal,
} from "@/lib/db/collections/contests";
import { INVENTION_CONTEST_ID, INVENTION_WINNER_COUNT } from "@/lib/contests/config";
import JudgingBoard, { type JudgingEntry } from "./JudgingBoard";
import { JUDGING_CRITERIA } from "@/lib/contests/criteria";

export const dynamic = "force-dynamic";
export const metadata = { title: "Judging · Contests · Admin" };

export default async function JudgingPage() {
  const contest = await getContest(INVENTION_CONTEST_ID).catch(() => null);
  const subs = await listSubmissions(INVENTION_CONTEST_ID).catch(() => []);
  const entrants = await entrantsByIds(subs.map((s) => s.entrantId)).catch(() => []);
  const byId = new Map(entrants.map((e) => [e.id, e]));

  const entries: JudgingEntry[] = subs.map((s) => {
    const e = byId.get(s.entrantId);
    return {
      id: s.id,
      gameName: s.gameName,
      category: s.category,
      players: s.players,
      concept: s.concept,
      rules: s.rules,
      pieces: s.pieces,
      printing: s.printing,
      assetUrls: s.assetUrls,
      status: s.status,
      totalScore: s.totalScore ?? null,
      scores: s.scores.map((x) => ({ judge: x.judge, total: scoreTotal(x), notes: x.notes ?? "" })),
      // Eligibility is shown, never guessed at: an entry from an
      // unconfirmed or disqualified entrant cannot win however it scores.
      eligible: Boolean(e && e.emailVerifiedAt && !e.flagged && !e.disqualified),
      entrantNote: !e ? "entrant record missing"
        : e.disqualified ? "entrant disqualified"
        : e.flagged ? "flagged by anti-fraud"
        : !e.emailVerifiedAt ? "email not confirmed"
        : "",
      submittedAt: s.createdAt,
      showcased: !!s.showcased,
      showcaseCredit: s.showcaseCredit ?? "",
      showcaseSummary: s.showcaseSummary ?? "",
    };
  });

  const scored = entries.filter((e) => e.totalScore !== null).length;
  const eligibleScored = entries.filter((e) => e.totalScore !== null && e.eligible).length;
  const locked = contest?.status === "selected";

  return (
    <main style={{ padding: "100px 20px 60px", maxWidth: 1040, margin: "0 auto" }}>
      <p style={{ color: "var(--gold,#c9a227)", fontSize: 12, letterSpacing: ".12em",
                  textTransform: "uppercase", margin: "0 0 6px" }}>Admin · Judging</p>
      <h1 style={{ margin: "0 0 6px", color: "var(--text,#f5f0e8)", fontSize: 24 }}>
        Spherical Game Invention Challenge
      </h1>
      <p style={{ color: "var(--text-muted,#a89880)", fontSize: 14, margin: "0 0 20px" }}>
        {entries.length} entries · {scored} scored · {eligibleScored} scored and eligible ·{" "}
        the top {INVENTION_WINNER_COUNT} eligible entries win ·{" "}
        <Link href="/admin/contests" style={{ color: "var(--gold-light,#f0c040)" }}>
          back to contests →
        </Link>
      </p>

      {locked && (
        <div style={{ padding: "12px 14px", marginBottom: 16, borderRadius: 8,
                      background: "rgba(201,162,39,.07)", border: "1px solid #c9a22755",
                      color: "var(--text,#f5f0e8)", fontSize: 13, lineHeight: 1.6 }}>
          <strong>Winners have been selected.</strong> Scores are kept as the judging record and
          can still be read, but changing one now would not change the published result.
        </div>
      )}

      {entries.length === 0 ? (
        <p style={{ color: "var(--text-muted,#a89880)", fontSize: 14 }}>
          No entries yet. They appear here as soon as inventors submit them.
        </p>
      ) : (
        <JudgingBoard entries={entries} criteria={JUDGING_CRITERIA.map((c) => ({ key: c.key, label: c.label, max: c.weight }))} locked={locked} />
      )}
    </main>
  );
}
