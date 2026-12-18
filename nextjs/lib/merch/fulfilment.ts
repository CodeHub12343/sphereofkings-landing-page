import "server-only";
import { randomUUID } from "crypto";
import {
  ensureMerchIndexes, findMerchOrderByPodId, findMerchOrderByRef,
  insertMerchOrder, listInFlight, listPendingFulfilment, updateMerchOrder,
  type MerchOrder, type MerchOrderLine,
} from "@/lib/db/collections/merch-orders";
import {
  findBySku, formatMerchPrice, variantIsSellable,
  type MerchVariant,
} from "./catalog";
import { getPodProvider, podMode, type PodAddress, type PodOrderStatus } from "@/lib/pod/provider";
import { TAX_MINOR } from "./readiness";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { sendEmail } from "@/lib/email/send";
import { pushNotification } from "@/lib/notifications";

/* =================================================================== *
 * Merch order lifecycle: price → charge → submit to the printer →
 * track → tell the customer.
 *
 * The important rule is the same one the digital store follows: the
 * printer is only told to make something AFTER the money has arrived,
 * and submission failures are retried rather than swallowed. A paid
 * order that never reached the printer is the worst outcome here, so it
 * sits in a visible retry queue with its error text attached.
 * =================================================================== */

export const FREE_SHIPPING_THRESHOLD_MINOR = 7500;
const MAX_QTY_PER_LINE = 10;
const MAX_SUBMIT_ATTEMPTS = 5;

export interface BasketLine {
  sku: string;
  qty: number;
}

export interface PricedMerchBasket {
  lines: MerchOrderLine[];
  subtotalMinor: number;
  errors: string[];
  unsellable: string[];
}

/** Price a merch basket against the catalog on the server. */
export function priceMerchBasket(lines: BasketLine[]): PricedMerchBasket {
  const errors: string[] = [];
  const unsellable: string[] = [];
  const out: MerchOrderLine[] = [];

  for (const line of lines) {
    const found = findBySku(line.sku);
    if (!found) { errors.push(`Unknown item: ${line.sku}`); continue; }
    const qty = Math.max(1, Math.min(MAX_QTY_PER_LINE, Math.floor(line.qty || 1)));
    if (!variantIsSellable(found.variant)) {
      unsellable.push(`${found.product.name} · ${found.variant.label}`);
      continue;
    }
    out.push({
      sku: found.variant.sku,
      productSlug: found.product.slug,
      name: found.product.name,
      variantLabel: found.variant.label,
      qty,
      unitMinor: found.variant.priceMinor,
      providerVariantId: found.variant.providerVariantId,
      printFileUrl: found.variant.printFileUrl ?? found.product.printFileUrl,
    });
  }

  return {
    lines: out,
    subtotalMinor: out.reduce((n, l) => n + l.unitMinor * l.qty, 0),
    errors,
    unsellable,
  };
}

export function shippingFor(subtotalMinor: number, optionRateMinor: number): number {
  return subtotalMinor >= FREE_SHIPPING_THRESHOLD_MINOR ? 0 : optionRateMinor;
}

