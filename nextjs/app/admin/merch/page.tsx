import type { Metadata } from "next";
import Link from "next/link";
import { listMerchOrders } from "@/lib/db/collections/merch-orders";
import { formatMerchPrice, MERCH, variantIsSellable } from "@/lib/merch/catalog";
import { hasPodProvider, getPodProvider, podMode, podLiveBlockers } from "@/lib/pod/provider";
import { mappingReport, taxWarning, type PodEnv } from "@/lib/merch/readiness";
import { hasMongo } from "@/lib/db/mongo";
import { OrderControls, QueueTools } from "./MerchAdminControls";

export const metadata: Metadata = { title: "Merch · Admin · Sphere of Kings" };
export const dynamic = "force-dynamic";

const STATUS_COLOR: Record<string, string> = {
  "not-submitted": "#ffb347",
  failed: "#ff6b7a",
  draft: "#a89880",
  submitted: "#6fb3d9",
  "in-production": "#6fb3d9",
  shipped: "#8fd18f",
  delivered: "#8fd18f",
  cancelled: "#a89880",
};

export default async function AdminMerchPage() {
  const orders = hasMongo() ? await listMerchOrders(undefined, 150).catch(() => []) : [];
  const needsAction = orders.filter(
    (o) => o.payment === "paid" && (o.podStatus === "not-submitted" || o.podStatus === "failed"),
  );
  const inFlight = orders.filter(
    (o) => o.payment === "paid" && ["draft", "submitted", "in-production"].includes(o.podStatus),
  );
  const rest = orders.filter((o) => !needsAction.includes(o) && !inFlight.includes(o));

  const unmapped = MERCH.flatMap((p) =>
    p.variants.filter((v) => !variantIsSellable(v)).map((v) => `${p.name} · ${v.label}`),
  );

  return (
    <main style={{ padding: "100px 20px 60px", maxWidth: 1180, margin: "0 auto" }}>
      <header style={{ marginBottom: 18 }}>
        <p style={{ color: "var(--gold,#c9a227)", fontSize: 12, letterSpacing: ".12em",
                    textTransform: "uppercase", margin: "0 0 6px" }}>Print on demand</p>
        <h1 style={{ margin: 0, color: "var(--text,#f5f0e8)", fontSize: 24 }}>
          Merch fulfilment
          {needsAction.length > 0 && (
            <span style={{ marginLeft: 10, padding: "2px 8px", fontSize: 12, verticalAlign: "middle",
                           background: "#ff6b7a", color: "#000", borderRadius: 10, fontWeight: 700 }}>
              {needsAction.length}
            </span>
          )}
        </h1>
        <p style={{ color: "var(--text-muted,#a89880)", fontSize: 13, marginTop: 8, maxWidth: "80ch" }}>
          Provider: <strong>{getPodProvider().name}</strong>{" "}
          <strong style={{ color: podMode() === "live" ? "#ff6b7a" : "#ffb347" }}>
            ({podMode()})
          </strong>
          {podMode() === "live"
            ? " — orders are CONFIRMED FOR PRINT."
            : podMode() === "dry-run"
              ? " — orders are created at the printer as drafts. Nothing is printed."
              : " — no provider key, so the local mock runs the whole lifecycle."}
          {" "}Orders are only sent to the printer after payment clears; anything that failed on the
          way sits in the first list until it is retried or refunded.
        </p>

        {/* The Phase 8 gate, as state rather than as an instruction in a
            document. Real printing is an explicit opt-in that also needs
            the tax question answered — see lib/merch/readiness.ts. */}
        {podMode() !== "live" && hasPodProvider() && (
          <div style={{ marginTop: 10, padding: 12, borderRadius: 8, fontSize: 12.5,
                        background: "var(--bg2,#0d0b08)", border: "1px solid #ffb34744",
                        color: "var(--text-muted,#a89880)", maxWidth: "80ch" }}>
            <strong style={{ color: "#ffb347" }}>Draft mode.</strong> Before real orders print:
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              {podLiveBlockers().map((b) => <li key={b}>{b}</li>)}
            </ul>
          </div>
        )}

        {taxWarning(process.env as PodEnv) && (
          <div style={{ marginTop: 10, padding: 12, borderRadius: 8, fontSize: 12.5,
                        background: "var(--bg2,#0d0b08)", border: "1px solid #ff6b7a44",
                        color: "#ff9aa5", maxWidth: "80ch" }}>
            {taxWarning(process.env as PodEnv)}
          </div>
        )}

        {(() => {
          const m = mappingReport(MERCH);
          if (m.unmapped === 0) return null;
          return (
            <p style={{ marginTop: 10, fontSize: 12.5, color: "var(--text-muted,#a89880)" }}>
              <strong style={{ color: "#ffb347" }}>
                {m.mapped} of {m.total} variants mapped
              </strong>
              {" "}· {m.unmapped} unmapped and therefore unsellable
              {m.unsellableProducts.length > 0 && (
                <> · no sellable variant at all: {m.unsellableProducts.join(", ")}</>
              )}
            </p>
          );
        })()}
      </header>

      <QueueTools />

      {unmapped.length > 0 && (
        <section style={{ margin: "24px 0" }}>
          <h2 style={{ fontSize: 15, color: "#ffb347" }}>
            Variants not yet mapped at the printer ({unmapped.length})
          </h2>
          <p style={{ fontSize: 12.5, color: "var(--text-muted,#a89880)", maxWidth: "80ch" }}>
            These appear on the storefront as unavailable and cannot be bought. Add each provider
            variant id in <code>lib/merch/catalog.ts</code> to open them for sale.
          </p>
          <details>
            <summary style={{ cursor: "pointer", fontSize: 12.5, color: "var(--gold-light,#f0c040)" }}>
              Show the list
            </summary>
            <ul style={{ fontSize: 12, color: "var(--text-muted,#a89880)", columns: 2 }}>
              {unmapped.map((u) => <li key={u}>{u}</li>)}
            </ul>
          </details>
        </section>
      )}

      <Section title={`Needs action (${needsAction.length})`} empty="Nothing stuck. Every paid order reached the printer.">
        {needsAction.map((o) => (
          <Row key={o.id} order={o} controls />
        ))}
      </Section>

      <Section title={`In production (${inFlight.length})`} empty="Nothing in production right now.">
        {inFlight.map((o) => (
          <Row key={o.id} order={o} controls />
        ))}
      </Section>

      <Section title="Everything else" empty="No other orders yet.">
        {rest.slice(0, 60).map((o) => (
          <Row key={o.id} order={o} />
        ))}
      </Section>
    </main>
  );
}

