/* Non-cash prizes — the launch prize model.
 *
 * content/adr/0003-tournaments-free-only.md is **Accepted** and says,
 * in terms:
 *
 *   "Prizes at launch are non-monetary: free physical product, discount
 *    codes against the shop, championship titles, badges on profiles,
 *    and inclusion on the public champions page."
 *
 *   "The 'Prizes' section on tournament listings only lists non-cash
 *    prizes until paid comp is approved."
 *
 * Before this file there was nowhere to put any of that. A tournament
 * could carry a cash `prizePoolMinor` and a free-text
 * `prizeDescription`, and the payout ledger produced **nothing at all**
 * for an event with no cash pool — so the champion of a free event got
 * a `championPlayerId` and no prize record, no notification and no
 * fulfilment task. The five things the ADR actually promises had no
 * representation in the system that was supposed to deliver them.
 *
 * Pure module — no database, no "server-only" — so the listing page,
 * the generated rules document and the server all read the same table,
 * and lib/tournaments/conformance.test.mjs can check it against the
 * ADR clause by clause.
 *
 * If this file disagrees with ADR-0003, this file is wrong.
 */

/* ===================== what a prize may be ========================= *
 *
 * Exactly the five kinds ADR-0003 lists, and nothing else. A sixth kind
 * is a decision for the owner, not a convenience for a developer: the
 * reason this list is short is that every entry on it is something the
 * business can actually hand over without a legal review.
 * ===================================================================== */

export type AwardKind =
  | "product"        // free physical product from the shop
  | "discount-code"  // a code against the shop
  | "title"          // championship title, shown on the profile
  | "badge"          // profile badge
  | "champion-page";  // placement on the public champions page

export const AWARD_KINDS: readonly AwardKind[] = [
  "product", "discount-code", "title", "badge", "champion-page",
];

export const AWARD_LABELS: Record<AwardKind, string> = {
  product: "Free product",
  "discount-code": "Shop discount code",
  title: "Championship title",
  badge: "Profile badge",
  "champion-page": "Champions page placement",
};

/**
 * Kinds that need a human to hand something over. The other three are
 * granted by the platform the moment the ledger is built.
 *
 * This split is the whole reason the ledger exists for free events: a
 * title appears by itself, but a T-shirt does not post itself, and an
 * unfulfilled promise with no row anywhere is how a champion ends up
 * never receiving the prize they were told about.
 */
export const FULFILMENT_KINDS: readonly AwardKind[] = ["product", "discount-code"];

/** Kinds that need a postal address before anything can be sent. */
export const SHIPPING_KINDS: readonly AwardKind[] = ["product"];

/** Kinds granted automatically, with nothing for an operator to do. */
export const AUTOMATIC_KINDS: readonly AwardKind[] = ["title", "badge", "champion-page"];

export interface Award {
  kind: AwardKind;
  /** What the winner is told they have won, in their words not ours. */
  label: string;
  /** Operator detail — SKU, code value, title string. */
  detail?: string;
}

export function needsFulfilment(kind: AwardKind): boolean {
  return FULFILMENT_KINDS.includes(kind);
}

export function needsShipping(kind: AwardKind): boolean {
  return SHIPPING_KINDS.includes(kind);
}

export function isAutomatic(kind: AwardKind): boolean {
  return AUTOMATIC_KINDS.includes(kind);
}

export function isAwardKind(value: unknown): value is AwardKind {
  return typeof value === "string" && (AWARD_KINDS as readonly string[]).includes(value);
}

/**
 * ADR-0003's central promise: nothing on this list is money.
 *
 * Shop credit, a cash-equivalent gift card, a bank transfer or a
 * "prize pool" are all cash by another name, and all of them need the
 * three things the ADR requires first — legal review per jurisdiction,
 * written Stripe approval for prize contests, and a tax workflow.
 */
export const CASH_EQUIVALENT_KINDS: readonly AwardKind[] = [
  // Deliberately empty. A discount code is a discount against our own
  // shop: it cannot be redeemed for money, cannot be transferred and
  // expires. That is the line the ADR draws, and it is why "shop
  // credit" and "gift card" are not kinds at all.
];

export function isCashEquivalent(kind: AwardKind): boolean {
  return CASH_EQUIVALENT_KINDS.includes(kind);
}

/* ====================== who may receive what ======================= *
 *
 * child-safety.md §3 and §5. A title or a badge on a 14-year-old's
 * profile is fine — they won it. A physical parcel is not the same
 * thing: it needs a postal address for a minor, which §5 minimisation
 * says we do not collect, and a delivery to a child their parent did
 * not agree to.
 *
 * So a shipping award to a minor is HELD, not refused: the win stands,
 * the prize waits for a parent. Refusing it outright would mean a child
 * can win an event and be told they get nothing.
 * ===================================================================== */

export function awardNeedsParent(kind: AwardKind, isMinor: boolean): boolean {
  return isMinor && needsShipping(kind);
}

export const PARENT_HOLD_REASON =
  "This prize is posted, so we need a parent or guardian to confirm the delivery address before we can send it.";

/* ======================== the default table ======================== *
 *
 * ADR-0003: "Non-cash prizes (free product, discounts, titles) carry
 * none of the above risk and are highly motivating at launch when the
 * audience is still forming."
 *
 * Top-heavy for the same reason the cash ladder is, and deliberately
 * three places deep at most: a promise to the top eight entrants of a
 * 32-player free event is eight parcels to post, and an operator who
 * cannot keep up turns a prize into a complaint.
 * ===================================================================== */

export interface AwardSlot {
  place: number;
  awards: Award[];
}

export function defaultAwardTable(size: number): AwardSlot[] {
  const champion: AwardSlot = {
    place: 1,
    awards: [
      { kind: "title", label: "Champion title on your profile" },
      { kind: "champion-page", label: "Your name on the champions page" },
      { kind: "product", label: "A free Sphere of Kings set" },
    ],
  };
  const runnerUp: AwardSlot = {
    place: 2,
    awards: [
      { kind: "badge", label: "Finalist badge on your profile" },
      { kind: "discount-code", label: "A shop discount code" },
    ],
  };
  const third: AwardSlot = {
    place: 3,
    awards: [{ kind: "badge", label: "Semi-finalist badge on your profile" }],
  };

  if (size <= 4) return [champion, runnerUp];
  return [champion, runnerUp, third];
}

export function awardTableIsValid(table: AwardSlot[]): boolean {
  if (table.length === 0) return false;
  const places = new Set(table.map((s) => s.place));
  if (places.size !== table.length) return false;
  if (!table.every((s) => s.place >= 1)) return false;
  if (!table.every((s) => s.awards.length > 0)) return false;
  return table.every((s) => s.awards.every((a) => isAwardKind(a.kind) && a.label.trim().length > 0));
}

/** Every place must be a real finishing position in the field. */
export function awardTableFitsField(table: AwardSlot[], size: number): boolean {
  return table.every((s) => s.place <= size);
}

/* ===================== the published prize text ==================== *
 *
 * Generated from the table rather than typed, so the listing and the
 * rules document can never promise something the ledger will not
 * produce. This is the §5 body of the generated rules for a free event.
 * ===================================================================== */

export function prizeLines(table: AwardSlot[]): string[] {
  return table
    .slice()
    .sort((a, b) => a.place - b.place)
    .map((slot) => `Place ${slot.place}: ${slot.awards.map((a) => a.label).join("; ")}.`);
}

/** The sentence that has to be true of every launch event. */
export const NO_CASH_SENTENCE =
  "There is no cash prize in this event and no entry fee. Every prize is a physical item, a shop discount, a title or a profile badge.";

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}
