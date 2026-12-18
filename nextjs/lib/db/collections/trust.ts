import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db/mongo";

/* =================================================================== *
 * Trust & Safety storage layer.
 *
 * Four concerns live here, all keyed on the public `players.id`:
 *
 *   playerVerifications  identity-verification attempts + outcomes
 *   playerSanctions      moderation outcomes that actually bite
 *   playerBlocks         player-to-player blocks (mutual invisibility)
 *   sanctionAppeals      the right-of-reply queue for a sanction
 *   videoSessions        consent + audit record for every A/V call
 *
 * Nothing in here renders UI or talks to a provider; the Persona
 * adapter is lib/verification/persona.ts and the policy that reads
 * these rows is lib/trust/policy.ts.
 * =================================================================== */

/* ------------------------------ Verification ----------------------- */

// The ordered levels and the sanction vocabulary live in lib/trust/model.ts,
// which carries no "server-only" so the policy can be unit-tested. They are
// re-exported here because this is where callers already look for them.
export {
  TRUST_RANK, SANCTION_LABELS,
  type TrustLevel, type SanctionKind, type SanctionView,
} from "@/lib/trust/model";
import type { SanctionKind } from "@/lib/trust/model";

export type VerificationStatus =
  | "created"      // inquiry row exists, player has not started
  | "pending"      // player is in the hosted flow
  | "processing"   // provider is reviewing (manual or automated)
  | "approved"
  | "declined"
  | "expired"
  | "needs-review";// provider flagged for human review

export interface PlayerVerification {
  _id?: ObjectId;
  id: string;                  // our reference (uuid)
  playerId: string;
  provider: "persona" | "manual";
  /** Persona inquiry id (inq_...) — absent in mock mode until started. */
  inquiryId?: string;
  /** Persona template the inquiry was created against. */
  templateId?: string;
  status: VerificationStatus;
  /** Reason text for declined / needs-review, provider-supplied. */
  reason?: string;
  /**
   * Minimal, non-sensitive attributes we are willing to retain. We do
   * NOT store document numbers, images, or full dates of birth — only
   * the derived facts the platform needs. See docs/trust-and-safety.md.
   */
  derived?: {
    ageOver18?: boolean;
    ageOver21?: boolean;
    countryCode?: string;       // ISO-3166-1 alpha-2
    nameMatchesAccount?: boolean;
  };
  /** Set once approved; verification is re-checked after this date. */
  approvedAt?: string;
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
  /** Admin who approved/declined a `manual` verification. */
  decidedByAdminId?: string;
}

/* ------------------------------- Sanctions ------------------------- */

export interface PlayerSanction {
  _id?: ObjectId;
  id: string;
  playerId: string;
  kind: SanctionKind;
  reason: string;
  /** Report that produced this sanction, when there was one. */
  reportId?: string;
  issuedByAdminId: string;
  issuedAt: string;
  /** Absent = indefinite (ban). Otherwise the sanction self-expires. */
  expiresAt?: string;
  liftedAt?: string;
  liftedByAdminId?: string;
  liftReason?: string;
  /** Strike weight; the escalation ladder sums unexpired strikes. */
  strikes: number;
}

export interface SanctionAppeal {
  _id?: ObjectId;
  id: string;
  sanctionId: string;
  playerId: string;
  body: string;
  status: "open" | "upheld" | "overturned";
  decidedByAdminId?: string;
  decisionNote?: string;
  createdAt: string;
  decidedAt?: string;
}

/* -------------------------------- Blocks --------------------------- */

export interface PlayerBlock {
  _id?: ObjectId;
  blockerId: string;
  blockedId: string;
  createdAt: string;
}

/* ----------------------------- Video sessions ---------------------- */

export interface VideoSession {
  _id?: ObjectId;
  id: string;
  /** Matches are the only A/V context at launch. */
  matchId: string;
  participantIds: [string, string];
  /** Per-player explicit consent; a call only connects at 2/2. */
  consent: Record<string, { grantedAt: string; ip?: string }>;
  status: "requested" | "connecting" | "live" | "ended" | "declined" | "failed";
  startedAt?: string;
  endedAt?: string;
  endedBy?: string;
  endReason?: "hangup" | "match-ended" | "timeout" | "reported" | "error" | "declined";
  /** Reports raised DURING the call, for fast moderator triage. */
  reportIds?: string[];
  createdAt: string;
}

/* ------------------------------- Indexes --------------------------- */

