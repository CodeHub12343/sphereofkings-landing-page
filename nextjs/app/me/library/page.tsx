import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentPlayer } from "@/lib/auth/player-session";
import { listAllEntitlements, listDigitalOrders } from "@/lib/db/collections/entitlements";
import { currentMembership } from "@/lib/store/entitlements";
import { getStoreItem, formatPrice } from "@/lib/store/catalog";
import { hasMongo } from "@/lib/db/mongo";
import FeaturePage from "@/components/feature/FeaturePage";
import { FCard, FChip, FGrid, FSectionTitle, FBanner } from "@/components/feature/primitives";

export const metadata: Metadata = { title: "Your library · Sphere of Kings" };
export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const me = await currentPlayer();
  if (!me) redirect("/signin?next=/me/library");

  const [entitlements, orders, membership] = hasMongo()
    ? await Promise.all([
        listAllEntitlements(me.id).catch(() => []),
        listDigitalOrders({ playerId: me.id }, 50).catch(() => []),
        currentMembership(me.id).catch(() => null),
      ])
    : [[], [], null];

  const now = Date.now();
  const live = entitlements.filter(
    (e) => !e.revokedAt && (!e.expiresAt || Date.parse(e.expiresAt) > now) &&
      (e.remaining === undefined || e.remaining > 0),
  );
  const past = entitlements.filter((e) => !live.includes(e));

  return (
    <FeaturePage
      eyebrow="Your account"
      title="Library"
      subtitle="Everything you own, what it unlocks, and when anything time-limited runs out."
      action={membership ? <FChip $tone="gold">{membership.name}</FChip> : undefined}
    >
      {live.length === 0 && (
        <FBanner $tone="info">
          Nothing on your account yet. The <Link href="/store">store</Link> has memberships, puzzle
          packs, board skins and tournament passes.
        </FBanner>
      )}

      {live.length > 0 && (
        <section style={{ marginBottom: 34 }}>
          <FSectionTitle>Active</FSectionTitle>
          <FGrid $min="240px">
            {live.map((e) => {
              const item = e.itemSlug ? getStoreItem(e.itemSlug) : null;
              return (
                <FCard key={e.id}>
                  <div style={{ fontFamily: "'Cinzel',serif", fontSize: 16,
                                color: "var(--gold-light,#f0c040)" }}>
                    {item?.name ?? e.slug}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                    <code>{e.slug}</code>
                  </div>
                  <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginTop: 8 }}>
                    {e.remaining !== undefined && e.remaining !== null
                      ? `${e.remaining} remaining`
                      : e.expiresAt
                        ? `Until ${new Date(e.expiresAt).toLocaleDateString("en-US", { dateStyle: "medium" })}`
                        : "Permanent"}
                    {" · from "}{e.source}
                  </div>
                </FCard>
              );
            })}
          </FGrid>
        </section>
      )}

      {past.length > 0 && (
        <section style={{ marginBottom: 34 }}>
          <FSectionTitle>Expired or removed</FSectionTitle>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
            {past.map((e) => {
              const item = e.itemSlug ? getStoreItem(e.itemSlug) : null;
              return (
                <li key={e.id} style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
                  {item?.name ?? e.slug}
                  {e.revokedAt
                    ? ` · removed ${new Date(e.revokedAt).toLocaleDateString()}${e.revokedReason ? ` — ${e.revokedReason}` : ""}`
                    : e.expiresAt
                      ? ` · expired ${new Date(e.expiresAt).toLocaleDateString()}`
                      : " · spent"}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <FSectionTitle>Purchases</FSectionTitle>
        {orders.length === 0 ? (
          <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No purchases yet.</p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
            {orders.map((o) => (
              <li key={o.ref} style={{
                padding: "10px 12px", borderRadius: 8, background: "var(--bg2,#0d0b08)",
                border: "1px solid var(--border,#2a2218)", fontSize: 13,
                color: "var(--text,#f5f0e8)",
              }}>
                <strong>{o.ref}</strong>
                {" · "}
                <span style={{ color: o.state === "paid" ? "#8fd18f" : o.state === "refunded" ? "#ffb347" : "var(--text-muted)" }}>
                  {o.state}
                </span>
                {" · "}{formatPrice(o.totalMinor)}
                {o.upgradeCreditMinor > 0 && ` (after ${formatPrice(o.upgradeCreditMinor)} upgrade credit)`}
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {o.lines.map((l) => `${l.qty}× ${l.name}`).join(", ")} ·{" "}
                  {new Date(o.createdAt).toLocaleString()}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </FeaturePage>
  );
}