function ref(): string {
  return `SOK-M-${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

export async function createMerchOrder(opts: {
  playerId?: string;
  username?: string;
  email: string;
  basket: BasketLine[];
  shipTo: PodAddress;
  shippingOptionId?: string;
  shippingOptionName?: string;
  shippingRateMinor: number;
}): Promise<{ ok: true; order: MerchOrder } | { ok: false; error: string }> {
  const priced = priceMerchBasket(opts.basket);
  if (priced.errors.length > 0) return { ok: false, error: priced.errors[0] };
  if (priced.unsellable.length > 0) {
    return {
      ok: false,
      error: `Not available to print yet: ${priced.unsellable.join(", ")}. Nothing has been charged.`,
    };
  }
  if (priced.lines.length === 0) return { ok: false, error: "Your basket is empty." };

  await ensureMerchIndexes().catch(() => {});

  const shippingMinor = shippingFor(priced.subtotalMinor, opts.shippingRateMinor);
  const order: MerchOrder = {
    id: randomUUID(),
    ref: ref(),
    playerId: opts.playerId,
    username: opts.username,
    email: opts.email,
    lines: priced.lines,
    shipTo: opts.shipTo,
    subtotalMinor: priced.subtotalMinor,
    shippingMinor,
    // Nothing is added at checkout, and that is now a consequence of
    // the RECORDED tax position rather than an assumption in a comment.
    // POD_TAX_POSITION must say who collects before a real order can
    // print; "we-remit" raises a loud warning in the admin console
    // because no tax engine is connected. See lib/merch/readiness.ts
    // and docs/print-on-demand.md.
    taxMinor: TAX_MINOR,
    totalMinor: priced.subtotalMinor + shippingMinor,
    currency: "USD",
    shippingOptionId: opts.shippingOptionId,
    shippingOptionName: opts.shippingOptionName,
    payment: "pending",
    podStatus: "not-submitted",
    createdAt: new Date().toISOString(),
  };
  await insertMerchOrder(order);
  return { ok: true, order };
}

/* ----------------------------- Fulfilment --------------------------- */

/**
 * Send a paid order to the print provider. Safe to call repeatedly: an
 * order already accepted by the printer returns immediately.
 */
export async function submitToPod(order: MerchOrder): Promise<{
  ok: boolean; status: PodOrderStatus | "not-submitted"; error?: string;
}> {
  if (order.payment !== "paid") {
    return { ok: false, status: order.podStatus, error: "order is not paid" };
  }
  if (order.podOrderId && order.podStatus !== "failed") {
    return { ok: true, status: order.podStatus as PodOrderStatus };
  }
  const attempts = (order.podAttempts ?? 0) + 1;
  if (attempts > MAX_SUBMIT_ATTEMPTS) {
    await updateMerchOrder(order.id, {
      podError: `Gave up after ${MAX_SUBMIT_ATTEMPTS} attempts — needs a human`,
    });
    return { ok: false, status: "failed", error: "retry limit reached" };
  }

  const provider = getPodProvider();
  const origin = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sphereofkings.com").replace(/\/$/, "");

  try {
    const result = await provider.createOrder({
      externalId: order.ref,
      recipient: order.shipTo,
      lines: order.lines.map((l) => ({
        sku: l.sku,
        providerVariantId: l.providerVariantId,
        qty: l.qty,
        name: `${l.name} · ${l.variantLabel}`,
        printFileUrl: l.printFileUrl
          ? l.printFileUrl.startsWith("http") ? l.printFileUrl : `${origin}${l.printFileUrl}`
          : undefined,
      })),
    });

    await updateMerchOrder(order.id, {
      podStatus: result.status,
      podProvider: provider.name,
      podOrderId: result.providerOrderId,
      podSubmittedAt: new Date().toISOString(),
      podAttempts: attempts,
      podError: undefined,
    });

    await recordAuditEvent({
      actor: { kind: "system" },
      action: "merch.pod.submitted",
      target: { collection: "merchOrders", id: order.ref },
      summary: `Merch order ${order.ref} sent to ${provider.name} (${result.status})`,
      details: {
        providerOrderId: result.providerOrderId,
        live: provider.live,
        // "live" means this one is actually being printed. Recorded so
        // the first real parcel is findable in the audit log.
        mode: podMode(),
        costMinor: result.costMinor ?? null,
        items: order.lines.map((l) => `${l.qty}x ${l.sku}`),
      },
    }).catch(() => {});

    return { ok: true, status: result.status };
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    await updateMerchOrder(order.id, {
      podStatus: "failed",
      podAttempts: attempts,
      podError: message.slice(0, 500),
    });
    await recordAuditEvent({
      actor: { kind: "system" },
      action: "merch.pod.failed",
      target: { collection: "merchOrders", id: order.ref },
      summary: `Merch order ${order.ref} could not be sent to the printer (attempt ${attempts})`,
      details: { error: message },
    }).catch(() => {});

    // A paid order the printer refused needs a person, today, not a
    // silent row in a database.
    const ops = process.env.FULFILMENT_NOTIFY_EMAIL ?? process.env.MODERATION_NOTIFY_EMAIL;
    if (ops && attempts >= 2) {
      await sendEmail({
        to: ops,
        subject: `⚠️ Merch order ${order.ref} failed to reach the printer`,
        html: `<p>Order <strong>${order.ref}</strong> is PAID but the print provider rejected it ${attempts} time(s).</p>
          <p><strong>Error:</strong> ${escapeHtml(message)}</p>
          <p>Retry or refund from the admin console: ${origin}/admin/merch</p>`,
      }).catch(() => {});
    }

    return { ok: false, status: "failed", error: message };
  }
}

/** Retry every paid-but-unsubmitted order. Used by admin and by cron. */
export async function retryPendingFulfilment(): Promise<{ attempted: number; succeeded: number }> {
  const pending = await listPendingFulfilment();
  let succeeded = 0;
  for (const order of pending) {
    const out = await submitToPod(order);
    if (out.ok) succeeded += 1;
  }
  return { attempted: pending.length, succeeded };
}

/**
 * Re-poll the provider for orders in flight. The webhook is the primary
 * path; this is the safety net for an event that never arrived.
 */
export async function syncInFlightOrders(): Promise<{ checked: number; updated: number }> {
  const provider = getPodProvider();
  const orders = await listInFlight();
  let updated = 0;
  for (const order of orders) {
    if (!order.podOrderId) continue;
    const remote = await provider.getOrder(order.podOrderId).catch(() => null);
    if (!remote) continue;
    if (remote.status === order.podStatus && !remote.trackingNumber) continue;
    await applyPodStatus(order.ref, {
      status: remote.status,
      trackingNumber: remote.trackingNumber,
      trackingUrl: remote.trackingUrl,
      carrier: remote.carrier,
    });
    updated += 1;
  }
  return { checked: orders.length, updated };
}

/**
 * Apply a status change from a webhook or a poll, and send the shipment
 * email exactly once.
 */
export async function applyPodStatus(
  orderRef: string,
  update: {
    status: PodOrderStatus;
    trackingNumber?: string;
    trackingUrl?: string;
    carrier?: string;
  },
): Promise<MerchOrder | null> {
  const order = await findMerchOrderByRef(orderRef);
  if (!order) return null;

  const patch: Partial<MerchOrder> = {
    podStatus: update.status,
    trackingNumber: update.trackingNumber ?? order.trackingNumber,
    trackingUrl: update.trackingUrl ?? order.trackingUrl,
    carrier: update.carrier ?? order.carrier,
  };
  if (update.status === "shipped" && !order.shippedAt) patch.shippedAt = new Date().toISOString();
  if (update.status === "delivered" && !order.deliveredAt) patch.deliveredAt = new Date().toISOString();

  const shouldEmail =
    update.status === "shipped" && !order.trackingEmailSentAt && !!order.email;
  if (shouldEmail) patch.trackingEmailSentAt = new Date().toISOString();

  await updateMerchOrder(order.id, patch);

  await recordAuditEvent({
    actor: { kind: "system" },
    action: `merch.pod.${update.status}`,
    target: { collection: "merchOrders", id: order.ref },
    summary: `Merch order ${order.ref} is now ${update.status}`,
    details: {
      trackingNumber: update.trackingNumber ?? null,
      carrier: update.carrier ?? null,
    },
  }).catch(() => {});

  if (shouldEmail) {
    const origin = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sphereofkings.com").replace(/\/$/, "");
    await sendEmail({
      to: order.email,
      subject: `Your Sphere of Kings order ${order.ref} has shipped`,
      html: `<p>Good news — order <strong>${order.ref}</strong> is on its way.</p>
        <ul>${order.lines.map((l) => `<li>${l.qty} × ${escapeHtml(l.name)} · ${escapeHtml(l.variantLabel)}</li>`).join("")}</ul>
        ${
          update.trackingUrl
            ? `<p><a href="${update.trackingUrl}">Track your parcel</a>${update.carrier ? ` (${escapeHtml(update.carrier)})` : ""}</p>`
            : update.trackingNumber
              ? `<p>Tracking number: <strong>${escapeHtml(update.trackingNumber)}</strong>${update.carrier ? ` (${escapeHtml(update.carrier)})` : ""}</p>`
              : "<p>Tracking details will follow shortly.</p>"
        }
        <p>Shipping to:<br/>${escapeHtml(order.shipTo.name)}<br/>${escapeHtml(order.shipTo.line1)}<br/>${escapeHtml(order.shipTo.city)} ${escapeHtml(order.shipTo.postal)}<br/>${escapeHtml(order.shipTo.country)}</p>
        <p>Questions about this order? Reply to this email and a person will answer.</p>
        <p><a href="${origin}/merch/order/${order.ref}">View your order</a></p>`,
    }).catch(() => {});

    if (order.playerId) {
      await pushNotification({
        recipientId: order.playerId,
        kind: "merch-shipped",
        payload: { orderRef: order.ref, tracking: update.trackingNumber ?? "" },
      });
    }
  }

  return { ...order, ...patch };
}

/** Resolve a webhook payload's order, by our ref or the provider's id. */
export async function resolveOrderFromWebhook(opts: {
  externalId?: string;
  providerOrderId?: string;
}): Promise<MerchOrder | null> {
  if (opts.externalId) {
    const byRef = await findMerchOrderByRef(opts.externalId);
    if (byRef) return byRef;
  }
  if (opts.providerOrderId) {
    return findMerchOrderByPodId(opts.providerOrderId);
  }
  return null;
}

export function orderTotalSummary(order: MerchOrder): string {
  return [
    `Subtotal ${formatMerchPrice(order.subtotalMinor)}`,
    order.shippingMinor === 0 ? "Shipping free" : `Shipping ${formatMerchPrice(order.shippingMinor)}`,
    `Total ${formatMerchPrice(order.totalMinor)}`,
  ].join(" · ");
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
