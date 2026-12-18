import "server-only";
import { randomUUID } from "crypto";
import { getDb } from "@/lib/db/mongo";
import { findPlayerById } from "@/lib/db/collections/players";
import { listPayouts, updatePayout } from "@/lib/db/collections/tournaments";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { sendEmail } from "@/lib/email/send";
import { needsShipping, PARENT_HOLD_REASON } from "./awards";

/* =================================================================== *
 * The parent-confirmed delivery address for a posted prize.
 *
 * content/rules/DECISIONS-PENDING.md item 11, adopted 2026-11-30,
 * option (a): a posted prize won by a 13–17-year-old is released once
 * the consenting parent confirms an address through a one-time link.
 *
 * The constraint that shapes the whole design: child-safety.md §5 says
 * we do not collect a minor's home address, and we are not going to
 * start. So the address:
 *
 *   · is requested from the PARENT, at the email on the consent record
 *     (ADR-0006) — never from the child, and never entered by them
 *   · is stored against the SHIPMENT, not against the child's account
 *   · is deleted once the parcel has been sent
 *
 * That is why this is its own collection with its own expiry rather
 * than three more fields on PlayerProfile.
 * =================================================================== */

const COL = "prizeShipments";
const TOKEN_TTL_DAYS = 30;

export interface PrizeAddress {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  state?: string;
  postal: string;
  /** ISO-3166-1 alpha-2. */
  country: string;
}

export interface PrizeShipment {
  id: string;
  payoutId: string;
  tournamentId: string;
  playerId: string;
  /** Who was asked. Taken from the consent record, never typed by us. */
  parentEmail: string;
  token: string;
  tokenExpiresAt: string;
  status: "awaiting-parent" | "confirmed" | "sent" | "expired" | "declined";
  /** Present only between confirmation and dispatch. */
  address?: PrizeAddress;
  requestedAt: string;
  confirmedAt?: string;
  sentAt?: string;
  /** Set when the address is cleared after dispatch. */
  addressClearedAt?: string;
}

export async function ensurePrizeShipmentIndexes(): Promise<void> {
  const db = await getDb();
  await Promise.all([
    db.collection<PrizeShipment>(COL).createIndex({ token: 1 }, { unique: true }),
    db.collection<PrizeShipment>(COL).createIndex({ payoutId: 1 }),
    db.collection<PrizeShipment>(COL).createIndex({ status: 1, requestedAt: -1 }),
  ]);
}

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sphereofkings.com").replace(/\/$/, "");
}

/** The parent's email from the granted consent record, if there is one. */
async function parentEmailFor(playerId: string): Promise<string | null> {
  const db = await getDb();
  const consent = await db.collection<{ playerId: string; parentEmail: string; status: string }>(
    "playerConsents",
  ).findOne({ playerId, status: "granted" }, { sort: { grantedAt: -1 } });
  return consent?.parentEmail ?? null;
}

export type RequestResult =
  | { ok: true; shipment: PrizeShipment; emailed: boolean }
  | { ok: false; reason: string };

/**
 * Ask the consenting parent to confirm a delivery address for one held
 * prize. Called from the admin console on a withheld payout.
 */
export async function requestPrizeAddress(payoutId: string, adminId: string): Promise<RequestResult> {
  await ensurePrizeShipmentIndexes().catch(() => {});
  const db = await getDb();

  const existing = await db.collection<PrizeShipment>(COL).findOne(
    { payoutId, status: { $in: ["awaiting-parent", "confirmed"] } },
  );
  if (existing) {
    return { ok: false, reason: "A request for this prize is already open." };
  }

  // Find the payout across every tournament ledger.
  const all = await listPayouts();
  const payout = all.find((p) => p.id === payoutId);
  if (!payout) return { ok: false, reason: "That prize is not on any ledger." };
  if (!(payout.awards ?? []).some((a) => needsShipping(a.kind))) {
    return { ok: false, reason: "That prize is not posted, so it needs no address." };
  }

  const player = await findPlayerById(payout.playerId);
  if (!player) return { ok: false, reason: "That account no longer exists." };
  if (!player.isMinor) {
    return { ok: false, reason: "That winner is an adult — ask them directly." };
  }

  const parentEmail = await parentEmailFor(player.id);
  if (!parentEmail) {
    return {
      ok: false,
      reason:
        "No granted parental-consent record carries an email for this account, so there is " +
        "nobody to ask. Resolve it by hand and record what you did.",
    };
  }

  const now = new Date();
  const shipment: PrizeShipment = {
    id: randomUUID(),
    payoutId,
    tournamentId: payout.tournamentId,
    playerId: player.id,
    parentEmail,
    token: `${randomUUID()}${randomUUID()}`.replace(/-/g, ""),
    tokenExpiresAt: new Date(now.getTime() + TOKEN_TTL_DAYS * 86_400_000).toISOString(),
    status: "awaiting-parent",
    requestedAt: now.toISOString(),
  };
  await db.collection<PrizeShipment>(COL).insertOne(shipment);

  const prizes = (payout.awards ?? []).map((a) => a.label).join("; ");
  const res = await sendEmail({
    to: parentEmail,
    subject: `${player.displayName} has won a prize — where should we send it?`,
    html: `<p>Hello,</p>
      <p>You previously gave consent for <strong>${escapeHtml(player.displayName)}</strong> to use a
        Sphere of Kings account. They have won a prize in a tournament:</p>
      <p><strong>${escapeHtml(prizes)}</strong></p>
      <p>Because they are under 18 we do not hold a delivery address for them, and we will not ask
        them for one. If you are happy for us to post this, please enter an address here:</p>
      <p><a href="${siteUrl()}/prize/${shipment.token}">${siteUrl()}/prize/${shipment.token}</a></p>
      <p>The link works for ${TOKEN_TTL_DAYS} days. The address is used for this parcel only and is
        deleted once it has been sent — it is not added to your child's account. If you would
        rather we did not send it, simply ignore this email, or use the "no thank you" button on
        that page.</p>
      <p>— Sphere of Kings</p>`,
  });

  await recordAuditEvent({
    actor: { kind: "admin-session", id: adminId },
    action: "prize.address.requested",
    target: { collection: COL, id: shipment.id },
    summary: `Asked the consenting parent for a delivery address for ${player.username}'s prize`,
    details: { payoutId, tournamentId: payout.tournamentId, emailed: res.ok },
  }).catch(() => {});

  return { ok: true, shipment, emailed: res.ok };
}

