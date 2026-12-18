import "server-only";
import { randomUUID } from "crypto";
import {
  activeEntitlements, consumeEntitlement, ensureEntitlementIndexes,
  insertDigitalOrder, insertEntitlements, revokeEntitlementsForOrder,
  updateDigitalOrder, type DigitalOrder, type DigitalOrderLine,
  type Entitlement, type EntitlementSource,
} from "@/lib/db/collections/entitlements";
import {
  ENTITLEMENTS, formatPrice, getStoreItem, membershipSlugForTier, type StoreItem,
} from "./catalog";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { pushNotification } from "@/lib/notifications";
import { hasMongo } from "@/lib/db/mongo";

/* =================================================================== *
 * Buying, granting, upgrading and spending entitlements.
 *
 * The purchase flow is deliberately two-phase:
 *
 *   1. createDigitalOrder  prices the basket on the SERVER, computes any
 *                          upgrade credit, and stores a pending order
 *   2. fulfilDigitalOrder  runs from the Stripe webhook once the money
 *                          has actually arrived, and grants entitlements
 *
 * Nothing is unlocked by a client callback. A player who closes the tab
 * mid-payment still gets everything on the webhook; a player who fakes
 * a success response gets nothing.
 * =================================================================== */

export interface BasketLine {
  itemSlug: string;
  qty: number;
}

export interface PricedBasket {
  lines: Array<DigitalOrderLine & { item: StoreItem }>;
  subtotalMinor: number;
  upgradeCreditMinor: number;
  totalMinor: number;
  /** Explanation of the credit, shown in the checkout summary. */
  upgradeNote?: string;
  errors: string[];
}

const MAX_QTY = 10;

/**
 * Price a basket against the catalog, on the server. The client never
 * sends a price, so a tampered payload cannot change what is charged.
 */
export async function priceBasket(
  playerId: string | null, lines: BasketLine[],
): Promise<PricedBasket> {
  const errors: string[] = [];
  const priced: PricedBasket["lines"] = [];

  for (const line of lines) {
    const item = getStoreItem(line.itemSlug);
    if (!item) { errors.push(`Unknown item: ${line.itemSlug}`); continue; }
    if (item.withdrawn) { errors.push(`${item.name} is no longer available.`); continue; }
    const qty = Math.max(1, Math.min(MAX_QTY, Math.floor(line.qty || 1)));
    if (item.kind === "membership" && qty > 1) {
      errors.push(`${item.name} can only be bought once at a time.`);
      continue;
    }
    priced.push({
      itemSlug: item.slug,
      name: item.name,
      qty,
      unitMinor: item.priceMinor,
      item,
    });
  }

  const subtotalMinor = priced.reduce((n, l) => n + l.unitMinor * l.qty, 0);

  // Upgrade credit: if the basket contains a HIGHER membership tier and
  // the player holds a lower one that has not run out, credit the unused
  // portion of what they already paid for. Charging twice for overlapping
  // time is the thing people rightly hate about tier upgrades.
  let upgradeCreditMinor = 0;
  let upgradeNote: string | undefined;

  const newMembership = priced.find((l) => l.item.kind === "membership");
  if (playerId && newMembership && hasMongo()) {
    const current = await currentMembership(playerId);
    if (current && current.tier < (newMembership.item.tier ?? 0) && current.expiresAt) {
      const msLeft = Date.parse(current.expiresAt) - Date.now();
      if (msLeft > 0 && current.durationDays && current.pricePaidMinor) {
        const fraction = Math.min(1, msLeft / (current.durationDays * 86400_000));
        upgradeCreditMinor = Math.min(
          newMembership.unitMinor,
          Math.floor(current.pricePaidMinor * fraction),
        );
        if (upgradeCreditMinor > 0) {
          upgradeNote =
            `${formatPrice(upgradeCreditMinor)} credited for the unused part of your ${current.name}.`;
        }
      }
    }
  }

  return {
    lines: priced,
    subtotalMinor,
    upgradeCreditMinor,
    totalMinor: Math.max(0, subtotalMinor - upgradeCreditMinor),
    upgradeNote,
    errors,
  };
}

export interface CurrentMembership {
  slug: string;
  name: string;
  tier: number;
  itemSlug?: string;
  expiresAt?: string;
  durationDays?: number;
  pricePaidMinor?: number;
}

