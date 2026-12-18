import "server-only";
import type Stripe from "stripe";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { flag } from "@/lib/feature-flags";
import { sendEmail } from "@/lib/email/send";

/* =================================================================== *
 * Platform payment handlers for the Stripe webhook.
 *
 * The webhook route already handles shop orders and sponsorships. These
 * three kinds are the new money paths, each tagged by
 * `payment_intent.metadata.kind`:
 *
 *   tournament-entry   confirms a seat in a paid competition
 *   digital-order      grants entitlements from the digital store
 *   merch-order        pays for print-on-demand and releases it to print
 *
 * Every handler is idempotent, because Stripe retries. Each returns
 * true when it owned the event, so the route can stop processing.
 * =================================================================== */

export type PlatformKind = "tournament-entry" | "digital-order" | "merch-order";

export function platformKind(metadata: Stripe.Metadata | null | undefined): PlatformKind | null {
  const kind = metadata?.kind;
  if (kind === "tournament-entry" || kind === "digital-order" || kind === "merch-order") {
    return kind;
  }
  return null;
}

/* ------------------------- payment succeeded ----------------------- */

export async function handlePlatformPaymentSucceeded(
  pi: Stripe.PaymentIntent,
): Promise<boolean> {
  const kind = platformKind(pi.metadata);
  if (!kind) return false;

  if (kind === "tournament-entry") {
    // ADR-0003. A tournament-entry payment arriving while paid comp is
    // disabled means something is misconfigured: refuse to confirm the
    // seat, and make the anomaly loud rather than silently banking it.
    if (!flag("paidTournaments")) {
      await recordAuditEvent({
        actor: { kind: "system" },
        action: "tournament.entry.blocked",
        target: { collection: "tournamentEntries", id: pi.id },
        summary:
          "A tournament entry-fee payment arrived while paid competition is disabled (ADR-0003). " +
          "The seat was NOT confirmed — refund this payment.",
        details: { paymentIntentId: pi.id, amountMinor: pi.amount },
      }).catch(() => {});
      return true;
    }
    const slug = pi.metadata?.tournamentSlug;
    const playerId = pi.metadata?.playerId;
    if (!slug || !playerId) return true;

    const { entryFor, updateEntry, getTournamentBySlug } =
      await import("@/lib/db/collections/tournaments");
    const entry = await entryFor(slug, playerId);
    if (!entry || entry.payment === "paid") return true;

    await updateEntry(slug, playerId, {
      payment: "paid",
      paidAt: new Date().toISOString(),
      stripePaymentIntentId: pi.id,
    });

    const t = await getTournamentBySlug(slug);
    await recordAuditEvent({
      actor: { kind: "system" },
      action: "tournament.entry.paid",
      target: { collection: "tournamentEntries", id: `${slug}:${playerId}` },
      summary: `Entry fee confirmed for ${t?.name ?? slug} · @${entry.username} · $${(pi.amount / 100).toFixed(2)}`,
      details: { paymentIntentId: pi.id, amountMinor: pi.amount },
    }).catch(() => {});

    const { pushNotification } = await import("@/lib/notifications");
    await pushNotification({
      recipientId: playerId,
      kind: "tournament-starting",
      payload: { tournament: slug, state: "entry-confirmed" },
    });

    const { findPlayerById } = await import("@/lib/db/collections/players");
    const player = await findPlayerById(playerId).catch(() => null);
    if (player?.emailLower && t) {
      const origin = siteUrl();
      await sendEmail({
        to: player.emailLower,
        subject: `Your seat is confirmed · ${t.name}`,
        html: `<p>Your entry to <strong>${escapeHtml(t.name)}</strong> is paid and your seat is held.</p>
          <ul>
            <li>Play begins ${new Date(t.startsAt).toUTCString()}</li>
            <li>Format: ${t.size}-player single elimination</li>
          </ul>
          <p>The rules you accepted are kept at <a href="${origin}/tournaments/${slug}/rules">${origin}/tournaments/${slug}/rules</a>.
          You can withdraw for a full refund any time before the bracket is drawn.</p>
          <p><a href="${origin}/tournaments/${slug}">Open the event</a></p>`,
      }).catch(() => {});
    }
    return true;
  }

  if (kind === "digital-order") {
    const orderId = pi.metadata?.digitalOrderId;
    if (!orderId) return true;
    const { findDigitalOrder } = await import("@/lib/db/collections/entitlements");
    const order = await findDigitalOrder(orderId);
    if (!order || order.state === "paid") return true;

    const { fulfilDigitalOrder } = await import("@/lib/store/entitlements");
    const granted = await fulfilDigitalOrder({ order, paymentIntentId: pi.id });

    if (order.email) {
      const origin = siteUrl();
      await sendEmail({
        to: order.email,
        subject: `Unlocked on your account · ${order.ref}`,
        html: `<p>Thank you — order <strong>${order.ref}</strong> is complete and everything is live on your account now.</p>
          <ul>${order.lines.map((l) => `<li>${l.qty} × ${escapeHtml(l.name)}</li>`).join("")}</ul>
          ${order.upgradeCreditMinor > 0 ? `<p>We credited $${(order.upgradeCreditMinor / 100).toFixed(2)} for the unused part of your previous plan.</p>` : ""}
          <p><a href="${origin}/me/library">Open your library</a></p>`,
      }).catch(() => {});
    }

    await recordAuditEvent({
      actor: { kind: "system" },
      action: "store.payment.succeeded",
      target: { collection: "digitalOrders", id: order.ref },
      summary: `Digital order ${order.ref} paid · $${(pi.amount / 100).toFixed(2)} · ${granted.length} entitlements`,
      details: { paymentIntentId: pi.id, playerId: order.playerId },
    }).catch(() => {});
    return true;
  }

  // merch-order
  const merchId = pi.metadata?.merchOrderId;
  if (!merchId) return true;
  const { findMerchOrder, updateMerchOrder } = await import("@/lib/db/collections/merch-orders");
  const order = await findMerchOrder(merchId);
  if (!order) return true;
  if (order.payment !== "paid") {
    await updateMerchOrder(order.id, {
      payment: "paid",
      paidAt: new Date().toISOString(),
      stripePaymentIntentId: pi.id,
    });
    await recordAuditEvent({
      actor: { kind: "system" },
      action: "merch.payment.succeeded",
      target: { collection: "merchOrders", id: order.ref },
      summary: `Merch order ${order.ref} paid · $${(pi.amount / 100).toFixed(2)}`,
      details: { paymentIntentId: pi.id, items: order.lines.map((l) => `${l.qty}x ${l.sku}`) },
    }).catch(() => {});

    if (order.email) {
      const origin = siteUrl();
      await sendEmail({
        to: order.email,
        subject: `Order confirmed · ${order.ref}`,
        html: `<p>Thank you — we have your order and it is going into production.</p>
          <ul>${order.lines.map((l) => `<li>${l.qty} × ${escapeHtml(l.name)} · ${escapeHtml(l.variantLabel)}</li>`).join("")}</ul>
          <p>Subtotal $${(order.subtotalMinor / 100).toFixed(2)} · Shipping ${order.shippingMinor === 0 ? "free" : `$${(order.shippingMinor / 100).toFixed(2)}`} · <strong>Total $${(order.totalMinor / 100).toFixed(2)}</strong></p>
          <p>Each item is printed to order, so allow a few days before it ships. We will email tracking the moment it does.</p>
          <p><a href="${origin}/merch/order/${order.ref}">Track your order</a></p>`,
      }).catch(() => {});
    }
  }

  // Release to the printer only now that the money is in.
  const paid = await findMerchOrder(merchId);
  if (paid) {
    const { submitToPod } = await import("@/lib/merch/fulfilment");
    await submitToPod(paid).catch(() => undefined);
  }
  return true;
}

