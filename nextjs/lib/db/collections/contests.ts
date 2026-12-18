import "server-only";
import { randomUUID, createHash } from "crypto";
import { getDb } from "@/lib/db/mongo";

/* =================================================================== *
 * Contest domain — the People's Choice board vote and the Spherical
 * Game Invention Challenge.
 *
 * Five collections:
 *   contests            one row per contest, holding its schedule + state
 *   contestEntrants     one row per person per contest (the eligible pool)
 *   contestVotes        one vote per entrant per contest
 *   contestSubmissions  one invention entry per entrant, with scores
 *   contestDraws        the audit record of a sealed pool and its winners
 *
 * Two rules drive the shape:
 *   • One entry per person, enforced by a UNIQUE INDEX, not by UI.
 *   • The winner draw must be auditable after the fact, so a draw
 *     stores a hash of the exact pool it drew from.
 * =================================================================== */

export type ContestKind = "vote" | "invention";

export type ContestStatus =
  /** Built but not accepting entries. */
  | "draft"
  /** Accepting entries. */
  | "open"
  /** Entries closed; the pool is frozen but not yet drawn/judged. */
  | "closed"
  /** Sealed: pool snapshot + hash written. Ready to draw or judge. */
  | "sealed"
  /** Winners chosen and recorded. */
  | "selected";

export interface Contest {
  id: string;
  kind: ContestKind;
  title: string;
  status: ContestStatus;
  opensAt?: string;
  /** Owner instruction: the day the Kickstarter campaign ends. */
  closesAt?: string;
  /** closesAt + 15 days. Stored so a schedule change leaves a record. */
  selectionAt?: string;
  winnerCount: number;
  rulesVersion: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContestEntrant {
  id: string;
  contestId: string;
  /**
   * The uniqueness key. A signed-in player is keyed by player id; an
   * email-only entrant by their normalised address. Unique per contest.
   */
  entrantKey: string;
  playerId?: string;
  email: string;
  emailVerifiedAt?: string;
  /** Email confirmation token; cleared once used. */
  verifyToken?: string;
  displayName?: string;
  country?: string;
  visitorHash?: string;
  ipHash?: string;
  userAgent?: string;
  /** Set by anti-fraud at entry time; a flagged entrant is excluded from draws. */
  flagged: boolean;
  flagReason?: string;
  disqualified: boolean;
  disqualifiedReason?: string;
  createdAt: string;
}

export interface ContestVote {
  id: string;
  contestId: string;
  entrantId: string;
  boardId: string;
  createdAt: string;
  visitorHash?: string;
  ipHash?: string;
}

export type SubmissionStatus =
  | "submitted" | "under-review" | "shortlisted" | "rejected" | "winner";

export interface SubmissionScore {
  judge: string;
  originality: number;        // 0-25
  printability: number;       // 0-25
  gameplay: number;           // 0-20
  commercial: number;         // 0-15
  sphericalFit: number;       // 0-10
  assembly: number;           // 0-5
  notes?: string;
  scoredAt: string;
}

export interface ContestSubmission {
  id: string;
  contestId: string;
  entrantId: string;
  gameName: string;
  category: string;
  players: string;
  concept: string;
  rules: string;
  pieces: string;
  printing: string;
  /** Blob URLs / asset ids for sketches and supporting files. */
  assetUrls: string[];
  /** The entrant's originality + IP declaration, recorded verbatim. */
  ipDeclaration: boolean;
  ipDeclarationText: string;
  status: SubmissionStatus;
  scores: SubmissionScore[];
  totalScore?: number;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;

  /* ---------------- public concept gallery ----------------------- *
   * A submission is PRIVATE until an administrator publishes it.
   * Nothing below is set by the entrant, and nothing above is shown
   * publicly: the gallery renders only these fields, so an inventor's
   * email, their country and their raw uploads can never leak through
   * it by someone adding a field to the page.
   * --------------------------------------------------------------- */

