/* The free tier, and what a membership actually buys — the pure half.
 *
 * content/rules/DECISIONS-PENDING.md item 12, adopted 2026-11-30:
 * eleven of the thirteen entitlements in the catalog were read by no
 * code at all, so a customer who bought "Unlimited daily puzzles at
 * every depth" received a database row and no change in the product.
 * The recommended option was (a) — build the gates — and this is the
 * free tier those gates are measured against.
 *
 * The product decision inside it: **how many puzzles a day is free?**
 * Three, and they are the three that matter — the shared daily at any
 * depth, plus two of your own choosing. Enough that a free player has
 * a real game every day and can lose one to a misclick; few enough
 * that someone who plays puzzles for an hour an evening is being asked
 * to pay for the hour, not for the game.
 *
 * Pure module: no database, no "server-only", so the storefront, the
 * routes and lib/store/conformance.test.mjs read one table.
 *
 * If this file disagrees with the decision log, this file is wrong.
 */

/* ========================= the daily puzzle ======================== */

/** Puzzles a free account may complete per UTC day. */
export const FREE_PUZZLES_PER_DAY = 3;

/**
 * The shared daily puzzle is **never** counted against the free limit.
 * It is the same board for every player worldwide and the thing the
 * leaderboard is built on; charging for it would make the leaderboard a
 * paid leaderboard, which is a different product.
 */
export const DAILY_PUZZLE_IS_ALWAYS_FREE = true;

export interface PuzzleQuotaInput {
  /** Entitlements live on the account right now. */
  entitlements: readonly string[];
  /** Non-daily puzzles already completed today. */
  solvedToday: number;
  /** Whether the submission is the shared daily puzzle. */
  isDaily: boolean;
}

export interface PuzzleQuotaVerdict {
  allowed: boolean;
  /** Null when unlimited. */
  remaining: number | null;
  message?: string;
  remedyHref?: string;
}

export function puzzleQuota(input: PuzzleQuotaInput): PuzzleQuotaVerdict {
  if (input.isDaily && DAILY_PUZZLE_IS_ALWAYS_FREE) {
    return { allowed: true, remaining: null };
  }
  if (input.entitlements.includes("feature.unlimited-puzzles")) {
    return { allowed: true, remaining: null };
  }
  const remaining = Math.max(0, FREE_PUZZLES_PER_DAY - input.solvedToday);
  if (remaining > 0) return { allowed: true, remaining };
  return {
    allowed: false,
    remaining: 0,
    message:
      `You have finished your ${FREE_PUZZLES_PER_DAY} free puzzles for today. ` +
      "Today's shared daily puzzle is always free, and your count resets at midnight UTC.",
    remedyHref: "/store#club-knight-month",
  };
}

/* ========================= post-game analysis ====================== *
 *
 * The second thing the memberships promised and the platform did not
 * have. "Analysis" here is honest about what it is: the engine already
 * evaluates positions to play against you, so the same evaluation can
 * be replayed over a finished game to show where it turned. It is not
 * a commentary engine and the copy does not claim one.
 * ===================================================================== */

export const ANALYSIS_ENTITLEMENT = "feature.advanced-analysis";

/** Moves either side of the biggest swing that a free account can see. */
export const FREE_ANALYSIS_MOVES = 0;

export function canAnalyse(entitlements: readonly string[]): boolean {
  return entitlements.includes(ANALYSIS_ENTITLEMENT);
}

/* ============================ board skins ========================== *
 *
 * Two $2.99 items depended on a skin system that did not exist:
 * BoardSkin.tsx was one hard-coded palette with no selection and no
 * stored preference.
 * ===================================================================== */

export type SkinId = "classic" | "obsidian" | "ivory" | "aurum";

export const DEFAULT_SKIN: SkinId = "classic";

export const SKIN_IDS: readonly SkinId[] = ["classic", "obsidian", "ivory", "aurum"];

export const SKIN_LABELS: Record<SkinId, string> = {
  classic: "Classic",
  obsidian: "Obsidian",
  ivory: "Ivory",
  aurum: "Aurum",
};

/** The entitlement each skin needs. `classic` is free to everyone. */
export const SKIN_ENTITLEMENT: Record<SkinId, string | null> = {
  classic: null,
  obsidian: "skin.obsidian",
  ivory: "skin.ivory",
  aurum: "skin.aurum",
};

export function isSkinId(value: unknown): value is SkinId {
  return typeof value === "string" && (SKIN_IDS as readonly string[]).includes(value);
}

export function ownsSkin(entitlements: readonly string[], skin: SkinId): boolean {
  const needed = SKIN_ENTITLEMENT[skin];
  return needed === null || entitlements.includes(needed);
}

/**
 * The skin a board should render. Falls back to the default rather than
 * refusing: a player whose Aurum skin came with a membership that has
 * since lapsed sees the classic board, not an error.
 */
