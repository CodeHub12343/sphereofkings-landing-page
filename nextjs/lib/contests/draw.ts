import "server-only";
import { drawWithoutReplacement } from "./random";
import {
  type Contest, type ContestEntrant, type ContestDraw, type ContestSubmission,
  eligibleEntrants, poolFingerprint, insertDraw, updateContest, latestDraw,
  topScoredSubmissions, setSubmissionStatus,
} from "@/lib/db/collections/contests";

/* =================================================================== *
 * Winner selection.
 *
 * Owner instruction, and the single most important rule in this file:
 * the 50 board winners are drawn AT RANDOM FROM THE ENTIRE ELIGIBLE
 * POOL after entries close. Not the first 50 entrants, not only the
 * people who voted for the winning board. The earlier "first 50"
 * mechanic is superseded and nothing here implements it.
 *
 * The method is written to be published verbatim in the official rules
 * and reproduced by an auditor:
 *
 *   1. The pool is every entrant with a verified email, not flagged by
 *      anti-fraud and not disqualified, at the moment the contest is
 *      sealed.
 *   2. The pool is fingerprinted: SHA-256 over the sorted entrant keys.
 *      That hash is stored with the draw, so the exact pool that was
 *      drawn from can be proven afterwards.
 *   3. Winners are drawn WITHOUT REPLACEMENT using crypto.randomBytes
 *      with rejection sampling, which removes modulo bias. The draw is
 *      not seeded and cannot be predicted or reproduced in advance.
 *   4. If the pool is smaller than the winner count, everyone eligible
 *      wins and the shortfall is recorded rather than silently padded.
 * =================================================================== */

export const JUDGED_METHOD =
  "Ranked selection by published scoring criteria (originality 25, 3D-printing " +
  "feasibility 25, gameplay 20, commercial potential 15, spherical design " +
  "integration 10, ease of assembly 5), highest total first, ties broken by " +
  "earliest submission. Only scored entries from eligible entrants are ranked. " +
  "The pool is fingerprinted with SHA-256 over its sorted entrant keys at seal time.";

export const DRAW_METHOD =
  "Uniform random selection without replacement from the full eligible pool, " +
  "using crypto.randomBytes with rejection sampling to remove modulo bias. " +
  "The pool is fingerprinted with SHA-256 over its sorted entrant keys at seal time.";

export interface SealResult {
  pool: ContestEntrant[];
  poolHash: string;
}

/** Freeze the pool and record its fingerprint. Does not pick winners. */
export async function sealContest(contest: Contest): Promise<SealResult> {
  if (contest.status !== "closed" && contest.status !== "sealed") {
    throw new Error(
      `Cannot seal "${contest.id}" while it is ${contest.status}. Close entries first.`,
    );
  }
  const pool = await eligibleEntrants(contest.id);
  const poolHash = poolFingerprint(pool.map((e) => e.entrantKey));
  await updateContest(contest.id, { status: "sealed" });
  return { pool, poolHash };
}

export interface DrawOutcome {
  draw: ContestDraw;
  winners: ContestEntrant[];
  /** True when the pool was smaller than the requested winner count. */
  short: boolean;
}

/**
 * Seal (if needed) and draw the winners. Idempotent by caller contract:
 * a contest already in "selected" is refused, so a cron that fires twice
 * selects once.
 */
export async function drawContestWinners(
  contest: Contest, runBy: string,
): Promise<DrawOutcome> {
  if (contest.status === "selected") {
    throw new Error(`Contest "${contest.id}" has already been drawn.`);
  }
  // A draw on a contest still taking entries would be drawing from a
  // pool that is still changing. Refuse it.
  if (contest.status === "draft" || contest.status === "open") {
    throw new Error(
      `Cannot draw "${contest.id}" while it is ${contest.status}. Close entries first.`,
    );
  }
  const { pool, poolHash } = await sealContest(contest);
  if (pool.length === 0) {
    throw new Error(`Contest "${contest.id}" has no eligible entrants to draw from.`);
  }

  const sealedAt = new Date().toISOString();
  const winners = drawWithoutReplacement(pool, contest.winnerCount);

  const short = pool.length < contest.winnerCount;
  const draw = await insertDraw({
    contestId: contest.id,
    kind: "random",
    sealedAt,
    drawnAt: new Date().toISOString(),
    poolSize: pool.length,
    poolHash,
    winnerEntrantIds: winners.map((w) => w.id),
    method: DRAW_METHOD,
    rulesVersion: contest.rulesVersion,
    ...(short ? { shortfall: contest.winnerCount - pool.length } : {}),
    runBy,
  });

  await updateContest(contest.id, { status: "selected" });

  return { draw, winners, short };
}

export interface JudgedOutcome {
  draw: ContestDraw;
  winners: ContestSubmission[];
  /** True when fewer scored entries existed than the winner count. */
  short: boolean;
}

/**
 * Select the invention winners: the highest-scoring eligible entries,
 * in rank order. Unlike the board draw there is no randomness here —
 * the ranking is the decision — but it writes the same audit row, with
 * the same pool fingerprint, so both contests can be audited alike.
 */
export async function selectInventionWinners(
  contest: Contest, runBy: string,
): Promise<JudgedOutcome> {
  if (contest.status === "selected") {
    throw new Error(`Contest "${contest.id}" has already been selected.`);
  }
  if (contest.status === "draft" || contest.status === "open") {
    throw new Error(
      `Cannot select for "${contest.id}" while it is ${contest.status}. Close entries first.`,
    );
  }
  const { pool, poolHash } = await sealContest(contest);
  const sealedAt = new Date().toISOString();

  const winners = await topScoredSubmissions(contest.id, contest.winnerCount);
  if (winners.length === 0) {
    throw new Error(
      `No scored entries for "${contest.id}". Score the entries before selecting winners.`,
    );
  }

  const short = winners.length < contest.winnerCount;
  const draw = await insertDraw({
    contestId: contest.id,
    kind: "judged",
    sealedAt,
    drawnAt: new Date().toISOString(),
    poolSize: pool.length,
    poolHash,
    winnerEntrantIds: winners.map((w) => w.entrantId),
    winnerSubmissionIds: winners.map((w) => w.id),
    method: JUDGED_METHOD,
    rulesVersion: contest.rulesVersion,
    ...(short ? { shortfall: contest.winnerCount - winners.length } : {}),
    runBy,
  });

  for (const w of winners) await setSubmissionStatus(w.id, "winner");
  await updateContest(contest.id, { status: "selected" });

  return { draw, winners, short };
}

/**
 * Run whichever selection the contest calls for. Idempotent: if a draw
 * already exists for this contest, it is returned untouched rather than
 * a second one being made, so a cron that fires twice selects once.
 */
export async function runSelection(
  contest: Contest, runBy: string,
): Promise<{ draw: ContestDraw; alreadyRun: boolean; short: boolean }> {
  const existing = await latestDraw(contest.id);
  if (existing) return { draw: existing, alreadyRun: true, short: Boolean(existing.shortfall) };

  if (contest.kind === "invention") {
    const r = await selectInventionWinners(contest, runBy);
    return { draw: r.draw, alreadyRun: false, short: r.short };
  }
  const r = await drawContestWinners(contest, runBy);
  return { draw: r.draw, alreadyRun: false, short: r.short };
}
