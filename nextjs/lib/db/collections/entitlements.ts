import "server-only";
import { ObjectId } from "mongodb";
import { getDb, hasMongo } from "@/lib/db/mongo";

/* =================================================================== *
 * Entitlements — what an account is allowed to use, and until when.
 *
 * Two collections:
 *
 *   entitlements   one row per granted capability, with an optional
 *                  expiry and an optional remaining quantity
 *   digitalOrders  the purchase that granted them, including the Stripe
 *                  intent, so every entitlement can be traced to money
 *
 * A grant is always additive and never destructive: an upgrade adds the
 * new tier and leaves the old row to expire on its own, so a refund of
 * the upgrade cannot leave the account with nothing.
 * =================================================================== */

export type EntitlementSource =
  | "purchase"
  | "membership"
  | "promotion"
  | "prize"
  | "admin-grant"
  | "kickstarter-reward";

export interface Entitlement {
  _id?: ObjectId;
  id: string;
  playerId: string;
  /** Entitlement slug, e.g. "feature.studio-pro" or "club.knight". */
  slug: string;
  source: EntitlementSource;
  /** The store item or reward that granted it. */
  itemSlug?: string;
  /** The digital order that paid for it. */
  orderId?: string;
  grantedAt: string;
  /** Absent = permanent. */
  expiresAt?: string;
  /**
   * Consumables only. Each use decrements this; at zero the entitlement
   * is spent but the row is kept for the audit trail.
   */
  remaining?: number;
  revokedAt?: string;
  revokedReason?: string;
  /** Admin who granted or revoked it by hand. */
  byAdminId?: string;
}

export type DigitalOrderState = "pending" | "paid" | "failed" | "refunded";

export interface DigitalOrderLine {
  itemSlug: string;
  name: string;
  qty: number;
  unitMinor: number;
}

export interface DigitalOrder {
  _id?: ObjectId;
  id: string;
  ref: string;              // human-quotable, e.g. "SOK-D-4F2A19"
  playerId: string;
  username: string;
  email?: string;
  lines: DigitalOrderLine[];
  subtotalMinor: number;
  /** Credit applied for an unused portion of a membership being upgraded. */
  upgradeCreditMinor: number;
  totalMinor: number;
  currency: "USD";
  state: DigitalOrderState;
  stripePaymentIntentId?: string;
  createdAt: string;
  paidAt?: string;
  refundedAt?: string;
  /** Entitlement ids this order produced, for a clean refund path. */
  grantedEntitlementIds?: string[];
}

const ENT = "entitlements";
const ORDERS = "digitalOrders";

export async function ensureEntitlementIndexes(): Promise<void> {
  const db = await getDb();
  await Promise.all([
    db.collection<Entitlement>(ENT).createIndex({ id: 1 }, { unique: true }),
    db.collection<Entitlement>(ENT).createIndex({ playerId: 1, slug: 1 }),
    db.collection<Entitlement>(ENT).createIndex({ playerId: 1, expiresAt: 1 }),
    db.collection<DigitalOrder>(ORDERS).createIndex({ id: 1 }, { unique: true }),
    db.collection<DigitalOrder>(ORDERS).createIndex({ ref: 1 }, { unique: true }),
    db.collection<DigitalOrder>(ORDERS).createIndex({ playerId: 1, createdAt: -1 }),
    db.collection<DigitalOrder>(ORDERS).createIndex({ stripePaymentIntentId: 1 }, { sparse: true }),
    db.collection<DigitalOrder>(ORDERS).createIndex({ state: 1, createdAt: -1 }),
  ]);
}

/* --------------------------- Entitlement IO ------------------------ */

export async function insertEntitlements(rows: Entitlement[]): Promise<void> {
  if (rows.length === 0) return;
  const db = await getDb();
  await db.collection<Entitlement>(ENT).insertMany(rows, { ordered: false });
}

