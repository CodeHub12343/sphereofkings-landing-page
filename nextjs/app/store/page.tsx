import type { Metadata } from "next";
import Link from "next/link";
import { currentPlayer } from "@/lib/auth/player-session";
import { listStorefront, KIND_LABELS, KIND_ORDER } from "@/lib/store/catalog";
import { RENEWAL_PROMISE } from "@/lib/store/registry";
import { currentMembership, entitlementSlugs } from "@/lib/store/entitlements";
import { hasStripe } from "@/lib/stripe/server";
import FeaturePage from "@/components/feature/FeaturePage";
import { FBanner } from "@/components/feature/primitives";
import StoreClient from "./StoreClient";

export const metadata: Metadata = {
  title: "Store and upgrades · Sphere of Kings",
  description:
    "Kings Club membership, puzzle packs, board skins, creation tools and tournament entry passes — bought on your account and available instantly.",
};
export const dynamic = "force-dynamic";

export default async function StorePage() {
  const me = await currentPlayer();
  const [membership, owned] = me
    ? await Promise.all([
        currentMembership(me.id).catch(() => null),
        entitlementSlugs(me.id).catch(() => [] as string[]),
      ])
    : [null, [] as string[]];

  const items = listStorefront();

  return (
    <FeaturePage
      eyebrow="Store"
      title="Upgrade your account"
      subtitle="Everything here is delivered to your account the moment payment clears — nothing ships, nothing to redeem."
    >
      {!me && (
        <FBanner $tone="info">
          <Link href="/signin?next=/store">Sign in</Link> or{" "}
          <Link href="/signup?next=/store">create a free account</Link> to buy. Purchases attach to
          your account, so they follow you to any device.
        </FBanner>
      )}
      {me && membership && (
        <FBanner $tone="success">
          Your current plan: <strong>{membership.name}</strong>
          {membership.expiresAt
            /* It does not renew — a membership is a fixed-length pass
               with nothing saved to charge again. Saying "renews" made
               a promise the billing does not keep, in either
               direction. */
            ? ` · lapses on ${new Date(membership.expiresAt).toLocaleDateString("en-US", { dateStyle: "medium" })}`
            : ""}
          . Moving up a tier credits the unused part of what you have already paid.{" "}
          <Link href="/me/library">See everything you own</Link>.
        </FBanner>
      )}
      {items.length === 0 && (
        <FBanner $tone="info">
          Nothing is on sale at the moment. Items appear here once the feature behind them is
          built — see <code>lib/store/registry.ts</code>.
        </FBanner>
      )}
      {items.some((i) => i.kind === "membership") && (
        <FBanner $tone="info">{RENEWAL_PROMISE}</FBanner>
      )}
      {!hasStripe() && (
        <FBanner $tone="info">
          Payments are not configured on this environment, so checkout will stop at the payment step.
          Everything else — pricing, upgrade credit, the library — works as it will in production.
        </FBanner>
      )}

      <StoreClient
        items={items.map((i) => ({
          slug: i.slug, name: i.name, blurb: i.blurb, kind: i.kind,
          priceMinor: i.priceMinor, durationDays: i.durationDays ?? null,
          benefits: i.benefits, badge: i.badge ?? null, grants: i.grants,
          quantity: i.quantity ?? null, tier: i.tier ?? null,
        }))}
        kindOrder={KIND_ORDER}
        kindLabels={KIND_LABELS}
        ownedSlugs={owned}
        signedIn={!!me}
        currentTier={membership?.tier ?? 0}
      />
    </FeaturePage>
  );
}