export async function ensureTrustIndexes(): Promise<void> {
  const db = await getDb();
  await Promise.all([
    db.collection<PlayerVerification>("playerVerifications").createIndex({ id: 1 }, { unique: true }),
    db.collection<PlayerVerification>("playerVerifications").createIndex({ playerId: 1, createdAt: -1 }),
    db.collection<PlayerVerification>("playerVerifications").createIndex({ inquiryId: 1 }, { sparse: true }),
    db.collection<PlayerVerification>("playerVerifications").createIndex({ status: 1, createdAt: -1 }),
    db.collection<PlayerSanction>("playerSanctions").createIndex({ playerId: 1, kind: 1 }),
    db.collection<PlayerSanction>("playerSanctions").createIndex({ id: 1 }, { unique: true }),
    db.collection<SanctionAppeal>("sanctionAppeals").createIndex({ status: 1, createdAt: -1 }),
    db.collection<SanctionAppeal>("sanctionAppeals").createIndex({ id: 1 }, { unique: true }),
    db.collection<PlayerBlock>("playerBlocks").createIndex({ blockerId: 1, blockedId: 1 }, { unique: true }),
    db.collection<VideoSession>("videoSessions").createIndex({ id: 1 }, { unique: true }),
    db.collection<VideoSession>("videoSessions").createIndex({ matchId: 1, createdAt: -1 }),
  ]);
}

/* --------------------------- Verification IO ----------------------- */

export async function insertVerification(v: PlayerVerification): Promise<void> {
  const db = await getDb();
  await db.collection<PlayerVerification>("playerVerifications").insertOne(v);
}

export async function updateVerification(
  id: string,
  patch: Partial<PlayerVerification>,
): Promise<void> {
  const db = await getDb();
  await db.collection<PlayerVerification>("playerVerifications").updateOne(
    { id },
    { $set: { ...patch, updatedAt: new Date().toISOString() } },
  );
}

export async function findVerification(id: string): Promise<PlayerVerification | null> {
  const db = await getDb();
  return db.collection<PlayerVerification>("playerVerifications")
    .findOne({ id }, { projection: { _id: 0 } });
}

export async function findVerificationByInquiry(inquiryId: string): Promise<PlayerVerification | null> {
  const db = await getDb();
  return db.collection<PlayerVerification>("playerVerifications")
    .findOne({ inquiryId }, { projection: { _id: 0 } });
}

/** Most recent verification row for a player, whatever its status. */
export async function latestVerification(playerId: string): Promise<PlayerVerification | null> {
  const db = await getDb();
  const rows = await db.collection<PlayerVerification>("playerVerifications")
    .find({ playerId }, { projection: { _id: 0 } })
    .sort({ createdAt: -1 }).limit(1).toArray();
  return rows[0] ?? null;
}

/** The live approved verification, if one exists and has not expired. */
export async function activeVerification(playerId: string): Promise<PlayerVerification | null> {
  const db = await getDb();
  const now = new Date().toISOString();
  return db.collection<PlayerVerification>("playerVerifications").findOne(
    {
      playerId,
      status: "approved",
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
    },
    { projection: { _id: 0 }, sort: { approvedAt: -1 } },
  );
}

export async function listVerifications(
  status?: VerificationStatus,
  limit = 100,
): Promise<PlayerVerification[]> {
  const db = await getDb();
  const q: Record<string, unknown> = {};
  if (status) q.status = status;
  return db.collection<PlayerVerification>("playerVerifications")
    .find(q, { projection: { _id: 0 } })
    .sort({ createdAt: -1 }).limit(limit).toArray();
}

/* ----------------------------- Sanction IO ------------------------- */

export async function insertSanction(s: PlayerSanction): Promise<void> {
  const db = await getDb();
  await db.collection<PlayerSanction>("playerSanctions").insertOne(s);
}

/** Every sanction on a player that is neither lifted nor expired. */
export async function activeSanctions(playerId: string): Promise<PlayerSanction[]> {
  const db = await getDb();
  const now = new Date().toISOString();
  return db.collection<PlayerSanction>("playerSanctions").find(
    {
      playerId,
      liftedAt: { $exists: false },
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
    },
    { projection: { _id: 0 } },
  ).sort({ issuedAt: -1 }).toArray();
}

export async function listSanctionsForPlayer(playerId: string): Promise<PlayerSanction[]> {
  const db = await getDb();
  return db.collection<PlayerSanction>("playerSanctions")
    .find({ playerId }, { projection: { _id: 0 } })
    .sort({ issuedAt: -1 }).toArray();
}

export async function findSanction(id: string): Promise<PlayerSanction | null> {
  const db = await getDb();
  return db.collection<PlayerSanction>("playerSanctions").findOne({ id }, { projection: { _id: 0 } });
}

export async function liftSanction(
  id: string,
  opts: { adminId: string; reason: string },
): Promise<void> {
  const db = await getDb();
  await db.collection<PlayerSanction>("playerSanctions").updateOne(
    { id },
    { $set: { liftedAt: new Date().toISOString(), liftedByAdminId: opts.adminId, liftReason: opts.reason } },
  );
}

/** Sum of strike weights from sanctions issued in the trailing window. */
export async function strikeCount(playerId: string, windowDays = 365): Promise<number> {
  const db = await getDb();
  const since = new Date(Date.now() - windowDays * 86400_000).toISOString();
  const rows = await db.collection<PlayerSanction>("playerSanctions")
    .find({ playerId, issuedAt: { $gte: since }, liftedAt: { $exists: false } })
    .project<{ strikes: number }>({ strikes: 1 })
    .toArray();
  return rows.reduce((n, r) => n + (r.strikes ?? 0), 0);
}

