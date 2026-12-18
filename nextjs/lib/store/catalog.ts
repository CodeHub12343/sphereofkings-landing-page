/* =================================================================== *
 * The digital store catalog — in-platform purchases and upgrades.
 *
 * Kept entirely separate from lib/products.ts, which is the physical
 * Kickstarter reward catalog and currently links out to the campaign
 * rather than selling directly. These are digital goods bought on the
 * platform and delivered as entitlements on the account.
 *
 * Pure data. Prices are in minor units (cents) so no float ever touches
 * a charge.
 * =================================================================== */

import { isSellable } from "./registry";

export type StoreItemKind =
  | "membership"  // recurring-feeling tier, sold as a fixed-length pass
  | "pass"        // consumable credit (e.g. one paid-tournament entry)
  | "content"     // puzzle packs, challenge expansions
  | "cosmetic"    // board skins, piece sets
  | "tool";       // creation-studio capability

export interface StoreItem {
  slug: string;
  name: string;
  blurb: string;
  kind: StoreItemKind;
  priceMinor: number;
  currency: "USD";
  /** Entitlement slugs granted on purchase. */
  grants: string[];
  /** Days the entitlement lasts. Absent = permanent. */
  durationDays?: number;
  /**
   * Membership ladder position. A purchase at a higher tier while a
   * lower one is active is an UPGRADE: the unused value of the current
   * tier is credited against the new one.
   */
  tier?: number;
  /** Consumable quantity granted (passes only). */
  quantity?: number;
  /** Shown on the card as the headline benefit list. */
  benefits: string[];
  /** Hidden from the storefront but still redeemable and legacy-valid. */
  withdrawn?: boolean;
  badge?: string;
}

export const ENTITLEMENTS = {
  /** Membership tiers. */
  clubSquire: "club.squire",
  clubKnight: "club.knight",
  clubSovereign: "club.sovereign",
  /** Features. */
  unlimitedPuzzles: "feature.unlimited-puzzles",
  challengeExpansion: "feature.challenge-expansion",
  advancedAnalysis: "feature.advanced-analysis",
  studioPro: "feature.studio-pro",
  prioritySupport: "feature.priority-support",
  adFreeExperience: "feature.ad-free",
  /** Cosmetics. */
  skinObsidian: "skin.obsidian",
  skinIvory: "skin.ivory",
  skinAurum: "skin.aurum",
  /** Consumables. */
  tournamentEntry: "credit.tournament-entry",
} as const;

