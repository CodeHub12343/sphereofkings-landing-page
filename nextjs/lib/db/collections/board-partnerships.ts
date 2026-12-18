import "server-only";
import { randomBytes } from "crypto";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db/mongo";
import {
  PARTNER_AGREEMENT_VERSION, type PartnerStage, canTransition,
} from "@/lib/creator-kingdom/board-programme";
import { handleFrom } from "@/lib/creator-kingdom/badges";

/* =================================================================== *
 * boardPartnerships — the two-video board programme.
 *
 * Deliberately its own collection. Creator Kingdom's `creators`,
 * `creatorAssignments` and `creatorCredits` are not read or written
 * here, so no existing creator's balance or tier can move because of
 * anything in this file.
 *
 * Referral traffic is counted in `boardPartnerReferrals`, separate
 * from the `referralEvents` table the live giveaway draws from. One
 * programme's clicks must never land in another programme's count.
 * =================================================================== */

export interface PartnerVideo {
  /** 1 or 2. */
  n: 1 | 2;
  url: string;              // as submitted
  normalizedUrl: string;    // canonical form, from post-verification
  platform: string;
  canonicalId: string;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  approved?: boolean;
  reviewNote?: string;      // shown to the partner when rejected
  boostStartedAt?: string;
  boostNote?: string;       // internal: campaign reference, spend
}

export interface BoardPartnership {
  _id?: ObjectId;
  id: string;
  playerId: string;
  email: string;
  emailLower: string;
  displayName: string;

  /** Primary channel. Follower count is self-reported, as the brief allows. */
  platform: string;
  profileUrl: string;
  followers: number | null;   // null = preferred not to say

  /** The board chosen at application. A boardId from the games catalog. */
  boardId: string;
  boardName: string;

  stage: PartnerStage;
  /** Every stage change, oldest first. The partnership's own history. */
  history: { from: PartnerStage; to: PartnerStage; at: string; by: string; note?: string }[];

  /** Versioned, recorded acceptance of the disclosure agreement. */
  agreement: { version: string; acceptedAt: string; ipHash?: string };

  videos: PartnerVideo[];

  /** Fulfilment. Nothing here is a promise of a date. */
  fulfilment?: {
    recordedAt: string;
    recordedBy: string;
    carrier?: string;
    tracking?: string;
    note?: string;
  };

  referralCode: string;
  referralClicks: number;