/** Every live entitlement: not revoked, not expired, not spent. */
export async function activeEntitlements(playerId: string): Promise<Entitlement[]> {
  if (!hasMongo()) return [];
  const db = await getDb();
  const now = new Date().toISOString();
  const rows = await db.collection<Entitlement>(ENT).find(
    {
      playerId,
      revokedAt: { $exists: false },
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
    },
    { projection: { _id: 0 } },
  ).toArray();
  return rows.filter((r) => r.remaining === undefined || r.remaining > 0);
}

export async function listAllEntitlements(playerId: string): Promise<Entitlement[]> {
  const db = await getDb();
  return db.collection<Entitlement>(ENT)
    .find({ playerId }, { projection: { _id: 0 } })
    .sort({ grantedAt: -1 }).toArray();
}

export async function revokeEntitlement(
  id: string, opts: { reason: string; byAdminId?: string },
): Promise<void> {
  const db = await getDb();
  await db.collection<Entitlement>(ENT).updateOne(
    { id },
    { $set: { revokedAt: new Date().toISOString(), revokedReason: opts.reason, byAdminId: opts.byAdminId } },
  );
}

export async function revokeEntitlementsForOrder(
  orderId: string, reason: string,
): Promise<number> {
  const db = await getDb();
  const res = await db.collection<Entitlement>(ENT).updateMany(
    { orderId, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date().toISOString(), revokedReason: reason } },
  );
  return res.modifiedCount;
}

/**
 * Spend one unit of a consumable entitlement. Returns the row that was
 * decremented, or null when the player has none left. Uses a single
 * atomic findOneAndUpdate so two concurrent requests cannot both spend
 * the last pass.
 */
export async function consumeEntitlement(
  playerId: string, slug: string,
): Promise<Entitlement | null> {
  const db = await getDb();
  const now = new Date().toISOString();
  const res = await db.collection<Entitlement>(ENT).findOneAndUpdate(
    {
      playerId, slug,
      revokedAt: { $exists: false },
      remaining: { $gt: 0 },
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
    },
    { $inc: { remaining: -1 } },
    { sort: { expiresAt: 1 }, returnDocument: "after", projection: { _id: 0 } },
  );
  return res ?? null;
}

/* ------------------------------ Order IO --------------------------- */

export async function insertDigitalOrder(order: DigitalOrder): Promise<void> {
  const db = await getDb();
  await db.collection<DigitalOrder>(ORDERS).insertOne(order);
}

export async function findDigitalOrder(id: string): Promise<DigitalOrder | null> {
  const db = await getDb();
  return db.collection<DigitalOrder>(ORDERS).findOne({ id }, { projection: { _id: 0 } });
}

export async function findDigitalOrderByRef(ref: string): Promise<DigitalOrder | null> {
  const db = await getDb();
  return db.collection<DigitalOrder>(ORDERS).findOne({ ref }, { projection: { _id: 0 } });
}

export async function findDigitalOrderByIntent(intentId: string): Promise<DigitalOrder | null> {
  const db = await getDb();
  return db.collection<DigitalOrder>(ORDERS)
    .findOne({ stripePaymentIntentId: intentId }, { projection: { _id: 0 } });
}

export async function updateDigitalOrder(
  id: string, patch: Partial<DigitalOrder>,
): Promise<void> {
  const db = await getDb();
  await db.collection<DigitalOrder>(ORDERS).updateOne({ id }, { $set: patch });
}

export async function listDigitalOrders(
  filter?: { playerId?: string; state?: DigitalOrderState }, limit = 100,
): Promise<DigitalOrder[]> {
  const db = await getDb();
  const q: Record<string, unknown> = {};
  if (filter?.playerId) q.playerId = filter.playerId;
  if (filter?.state) q.state = filter.state;
  return db.collection<DigitalOrder>(ORDERS)
    .find(q, { projection: { _id: 0 } })
    .sort({ createdAt: -1 }).limit(limit).toArray();
}
