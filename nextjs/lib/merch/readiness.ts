/* Print-on-demand launch readiness — the pure half.
 *
 * Merch is the only thing on this platform that produces a physical
 * object at a stranger's address, paid for in advance. The mistakes are
 * correspondingly concrete: a parcel printed with artwork that does not
 * exist, a tax nobody collected, a sample nobody looked at.
 *
 * The plan's Phase 8 gate is "Printful account, artwork, and the tax
 * position confirmed", and "keep POD_DRY_RUN=1 until a physical sample
 * of each product has been inspected". Both of those were instructions
 * to a human that nothing checked. This file turns them into state the
 * code reads, and lib/merch/conformance.test.mjs checks the parts that
 * can be checked from the repository — including whether the print
 * files and product photographs are actually there.
 *
 * Pure module: no database, no "server-only", no network. It reads an
 * env snapshot passed in, so the suite can exercise every combination
 * without setting variables.
 */

/* ======================= how orders are submitted ================== *
 *
 * The bug this replaces: `POD_DRY_RUN === "1"` meant that setting
 * PRINTFUL_API_KEY without also remembering the flag **confirmed real
 * orders for print immediately**. A safety setting you have to switch
 * on is backwards — the plan's own §6 says every feature that touches
 * money ships dark, and this one shipped lit.
 *
 * So the default with a live key is DRY RUN, and going live needs an
 * explicit, separate opt-in that also requires the tax question to have
 * been answered. There is no way to reach "live" by forgetting
 * something.
 * ===================================================================== */

export type PodOrderMode =
  /** No provider key: the local mock runs the whole lifecycle. */
  | "mock"
  /** Live key, orders created as DRAFTS at the printer. Nothing prints. */
  | "dry-run"
  /** Live key plus explicit opt-in: orders are confirmed for print. */
  | "live";

export interface PodEnv {
  PRINTFUL_API_KEY?: string;
  PRINTFUL_STORE_ID?: string;
  POD_WEBHOOK_SECRET?: string;
  /** The explicit opt-in. Anything other than "1" keeps dry run. */
  POD_LIVE_ORDERS?: string;
  /** Who collects and remits sales tax / VAT. Must be set to go live. */
  POD_TAX_POSITION?: string;
  /** Legacy. Honoured only to force dry run; it can never enable live. */
  POD_DRY_RUN?: string;
}

export type TaxPosition =
  /** The printer is merchant of record and remits in its jurisdictions. */
  | "provider-remits"
  /** We are merchant of record: we must collect and remit ourselves. */
  | "we-remit";

export const TAX_POSITIONS: readonly TaxPosition[] = ["provider-remits", "we-remit"];

export function taxPosition(env: PodEnv): TaxPosition | null {
  const v = (env.POD_TAX_POSITION ?? "").trim();
  return (TAX_POSITIONS as readonly string[]).includes(v) ? (v as TaxPosition) : null;
}

/**
 * The reasons a live key is still not placing real orders. Empty means
 * `podOrderMode` returns "live".
 */
export function liveBlockers(env: PodEnv): string[] {
  const out: string[] = [];
  if (!env.PRINTFUL_API_KEY) out.push("PRINTFUL_API_KEY is not set, so the mock provider is used.");
  if (env.POD_DRY_RUN === "1") out.push("POD_DRY_RUN=1 is set, which forces draft orders.");
  if (env.POD_LIVE_ORDERS !== "1") {
    out.push(
      "POD_LIVE_ORDERS=1 is not set. Real printing is an explicit opt-in, taken only after a " +
      "physical sample of every product has been inspected.",
    );
  }
  if (!taxPosition(env)) {
    out.push(
      "POD_TAX_POSITION is not set to \"provider-remits\" or \"we-remit\". Who collects sales tax " +
      "and VAT has to be a recorded answer before a real parcel is sold.",
    );
  }
  if (!env.POD_WEBHOOK_SECRET) {
    out.push(
      "POD_WEBHOOK_SECRET is not set, so no status webhook can be verified and a customer would " +
      "never be told their order shipped.",
    );
  }
  return out;
}

export function podOrderMode(env: PodEnv): PodOrderMode {
  if (!env.PRINTFUL_API_KEY) return "mock";
  return liveBlockers(env).length === 0 ? "live" : "dry-run";
}

/** True when an order sent to the provider must be created as a draft. */
export function submitAsDraft(env: PodEnv): boolean {
  return podOrderMode(env) !== "live";
}

/* ========================== the launch gates ======================= *
 *
 * Each gate is either checkable from the repository — in which case the
 * conformance suite checks it — or it is a thing a person has to do and
 * then record. Nothing here is checked by being believed.
 * ===================================================================== */

export interface Gate {
  id: string;
  what: string;
  /** "repo" gates are asserted by the suite; "human" gates are recorded. */
  kind: "repo" | "human";
  note: string;
}