  adminNotes?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PartnerReferralEvent {
  _id?: ObjectId;
  code: string;
  partnershipId: string;
  visitorHash: string;
  createdAt: string;
}

const COLL = "boardPartnerships";
const REF_COLL = "boardPartnerReferrals";

export async function ensureBoardPartnershipIndexes(): Promise<void> {
  const db = await getDb();
  const c = db.collection<BoardPartnership>(COLL);
  const r = db.collection<PartnerReferralEvent>(REF_COLL);
  await Promise.all([
    c.createIndex({ id: 1 }, { unique: true }),
    // One partnership per person. The programme gives one board per
    // approved partner, so a second application has to be refused by
    // the database, not only by a check that could race.
    c.createIndex({ playerId: 1 }, { unique: true }),
    c.createIndex({ emailLower: 1 }, { unique: true }),
    c.createIndex({ referralCode: 1 }, { unique: true }),
    c.createIndex({ stage: 1, updatedAt: -1 }),
    // A given video may be claimed once across the whole programme.
    c.createIndex(
      { "videos.platform": 1, "videos.canonicalId": 1 },
      { name: "video_claim", sparse: true },
    ),
    r.createIndex({ code: 1, visitorHash: 1 }, { unique: true }),
    r.createIndex({ partnershipId: 1 }),
  ]);
}

function code(): string {
  const alpha = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = randomBytes(7);
  let out = "";
  for (let i = 0; i < 7; i++) out += alpha[b[i] % alpha.length];
  return out;
}

export interface NewPartnership {
  playerId: string;
  email: string;
  displayName: string;
  platform: string;
  profileUrl: string;
  followers: number | null;
  boardId: string;
  boardName: string;
  ipHash?: string;
}

export async function createPartnership(input: NewPartnership): Promise<BoardPartnership> {
  const db = await getDb();
  const now = new Date().toISOString();
  for (let attempt = 0; attempt < 8; attempt++) {
    const row: BoardPartnership = {
      id: `bp_${randomBytes(8).toString("hex")}`,
      playerId: input.playerId,
      email: input.email,
      emailLower: input.email.trim().toLowerCase(),
      displayName: input.displayName,
      platform: input.platform,
      profileUrl: input.profileUrl,
      followers: input.followers,
      boardId: input.boardId,
      boardName: input.boardName,
      stage: "applied",
      history: [],
      agreement: {
        version: PARTNER_AGREEMENT_VERSION,
        acceptedAt: now,
        ...(input.ipHash ? { ipHash: input.ipHash } : {}),
      },
      videos: [],
      referralCode: code(),
      referralClicks: 0,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await db.collection<BoardPartnership>(COLL).insertOne(row);
      return row;
    } catch (e) {
      const msg = String((e as Error).message ?? e);
      // A duplicate referral code is ours to retry. A duplicate player
      // or email means they already applied, and must surface.
      if (msg.includes("referralCode")) continue;
      throw e;
    }
  }
  throw new Error("could not allocate a referral code");
}

export async function getPartnership(id: string): Promise<BoardPartnership | null> {
  const db = await getDb();
  return db.collection<BoardPartnership>(COLL).findOne({ id }, { projection: { _id: 0 } });
}

export async function getPartnershipByPlayer(playerId: string): Promise<BoardPartnership | null> {
  const db = await getDb();
  return db.collection<BoardPartnership>(COLL).findOne({ playerId }, { projection: { _id: 0 } });
}

export async function getPartnershipByCode(c: string): Promise<BoardPartnership | null> {
  const db = await getDb();
  return db.collection<BoardPartnership>(COLL)
    .findOne({ referralCode: c.toUpperCase() }, { projection: { _id: 0 } });
}

export async function listPartnerships(
  stage?: PartnerStage, limit = 200,
): Promise<BoardPartnership[]> {
  const db = await getDb();
  const q = stage ? { stage } : {};
  return db.collection<BoardPartnership>(COLL)
    .find(q, { projection: { _id: 0 } })
    .sort({ updatedAt: -1 }).limit(limit).toArray();
}

export async function countByStage(): Promise<Record<string, number>> {
  const db = await getDb();
  const rows = await db.collection<BoardPartnership>(COLL).aggregate<{ _id: string; n: number }>([
    { $group: { _id: "$stage", n: { $sum: 1 } } },
  ]).toArray();
  return Object.fromEntries(rows.map((r) => [r._id, r.n]));
}

export class StageError extends Error {}

/**
 * Move a partnership from one stage to the next.
 *
 * The expected current stage is part of the query, so two reviewers
 * clicking at once cannot both apply a move: the second matches
 * nothing and is refused. The transition table is checked first, so an
 * illegal move never reaches the database at all.
 */
export async function advance(
  id: string,
  from: PartnerStage,
  to: PartnerStage,
  by: string,
  opts: { note?: string; patch?: Partial<BoardPartnership> } = {},
): Promise<BoardPartnership> {
  if (!canTransition(from, to)) {
    throw new StageError(`A partnership cannot go from ${from} to ${to}.`);
  }
  const db = await getDb();
  const now = new Date().toISOString();
  const res = await db.collection<BoardPartnership>(COLL).findOneAndUpdate(
    { id, stage: from },
    {
      $set: { stage: to, updatedAt: now, ...(opts.patch ?? {}) },
      $push: { history: { from, to, at: now, by, ...(opts.note ? { note: opts.note } : {}) } },
    },
    { returnDocument: "after", projection: { _id: 0 } },
  );
  if (!res) {
    const current = await getPartnership(id);
    throw new StageError(
      current
        ? `This partnership is at “${current.stage}”, not “${from}”. Reload and try again.`
        : "Partnership not found.",
    );
  }
  return res as BoardPartnership;
}

/** Attach a video and move to the matching submitted stage, atomically. */
export async function attachVideo(
  id: string, from: PartnerStage, to: PartnerStage, video: PartnerVideo, by: string,
): Promise<BoardPartnership> {
  if (!canTransition(from, to)) {
    throw new StageError(`A partnership cannot go from ${from} to ${to}.`);
  }
  const db = await getDb();
  const now = new Date().toISOString();
  const res = await db.collection<BoardPartnership>(COLL).findOneAndUpdate(
    { id, stage: from },
    {
      $set: { stage: to, updatedAt: now },
      $push: {
        videos: video,
        history: { from, to, at: now, by, note: `video ${video.n} submitted` },
      },
    },
    { returnDocument: "after", projection: { _id: 0 } },
  );
  if (!res) throw new StageError("That is not the next step in your partnership. Reload the page.");
  return res as BoardPartnership;
}

/** Record a review decision on a video already attached. */
export async function reviewVideo(
  id: string, n: 1 | 2, approved: boolean, by: string, note?: string,
): Promise<void> {
  const db = await getDb();
  await db.collection<BoardPartnership>(COLL).updateOne(
    { id, "videos.n": n },
    {
      $set: {
        "videos.$.approved": approved,
        "videos.$.reviewedAt": new Date().toISOString(),
        "videos.$.reviewedBy": by,
        ...(note ? { "videos.$.reviewNote": note } : {}),
        updatedAt: new Date().toISOString(),
      },
    },
  );
}

export async function markBoosting(
  id: string, n: 1 | 2, by: string, note?: string,
): Promise<void> {
  const db = await getDb();
  await db.collection<BoardPartnership>(COLL).updateOne(
    { id, "videos.n": n },
    {
      $set: {
        "videos.$.boostStartedAt": new Date().toISOString(),
        ...(note ? { "videos.$.boostNote": note } : {}),
        updatedAt: new Date().toISOString(),
      },
    },
  );
  void by;
}

/**
 * Has this exact post already been claimed, by anyone?
 * Stops the same video being submitted twice, or by two partners.
 */
export async function videoAlreadyClaimed(
  platform: string, canonicalId: string, exceptId?: string,
): Promise<boolean> {
  const db = await getDb();
  const q: Record<string, unknown> = {
    "videos.platform": platform,
    "videos.canonicalId": canonicalId,
  };
  if (exceptId) q.id = { $ne: exceptId };
  return (await db.collection<BoardPartnership>(COLL).countDocuments(q, { limit: 1 })) > 0;
}

/* --------------------------- Referrals --------------------------- */

/**
 * Count one click, once per visitor. The unique index does the
 * de-duplication; a repeat visit is a no-op rather than an error.
 */
export async function recordReferralClick(
  c: string, visitorHash: string,
): Promise<boolean> {
  const db = await getDb();
  const partnership = await getPartnershipByCode(c);
  if (!partnership) return false;
  try {
    await db.collection<PartnerReferralEvent>(REF_COLL).insertOne({
      code: partnership.referralCode,
      partnershipId: partnership.id,
      visitorHash,
      createdAt: new Date().toISOString(),
    });
  } catch {
    return false; // already counted this visitor
  }
  await db.collection<BoardPartnership>(COLL).updateOne(
    { id: partnership.id }, { $inc: { referralClicks: 1 } },
  );
  return true;
}

export async function setAdminNotes(id: string, notes: string): Promise<void> {
  const db = await getDb();
  await db.collection<BoardPartnership>(COLL).updateOne(
    { id }, { $set: { adminNotes: notes, updatedAt: new Date().toISOString() } },
  );
}

/* =================================================================== *
 * Phase 8 — the public leaderboard.
 * =================================================================== */

/**
 * The rows the public leaderboard is built from.
 *
 * The projection is the privacy control: name, email, follower count
 * and board choice are never fetched, so they cannot leak through this
 * path even by accident. Only the public profile URL comes back, and
 * only to derive a handle from it.
 */
export async function leaderboardRows(): Promise<{
  handle: string; platform: string; stage: PartnerStage;
  historyStages: PartnerStage[]; videosApproved: number;
}[]> {
  const db = await getDb();
  const rows = await db.collection<BoardPartnership>(COLL)
    .find(
      {},
      { projection: {
          _id: 0, profileUrl: 1, platform: 1, stage: 1, "history.to": 1, "videos.approved": 1,
      } },
    )
    .toArray();

  const out: {
    handle: string; platform: string; stage: PartnerStage;
    historyStages: PartnerStage[]; videosApproved: number;
  }[] = [];

  for (const r of rows) {
    const handle = handleFrom(r.profileUrl ?? "");
    if (!handle) continue;      // no handle, no listing
    out.push({
      handle,
      platform: r.platform,
      stage: r.stage,
      historyStages: (r.history ?? []).map((h) => h.to),
      videosApproved: (r.videos ?? []).filter((v) => v.approved === true).length,
    });
  }
  return out;
}