export const STORE_ITEMS: StoreItem[] = [
  /* ------------------------------ Membership ---------------------- */
  {
    slug: "club-knight-month",
    name: "Kings Club · Knight",
    blurb:
      "The everyday membership: unlimited puzzles, the full challenge ladder, and post-game analysis.",
    kind: "membership",
    priceMinor: 499,
    currency: "USD",
    durationDays: 30,
    tier: 2,
    /* What this grants is checked against lib/store/registry.ts: an
     * entitlement nothing reads cannot be sold. Three claims were
     * removed from this card in Phase 7 — the Expanded Sphere
     * Challenges ladder (other-modes.md §4 rules it out for digital,
     * reaffirmed 2026-11-25), post-game analysis (no such feature) and
     * "no promotional interruptions" (there are no advertisements to
     * remove). They are listed in the registry as unbuilt rather than
     * quietly dropped. */
    grants: [
      ENTITLEMENTS.clubKnight,
      ENTITLEMENTS.unlimitedPuzzles,
      ENTITLEMENTS.advancedAnalysis,
    ],
    benefits: [
      "Unlimited puzzles — a free account scores three a day",
      "Post-game analysis: how material swung, and the move that turned it",
      "The Knight chip on your public profile",
    ],
    badge: "Most popular",
  },
  {
    slug: "club-sovereign-year",
    name: "Kings Club · Sovereign",
    blurb:
      "A year of everything, plus the creation studio unlocked and the members-only board skin.",
    kind: "membership",
    priceMinor: 4999,
    currency: "USD",
    durationDays: 365,
    tier: 3,
    grants: [
      ENTITLEMENTS.clubSovereign,
      ENTITLEMENTS.unlimitedPuzzles,
      ENTITLEMENTS.advancedAnalysis,
      ENTITLEMENTS.studioPro,
      ENTITLEMENTS.prioritySupport,
      ENTITLEMENTS.skinAurum,
    ],
    benefits: [
      "Everything in Knight, for a full year",
      "Creation Station Pro: STL and high-resolution export",
      "The Aurum board skin, members only",
      "Priority support: a reply from a person inside a day",
      "The Sovereign chip on your public profile",
    ],
    badge: "Best value",
  },

  /* -------------------------------- Content ----------------------- */
  {
    /* WITHDRAWN 2026-11-30. Two problems, either of which is enough.
     * First, the sixty "hand-built positions" do not exist: nobody has
     * authored them and there is no puzzle-pack content system to put
     * them in, so the pack is a promise of content rather than content.
     * Second, it granted the same unlimited-puzzles entitlement as the
     * $4.99/month membership, permanently, for $6.99 — which undercuts
     * the membership it sits next to. Kept withdrawn rather than
     * deleted so any legacy purchase still resolves. */
    slug: "puzzle-pack-grandmaster",
    name: "Grandmaster Puzzle Pack",
    blurb:
      "Sixty hand-built Royal Checkers and Imperial Kings positions, from quiet endgames to forced wins in seven.",
    kind: "content",
    priceMinor: 699,
    currency: "USD",
    grants: [ENTITLEMENTS.unlimitedPuzzles],
    benefits: ["60 curated positions", "Solution lines with commentary", "Yours permanently"],
    withdrawn: true,
  },
  {
    /* WITHDRAWN. content/rules/other-modes.md §4: Expanded Sphere
     * Challenges is "not planned for the digital platform", reaffirmed
     * by the owner on 2026-11-25 after a digital ladder was built in
     * error and removed. This item was still on sale at $3.99 for a
     * mode that will not exist. Kept withdrawn rather than deleted so
     * any legacy purchase still resolves to a known slug. */
    slug: "challenge-expansion",
    name: "Expanded Challenges · Crown Tier",
    blurb:
      "Unlocks the Crown-tier objectives across every title, and the ladder ranks above Baron.",
    kind: "content",
    priceMinor: 399,
    currency: "USD",
    grants: [ENTITLEMENTS.challengeExpansion],
    benefits: ["Crown-tier challenges", "Ladder ranks to Sovereign", "Yours permanently"],
    withdrawn: true,
  },

  /* ------------------------------- Cosmetics ---------------------- */
  {
    slug: "skin-obsidian",
    name: "Obsidian board skin",
    blurb: "Volcanic glass and bone white. Reads cleanly on a phone in sunlight.",
    // Applied through the board-skin preference; see lib/store/gates.ts.
    kind: "cosmetic",
    priceMinor: 299,
    currency: "USD",
    grants: [ENTITLEMENTS.skinObsidian],
    benefits: ["Applies to every board", "Yours permanently"],
  },
  {
    slug: "skin-ivory",
    name: "Ivory board skin",
    blurb: "Warm ivory with a deep walnut frame — the classic table, on a sphere.",
    kind: "cosmetic",
    priceMinor: 299,
    currency: "USD",
    grants: [ENTITLEMENTS.skinIvory],
    benefits: ["Applies to every board", "Yours permanently"],
  },

  /* --------------------------------- Tools ------------------------ */
  {
    slug: "studio-pro",
    name: "Creation Station Pro",
    blurb:
      "Unlimited saved designs, high-resolution 3D export and STL download for your own printer.",
    kind: "tool",
    priceMinor: 1499,
    currency: "USD",
    grants: [ENTITLEMENTS.studioPro],
    /* "Marketplace publishing" was removed: the designer licensing
     * marketplace is behind FEATURE_LICENSING_MARKETPLACE, which is off
     * until counsel signs the licence template. "Unlimited designs" was
     * removed because there is no design limit on a free account. */
    benefits: [
      "STL download for your own printer",
      "High-resolution export and bundle manifest",
      "Yours permanently",
    ],
  },

  /* -------------------------------- Passes ------------------------ */
  {
    /* WITHDRAWN — ADR-0003. See lib/store/registry.ts. */
    slug: "tournament-entry-pass",
    name: "Tournament entry pass",
    blurb: "One paid-tournament entry, usable on any event you are eligible for.",
    kind: "pass",
    priceMinor: 999,
    currency: "USD",
    grants: [ENTITLEMENTS.tournamentEntry],
    quantity: 1,
    benefits: ["One paid entry, any eligible event", "Never expires"],
    withdrawn: true,
  },
  {
    /* WITHDRAWN — ADR-0003. See lib/store/registry.ts. */
    slug: "tournament-entry-pass-5",
    name: "Tournament entry passes · five",
    blurb: "Five paid-tournament entries at a sixth off.",
    kind: "pass",
    priceMinor: 3999,
    currency: "USD",
    grants: [ENTITLEMENTS.tournamentEntry],
    quantity: 5,
    benefits: ["Five paid entries", "Never expire", "Saves $10 against single passes"],
    withdrawn: true,
  },
];

const BY_SLUG = new Map(STORE_ITEMS.map((i) => [i.slug, i]));

export function getStoreItem(slug: string): StoreItem | null {
  return BY_SLUG.get(slug) ?? null;
}

/**
 * What a customer may actually buy.
 *
 * Withdrawn items are hidden, and so is anything whose entitlements are
 * not all enforced — see lib/store/registry.ts. An item that promises a
 * feature nobody built is unsellable by construction rather than
 * unsellable by someone remembering to take it down.
 */
export function listStorefront(): StoreItem[] {
  return STORE_ITEMS.filter((i) => !i.withdrawn && isSellable(i));
}

/** Everything held back, with the reason. For the admin console. */
export function listUnsellable(): StoreItem[] {
  return STORE_ITEMS.filter((i) => i.withdrawn || !isSellable(i));
}

export function membershipItems(): StoreItem[] {
  return listStorefront().filter((i) => i.kind === "membership")
    .sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0));
}

export function formatPrice(minor: number, currency: "USD" = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    }).format(minor / 100);
  } catch {
    return `$${(minor / 100).toFixed(2)}`;
  }
}

/** The membership entitlement slug for a tier number. */
export function membershipSlugForTier(tier: number): string | null {
  switch (tier) {
    case 1: return ENTITLEMENTS.clubSquire;
    case 2: return ENTITLEMENTS.clubKnight;
    case 3: return ENTITLEMENTS.clubSovereign;
    default: return null;
  }
}

export const KIND_LABELS: Record<StoreItemKind, string> = {
  membership: "Membership",
  pass: "Entry passes",
  content: "Puzzles and challenges",
  cosmetic: "Board skins",
  tool: "Creation tools",
};

export const KIND_ORDER: StoreItemKind[] = ["membership", "content", "tool", "cosmetic", "pass"];
