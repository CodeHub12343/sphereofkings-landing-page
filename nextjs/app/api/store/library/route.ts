import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { listAllEntitlements } from "@/lib/db/collections/entitlements";
import { listDigitalOrders } from "@/lib/db/collections/entitlements";
import { currentMembership, entitlementSlugs } from "@/lib/store/entitlements";
import { hasMongo } from "@/lib/db/mongo";

export const runtime = "nodejs";

/** Everything the signed-in player owns, plus their purchase history. */
export async function GET() {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });
  if (!hasMongo()) {
    return NextResponse.json({ entitlements: [], orders: [], membership: null, slugs: [] });
  }

  const [all, orders, membership, slugs] = await Promise.all([
    listAllEntitlements(me.id).catch(() => []),
    listDigitalOrders({ playerId: me.id }, 50).catch(() => []),
    currentMembership(me.id).catch(() => null),
    entitlementSlugs(me.id).catch(() => [] as string[]),
  ]);

  return NextResponse.json({
    membership,
    slugs,
    entitlements: all.map((e) => ({
      slug: e.slug,
      source: e.source,
      itemSlug: e.itemSlug ?? null,
      grantedAt: e.grantedAt,
      expiresAt: e.expiresAt ?? null,
      remaining: e.remaining ?? null,
      revokedAt: e.revokedAt ?? null,
    })),
    orders: orders.map((o) => ({
      ref: o.ref,
      state: o.state,
      totalMinor: o.totalMinor,
      upgradeCreditMinor: o.upgradeCreditMinor,
      createdAt: o.createdAt,
      lines: o.lines,
    })),
  });
}