export async function shipmentByToken(token: string): Promise<PrizeShipment | null> {
  const db = await getDb();
  return db.collection<PrizeShipment>(COL).findOne({ token }, { projection: { _id: 0 } });
}

export function tokenUsable(s: PrizeShipment): boolean {
  return s.status === "awaiting-parent" && Date.parse(s.tokenExpiresAt) > Date.now();
}

export type ConfirmResult = { ok: true } | { ok: false; reason: string };

/** The parent submits the address. Releases the held prize for dispatch. */
export async function confirmPrizeAddress(
  token: string, address: PrizeAddress,
): Promise<ConfirmResult> {
  const db = await getDb();
  const shipment = await shipmentByToken(token);
  if (!shipment) return { ok: false, reason: "That link is not valid." };
  if (!tokenUsable(shipment)) {
    return { ok: false, reason: "That link has expired or has already been used." };
  }
  for (const field of ["name", "line1", "city", "postal", "country"] as const) {
    if (!address[field] || String(address[field]).trim().length < 2) {
      return { ok: false, reason: "Please fill in the name, street, town, postcode and country." };
    }
  }

  const now = new Date().toISOString();
  await db.collection<PrizeShipment>(COL).updateOne(
    { token },
    { $set: { status: "confirmed", confirmedAt: now, address } },
  );

  // The prize is no longer held: a human still records it as sent, as
  // with every other award, but the blocker is gone.
  await updatePayout(shipment.payoutId, {
    status: "owed",
    withheldReason: undefined,
  });

  await recordAuditEvent({
    actor: { kind: "system" },
    action: "prize.address.confirmed",
    target: { collection: COL, id: shipment.id },
    // Deliberately records that an address arrived, never the address.
    summary: `A parent confirmed a delivery address; prize ${shipment.payoutId} released for dispatch`,
    details: { payoutId: shipment.payoutId, country: address.country },
  }).catch(() => {});

  return { ok: true };
}

export async function declinePrizeAddress(token: string): Promise<ConfirmResult> {
  const db = await getDb();
  const shipment = await shipmentByToken(token);
  if (!shipment) return { ok: false, reason: "That link is not valid." };
  await db.collection<PrizeShipment>(COL).updateOne(
    { token }, { $set: { status: "declined" } },
  );
  await updatePayout(shipment.payoutId, {
    status: "withheld",
    withheldReason: "A parent or guardian asked us not to post this prize.",
  });
  return { ok: true };
}

/**
 * Record a parcel as sent and **delete the address**. §5 again: the
 * address was collected for one shipment and has no reason to outlive
 * it.
 */
export async function markPrizeSent(shipmentId: string, adminId: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.collection<PrizeShipment>(COL).updateOne(
    { id: shipmentId },
    {
      $set: { status: "sent", sentAt: now, addressClearedAt: now },
      $unset: { address: "" },
    },
  );
  await recordAuditEvent({
    actor: { kind: "admin-session", id: adminId },
    action: "prize.sent",
    target: { collection: COL, id: shipmentId },
    summary: "Prize posted; the delivery address has been deleted",
  }).catch(() => {});
}

export async function listPrizeShipments(limit = 100): Promise<PrizeShipment[]> {
  const db = await getDb();
  return db.collection<PrizeShipment>(COL)
    .find({}, { projection: { _id: 0 } })
    .sort({ requestedAt: -1 }).limit(limit).toArray();
}

/** The hold reason a payout carries until a parent answers. */
export const HOLD_REASON = PARENT_HOLD_REASON;

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
