import "server-only";
import { cookies, headers } from "next/headers";
import { hashVisitor, hashIp, newCookieId } from "@/lib/sweepstakes";
import { flag } from "@/lib/feature-flags";
import {
  type Contest, type ContestEntrant,
  ensureContest, ensureContestIndexes, getContest, acceptingEntries,
  countEligibleEntrants, countEntrants, countSubmissions, countVerifiedSubmissions, tally,
  conceptVoteTotal,
  findEntrant, entrantKeyFor,
} from "@/lib/db/collections/contests";
import {
  CONTESTS, VOTE_CONTEST_ID, INVENTION_CONTEST_ID, CONTEST_RULES_VERSION,
  contestClosesAt, winnerSelectionAt, ballot,
} from "./config";

/* =================================================================== *
 * Server-side contest service: the one place the pages and the API
 * routes go through.
 *
 * Responsibilities:
 *   • bootstrap the two contest rows from the static config
 *   • answer "may this request enter?" in one call
 *   • compute the public counters
 *
 * Nothing here guesses a date. If the campaign end is unconfirmed the
 * contest simply has no close date, and the entry window is open-ended
 * until an operator sets one.
 * =================================================================== */

const VISITOR_COOKIE = "sok_vid";

/** Create the two contest rows if they are missing, and return them. */
export async function bootstrapContests(): Promise<Contest[]> {
  await ensureContestIndexes().catch(() => {});
  const closesAt = contestClosesAt();
  const selectionAt = winnerSelectionAt();
  const rows: Contest[] = [];
  for (const meta of CONTESTS) {
    rows.push(await ensureContest({
      id: meta.id,
      kind: meta.kind,
      title: meta.title,
      winnerCount: meta.winnerCount,
      rulesVersion: CONTEST_RULES_VERSION,
      closesAt,
      selectionAt,
    }));
  }
  return rows;
}

export async function loadContest(id: string): Promise<Contest | null> {
  await bootstrapContests().catch(() => {});
  return getContest(id);
}

export type EntryGate =
  | { open: true; contest: Contest }
  | { open: false; contest: Contest | null; reason: string };

/**
 * Is this contest accepting entries right now? Three independent gates,
 * all of which must pass: the kill switch, the contest's own status,
 * and its entry window.
 */
export async function entryGate(contestId: string): Promise<EntryGate> {
  const contest = await loadContest(contestId);
  if (!flag("contestEntries")) {
    return {
      open: false, contest,
      reason: "Entries are not open yet. The official rules are being finalised — please check back shortly.",
    };
  }
  if (!contest) {
    return { open: false, contest: null, reason: "That contest does not exist." };
  }
  if (contest.status === "draft") {
    return { open: false, contest, reason: "This contest has not opened yet." };
  }
  if (contest.status !== "open") {
    return { open: false, contest, reason: "Entries for this contest are closed." };
  }
  if (!acceptingEntries(contest)) {
    return { open: false, contest, reason: "Entries for this contest are closed." };
  }
  return { open: true, contest };
}

/* -------------------------- request fingerprint ------------------------ */

export interface RequestFingerprint {
  visitorHash: string;
  ipHash?: string;
  userAgent: string;
  /** Set when the User-Agent looks automated. */
  botLike: boolean;
}

/**
 * Per-browser identity plus the simple bot heuristics the sweepstakes
 * rules already publish. Issues the visitor cookie when absent, so the
 * same browser is recognisable on a later request.
 */
