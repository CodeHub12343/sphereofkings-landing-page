/* =================================================================== *
 * The brand side of the Licensing Studio — Phase 8.
 *
 * Two separate judgements live on a concept, and keeping them apart is
 * the whole point of this file:
 *
 *   OUR licensing status  (ConceptStatus, in studio.ts)
 *     — how far the legal arrangement has got. Only an administrator
 *       sets it, and only within what the pipeline stage allows.
 *
 *   THEIR design decision (BrandDecision, here)
 *     — whether the rights holder likes the drawing. A brand pressing
 *       "approve" is saying "yes, that looks right", NOT granting a
 *       licence, and it must never move the licensing status.
 *
 * Conflating the two would let a click on a dashboard create the
 * appearance of a licence that nobody signed. `decisionGrantsLicence`
 * exists so that rule has a name, and a test.
 *
 * Pure. Safe to import anywhere.
 * =================================================================== */

export type BrandDecision =
  | "undecided"
  | "approved"
  | "changes-requested"
  | "rejected";

export const BRAND_DECISION: Record<BrandDecision, {
  label: string; meaning: string;
}> = {
  undecided: {
    label: "Not yet reviewed",
    meaning: "You have not told us what you think of this one.",
  },
  approved: {
    label: "You like this",
    meaning:
      "You have told us the design looks right. This is a design opinion, not a licence " +
      "— nothing is made or sold until an agreement is signed.",
  },
  "changes-requested": {
    label: "Changes requested",
    meaning: "You have asked us to redraw it. Tell us what to change and we will.",
  },
  rejected: {
    label: "Not for you",
    meaning: "You have told us this one is not right. We will not pursue it.",
  },
};

export const BRAND_DECISIONS = Object.keys(BRAND_DECISION) as BrandDecision[];

/**
 * The rule that keeps the two judgements apart.
 *
 * No brand decision, approval included, grants a licence or authorises
 * production. Always false, deliberately — it is a named constant of
 * the system rather than an oversight.
 */
export function decisionGrantsLicence(_d: BrandDecision): false {
  return false;
}

/* ------------------------ commercial terms ------------------------- */

/**
 * Royalty and territory records.
 *
 * These are RECORDS OF WHAT WAS AGREED, typed in by an administrator
 * after a negotiation. There are no defaults, no suggested rates and
 * no calculator: inventing a commercial term would be inventing a
 * client agreement. An empty terms record means nothing is agreed, and
 * the dashboard says exactly that.
 */
export interface RoyaltyTerm {
  /** Free text, e.g. "8% of net receipts". Never computed by us. */
  rate: string;
  /** What the rate applies to, in the parties' own words. */
  basis: string;
  /** e.g. "quarterly". */
  reportingCadence?: string;
  note?: string;
}

export interface TerritoryTerm {
  /** e.g. "United States and Canada". Free text; no country list is assumed. */
  territory: string;
  exclusive: boolean;
  /** ISO date, or absent when open-ended. */
  startsISO?: string;
  endsISO?: string;
  note?: string;
}

export interface CommercialTerms {
  royalties: RoyaltyTerm[];
  territories: TerritoryTerm[];
  /** Set only when an agreement is actually executed. */
  agreementSignedISO?: string;
  agreementReference?: string;
  updatedISO: string;
  updatedBy: string;
}

export function emptyTerms(by: string): CommercialTerms {
  return { royalties: [], territories: [], updatedISO: new Date().toISOString(), updatedBy: by };
}

/** True only where something has actually been recorded. */
export function hasTerms(t: CommercialTerms | undefined): boolean {
  return !!t && (t.royalties.length > 0 || t.territories.length > 0);
}

/**
 * Terms are a record, not a claim. A terms sheet with no executed
 * agreement is a draft of a conversation, and must be labelled so.
 */
export function termsAreExecuted(t: CommercialTerms | undefined): boolean {
  return !!t?.agreementSignedISO;
}

export const TERMS_DISCLAIMER =
  "These are our notes of what has been discussed or agreed, kept so both sides are " +
  "looking at the same thing. They are not the agreement itself, and nothing here " +
  "takes effect until a licensing agreement is signed.";

/* --------------------------- brand assets -------------------------- */

/** Something the rights holder sent us: a logo, a style guide, artwork. */
export interface BrandAsset {
  id: string;
  filename: string;
  url: string;
  contentType: string;
  bytes: number;
  uploadedISO: string;
  uploadedBy: string;
  note?: string;
}

export const ASSET_MAX_BYTES = 25 * 1024 * 1024;

export const ASSET_TYPES = [
  "image/png", "image/jpeg", "image/webp", "image/svg+xml",
  "application/pdf", "application/zip",
];

export function assetAccepted(contentType: string, bytes: number): string | null {
  if (!ASSET_TYPES.includes(contentType)) {
    return "We can take PNG, JPEG, WebP, SVG, PDF or ZIP.";
  }
  if (bytes <= 0) return "That file is empty.";
  if (bytes > ASSET_MAX_BYTES) {
    return `That file is larger than ${Math.round(ASSET_MAX_BYTES / 1024 / 1024)} MB.`;
  }
  return null;
}

/* ------------------------- dashboard summary ----------------------- */

export interface ConceptView {
  formatId: string;
  decision: BrandDecision;
  /** What the brand said when asking for changes. */
  feedback?: string;
}

export function decisionTally(concepts: ConceptView[]): Record<BrandDecision, number> {
  const out: Record<BrandDecision, number> =
    { undecided: 0, approved: 0, "changes-requested": 0, rejected: 0 };
  for (const c of concepts) out[c.decision] += 1;
  return out;
}

/**
 * What the dashboard should say at the top.
 *
 * Never "congratulations, you are licensed" — the dashboard reports
 * design progress, and says in plain words that it is not a licence.
 */
export function dashboardHeadline(
  concepts: ConceptView[], total: number,
): string {
  const t = decisionTally(concepts);
  const reviewed = concepts.length - t.undecided;
  if (concepts.length === 0) {
    return "We have not drawn anything for you yet.";
  }
  if (reviewed === 0) {
    return `${concepts.length} of ${total} concepts drawn. None reviewed by you yet.`;
  }
  return `${concepts.length} of ${total} drawn · ${t.approved} you like · ` +
         `${t["changes-requested"]} to redraw · ${t.rejected} set aside.`;
}
