/* What each entitlement actually does — and whether it may be sold.
 *
 * The store takes real money and grants an entitlement row. That is
 * only honest if something, somewhere, reads the row. Before this file
 * existed, eleven of the thirteen entitlements in the catalog were read
 * by **nothing**: a buyer of "Unlimited daily puzzles at every depth"
 * received a database record and no change in the product they were
 * using. Three items also promised things the governing documents rule
 * out — a mode `content/rules/other-modes.md` says is "not planned for
 * the digital platform", and entries to the paid tournaments ADR-0003
 * forbids.
 *
 * So this is the registry, and it is deliberately the kind of thing
 * that is embarrassing to write and impossible to argue with: every
 * entitlement declares where it is enforced, or declares that it is
 * not. An item whose entitlements are not all enforced is **unsellable
 * by construction** — it never reaches the storefront and checkout
 * refuses it. The same pattern the plan already uses for unmapped
 * print-on-demand variants.
 *
 * Pure module — no database, no "server-only" — so the storefront, the
 * checkout route and lib/store/conformance.test.mjs all read one table.
 *
 * To make something sellable: build the gate, point `enforcedAt` at it,
 * set the status to "enforced". Not the other way round.
 */

/* Keys are the entitlement slugs declared in lib/store/catalog.ts.
 * They are written out literally rather than imported, so the catalog
 * can read this registry without an import cycle. The conformance suite
 * asserts that every entitlement in the catalog has a record here and
 * that this file invents none — so the two cannot drift apart. */

export type EnforcementStatus =
  /** Something reads this entitlement and behaviour changes. Sellable. */
  | "enforced"
  /** The feature does not exist yet. Not sellable at any price. */
  | "not-built"
  /** Built, but a governing document forbids selling it. Not sellable. */
  | "blocked-by-governance";

export interface EnforcementRecord {
  status: EnforcementStatus;
  /** Files that read the entitlement. Required when "enforced". */
  enforcedAt: string[];
  /** Why it is not sellable, in words a non-engineer can act on. */
  note: string;
  /** The document that settles it, where one does. */
  governedBy?: string;
}

export const ENTITLEMENT_ENFORCEMENT: Record<string, EnforcementRecord> = {
  /* ------------------------------ enforced ------------------------- */

  "feature.studio-pro": {
    status: "enforced",
    enforcedAt: ["app/api/creation-station/designs/[id]/export/route.ts"],
    note:
      "STL and bundle-manifest download from the Creation Station is Pro-only. The in-browser " +
      "designer, saving and sharing stay free.",
  },

  "club.knight": {
    status: "enforced",
    enforcedAt: ["lib/store/entitlements.ts (membershipBadge)", "app/u/[username]/page.tsx"],
    note: "The club chip on a public profile. A badge is a real thing to buy — it is visible.",
  },

  "club.sovereign": {
    status: "enforced",
    enforcedAt: ["lib/store/entitlements.ts (membershipBadge)", "app/u/[username]/page.tsx"],
    note: "As Knight, at the higher tier.",
  },

  /* ------------------------------ not built ------------------------ */

  "feature.unlimited-puzzles": {
    status: "enforced",
    enforcedAt: [
      "lib/store/gates.ts (puzzleQuota)",
      "app/api/games/spherical-puzzle/solve/route.ts",
    ],
    note:
      "A free account scores three puzzles a day; the shared daily puzzle is always free and " +
      "never counted, because the leaderboard is built on it. A build is always verified and " +
      "always shown — the quota limits scoring it, not finishing it.",
  },

  "feature.advanced-analysis": {
    status: "enforced",
    enforcedAt: ["lib/games/analysis.ts", "app/api/matches/[id]/analysis/route.ts"],
    note:
      "Material balance per move and where it turned, derived exactly from the state stored after " +
      "each ply. Not a commentary engine, and the card does not claim one.",
  },

  "feature.priority-support": {
    status: "enforced",
    enforcedAt: ["lib/store/gates.ts (supportLiftsPriority)", "lib/trust/reports.ts"],
    note:
      "A member's report is lifted one step up the moderation queue, and a 24-hour first-reply " +
      "target replaces 72. It never reaches the urgent lane: that is child-safety and live A/V, " +
      "and it is not for sale.",
  },

  "feature.ad-free": {
    status: "not-built",
    enforcedAt: [],
    note:
      "There are no advertisements or promotional interruptions anywhere on the platform, so " +
      "there is nothing for this to remove. Charging to turn off something that is already off " +
      "is not a product.",
  },

  "skin.obsidian": {
    status: "enforced",
    enforcedAt: [
      "components/game/BoardSkin.tsx (BOARD_PALETTES)",
      "app/api/account/board-skin/route.ts",
    ],
    note:
      "Volcanic glass and bone white. Selecting a skin checks the entitlement, and a board falls " +
      "back to the classic palette if the entitlement later lapses.",
  },

  "skin.ivory": {
    status: "enforced",
    enforcedAt: [
      "components/game/BoardSkin.tsx (BOARD_PALETTES)",
      "app/api/account/board-skin/route.ts",
    ],
    note: "Warm ivory with a deep walnut frame.",
  },

  "skin.aurum": {
    status: "enforced",
    enforcedAt: [
      "components/game/BoardSkin.tsx (BOARD_PALETTES)",
      "app/api/account/board-skin/route.ts",
    ],
    note: "Pale gold, members only. Granted by the Sovereign membership.",
  },

  "club.squire": {
    status: "not-built",
    enforcedAt: [],
    note: "No Squire tier is sold and nothing grants it. Kept so a legacy grant still resolves.",
  },

  /* ------------------------ blocked by governance ------------------ */

  "feature.challenge-expansion": {
    status: "blocked-by-governance",
    enforcedAt: [],
    note:
      "Expanded Sphere Challenges is \"not planned for the digital platform\", reaffirmed by the " +
      "owner on 2026-11-25 after a digital ladder was built in error and removed. The store was " +
      "still selling the Crown tier for $3.99 and listing the ladder as a membership benefit.",
    governedBy: "content/rules/other-modes.md §4",
  },

  "credit.tournament-entry": {
    status: "blocked-by-governance",
    enforcedAt: ["lib/store/entitlements.ts (spendTournamentPass)"],
    note:
      "A paid-tournament entry pass, for paid tournaments that cannot ship. ADR-0003 requires " +
      "legal review per jurisdiction, written Stripe approval for prize contests and a tax " +
      "workflow first — and warns that a Stripe suspension over prize-contest processing would " +
      "freeze the shop's revenue too. Selling entries to an event that cannot exist is the worst " +
      "version of that risk: it takes the money up front.",
    governedBy: "content/adr/0003-tournaments-free-only.md",
  },
};