export async function requestFingerprint(): Promise<RequestFingerprint> {
  const jar = await cookies();
  const h = await headers();
  let vid = jar.get(VISITOR_COOKIE)?.value;
  if (!vid) {
    vid = newCookieId();
    try {
      jar.set(VISITOR_COOKIE, vid, {
        httpOnly: true, sameSite: "lax", path: "/",
        maxAge: 60 * 60 * 24 * 365 * 2,
      });
    } catch {
      // Cookies cannot be written from a Server Component render; the
      // API routes that actually need the cookie set it themselves.
    }
  }
  const userAgent = h.get("user-agent") ?? "";
  const ua = userAgent.toLowerCase();
  const botLike =
    !ua || ua.includes("bot") || ua.includes("crawler") ||
    ua.includes("spider") || ua.includes("curl") || ua.includes("python");

  return {
    visitorHash: hashVisitor(vid),
    ipHash: hashIp(h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip")),
    userAgent,
    botLike,
  };
}

/* ------------------------------ counters ------------------------------- */

export interface VoteStats {
  /** Every board, with its verified vote count, highest first. */
  boards: { boardId: string; name: string; votes: number; accent: string }[];
  /**
   * Verified votes only — the same basis as the per-board numbers, so
   * the headline figure and the bars can never disagree.
   */
  totalVotes: number;
  /** Everyone registered for this contest, verified or not. */
  totalEntrants: number;
  /** Everyone who counts toward the draw. */
  eligibleEntrants: number;
}

/**
 * The public voting numbers. Every board on the ballot appears, with
 * zero where nobody has voted for it yet — a board missing from the
 * board is worse than a board showing 0.
 */
export async function voteStats(): Promise<VoteStats> {
  const [rows, totalEntrants, eligible] = await Promise.all([
    tally(VOTE_CONTEST_ID),
    countEntrants(VOTE_CONTEST_ID),
    countEligibleEntrants(VOTE_CONTEST_ID),
  ]);
  const totalVotes = rows.reduce((a, r) => a + r.votes, 0);
  const byId = new Map(rows.map((r) => [r.boardId, r.votes]));
  const boards = ballot()
    .map((b) => ({
      boardId: b.boardId, name: b.name, accent: b.accent,
      votes: byId.get(b.boardId) ?? 0,
    }))
    .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));

  return { boards, totalVotes, totalEntrants, eligibleEntrants: eligible };
}

export interface InventionStats {
  /** Verified submissions only, for the same reason as the vote count. */
  totalSubmissions: number;
  /** Every submission on file, verified or not. Admin-facing. */
  submissionsOnFile: number;
  totalEntrants: number;
  eligibleEntrants: number;
}

export async function inventionStats(): Promise<InventionStats> {
  const [totalSubmissions, submissionsOnFile, totalEntrants, eligible] = await Promise.all([
    countVerifiedSubmissions(INVENTION_CONTEST_ID),
    countSubmissions(INVENTION_CONTEST_ID),
    countEntrants(INVENTION_CONTEST_ID),
    countEligibleEntrants(INVENTION_CONTEST_ID),
  ]);
  return { totalSubmissions, submissionsOnFile, totalEntrants, eligibleEntrants: eligible };
}

/** Combined participation figure for the hub and the home band. */
export async function participationTotals(): Promise<{
  voters: number; inventors: number; conceptVotes: number; total: number;
}> {
  const [rows, i, c] = await Promise.all([
    tally(VOTE_CONTEST_ID),
    countVerifiedSubmissions(INVENTION_CONTEST_ID),
    conceptVoteTotal(INVENTION_CONTEST_ID),
  ]);
  const v = rows.reduce((a, r) => a + r.votes, 0);
  // Every figure counts confirmed entries only. A person may take part
  // in both contests, so the total is acts of participation, not people.
  return { voters: v, inventors: i, conceptVotes: c, total: v + i + c };
}

/* ------------------------- who am I, in a contest ---------------------- */

/**
 * The signed-in-or-not entrant record for this browser, if any. Used to
 * show "you have already voted" without a second round trip.
 */
export async function myEntrant(
  contestId: string, playerId?: string, email?: string,
): Promise<ContestEntrant | null> {
  if (!playerId && !email) return null;
  return findEntrant(contestId, entrantKeyFor({ playerId, email: email ?? "" }));
}