/* ------------------------------ Appeal IO -------------------------- */

export async function insertAppeal(a: SanctionAppeal): Promise<void> {
  const db = await getDb();
  await db.collection<SanctionAppeal>("sanctionAppeals").insertOne(a);
}

export async function listAppeals(status?: SanctionAppeal["status"]): Promise<SanctionAppeal[]> {
  const db = await getDb();
  const q: Record<string, unknown> = {};
  if (status) q.status = status;
  return db.collection<SanctionAppeal>("sanctionAppeals")
    .find(q, { projection: { _id: 0 } })
    .sort({ createdAt: -1 }).limit(200).toArray();
}

export async function appealForSanction(sanctionId: string): Promise<SanctionAppeal | null> {
  const db = await getDb();
  return db.collection<SanctionAppeal>("sanctionAppeals")
    .findOne({ sanctionId }, { projection: { _id: 0 } });
}

export async function decideAppeal(
  id: string,
  opts: { status: "upheld" | "overturned"; adminId: string; note?: string },
): Promise<SanctionAppeal | null> {
  const db = await getDb();
  const col = db.collection<SanctionAppeal>("sanctionAppeals");
  await col.updateOne({ id }, {
    $set: {
      status: opts.status,
      decidedByAdminId: opts.adminId,
      decisionNote: opts.note,
      decidedAt: new Date().toISOString(),
    },
  });
  return col.findOne({ id }, { projection: { _id: 0 } });
}

/* ------------------------------- Block IO -------------------------- */

export async function addBlock(blockerId: string, blockedId: string): Promise<void> {
  const db = await getDb();
  await db.collection<PlayerBlock>("playerBlocks").updateOne(
    { blockerId, blockedId },
    { $setOnInsert: { blockerId, blockedId, createdAt: new Date().toISOString() } },
    { upsert: true },
  );
}

export async function removeBlock(blockerId: string, blockedId: string): Promise<void> {
  const db = await getDb();
  await db.collection<PlayerBlock>("playerBlocks").deleteOne({ blockerId, blockedId });
}

export async function listBlockedIds(blockerId: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.collection<PlayerBlock>("playerBlocks")
    .find({ blockerId }).project<{ blockedId: string }>({ blockedId: 1 }).toArray();
  return rows.map((r) => r.blockedId);
}

/** True if EITHER side has blocked the other — blocks are symmetric in effect. */
export async function isBlockedEitherWay(a: string, b: string): Promise<boolean> {
  const db = await getDb();
  const n = await db.collection<PlayerBlock>("playerBlocks").countDocuments({
    $or: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }],
  });
  return n > 0;
}

/* --------------------------- Video session IO ---------------------- */

export async function insertVideoSession(s: VideoSession): Promise<void> {
  const db = await getDb();
  await db.collection<VideoSession>("videoSessions").insertOne(s);
}

export async function getVideoSession(id: string): Promise<VideoSession | null> {
  const db = await getDb();
  return db.collection<VideoSession>("videoSessions").findOne({ id }, { projection: { _id: 0 } });
}

export async function updateVideoSession(id: string, patch: Partial<VideoSession>): Promise<void> {
  const db = await getDb();
  await db.collection<VideoSession>("videoSessions").updateOne({ id }, { $set: patch });
}

/** The open (requested/connecting/live) session for a match, if any. */
export async function openVideoSessionForMatch(matchId: string): Promise<VideoSession | null> {
  const db = await getDb();
  return db.collection<VideoSession>("videoSessions").findOne(
    { matchId, status: { $in: ["requested", "connecting", "live"] } },
    { projection: { _id: 0 }, sort: { createdAt: -1 } },
  );
}

/**
 * Every open call a player is in. Used when a restriction lands on an
 * account mid-call — child-safety.md §6's urgent lane only means
 * something if the decision reaches a call that is still running.
 */
export async function openVideoSessionsForPlayer(playerId: string): Promise<VideoSession[]> {
  const db = await getDb();
  return db.collection<VideoSession>("videoSessions").find(
    { participantIds: playerId, status: { $in: ["requested", "connecting", "live"] } },
    { projection: { _id: 0 } },
  ).toArray();
}

/**
 * Drop call metadata past the retention window — ADR-0007 and
 * child-safety.md §5. Sessions referenced by a moderation report are
 * kept: evidence outlives the window. Returns how many were removed.
 */
export async function purgeExpiredVideoSessions(olderThanIso: string): Promise<number> {
  const db = await getDb();
  const res = await db.collection<VideoSession>("videoSessions").deleteMany({
    createdAt: { $lt: olderThanIso },
    $or: [{ reportIds: { $exists: false } }, { reportIds: { $size: 0 } }],
  });
  return res.deletedCount ?? 0;
}

export async function listVideoSessions(limit = 100): Promise<VideoSession[]> {
  const db = await getDb();
  return db.collection<VideoSession>("videoSessions")
    .find({}, { projection: { _id: 0 } })
    .sort({ createdAt: -1 }).limit(limit).toArray();
}
