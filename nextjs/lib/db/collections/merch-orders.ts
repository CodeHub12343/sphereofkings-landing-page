import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db/mongo";
import type { PodAddress, PodOrderStatus } from "@/lib/pod/provider";

/* Merch orders live in their own collection rather than the main
 * `orders` one: they are fulfilled by a third party, carry provider ids
 * and tracking, and have a status machine the warehouse flow does not.
 * Mixing them would make both pipelines harder to reason about. */

export type MerchPaymentState = "pending" | "paid" | "failed" | "refunded";

export interface MerchOrderLine {
  sku: string;
  productSlug: string;
  name: string;
  variantLabel: string;
  qty: number;
  unitMinor: number;
  providerVariantId: string;
  printFileUrl?: string;
}

export interface MerchOrder {
  _id?: ObjectId;
  id: string;
  ref: string;                // "SOK-M-3C91A2"
  /** Present when the buyer was signed in. Guests may buy merch. */
  playerId?: string;
  username?: string;
  email: string;
  lines: MerchOrderLine[];
  shipTo: PodAddress;
  subtotalMinor: number;
  shippingMinor: number;
  taxMinor: number;
  totalMinor: number;
  currency: "USD";
  shippingOptionId?: string;
  shippingOptionName?: string;

  payment: MerchPaymentState;
  stripePaymentIntentId?: string;
  paidAt?: string;
  refundedAt?: string;

  /** Print-provider state. */
  podStatus: PodOrderStatus | "not-submitted";
  podProvider?: string;
  podOrderId?: string;
  podSubmittedAt?: string;
  podError?: string;
  podAttempts?: number;
  trackingNumber?: string;
  trackingUrl?: string;
  carrier?: string;
  shippedAt?: string;
  deliveredAt?: string;
  /** Set once the shipment email has gone out, so it goes out once. */
  trackingEmailSentAt?: string;

  createdAt: string;
  notes?: string;
}

const COL = "merchOrders";

export async function ensureMerchIndexes(): Promise<void> {
  const db = await getDb();
  await Promise.all([
    db.collection<MerchOrder>(COL).createIndex({ id: 1 }, { unique: true }),
    db.collection<MerchOrder>(COL).createIndex({ ref: 1 }, { unique: true }),
    db.collection<MerchOrder>(COL).createIndex({ stripePaymentIntentId: 1 }, { sparse: true }),
    db.collection<MerchOrder>(COL).createIndex({ podOrderId: 1 }, { sparse: true }),
    db.collection<MerchOrder>(COL).createIndex({ payment: 1, podStatus: 1 }),
    db.collection<MerchOrder>(COL).createIndex({ playerId: 1, createdAt: -1 }, { sparse: true }),
    db.collection<MerchOrder>(COL).createIndex({ createdAt: -1 }),
  ]);
}

export async function insertMerchOrder(order: MerchOrder): Promise<void> {
  const db = await getDb();
  await db.collection<MerchOrder>(COL).insertOne(order);
}

export async function findMerchOrder(id: string): Promise<MerchOrder | null> {
  const db = await getDb();
  return db.collection<MerchOrder>(COL).findOne({ id }, { projection: { _id: 0 } });
}

export async function findMerchOrderByRef(ref: string): Promise<MerchOrder | null> {
  const db = await getDb();
  return db.collection<MerchOrder>(COL).findOne({ ref }, { projection: { _id: 0 } });
}

export async function findMerchOrderByIntent(intentId: string): Promise<MerchOrder | null> {
  const db = await getDb();
  return db.collection<MerchOrder>(COL)
    .findOne({ stripePaymentIntentId: intentId }, { projection: { _id: 0 } });
}

export async function findMerchOrderByPodId(podOrderId: string): Promise<MerchOrder | null> {
  const db = await getDb();
  return db.collection<MerchOrder>(COL).findOne({ podOrderId }, { projection: { _id: 0 } });
}

export async function findMerchOrderByExternalRef(ref: string): Promise<MerchOrder | null> {
  return findMerchOrderByRef(ref);
}

export async function updateMerchOrder(id: string, patch: Partial<MerchOrder>): Promise<void> {
  const db = await getDb();
  await db.collection<MerchOrder>(COL).updateOne({ id }, { $set: patch });
}

export async function listMerchOrders(
  filter?: { payment?: MerchPaymentState; podStatus?: MerchOrder["podStatus"]; playerId?: string },
  limit = 200,
): Promise<MerchOrder[]> {
  const db = await getDb();
  const q: Record<string, unknown> = {};
  if (filter?.payment) q.payment = filter.payment;
  if (filter?.podStatus) q.podStatus = filter.podStatus;
  if (filter?.playerId) q.playerId = filter.playerId;
  return db.collection<MerchOrder>(COL)
    .find(q, { projection: { _id: 0 } })
    .sort({ createdAt: -1 }).limit(limit).toArray();
}

/** Paid orders the printer has not accepted yet — the retry queue. */
export async function listPendingFulfilment(limit = 100): Promise<MerchOrder[]> {
  const db = await getDb();
  return db.collection<MerchOrder>(COL)
    .find(
      { payment: "paid", podStatus: { $in: ["not-submitted", "failed"] } },
      { projection: { _id: 0 } },
    )
    .sort({ createdAt: 1 }).limit(limit).toArray();
}

/** In-flight orders worth re-polling for tracking information. */
export async function listInFlight(limit = 200): Promise<MerchOrder[]> {
  const db = await getDb();
  return db.collection<MerchOrder>(COL)
    .find(
      { payment: "paid", podStatus: { $in: ["draft", "submitted", "in-production"] } },
      { projection: { _id: 0 } },
    )
    .sort({ createdAt: 1 }).limit(limit).toArray();
}