/* --------------------------- payment failed ------------------------ */

export async function handlePlatformPaymentFailed(pi: Stripe.PaymentIntent): Promise<boolean> {
  const kind = platformKind(pi.metadata);
  if (!kind) return false;
  const reason = pi.last_payment_error?.message ?? "unknown reason";

  if (kind === "tournament-entry") {
    const slug = pi.metadata?.tournamentSlug;
    const playerId = pi.metadata?.playerId;
    if (slug && playerId) {
      const { updateEntry } = await import("@/lib/db/collections/tournaments");
      await updateEntry(slug, playerId, { payment: "failed" });
      await recordAuditEvent({
        actor: { kind: "system" },
        action: "tournament.entry.payment_failed",
        target: { collection: "tournamentEntries", id: `${slug}:${playerId}` },
        summary: `Entry fee failed for ${slug} · ${reason}`,
      }).catch(() => {});
    }
    return true;
  }

  if (kind === "digital-order") {
    const orderId = pi.metadata?.digitalOrderId;
    if (orderId) {
      const { updateDigitalOrder } = await import("@/lib/db/collections/entitlements");
      await updateDigitalOrder(orderId, { state: "failed" });
      await recordAuditEvent({
        actor: { kind: "system" },
        action: "store.payment.failed",
        target: { collection: "digitalOrders", id: pi.metadata?.digitalOrderRef ?? orderId },
        summary: `Digital order payment failed · ${reason}`,
      }).catch(() => {});
    }
    return true;
  }

  const merchId = pi.metadata?.merchOrderId;
  if (merchId) {
    const { updateMerchOrder } = await import("@/lib/db/collections/merch-orders");
    await updateMerchOrder(merchId, { payment: "failed" });
    await recordAuditEvent({
      actor: { kind: "system" },
      action: "merch.payment.failed",
      target: { collection: "merchOrders", id: pi.metadata?.merchOrderRef ?? merchId },
      summary: `Merch order payment failed · ${reason}`,
    }).catch(() => {});
  }
  return true;
}