function Section({
  title, empty, children,
}: { title: string; empty: string; children: React.ReactNode }) {
  const hasChildren = Array.isArray(children) ? children.length > 0 : !!children;
  return (
    <section style={{ marginBottom: 30 }}>
      <h2 style={{ fontSize: 15, color: "var(--gold-light,#f0c040)" }}>{title}</h2>
      {!hasChildren ? (
        <p style={{ color: "var(--text-muted,#a89880)", fontSize: 13 }}>{empty}</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex",
                     flexDirection: "column", gap: 10 }}>
          {children}
        </ul>
      )}
    </section>
  );
}

function Row({
  order, controls = false,
}: {
  order: Awaited<ReturnType<typeof listMerchOrders>>[number];
  controls?: boolean;
}) {
  return (
    <li style={{
      padding: 14, background: "var(--bg2,#0d0b08)",
      border: "1px solid var(--border,#2a2218)",
      borderLeft: `3px solid ${STATUS_COLOR[order.podStatus] ?? "#2a2218"}`,
      borderRadius: 8, display: "flex", justifyContent: "space-between",
      gap: 16, flexWrap: "wrap",
    }}>
      <div style={{ minWidth: 280, flex: 1 }}>
        <div style={{ fontSize: 14, color: "var(--text,#f5f0e8)" }}>
          <Link href={`/merch/order/${order.ref}`} style={{ color: "var(--gold-light,#f0c040)" }}>
            {order.ref}
          </Link>
          {" · "}
          <span style={{ color: order.payment === "paid" ? "#8fd18f" : "#ffb347" }}>
            {order.payment}
          </span>
          {" · "}
          <span style={{ color: STATUS_COLOR[order.podStatus] ?? "var(--text-muted,#a89880)" }}>
            {order.podStatus}
          </span>
          {" · "}
          {formatMerchPrice(order.totalMinor)}
        </div>
        <div style={{ fontSize: 12.5, color: "var(--text-muted,#a89880)", marginTop: 4 }}>
          {order.lines.map((l) => `${l.qty}× ${l.name} (${l.variantLabel})`).join(", ")}
        </div>
        <div style={{ fontSize: 12, color: "var(--text-muted,#a89880)", marginTop: 4 }}>
          {order.shipTo.name} · {order.shipTo.city}, {order.shipTo.country} · {order.email}
          {order.username ? ` · @${order.username}` : " · guest"}
          {" · "}{new Date(order.createdAt).toLocaleString()}
        </div>
        {order.podError && (
          <div style={{ fontSize: 12, color: "#ff6b7a", marginTop: 6 }}>
            Printer error: {order.podError}
            {order.podAttempts ? ` (attempt ${order.podAttempts})` : ""}
          </div>
        )}
        {order.trackingNumber && (
          <div style={{ fontSize: 12, color: "#8fd18f", marginTop: 4 }}>
            Tracking {order.trackingNumber}{order.carrier ? ` · ${order.carrier}` : ""}
          </div>
        )}
      </div>
      {controls && (
        <OrderControls
          orderRef={order.ref}
          canRetry={order.payment === "paid" && order.podStatus !== "shipped" && order.podStatus !== "delivered"}
          atPrinter={!!order.podOrderId && ["draft", "submitted", "in-production"].includes(order.podStatus)}
        />
      )}
    </li>
  );
}