/** The player's highest live membership tier, if any. */
export async function currentMembership(playerId: string): Promise<CurrentMembership | null> {
  const live = await activeEntitlements(playerId);
  let best: CurrentMembership | null = null;
  for (const row of live) {
    const tier = tierForSlug(row.slug);
    if (tier === null) continue;
    const item = row.itemSlug ? getStoreItem(row.itemSlug) : null;
    const candidate: CurrentMembership = {
      slug: row.slug,
      name: item?.name ?? row.slug,
      tier,
      itemSlug: row.itemSlug,
      expiresAt: row.expiresAt,
      durationDays: item?.durationDays,
      pricePaidMinor: item?.priceMinor,
    };
    if (!best || candidate.tier > best.tier) best = candidate;
  }
  return best;
}

function tierForSlug(slug: string): number | null {
  if (slug === ENTITLEMENTS.clubSovereign) return 3;
  if (slug === ENTITLEMENTS.clubKnight) return 2;
  if (slug === ENTITLEMENTS.clubSquire) return 1;
  return null;
}

/* --------------------------- Order creation ------------------------ */

function ref(): string {
  return `SOK-D-${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

export async function createDigitalOrder(opts: {
  playerId: string;
  username: string;
  email?: string;
  basket: BasketLine[];
}): Promise<{ ok: true; order: DigitalOrder; priced: PricedBasket } | { ok: false; error: string }> {
  const priced = await priceBasket(opts.playerId, opts.basket);
  if (priced.errors.length > 0) return { ok: false, error: priced.errors[0] };
  if (priced.lines.length === 0) return { ok: false, error: "Your basket is empty." };

  await ensureEntitlementIndexes().catch(() => {});

  const order: DigitalOrder = {
    id: randomUUID(),
    ref: ref(),
    playerId: opts.playerId,
    username: opts.username,
    email: opts.email,
    lines: priced.lines.map(({ itemSlug, name, qty, unitMinor }) => ({ itemSlug, name, qty, unitMinor })),
    subtotalMinor: priced.subtotalMinor,
    upgradeCreditMinor: priced.upgradeCreditMinor,
    totalMinor: priced.totalMinor,
    currency: "USD",
    state: "pending",
    createdAt: new Date().toISOString(),
  };
  await insertDigitalOrder(order);
  return { ok: true, order, priced };
}

/* ------------------------------ Fulfilment -------------------------- */

/**
 * Grant everything a paid order bought. Idempotent on the order state,
 * so a replayed webhook does not double-grant.
 */
export async function fulfilDigitalOrder(opts: {
  order: DigitalOrder;
  paymentIntentId?: string;
}): Promise<Entitlement[]> {
  if (opts.order.state === "paid") return [];

  const rows: Entitlement[] = [];
  const now = new Date().toISOString();

  for (const line of opts.order.lines) {
    const item = getStoreItem(line.itemSlug);
    if (!item) continue;
    for (const slug of item.grants) {
      rows.push({
        id: randomUUID(),
        playerId: opts.order.playerId,
        slug,
        source: item.kind === "membership" ? "membership" : "purchase",
        itemSlug: item.slug,
        orderId: opts.order.id,
        grantedAt: now,
        expiresAt: item.durationDays
          ? new Date(Date.now() + item.durationDays * 86400_000).toISOString()
          : undefined,
        remaining: item.quantity ? item.quantity * line.qty : undefined,
      });
    }
  }

  await insertEntitlements(rows);
  await updateDigitalOrder(opts.order.id, {
    state: "paid",
    paidAt: now,
    stripePaymentIntentId: opts.paymentIntentId ?? opts.order.stripePaymentIntentId,
    grantedEntitlementIds: rows.map((r) => r.id),
  });

  await recordAuditEvent({
    actor: { kind: "system" },
    action: "store.order.fulfilled",
    target: { collection: "digitalOrders", id: opts.order.ref },
    summary: `Digital order ${opts.order.ref} paid — ${rows.length} entitlement${rows.length === 1 ? "" : "s"} granted to @${opts.order.username}`,
    details: {
      playerId: opts.order.playerId,
      totalMinor: opts.order.totalMinor,
      upgradeCreditMinor: opts.order.upgradeCreditMinor,
      items: opts.order.lines.map((l) => `${l.qty}x ${l.itemSlug}`),
    },
  }).catch(() => {});

  await pushNotification({
    recipientId: opts.order.playerId,
    kind: "entitlement-granted",
    payload: { orderRef: opts.order.ref, items: opts.order.lines.length },
  });

  return rows;
}

/** Reverse an order: revoke what it granted and mark it refunded. */
export async function refundDigitalOrder(order: DigitalOrder, reason: string): Promise<number> {
  const revoked = await revokeEntitlementsForOrder(order.id, reason);
  await updateDigitalOrder(order.id, {
    state: "refunded",
    refundedAt: new Date().toISOString(),
  });
  await recordAuditEvent({
    actor: { kind: "system" },
    action: "store.order.refunded",
    target: { collection: "digitalOrders", id: order.ref },
    summary: `Digital order ${order.ref} refunded — ${revoked} entitlement${revoked === 1 ? "" : "s"} revoked`,
    details: { reason, playerId: order.playerId },
  }).catch(() => {});
  return revoked;
}

/* ------------------------------- Gating ---------------------------- */

/** The check every gated feature calls. */
export async function hasEntitlement(playerId: string, slug: string): Promise<boolean> {
  const live = await activeEntitlements(playerId);
  return live.some((e) => e.slug === slug);
}

export async function entitlementSlugs(playerId: string): Promise<string[]> {
  const live = await activeEntitlements(playerId);
  return [...new Set(live.map((e) => e.slug))];
}

/** Spend one tournament-entry pass. Returns false when none is held. */
export async function spendTournamentPass(playerId: string): Promise<boolean> {
  const row = await consumeEntitlement(playerId, ENTITLEMENTS.tournamentEntry);
  if (!row) return false;
  await recordAuditEvent({
    actor: { kind: "player", id: playerId },
    action: "store.pass.spent",
    target: { collection: "entitlements", id: row.id },
    summary: "Tournament entry pass spent",
    details: { remaining: row.remaining ?? 0 },
  }).catch(() => {});
  return true;
}

/** Grant an entitlement by hand — admin tooling and prize fulfilment. */
export async function grantEntitlementManually(opts: {
  playerId: string;
  slug: string;
  source: EntitlementSource;
  days?: number;
  quantity?: number;
  byAdminId?: string;
  reason: string;
}): Promise<Entitlement> {
  await ensureEntitlementIndexes().catch(() => {});
  const row: Entitlement = {
    id: randomUUID(),
    playerId: opts.playerId,
    slug: opts.slug,
    source: opts.source,
    grantedAt: new Date().toISOString(),
    expiresAt: opts.days ? new Date(Date.now() + opts.days * 86400_000).toISOString() : undefined,
    remaining: opts.quantity,
    byAdminId: opts.byAdminId,
  };
  await insertEntitlements([row]);
  await recordAuditEvent({
    actor: opts.byAdminId ? { kind: "admin-session", id: opts.byAdminId } : { kind: "system" },
    action: "store.entitlement.granted",
    target: { collection: "entitlements", id: row.id },
    summary: `Granted ${opts.slug} to player ${opts.playerId}`,
    details: { reason: opts.reason, days: opts.days ?? null, quantity: opts.quantity ?? null },
  }).catch(() => {});
  await pushNotification({
    recipientId: opts.playerId,
    kind: "entitlement-granted",
    payload: { slug: opts.slug, reason: opts.reason },
  });
  return row;
}

/** The membership tier label for a profile badge, or null. */
export async function membershipBadge(playerId: string): Promise<string | null> {
  const m = await currentMembership(playerId);
  if (!m) return null;
  const item = m.itemSlug ? getStoreItem(m.itemSlug) : null;
  if (item) return item.name;
  if (m.slug === ENTITLEMENTS.clubSovereign) return "Kings Club · Sovereign";
  if (m.slug === ENTITLEMENTS.clubKnight) return "Kings Club · Knight";
  return "Kings Club";
}

/** Slug of the membership tier a player should see as "your plan". */
export function membershipSlug(tier: number): string | null {
  return membershipSlugForTier(tier);
}