export function effectiveSkin(
  entitlements: readonly string[],
  preferred: string | undefined | null,
): SkinId {
  if (!isSkinId(preferred)) return DEFAULT_SKIN;
  return ownsSkin(entitlements, preferred) ? preferred : DEFAULT_SKIN;
}

export function availableSkins(entitlements: readonly string[]): SkinId[] {
  return SKIN_IDS.filter((s) => ownsSkin(entitlements, s));
}

/* ========================= priority support ======================== *
 *
 * An operational promise, so it is enforced the only way code honestly
 * can: a support request or report from a paying member is marked and
 * jumps the queue, and the commitment is a number in one place rather
 * than a sentence on a sales page.
 *
 * It does NOT jump ahead of child-safety or live-call reports. Nothing
 * bought on this platform buys priority over a child's safety, and the
 * ordering below says so in code.
 * ===================================================================== */

export const PRIORITY_SUPPORT_ENTITLEMENT = "feature.priority-support";

/** Hours to a first human reply, by tier. */
export const SUPPORT_RESPONSE_HOURS = { member: 24, standard: 72 } as const;

export function hasPrioritySupport(entitlements: readonly string[]): boolean {
  return entitlements.includes(PRIORITY_SUPPORT_ENTITLEMENT);
}

export function supportTargetHours(entitlements: readonly string[]): number {
  return hasPrioritySupport(entitlements)
    ? SUPPORT_RESPONSE_HOURS.member
    : SUPPORT_RESPONSE_HOURS.standard;
}

/**
 * Whether a paying member's report should be lifted one step up the
 * moderation queue. Never into the urgent lane: that lane is
 * child-safety and live A/V, and it is not for sale.
 */
export function supportLiftsPriority(
  entitlements: readonly string[],
  currentPriority: "low" | "normal" | "high" | "urgent",
): "low" | "normal" | "high" | "urgent" {
  if (!hasPrioritySupport(entitlements)) return currentPriority;
  if (currentPriority === "low") return "normal";
  if (currentPriority === "normal") return "high";
  return currentPriority;  // "high" and "urgent" are never bought into
}

/* ====================== the palettes themselves ==================== */

export interface BoardPalette {
  squareLight: string;
  squareDark: string;
  squareDarkStripe: string;
  seam: string;
  selected: string;
  legalMove: string;
  captureMove: string;
  frame: string;
  framePolish: string;
  stage: string;
}

/* The classic board — the physical product's own colours, and what
 * every account gets for nothing. */
export const SKIN: BoardPalette = {
  squareLight: "#f1ecde",       // ivory, matches the physical white squares
  squareDark: "#171310",        // deep onyx
  squareDarkStripe: "#1f1813",  // subtle shade for depth
  seam: "#f0c040",              // gold wrap-around seam
  selected: "#f0c040",
  legalMove: "rgba(79, 176, 125, 0.55)",
  captureMove: "rgba(239, 68, 97, 0.6)",
  frame: "#c9a227",
  framePolish: "#f0c040",
  stage: "#0a0806",
};

/* The purchasable skins (lib/store/gates.ts). Before these existed the
 * store sold two board skins against a single hard-coded palette, with
 * no selection, no stored preference and no way to apply one — so the
 * $2.99 bought a database row and nothing else. */
export const BOARD_PALETTES: Record<string, BoardPalette> = {
  classic: SKIN,
  obsidian: {
    ...SKIN,
    squareLight: "#e8e4dc",     // bone white
    squareDark: "#0c0c0e",      // volcanic glass
    squareDarkStripe: "#14141a",
    seam: "#7fb3ff",
    selected: "#7fb3ff",
    frame: "#5a6472",
    framePolish: "#9fb0c4",
    stage: "#07070a",
  },
  ivory: {
    ...SKIN,
    squareLight: "#f7f1e3",     // warm ivory
    squareDark: "#3f2a19",      // deep walnut
    squareDarkStripe: "#4a3220",
    seam: "#b98b4e",
    selected: "#d9a85f",
    frame: "#7a5433",
    framePolish: "#b98b4e",
    stage: "#160f08",
  },
  aurum: {
    ...SKIN,
    squareLight: "#f6e7bd",     // pale gold
    squareDark: "#1a1407",
    squareDarkStripe: "#241b0b",
    seam: "#ffd76a",
    selected: "#ffd76a",
    frame: "#d8a93a",
    framePolish: "#ffe9a3",
    stage: "#0c0903",
  },
};

/**
 * The palette for a skin id, falling back to the classic board.
 *
 * Falls back rather than refusing: a player whose Aurum skin came with
 * a membership that has since lapsed sees the classic board, not an
 * error. `effectiveSkin` in lib/store/gates.ts does the entitlement
 * check before this is called.
 */
export function paletteFor(skinId: string | undefined | null): BoardPalette {
  return (skinId && BOARD_PALETTES[skinId]) || SKIN;
}