/* ====================== the sellability rule ======================= */

export function enforcementFor(slug: string): EnforcementRecord {
  return (
    ENTITLEMENT_ENFORCEMENT[slug] ?? {
      status: "not-built",
      enforcedAt: [],
      note:
        "This entitlement is not in the enforcement registry. An unregistered entitlement is " +
        "treated as unbuilt, because nobody has said what it does.",
    }
  );
}

export function isEnforced(slug: string): boolean {
  return enforcementFor(slug).status === "enforced";
}

export interface SellabilityVerdict {
  sellable: boolean;
  /** Entitlement slugs that are not enforced, with their reasons. */
  blockers: Array<{ slug: string; status: EnforcementStatus; note: string; governedBy?: string }>;
}

/**
 * An item is sellable only if **every** entitlement it grants is
 * enforced. Not most of them — a $4.99 membership that delivers one of
 * five promised benefits is still a product that does not do what the
 * card says.
 */
export function sellability(item: { slug: string; grants: string[] }): SellabilityVerdict {
  const blockers = item.grants
    .map((slug) => ({ slug, ...enforcementFor(slug) }))
    .filter((e) => e.status !== "enforced")
    .map(({ slug, status, note, governedBy }) => ({ slug, status, note, governedBy }));
  return { sellable: blockers.length === 0, blockers };
}

export function isSellable(item: { slug: string; grants: string[] }): boolean {
  return sellability(item).sellable;
}

/** The message a checkout refusal gives. Never names the internals. */
export const NOT_SELLABLE_MESSAGE =
  "That item is not on sale at the moment. Nothing has been charged.";

/* ======================= the renewal promise ======================= *
 *
 * Phase 7's gate includes confirming the "fixed-length pass, never
 * auto-renews" promise. It is asserted here so the suite can hold it:
 * a membership is a pass with a duration, bought once. There is no
 * Stripe subscription, no saved mandate and no renewal charge — if a
 * player wants another month they buy another month.
 * ===================================================================== */

export const MEMBERSHIPS_AUTO_RENEW = false;

export const RENEWAL_PROMISE =
  "A membership is a fixed-length pass. It does not renew automatically and nothing is saved to " +
  "charge you again.";