export const LAUNCH_GATES: readonly Gate[] = [
  {
    id: "print-files",
    what: "Every product's print file exists in the repository.",
    kind: "repo",
    note:
      "printFileUrl is sent to the printer as an absolute URL. A missing file is a 404 at the " +
      "printer, which means either a rejected order or — worse — a blank garment.",
  },
  {
    id: "photography",
    what: "Every product has a photograph.",
    kind: "repo",
    note: "A missing image is a broken picture on a page asking for $28.",
  },
  {
    id: "variants-mapped",
    what: "Every variant carries the provider's variant id.",
    kind: "repo",
    note:
      "An unmapped variant is unsellable by construction — priceMerchBasket refuses it and the " +
      "storefront shows it unavailable — so this gate is about completeness, not safety.",
  },
  {
    id: "sample-inspected",
    what: "A physical sample of every product has been inspected.",
    kind: "human",
    note:
      "Recorded by setting POD_LIVE_ORDERS=1, which is the only thing that turns draft orders " +
      "into printed ones. Nobody can inspect a sample on behalf of the code.",
  },
  {
    id: "tax-position",
    what: "Who collects and remits sales tax and VAT is a recorded answer.",
    kind: "human",
    note:
      "POD_TAX_POSITION. Until Phase 8 the code simply assumed the printer was merchant of " +
      "record and charged the customer zero tax, in a comment, with nobody having confirmed it.",
  },
  {
    id: "webhook-secret",
    what: "POD_WEBHOOK_SECRET is set so status webhooks can be verified.",
    kind: "human",
    note: "Without it a customer is never told their parcel shipped.",
  },
];

/* ===================== what the catalog needs ====================== */

export interface AssetNeed {
  /** Path under nextjs/public, as the catalog writes it. */
  publicPath: string;
  /** Which product needs it, for the error message. */
  productSlug: string;
  kind: "print-file" | "photograph";
}

/** Every asset the catalog promises, so the suite can look for them. */
export function requiredAssets(
  products: ReadonlyArray<{ slug: string; image: string; printFileUrl?: string;
    variants: ReadonlyArray<{ printFileUrl?: string }> }>,
): AssetNeed[] {
  const out: AssetNeed[] = [];
  const seen = new Set<string>();
  const add = (publicPath: string, productSlug: string, kind: AssetNeed["kind"]) => {
    if (!publicPath || publicPath.startsWith("http")) return;
    const key = `${kind}:${publicPath}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ publicPath, productSlug, kind });
  };
  for (const p of products) {
    add(p.image, p.slug, "photograph");
    if (p.printFileUrl) add(p.printFileUrl, p.slug, "print-file");
    for (const v of p.variants) {
      if (v.printFileUrl) add(v.printFileUrl, p.slug, "print-file");
    }
  }
  return out;
}

export interface MappingReport {
  total: number;
  mapped: number;
  unmapped: number;
  /** Products with no sellable variant at all. */
  unsellableProducts: string[];
}

export function mappingReport(
  products: ReadonlyArray<{ slug: string; variants: ReadonlyArray<{ providerVariantId: string }> }>,
): MappingReport {
  let total = 0;
  let mapped = 0;
  const unsellableProducts: string[] = [];
  for (const p of products) {
    let any = false;
    for (const v of p.variants) {
      total += 1;
      if (v.providerVariantId.trim().length > 0) { mapped += 1; any = true; }
    }
    if (!any) unsellableProducts.push(p.slug);
  }
  return { total, mapped, unmapped: total - mapped, unsellableProducts };
}

/* ============================== the tax ============================ *
 *
 * `taxMinor` on a merch order was hard-coded to zero with a comment
 * asserting the provider remits. That may well be the right answer —
 * but it was an assumption written as a fact, and the whole point of
 * this phase's gate was to go and ask.
 *
 * So: zero stays, because we have no tax engine and must not invent a
 * rate — but it is now zero *because the recorded position says so*,
 * and an unanswered position stops real orders instead of quietly
 * shipping them tax-free.
 * ===================================================================== */

/**
 * No tax engine is wired, so nothing is added at checkout and the
 * figure is never derived from the subtotal. Under "provider-remits"
 * that is correct. Under "we-remit" it means the business absorbs the
 * tax until Stripe Tax (or equivalent) is connected — which is why
 * `taxWarning` says so loudly instead of letting it pass.
 */
export const HAS_TAX_ENGINE = false;
export const TAX_MINOR = 0;

export function taxWarning(env: PodEnv): string | null {
  const pos = taxPosition(env);
  if (pos === null) {
    return "No tax position is recorded for print-on-demand, so real orders are held as drafts.";
  }
  if (pos === "we-remit") {
    return (
      "The recorded tax position is \"we-remit\", but no tax is calculated or added at checkout " +
      "and no tax engine is connected. Every sale is therefore under-collected. Connect Stripe " +
      "Tax before selling into a jurisdiction where we are registered."
    );
  }
  return null;
}

/** Customer-facing line for the checkout, matching the recorded position. */
export function taxLineFor(env: PodEnv): string {
  return taxPosition(env) === "we-remit"
    ? "Tax is included in the price shown."
    : "Any sales tax or VAT is handled by the printer in the country your order ships from.";
}

/* ==================== provider status mapping ===================== *
 *
 * Pure, and kept here rather than in the server-only adapter so the
 * conformance suite can check it. A wrong mapping emails a customer
 * tracking for a parcel that does not exist, or never tells them about
 * one that does — so an unrecognised status must never be optimistic.
 * ===================================================================== */

export type PodOrderStatusName =
  | "draft" | "submitted" | "in-production" | "shipped" | "delivered"
  | "cancelled" | "failed";

export function mapPrintfulStatus(s: string): PodOrderStatusName {
  switch (s) {
    case "draft": return "draft";
    case "pending":
    case "onhold": return "submitted";
    case "inprocess":
    case "in_process": return "in-production";
    case "partial":
    case "fulfilled": return "shipped";
    case "delivered": return "delivered";
    case "canceled":
    case "cancelled": return "cancelled";
    case "failed": return "failed";
    // Anything we do not recognise is treated as "the printer has it"
    // and nothing more. Never shipped, never delivered.
    default: return "submitted";
  }
}
