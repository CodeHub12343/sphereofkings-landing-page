import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findMerchOrderByRef } from "@/lib/db/collections/merch-orders";
import { formatMerchPrice } from "@/lib/merch/catalog";
import { hasMongo } from "@/lib/db/mongo";
import FeaturePage from "@/components/feature/FeaturePage";
import { FCard, FChip, FBanner } from "@/components/feature/primitives";

export const metadata: Metadata = {
  title: "Your merch order · Sphere of Kings",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const STAGE_COPY: Record<string, { label: string; detail: string; tone: "info" | "success" | "danger" }> = {
  "not-submitted": {
    label: "Received",
    detail: "We have your order and it is queued to go to the printer.",
    tone: "info",
  },
  draft: {
    label: "Received",
    detail: "Your order is with the printer, waiting to be confirmed for production.",
    tone: "info",
  },
  submitted: {
    label: "With the printer",
    detail: "The printer has your order and will start on it shortly.",
    tone: "info",
  },
  "in-production": {
    label: "In production",
    detail: "Your item is being made. This usually takes two to five working days.",
    tone: "info",
  },
  shipped: {
    label: "Shipped",
    detail: "On its way to you.",
    tone: "success",
  },
  delivered: {
    label: "Delivered",
    detail: "Delivered. If anything is wrong with it, reply to your confirmation email and we will reprint it.",
    tone: "success",
  },
  cancelled: {
    label: "Cancelled",
    detail: "This order was cancelled. Any payment taken has been refunded.",
    tone: "danger",
  },
  failed: {
    label: "Needs attention",
    detail: "Something went wrong sending this to the printer. We have been alerted and will contact you — you have not lost your order.",
    tone: "danger",
  },
};

export default async function MerchOrderPage(
  { params }: { params: Promise<{ ref: string }> },
) {
  const { ref } = await params;
  if (!hasMongo()) notFound();
  const order = await findMerchOrderByRef(ref.toUpperCase()).catch(() => null);
  if (!order) notFound();

  const stage = STAGE_COPY[order.podStatus] ?? STAGE_COPY["not-submitted"];

  return (
    <FeaturePage
      eyebrow="Order status"
      title={order.ref}
      narrow
      subtitle={`Placed ${new Date(order.createdAt).toLocaleDateString("en-US", { dateStyle: "long" })}`}
      action={<FChip $tone={stage.tone === "danger" ? "danger" : stage.tone === "success" ? "success" : "info"}>{stage.label}</FChip>}
    >
      <FBanner $tone={stage.tone}>{stage.detail}</FBanner>

      {order.payment !== "paid" && order.payment !== "refunded" && (
        <FBanner $tone="info">
          Payment on this order is <strong>{order.payment}</strong>. Nothing is printed until a
          payment clears.
        </FBanner>
      )}

      {order.trackingNumber && (
        <FCard style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 12, letterSpacing: ".1em", textTransform: "uppercase",
                        color: "var(--text-muted)" }}>
            Tracking
          </div>
          <div style={{ marginTop: 6, fontSize: 15, color: "var(--text,#f5f0e8)" }}>
            {order.trackingUrl ? (
              <a href={order.trackingUrl} target="_blank" rel="noreferrer"
                 style={{ color: "var(--gold-light,#f0c040)" }}>
                {order.trackingNumber}
              </a>
            ) : (
              order.trackingNumber
            )}
            {order.carrier ? ` · ${order.carrier}` : ""}
          </div>
        </FCard>
      )}

      <FCard style={{ marginBottom: 20 }}>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
          {order.lines.map((l) => (
            <li key={l.sku} style={{ display: "flex", justifyContent: "space-between", gap: 12,
                                      fontSize: 13.5, color: "var(--text,#f5f0e8)" }}>
              <span>{l.qty} × {l.name} · {l.variantLabel}</span>
              <strong>{formatMerchPrice(l.unitMinor * l.qty)}</strong>
            </li>
          ))}
        </ul>
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--border,#2a2218)",
                      fontSize: 13, color: "var(--text-muted)" }}>
          Subtotal {formatMerchPrice(order.subtotalMinor)} · Shipping{" "}
          {order.shippingMinor === 0 ? "free" : formatMerchPrice(order.shippingMinor)} ·{" "}
          <strong style={{ color: "var(--gold-light,#f0c040)" }}>
            Total {formatMerchPrice(order.totalMinor)}
          </strong>
        </div>
      </FCard>

      <FCard>
        <div style={{ fontSize: 12, letterSpacing: ".1em", textTransform: "uppercase",
                      color: "var(--text-muted)", marginBottom: 6 }}>
          Shipping to
        </div>
        <address style={{ fontStyle: "normal", fontSize: 13.5, lineHeight: 1.7,
                          color: "var(--text,#f5f0e8)" }}>
          {order.shipTo.name}<br />
          {order.shipTo.line1}<br />
          {order.shipTo.line2 && <>{order.shipTo.line2}<br /></>}
          {order.shipTo.city}{order.shipTo.state ? `, ${order.shipTo.state}` : ""} {order.shipTo.postal}<br />
          {order.shipTo.country}
        </address>
      </FCard>

      <p style={{ marginTop: 20, fontSize: 12.5, color: "var(--text-muted)" }}>
        Questions about this order? Reply to your confirmation email and a person will answer.{" "}
        <Link href="/merch" style={{ color: "var(--gold-light,#f0c040)" }}>Back to merch</Link>
      </p>
    </FeaturePage>
  );
}