/* ------------------------------ refunds ---------------------------- */

/**
 * A refund on a platform payment. Entitlements are revoked, a merch
 * order is cancelled at the printer where it has not shipped, and a
 * tournament entry loses its seat.
 */
export async function handlePlatformRefund(charge: Stripe.Charge): Promise<boolean> {
  const intentId =
    typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
  if (!intentId) return false;
  const isFull = charge.amount_refunded >= charge.amount;

  const { findDigitalOrderByIntent } = await import("@/lib/db/collections/entitlements");
  const digital = await findDigitalOrderByIntent(intentId);
  if (digital) {
    if (isFull) {
      const { refundDigitalOrder } = await import("@/lib/store/entitlements");
      await refundDigitalOrder(digital, "Payment refunded");
    } else {
      await recordAuditEvent({
        actor: { kind: "system" },
        action: "store.order.partialRefund",
        target: { collection: "digitalOrders", id: digital.ref },
        summary: `Partial refund on ${digital.ref} — entitlements left in place, needs review`,
        details: { refundedMinor: charge.amount_refunded, originalMinor: charge.amount },
      }).catch(() => {});
    }
    return true;
  }

  const { findMerchOrderByIntent, updateMerchOrder } =
    await import("@/lib/db/collections/merch-orders");
  const merch = await findMerchOrderByIntent(intentId);
  if (merch) {
    await updateMerchOrder(merch.id, {
      payment: isFull ? "refunded" : merch.payment,
      refundedAt: isFull ? new Date().toISOString() : merch.refundedAt,
    });
    // Stop the print run if the printer has not shipped it yet.
    if (isFull && merch.podOrderId && ["draft", "submitted", "in-production"].includes(merch.podStatus)) {
      const { getPodProvider } = await import("@/lib/pod/provider");
      const cancelled = await getPodProvider().cancelOrder(merch.podOrderId).catch(() => false);
      await updateMerchOrder(merch.id, {
        podStatus: cancelled ? "cancelled" : merch.podStatus,
        podError: cancelled ? undefined : "Refunded but the printer would not cancel — check manually",
      });
    }
    await recordAuditEvent({
      actor: { kind: "system" },
      action: isFull ? "merch.order.refunded" : "merch.order.partialRefund",
      target: { collection: "merchOrders", id: merch.ref },
      summary: `${isFull ? "Full" : "Partial"} refund on merch order ${merch.ref}`,
      details: { refundedMinor: charge.amount_refunded, podStatus: merch.podStatus },
    }).catch(() => {});
    return true;
  }

  const { findEntryByPaymentIntent, updateEntry } =
    await import("@/lib/db/collections/tournaments");
  const entry = await findEntryByPaymentIntent(intentId);
  if (entry) {
    await updateEntry(entry.tournamentId, entry.playerId, {
      payment: "refunded",
      refundedAt: new Date().toISOString(),
      status: "withdrawn",
    });
    await recordAuditEvent({
      actor: { kind: "system" },
      action: "tournament.entry.refunded",
      target: { collection: "tournamentEntries", id: `${entry.tournamentId}:${entry.playerId}` },
      summary: `Entry fee refunded for ${entry.tournamentId} · @${entry.username}`,
    }).catch(() => {});
    return true;
  }

  return false;
}

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sphereofkings.com").replace(/\/$/, "");
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