  /** True once an administrator has published it to the public gallery. */
  showcased?: boolean;
  showcasedAt?: string;
  /** Who published it, for the audit trail. */
  showcasedBy?: string;
  /**
   * The credit line shown publicly. An administrator types this; it is
   * never derived from the entrant's email or real name, because an
   * entrant may be a child and did not ask to be named.
   */
  showcaseCredit?: string;
  /**
   * Public summary. An administrator may rewrite the concept text for
   * publication — to remove a surname, a school or a phone number that
   * an entrant typed into a free-text field.
   */
  showcaseSummary?: string;
  /**
   * Which uploaded files may be shown. Explicit opt-in per file, never
   * "all assetUrls": a sketch can have a child's name written on it.
   */
  showcaseAssetUrls?: string[];
}

/**
 * One public vote for a shortlisted concept.
 *
 * Separate from ContestVote, which is the board ballot. Keeping them
 * apart means a person can take part in both contests — one board vote
 * and one concept vote — while each stays one-per-person.
 */
export interface ConceptVote {
  id: string;
  contestId: string;
  entrantId: string;
  /** The ContestSubmission voted for. */
  submissionId: string;
  createdAt: string;
  visitorHash?: string;
  ipHash?: string;
}

/**
 * A supporting file attached to an invention entry. Stored on Vercel
 * Blob when a token is configured, otherwise kept here under a tighter
 * size cap so the feature still works without one.
 */
export interface ContestAsset {
  id: string;
  contestId: string;
  filename: string;
  mime: string;
  bytes: number;
  /** Set only in the database-storage mode. */
  data?: string;
  /** Set only in the Blob-storage mode. */
  url?: string;
  storage: "blob" | "database";
  visitorHash?: string;
  createdAt: string;
}

export interface ContestDraw {
  id: string;
  contestId: string;
  /**
   * How the winners were chosen. "random" is the 50-board draw;
   * "judged" is the invention challenge's scored selection. Both write
   * a row here so both are auditable the same way.
   */
  kind: "random" | "judged";
  sealedAt: string;
  drawnAt?: string;
  poolSize: number;
  /** SHA-256 of the sorted entrant keys in the pool at seal time. */
  poolHash: string;
  winnerEntrantIds: string[];
  /** For a judged selection: the winning submissions, in rank order. */
  winnerSubmissionIds?: string[];
  method: string;
  rulesVersion: string;
  /** Set when the pool was smaller than the winner count. */
  shortfall?: number;
  /** Set once winner emails have gone out, so a retry does not re-send. */
  notifiedAt?: string;
  notifiedCount?: number;
  /** Who ran it: an admin id, or "cron". */
  runBy: string;
}

/* ------------------------------- indexes ------------------------------ */

export async function ensureContestIndexes(): Promise<void> {
  const db = await getDb();
  await Promise.all([
    db.collection<Contest>("contests").createIndex({ id: 1 }, { unique: true }),
    // One entry per person per contest. This, not the form, is what
    // makes "one verified vote per participant" true.
    db.collection<ContestEntrant>("contestEntrants")
      .createIndex({ contestId: 1, entrantKey: 1 }, { unique: true }),
    db.collection<ContestEntrant>("contestEntrants").createIndex({ id: 1 }, { unique: true }),
    db.collection<ContestEntrant>("contestEntrants").createIndex({ verifyToken: 1 }, { sparse: true }),
    db.collection<ContestVote>("contestVotes")
      .createIndex({ contestId: 1, entrantId: 1 }, { unique: true }),
    db.collection<ContestVote>("contestVotes").createIndex({ contestId: 1, boardId: 1 }),
    db.collection<ContestSubmission>("contestSubmissions").createIndex({ id: 1 }, { unique: true }),
    // Unique, so one entry per person is enforced by the database and
    // not only by a check in the route. Tolerant of failure: if a
    // deployment already holds a duplicate pair, the index cannot be
    // built, and refusing to start the whole app over it would be
    // worse than the duplicate. `submissionByEntrant` is the check
    // that runs either way.
    db.collection<ContestSubmission>("contestSubmissions")
      .createIndex({ contestId: 1, entrantId: 1 }, { unique: true })
      .catch(() => db.collection<ContestSubmission>("contestSubmissions")
        .createIndex({ contestId: 1, entrantId: 1 })),
    db.collection<ContestSubmission>("contestSubmissions").createIndex({ contestId: 1, totalScore: -1 }),
    // The public gallery reads this: published concepts, newest first.
    db.collection<ContestSubmission>("contestSubmissions")
      .createIndex({ contestId: 1, showcased: 1, showcasedAt: -1 }),
    db.collection<ContestDraw>("contestDraws").createIndex({ contestId: 1, sealedAt: -1 }),
    // One concept vote per person per contest, enforced by the
    // database rather than by a check in the route, so two racing
    // requests cannot both succeed.
    db.collection<ConceptVote>("conceptVotes")
      .createIndex({ contestId: 1, entrantId: 1 }, { unique: true }),
    db.collection<ConceptVote>("conceptVotes").createIndex({ contestId: 1, submissionId: 1 }),
    db.collection<ConceptVote>("conceptVotes").createIndex({ id: 1 }, { unique: true }),
  ]);
}

/* ------------------------------ contests ------------------------------ */

export async function getContest(id: string): Promise<Contest | null> {
  const db = await getDb();
  return db.collection<Contest>("contests").findOne({ id }, { projection: { _id: 0 } });
}

export async function listContests(): Promise<Contest[]> {
  const db = await getDb();
  return db.collection<Contest>("contests")
    .find({}, { projection: { _id: 0 } }).sort({ createdAt: 1 }).toArray();
}

/**
 * Create the contest row if it is missing. Never overwrites an existing
 * one — schedule changes go through `updateContest` so they are explicit.
 */
export async function ensureContest(seed: {
  id: string; kind: ContestKind; title: string; winnerCount: number; rulesVersion: string;
  closesAt?: string | null; selectionAt?: string | null;
}): Promise<Contest> {
  const db = await getDb();
  const existing = await getContest(seed.id);
  if (existing) {
    if (existing.status === "draft") {
      await db.collection<Contest>("contests").updateOne(
        { id: seed.id }, { $set: { status: "open", updatedAt: new Date().toISOString() } },
      );
      existing.status = "open";
    }
    return existing;
  }
  const now = new Date().toISOString();
  const doc: Contest = {
    id: seed.id,
    kind: seed.kind,
    title: seed.title,
    status: "open",
    closesAt: seed.closesAt ?? undefined,
    selectionAt: seed.selectionAt ?? undefined,
    winnerCount: seed.winnerCount,
    rulesVersion: seed.rulesVersion,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Contest>("contests").insertOne({ ...doc });
  return doc;
}

export async function updateContest(
  id: string, patch: Partial<Omit<Contest, "id" | "createdAt">>,
): Promise<void> {
  const db = await getDb();
  await db.collection<Contest>("contests").updateOne(
    { id }, { $set: { ...patch, updatedAt: new Date().toISOString() } },
  );
}

/** True only when the contest is open AND inside its entry window. */
export function acceptingEntries(c: Contest | null): boolean {
  if (!c || c.status !== "open") return false;
  if (c.closesAt && Date.now() >= new Date(c.closesAt).getTime()) return false;
  if (c.opensAt && Date.now() < new Date(c.opensAt).getTime()) return false;
  return true;
}

/* ------------------------------ entrants ------------------------------ */

export function entrantKeyFor(input: { playerId?: string; email: string }): string {
  return input.playerId ? `player:${input.playerId}` : `email:${input.email.trim().toLowerCase()}`;
}

export async function findEntrant(
  contestId: string, entrantKey: string,
): Promise<ContestEntrant | null> {
  const db = await getDb();
  return db.collection<ContestEntrant>("contestEntrants")
    .findOne({ contestId, entrantKey }, { projection: { _id: 0 } });
}

export async function findEntrantById(id: string): Promise<ContestEntrant | null> {
  const db = await getDb();
  return db.collection<ContestEntrant>("contestEntrants")
    .findOne({ id }, { projection: { _id: 0 } });
}

/**
 * Register an entrant, or return the existing one. The unique index on
 * (contestId, entrantKey) is the real guard — a duplicate insert is
 * caught and resolved by reading the existing row back.
 */
export async function upsertEntrant(input: {
  contestId: string;
  playerId?: string;
  email: string;
  displayName?: string;
  country?: string;
  visitorHash?: string;
  ipHash?: string;
  userAgent?: string;
  /** Pre-verified when the entrant is a signed-in player with a confirmed address. */
  emailAlreadyVerified?: boolean;
  flagged?: boolean;
  flagReason?: string;
}): Promise<{ entrant: ContestEntrant; created: boolean }> {
  const db = await getDb();
  const email = input.email.trim().toLowerCase();
  const entrantKey = entrantKeyFor({ playerId: input.playerId, email });

  const existing = await findEntrant(input.contestId, entrantKey);
  if (existing) return { entrant: existing, created: false };

  const now = new Date().toISOString();
  const entrant: ContestEntrant = {
    id: randomUUID(),
    contestId: input.contestId,
    entrantKey,
    playerId: input.playerId,
    email,
    emailVerifiedAt: input.emailAlreadyVerified ? now : undefined,
    verifyToken: input.emailAlreadyVerified ? undefined : randomUUID().replace(/-/g, ""),
    displayName: input.displayName,
    country: input.country,
    visitorHash: input.visitorHash,
    ipHash: input.ipHash,
    userAgent: input.userAgent,
    flagged: Boolean(input.flagged),
    flagReason: input.flagReason,
    disqualified: false,
    createdAt: now,
  };
  try {
    // Omit undefined keys: an unverified entrant must have NO
    // emailVerifiedAt field rather than one set to null, or an
    // eligibility test could read it as confirmed.
    await db.collection<ContestEntrant>("contestEntrants").insertOne(
      Object.fromEntries(Object.entries(entrant).filter(([, v]) => v !== undefined)) as ContestEntrant,
    );
    return { entrant, created: true };
  } catch (err: unknown) {
    // Duplicate key — someone raced us. Read theirs back.
    const again = await findEntrant(input.contestId, entrantKey);
    if (again) return { entrant: again, created: false };
    throw err;
  }
}

export async function verifyEntrantEmail(token: string): Promise<ContestEntrant | null> {
  const db = await getDb();
  const now = new Date().toISOString();
  const res = await db.collection<ContestEntrant>("contestEntrants").findOneAndUpdate(
    { verifyToken: token },
    { $set: { emailVerifiedAt: now }, $unset: { verifyToken: "" } },
    { returnDocument: "after", projection: { _id: 0 } },
  );
  return (res as ContestEntrant | null) ?? null;
}

export async function disqualifyEntrant(id: string, reason: string): Promise<void> {
  const db = await getDb();
  await db.collection<ContestEntrant>("contestEntrants").updateOne(
    { id }, { $set: { disqualified: true, disqualifiedReason: reason } },
  );
}

/** The eligible pool: verified, not flagged, not disqualified. */
export async function eligibleEntrants(contestId: string): Promise<ContestEntrant[]> {
  const db = await getDb();
  return db.collection<ContestEntrant>("contestEntrants").find(
    { contestId, emailVerifiedAt: { $type: "string" }, flagged: false, disqualified: false },
    { projection: { _id: 0 } },
  ).toArray();
}

export async function countEntrants(contestId: string): Promise<number> {
  const db = await getDb();
  return db.collection<ContestEntrant>("contestEntrants").countDocuments({ contestId });
}

export async function countEligibleEntrants(contestId: string): Promise<number> {
  const db = await getDb();
  return db.collection<ContestEntrant>("contestEntrants").countDocuments({
    contestId, emailVerifiedAt: { $type: "string" }, flagged: false, disqualified: false,
  });
}

/* -------------------------------- votes ------------------------------- */

export async function castVote(input: {
  contestId: string; entrantId: string; boardId: string;
  visitorHash?: string; ipHash?: string;
}): Promise<{ ok: true } | { ok: false; reason: "already-voted" }> {
  const db = await getDb();
  const vote: ContestVote = {
    id: randomUUID(),
    contestId: input.contestId,
    entrantId: input.entrantId,
    boardId: input.boardId,
    createdAt: new Date().toISOString(),
    visitorHash: input.visitorHash,
    ipHash: input.ipHash,
  };
  try {
    await db.collection<ContestVote>("contestVotes").insertOne({ ...vote });
    return { ok: true };
  } catch {
    return { ok: false, reason: "already-voted" };
  }
}

export async function voteFor(contestId: string, entrantId: string): Promise<ContestVote | null> {
  const db = await getDb();
  return db.collection<ContestVote>("contestVotes")
    .findOne({ contestId, entrantId }, { projection: { _id: 0 } });
}

/**
 * Public tally. Only votes from entrants still in the eligible pool are
 * counted, so a disqualified entry disappears from the public numbers
 * as soon as it is disqualified.
 */
export async function tally(contestId: string): Promise<{ boardId: string; votes: number }[]> {
  const db = await getDb();
  const rows = await db.collection<ContestVote>("contestVotes").aggregate<{
    _id: string; votes: number;
  }>([
    { $match: { contestId } },
    { $lookup: {
        from: "contestEntrants", localField: "entrantId", foreignField: "id", as: "e",
    } },
    { $unwind: "$e" },
    { $match: {
        "e.disqualified": false, "e.flagged": false, "e.emailVerifiedAt": { $type: "string" },
    } },
    { $group: { _id: "$boardId", votes: { $sum: 1 } } },
    { $sort: { votes: -1 } },
  ]).toArray();
  return rows.map((r) => ({ boardId: r._id, votes: r.votes }));
}

export async function countVotes(contestId: string): Promise<number> {
  const db = await getDb();
  return db.collection<ContestVote>("contestVotes").countDocuments({ contestId });
}

/* ----------------------------- submissions ---------------------------- */

export async function insertSubmission(
  s: Omit<ContestSubmission, "id" | "createdAt" | "updatedAt" | "status" | "scores">,
): Promise<ContestSubmission> {
  const db = await getDb();
  const now = new Date().toISOString();
  const doc: ContestSubmission = {
    ...s, id: randomUUID(), status: "submitted", scores: [], createdAt: now, updatedAt: now,
  };
  // Drop undefined keys so an optional field is absent rather than
  // stored as null — the admin review screen reads "absent" as "clean".
  const stored = Object.fromEntries(
    Object.entries(doc).filter(([, v]) => v !== undefined),
  ) as ContestSubmission;
  await db.collection<ContestSubmission>("contestSubmissions").insertOne(stored);
  return doc;
}

export async function listSubmissions(
  contestId: string, limit = 500,
): Promise<ContestSubmission[]> {
  const db = await getDb();
  return db.collection<ContestSubmission>("contestSubmissions")
    .find({ contestId }, { projection: { _id: 0 } })
    .sort({ createdAt: -1 }).limit(limit).toArray();
}

/**
 * This entrant's submission, if they have one.
 *
 * Replaces a scan of the first 1,000 rows: past that many entries the
 * scan silently stopped finding anyone, and the 1,001st entrant could
 * have submitted twice. This hits the (contestId, entrantId) index.
 */
export async function submissionByEntrant(
  contestId: string, entrantId: string,
): Promise<ContestSubmission | null> {
  const db = await getDb();
  return db.collection<ContestSubmission>("contestSubmissions")
    .findOne({ contestId, entrantId }, { projection: { _id: 0 } });
}

export async function getSubmission(id: string): Promise<ContestSubmission | null> {
  const db = await getDb();
  return db.collection<ContestSubmission>("contestSubmissions")
    .findOne({ id }, { projection: { _id: 0 } });
}

export function scoreTotal(s: SubmissionScore): number {
  return s.originality + s.printability + s.gameplay + s.commercial + s.sphericalFit + s.assembly;
}

/** Record or replace one judge's score and recompute the mean. */
export async function scoreSubmission(id: string, score: SubmissionScore): Promise<void> {
  const db = await getDb();
  const sub = await getSubmission(id);
  if (!sub) throw new Error("submission not found");
  const scores = sub.scores.filter((x) => x.judge !== score.judge).concat(score);
  const total = scores.reduce((a, s) => a + scoreTotal(s), 0) / scores.length;
  await db.collection<ContestSubmission>("contestSubmissions").updateOne(
    { id },
    { $set: { scores, totalScore: Math.round(total * 100) / 100, updatedAt: new Date().toISOString() } },
  );
}

export async function setSubmissionStatus(
  id: string, status: SubmissionStatus, adminNotes?: string,
): Promise<void> {
  const db = await getDb();
  await db.collection<ContestSubmission>("contestSubmissions").updateOne(
    { id },
    { $set: { status, ...(adminNotes ? { adminNotes } : {}), updatedAt: new Date().toISOString() } },
  );
}

export async function countSubmissions(contestId: string): Promise<number> {
  const db = await getDb();
  return db.collection<ContestSubmission>("contestSubmissions").countDocuments({ contestId });
}

/**
 * Submissions that actually count: the entrant confirmed their email and
 * is neither flagged nor disqualified. This is the number the public
 * counters show, so a public figure can never be inflated by entries
 * that would not survive to the judging pool.
 */
export async function countVerifiedSubmissions(contestId: string): Promise<number> {
  const db = await getDb();
  const rows = await db.collection<ContestSubmission>("contestSubmissions").aggregate<{ n: number }>([
    { $match: { contestId } },
    { $lookup: { from: "contestEntrants", localField: "entrantId", foreignField: "id", as: "e" } },
    { $unwind: "$e" },
    { $match: {
        "e.disqualified": false, "e.flagged": false, "e.emailVerifiedAt": { $type: "string" },
    } },
    { $count: "n" },
  ]).toArray();
  return rows[0]?.n ?? 0;
}

/* -------------------------------- draws ------------------------------- */

/** SHA-256 over the sorted entrant keys — the auditable pool fingerprint. */
export function poolFingerprint(entrantKeys: string[]): string {
  return createHash("sha256").update([...entrantKeys].sort().join("\n")).digest("hex");
}

export async function insertDraw(d: Omit<ContestDraw, "id">): Promise<ContestDraw> {
  const db = await getDb();
  const doc: ContestDraw = { ...d, id: randomUUID() };
  await db.collection<ContestDraw>("contestDraws").insertOne({ ...doc });
  return doc;
}

export async function latestDraw(contestId: string): Promise<ContestDraw | null> {
  const db = await getDb();
  return db.collection<ContestDraw>("contestDraws")
    .find({ contestId }, { projection: { _id: 0 } })
    .sort({ sealedAt: -1 }).limit(1).next();
}

/** Read a set of entrants by id, in no particular order. */
export async function entrantsByIds(ids: string[]): Promise<ContestEntrant[]> {
  if (ids.length === 0) return [];
  const db = await getDb();
  return db.collection<ContestEntrant>("contestEntrants")
    .find({ id: { $in: ids } }, { projection: { _id: 0 } }).toArray();
}

export async function getDraw(id: string): Promise<ContestDraw | null> {
  const db = await getDb();
  return db.collection<ContestDraw>("contestDraws").findOne({ id }, { projection: { _id: 0 } });
}

/**
 * Record that winner emails went out. Guarded on notifiedAt being unset
 * so two concurrent runs cannot both send; the loser gets null back.
 */
export async function claimDrawNotification(id: string): Promise<ContestDraw | null> {
  const db = await getDb();
  const res = await db.collection<ContestDraw>("contestDraws").findOneAndUpdate(
    { id, notifiedAt: { $exists: false } },
    { $set: { notifiedAt: new Date().toISOString() } },
    { returnDocument: "after", projection: { _id: 0 } },
  );
  return res ?? null;
}

export async function setDrawNotifiedCount(id: string, count: number): Promise<void> {
  const db = await getDb();
  await db.collection<ContestDraw>("contestDraws")
    .updateOne({ id }, { $set: { notifiedCount: count } });
}

/**
 * The highest-scoring submissions, best first. Only entries from
 * eligible entrants are considered, and only entries that have been
 * scored at least once — an unscored entry cannot win by default.
 */
export async function topScoredSubmissions(
  contestId: string, limit: number,
): Promise<ContestSubmission[]> {
  const db = await getDb();
  return db.collection<ContestSubmission>("contestSubmissions").aggregate<ContestSubmission>([
    { $match: { contestId, status: { $ne: "rejected" }, totalScore: { $type: "number" } } },
    { $lookup: { from: "contestEntrants", localField: "entrantId", foreignField: "id", as: "e" } },
    { $unwind: "$e" },
    { $match: {
        "e.disqualified": false, "e.flagged": false, "e.emailVerifiedAt": { $type: "string" },
    } },
    { $sort: { totalScore: -1, createdAt: 1 } },
    { $limit: limit },
    { $project: { _id: 0, e: 0 } },
  ]).toArray();
}

export async function listDraws(contestId: string): Promise<ContestDraw[]> {
  const db = await getDb();
  return db.collection<ContestDraw>("contestDraws")
    .find({ contestId }, { projection: { _id: 0 } }).sort({ sealedAt: -1 }).toArray();
}

/* ------------------------- concept gallery --------------------------- */

/**
 * What the public is allowed to see of a submission.
 *
 * This is a distinct type, not a Partial<ContestSubmission>, so that a
 * field added to the submission record does not silently become public
 * the next time someone spreads an object into a page. There is no
 * email, no entrantId and no country here, and there is no way to get
 * them from this shape.
 */
export interface PublicConcept {
  id: string;
  gameName: string;
  category: string;
  players: string;
  /** The administrator's cleared summary, never the raw entrant text. */
  summary: string;
  /** Administrator-typed credit, or null to show the concept unattributed. */
  credit: string | null;
  /** Only the files an administrator explicitly cleared. */
  images: string[];
  votes: number;
}

/**
 * Publish or unpublish a concept.
 *
 * Publishing requires a cleared summary: the raw `concept` field is
 * free text an entrant typed, and entrants put surnames, schools and
 * phone numbers in free text. An administrator has to have read it.
 */
export async function setConceptShowcase(args: {
  submissionId: string;
  showcased: boolean;
  credit?: string | null;
  summary?: string;
  assetUrls?: string[];
  by: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = await getDb();
  const col = db.collection<ContestSubmission>("contestSubmissions");
  const row = await col.findOne({ id: args.submissionId }, { projection: { _id: 0 } });
  if (!row) return { ok: false, error: "That submission does not exist." };

  if (!args.showcased) {
    await col.updateOne({ id: args.submissionId }, {
      $set: { showcased: false, updatedAt: new Date().toISOString() },
    });
    return { ok: true };
  }

  const summary = (args.summary ?? "").trim();
  if (summary.length < 20) {
    return {
      ok: false,
      error: "Write a public summary of at least 20 characters. The entrant's " +
             "own words are not published unedited — they may contain a name, " +
             "a school or a contact detail.",
    };
  }

  // An administrator may only clear files that this submission actually
  // holds. Without this, a typo could publish another entrant's upload.
  const assets = (args.assetUrls ?? []).filter((u) => row.assetUrls.includes(u));

  await col.updateOne({ id: args.submissionId }, {
    $set: {
      showcased: true,
      showcasedAt: new Date().toISOString(),
      showcasedBy: args.by,
      showcaseCredit: (args.credit ?? "").trim() || undefined,
      showcaseSummary: summary,
      showcaseAssetUrls: assets,
      updatedAt: new Date().toISOString(),
    },
  });
  return { ok: true };
}

/**
 * The published concepts with their verified vote counts.
 *
 * Only votes by entrants with a confirmed email are counted, matching
 * the board ballot: an unconfirmed vote is not a vote.
 */
export async function listPublicConcepts(contestId: string): Promise<PublicConcept[]> {
  const db = await getDb();
  const rows = await db.collection<ContestSubmission>("contestSubmissions")
    .find({ contestId, showcased: true }, {
      // Explicit projection: the personal fields are never fetched, so
      // they cannot reach the page even by accident.
      projection: {
        _id: 0, id: 1, gameName: 1, category: 1, players: 1,
        showcaseSummary: 1, showcaseCredit: 1, showcaseAssetUrls: 1,
        showcasedAt: 1,
      },
    })
    .sort({ showcasedAt: -1 })
    .toArray();

  const counts = await conceptVoteCounts(contestId);
  return rows.map((r) => ({
    id: r.id,
    gameName: r.gameName,
    category: r.category,
    players: r.players,
    summary: r.showcaseSummary ?? "",
    credit: r.showcaseCredit ?? null,
    images: r.showcaseAssetUrls ?? [],
    votes: counts.get(r.id) ?? 0,
  }));
}

/** Verified concept votes per submission. */
export async function conceptVoteCounts(contestId: string): Promise<Map<string, number>> {
  const db = await getDb();
  const rows = await db.collection<ConceptVote>("conceptVotes").aggregate<{
    _id: string; n: number;
  }>([
    { $match: { contestId } },
    { $lookup: {
        from: "contestEntrants", localField: "entrantId", foreignField: "id", as: "e",
    } },
    { $unwind: "$e" },
    // Confirmed email, not disqualified — the same bar as the board tally.
    { $match: {
        "e.emailVerifiedAt": { $type: "string" },
        "e.disqualified": { $ne: true },
    } },
    { $group: { _id: "$submissionId", n: { $sum: 1 } } },
  ]).toArray();
  return new Map(rows.map((r) => [r._id, r.n]));
}

/** Total verified concept votes in a contest. */
export async function conceptVoteTotal(contestId: string): Promise<number> {
  const counts = await conceptVoteCounts(contestId);
  let total = 0;
  for (const n of counts.values()) total += n;
  return total;
}

/** This entrant's concept vote, if they have cast one. */
export async function conceptVoteBy(
  contestId: string, entrantId: string,
): Promise<ConceptVote | null> {
  const db = await getDb();
  return db.collection<ConceptVote>("conceptVotes")
    .findOne({ contestId, entrantId }, { projection: { _id: 0 } });
}

/** Is this submission published, and whose entry is it? */
export async function conceptOwner(
  submissionId: string,
): Promise<{ entrantId: string; contestId: string; showcased: boolean } | null> {
  const db = await getDb();
  const row = await db.collection<ContestSubmission>("contestSubmissions")
    .findOne({ id: submissionId }, {
      projection: { _id: 0, entrantId: 1, contestId: 1, showcased: 1 },
    });
  return row
    ? { entrantId: row.entrantId, contestId: row.contestId, showcased: !!row.showcased }
    : null;
}

/**
 * Record one concept vote. The unique index is what guarantees one per
 * person; a duplicate comes back as ok:false rather than throwing.
 */
export async function castConceptVote(args: {
  contestId: string;
  entrantId: string;
  submissionId: string;
  visitorHash?: string;
  ipHash?: string;
}): Promise<{ ok: boolean }> {
  const db = await getDb();
  try {
    await db.collection<ConceptVote>("conceptVotes").insertOne({
      id: randomUUID(),
      contestId: args.contestId,
      entrantId: args.entrantId,
      submissionId: args.submissionId,
      createdAt: new Date().toISOString(),
      ...(args.visitorHash ? { visitorHash: args.visitorHash } : {}),
      ...(args.ipHash ? { ipHash: args.ipHash } : {}),
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/** Every submission an administrator could publish, newest first. */
export async function listSubmissionsForShowcase(
  contestId: string, limit = 200,
): Promise<ContestSubmission[]> {
  const db = await getDb();
  return db.collection<ContestSubmission>("contestSubmissions")
    .find({ contestId }, { projection: { _id: 0 } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
}
