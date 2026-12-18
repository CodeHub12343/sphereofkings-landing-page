/* =================================================================== *
 * AI-assisted concept drafting.
 *
 * WHAT THIS IS, AND WHAT IT IS NOT
 *
 * It composes a starting paragraph for a concept from our own format
 * definitions and what an administrator types. It is a writing aid for
 * the person doing the work — not a generator of finished concepts,
 * and not a judge of anything.
 *
 * Three rules hold, and are tested:
 *
 *   1. A draft is never public and never shown to the rights holder.
 *      It lives in `concept.aiDraft` and nothing renders that field
 *      outside the admin screen.
 *   2. A draft must be read and kept by a person before it counts.
 *      Keeping it writes `aiApprovedISO` and copies the text into the
 *      concept's own note; nothing else does.
 *   3. Writing a new draft clears any previous approval, because what
 *      was approved is not what is now on the record.
 *
 * This implementation is DETERMINISTIC and local — it calls no model.
 * That is a deliberate choice, not a stub to be mistaken for one: a
 * remote model would need a key, a budget and a review of what is sent
 * about a rights holder, none of which has been agreed. The seam is
 * `composeDraft`; a model call goes there, behind the same approval
 * gate, without changing anything else.
 * =================================================================== */

import { CONCEPT_FORMATS, CATEGORIES, type ConceptFormat } from "./studio";

export const DRAFT_DISCLAIMER =
  "Assembled from our own format notes. Read it, change what is wrong, and keep it only " +
  "if it is right — nothing written here reaches the rights holder until you do.";

/** Marks text as machine-assembled wherever it is shown internally. */
export const DRAFT_PREFIX = "[draft · assembled, not yet read by a person]";

export interface DraftRequest {
  formatId: string;
  /** The rights holder, as the administrator typed it. Internal only. */
  brandName: string;
  categoryId?: string;
  /** What the administrator wants the concept to lean on. */
  angle?: string;
}

export interface Draft {
  formatId: string;
  text: string;
  /** Everything that went into it, so a reader can check the sources. */
  sources: string[];
}

function sentence(s: string): string {
  const t = s.trim().replace(/\s+/g, " ");
  if (!t) return "";
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/**
 * The seam.
 *
 * Composes from our own data only. Note what it does NOT do: it
 * invents no fact about the rights holder, quotes no character, and
 * asserts no permission. Everything it says about the brand comes from
 * what the administrator typed.
 */
export function composeDraft(req: DraftRequest): Draft | { error: string } {
  const format: ConceptFormat | undefined =
    CONCEPT_FORMATS.find((f) => f.id === req.formatId);
  if (!format) return { error: "We do not have that format." };

  const brand = req.brandName.trim();
  if (brand.length < 2) return { error: "Name the rights holder first." };

  const cat = req.categoryId
    ? CATEGORIES.find((c) => c.id === req.categoryId)
    : undefined;
  if (req.categoryId && !cat) return { error: "Unknown industry." };

  const angle = req.angle?.trim();

  const parts = [
    `${brand} · ${format.name}.`,
    sentence(format.summary),
    sentence(`For ${brand}, ${format.howBrandingWorks.replace(/\.$/, "")
      .replace(/^./, (m) => m.toLowerCase())}`),
    cat ? sentence(`${cat.blurb}`) : "",
    angle ? sentence(`The angle to pursue: ${angle}`) : "",
    sentence(
      `Suits ${format.suits.toLowerCase()}. Nothing is drawn for production, and nothing ` +
      `is shown to ${brand} until a person here has read this through`,
    ),
  ].filter(Boolean);

  const sources = [
    `format: ${format.id}`,
    cat ? `industry: ${cat.id}` : null,
    angle ? "administrator's angle" : null,
    `rights holder name as typed: ${brand}`,
  ].filter((x): x is string => !!x);

  return { formatId: format.id, text: parts.join(" "), sources };
}

/** A draft nobody has read yet. Never show this to anyone but an admin. */
export function isAwaitingHuman(c: {
  aiDraft?: unknown; aiApprovedISO?: string;
}): boolean {
  return !!c.aiDraft && !c.aiApprovedISO;
}

/**
 * May this concept's text be shown to the rights holder?
 *
 * Only when there is no unread draft on it. A concept whose text was
 * machine-assembled and not yet kept by a person is not ready to leave
 * the building.
 */
export function readyForBrand(c: {
  aiDraft?: unknown; aiApprovedISO?: string;
}): boolean {
  return !isAwaitingHuman(c);
}
