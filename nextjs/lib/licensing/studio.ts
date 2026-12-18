/* =================================================================== *
 * The Licensing & Innovation Studio — public data.
 *
 * WHAT IS PUBLIC HERE, AND WHY
 *
 * Everything on the public side of this portal is Sphere of Kings' own
 * work: our ten concept formats and a taxonomy of industries. No
 * third-party brand, trademark, logo, character or likeness appears
 * publicly, and the model has nowhere to put one — a brand showcase is
 * reachable only through an unguessable private link an administrator
 * issues (Q7, and the supplied blueprint's own legal recommendation,
 * which notes that a disclaimer does not substitute for permission).
 *
 * Nothing in this portal is for sale. There is no price, no cart and
 * no checkout anywhere in it, and a test asserts that.
 *
 * Pure data and pure helpers. Safe to import from client components.
 * =================================================================== */

/** The notice that must appear on every public licensing page. */
export const IP_NOTICE_TITLE = "Intellectual property and concept development";

export const IP_NOTICE = [
  "The Sphere of Kings Licensing & Innovation Studio shows what our spherical formats " +
  "can become. Every concept shown publicly is our own original design work.",

  "We do not present any concept as endorsed by, affiliated with, sponsored by or " +
  "licensed from any third party unless a signed agreement is in place and the concept " +
  "is explicitly marked as officially licensed.",

  "All third-party trademarks, copyrights, likenesses and other intellectual property " +
  "remain with their owners. Nothing here is offered for sale. Commercial production, " +
  "distribution and marketing depend on permissions, an executed licensing agreement and " +
  "final product approval.",
];

/* ------------------------- concept formats ------------------------- */

/**
 * The ten formats we can build on a sphere.
 *
 * These are ours. A brand partner picks from them; they are not
 * brand-specific and carry no third-party IP, which is what makes them
 * safe to publish.
 */
export interface ConceptFormat {
  id: string;
  number: number;
  name: string;
  summary: string;
  /** What a licensor's IP would become in this format. */
  howBrandingWorks: string;
  /** Who tends to want it. */
  suits: string;
  accent: string;
}

export const CONCEPT_FORMATS: ConceptFormat[] = [
  {
    id: "extreme-terrain", number: 1, name: "Extreme Terrain Puzzle",
    summary:
      "A puzzle whose surface is sculpted rather than printed — mountains, buildings and " +
      "objects standing proud of the sphere, so the finished piece is as much an object " +
      "as a puzzle.",
    howBrandingWorks:
      "Landmarks, architecture or signature objects become the raised geography.",
    suits: "Places, landmarks, architecture, tourism",
    accent: "#c9a227",
  },
  {
    id: "imperial-kings-edition", number: 2, name: "Imperial Kings Edition",
    summary:
      "Our spherical chess format with a custom piece set: the same game, played on a " +
      "surface with no edges to retreat to.",
    howBrandingWorks: "Characters or figures become the sixteen pieces a side.",
    suits: "Casts of characters, teams, rosters",
    accent: "#8e6fd8",
  },
  {
    id: "royal-checkers-edition", number: 3, name: "Royal Checkers Edition",
    summary:
      "Spherical checkers — quick to learn, hard to leave alone — with a custom board " +
      "surface and pieces.",
    howBrandingWorks: "Two identities face each other across the sphere.",
    suits: "Rivalries, two-sided stories, head-to-head sport",
    accent: "#d8564f",
  },
  {
    id: "marble-maze", number: 4, name: "Marble Maze Edition",
    summary:
      "A maze that wraps the whole sphere. A single marble, a route that goes round and " +
      "over rather than across.",
    howBrandingWorks: "The route is themed; checkpoints become story beats.",
    suits: "Journeys, courses, worlds",
    accent: "#4fb07d",
  },
  {
    id: "paintable", number: 5, name: "Paintable Edition",
    summary:
      "Supplied blank or line-art, for the owner to paint. The product is finished by " +
      "whoever buys it.",
    howBrandingWorks: "An approved outline design the owner colours in.",
    suits: "Craft audiences, classrooms, families",
    accent: "#e0a94a",
  },
  {
    id: "collector", number: 6, name: "Collector's Edition",
    summary:
      "A numbered, premium-finish sphere made in a fixed run, built to be displayed " +
      "rather than packed away.",
    howBrandingWorks: "Anniversary, archive or milestone material, numbered.",
    suits: "Anniversaries, archives, limited runs",
    accent: "#bfae92",
  },
  {
    id: "takeover-strategy", number: 7, name: "Takeover Strategy Edition",
    summary:
      "A territory game on a surface with no corners and no safe edge — every border is " +
      "a front.",
    howBrandingWorks: "Territories carry the licensor's regions, teams or factions.",
    suits: "Competing groups, maps, leagues",
    accent: "#4c7ce0",
  },
  {
    id: "memory-match", number: 8, name: "Memory Match Edition",
    summary:
      "Matching pairs around a sphere, where you cannot see the whole board at once — " +
      "which is the whole point.",
    howBrandingWorks: "Pairs are drawn from products, symbols or moments.",
    suits: "Catalogues, icon sets, history",
    accent: "#d87fb0",
  },
  {
    id: "personalised", number: 9, name: "Personalised Edition",
    summary:
      "An approved design a customer finishes with their own photographs or name before " +
      "it is printed.",
    howBrandingWorks: "A fixed frame the licensor approves; the customer fills it.",
    suits: "Fan communities, gifts, memberships",
    accent: "#5fc2d8",
  },
  {
    id: "signature-display", number: 10, name: "Signature Display Edition",
    summary:
      "Not a game — a display piece, made to be the thing on the shelf people pick up.",
    howBrandingWorks: "A single sculptural statement of the licensor's identity.",
    suits: "Awards, launches, campaign pieces",
    accent: "#9c8cff",
  },
];

export const CONCEPTS_PER_BRAND = CONCEPT_FORMATS.length;

export function conceptFormat(id: string): ConceptFormat | undefined {
  return CONCEPT_FORMATS.find((c) => c.id === id);
}

/* ---------------------------- categories --------------------------- */

/**
 * The industries we are open to working with.
 *
 * Deliberately described by KIND, not by naming companies. The
 * supplied blueprint listed example targets ("Disney, Marvel, Pixar");
 * those are omitted here because naming a rights holder publicly as a
 * licensing target is the exposure Q7 is about.
 */
export interface LicensingCategory {
  id: string;
  name: string;
  /** What this kind of licensor brings to a sphere. */
  blurb: string;
}

export const CATEGORIES: LicensingCategory[] = [
  { id: "sport", name: "Sport",
    blurb: "Clubs, leagues, events and athletes — rivalries that already have two sides." },
  { id: "entertainment", name: "Film and television",
    blurb: "Studios and rights holders with casts, worlds and anniversaries to mark." },
  { id: "gaming", name: "Games and interactive",
    blurb: "Game worlds whose maps and factions translate directly onto a sphere." },
  { id: "music", name: "Music",
    blurb: "Artists, labels and festivals — tours, catalogues and milestones." },
  { id: "creators", name: "Creators and personalities",
    blurb: "Individuals with an audience that would want an object, not just merchandise." },
  { id: "automotive", name: "Automotive and transport",
    blurb: "Marques with shape, heritage and collectors who already buy models." },
  { id: "food-drink", name: "Food and drink",
    blurb: "Brands with strong iconography and a promotional calendar to fill." },
  { id: "apparel", name: "Apparel and footwear",
    blurb: "Houses with pattern, colourway and drop culture." },
  { id: "technology", name: "Technology",
    blurb: "Products and platforms with design language worth rendering in an object." },
  { id: "education", name: "Education and science",
    blurb: "Universities, museums and science organisations — a sphere is already their shape." },
  { id: "nonprofit", name: "Charities and foundations",
    blurb: "Causes needing a fundraising object people actually want to own." },
  { id: "tourism", name: "Places and tourism",
    blurb: "Cities, parks and landmarks, where terrain is the product." },
];

export function category(id: string): LicensingCategory | undefined {
  return CATEGORIES.find((c) => c.id === id);
}

/** Simple, accent-insensitive search over the taxonomy. */
export function searchCategories(q: string): LicensingCategory[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return CATEGORIES;
  return CATEGORIES.filter((c) =>
    `${c.name} ${c.blurb}`.toLowerCase().includes(needle));
}

/* ------------------------- concept statuses ------------------------ */

/**
 * Where a concept stands. Every concept carries one, publicly — a
 * visitor must never have to guess whether something is licensed.
 */
export type ConceptStatus =
  | "concept-only"
  | "licensing-pending"
  | "under-development"
  | "officially-licensed"
  | "production-approved";

export const CONCEPT_STATUS: Record<ConceptStatus, {
  label: string; meaning: string; licensed: boolean; forSale: boolean;
}> = {
  "concept-only": {
    label: "Concept only",
    meaning: "Our own design study. Not authorised for sale, and not connected to any brand.",
    licensed: false, forSale: false,
  },
  "licensing-pending": {
    label: "Licensing pending",
    meaning: "A conversation is under way. No agreement is in place and nothing is authorised.",
    licensed: false, forSale: false,
  },
  "under-development": {
    label: "Under development",
    meaning: "Development authorised in writing by the rights holder. Not yet in production.",
    licensed: true, forSale: false,
  },
  "officially-licensed": {
    label: "Officially licensed",
    meaning: "A licensing agreement has been executed.",
    licensed: true, forSale: false,
  },
  "production-approved": {
    label: "Production approved",
    meaning: "Licensed and approved for manufacture.",
    licensed: true, forSale: false,
  },
};

export const CONCEPT_STATUSES = Object.keys(CONCEPT_STATUS) as ConceptStatus[];

/** True only where an executed agreement exists. */
export function isLicensed(s: ConceptStatus): boolean {
  return CONCEPT_STATUS[s].licensed;
}

/**
 * Nothing in this portal is for sale, at any status.
 *
 * A single function so the rule has one home. Production approval
 * means a factory may run it — not that this portal sells it.
 */
export function isPurchasable(_s: ConceptStatus): false {
  return false;
}

/* ------------------------ the admin pipeline ----------------------- */

export type PipelineStage =
  | "identified"
  | "concepts-created"
  | "contacted"
  | "meeting-scheduled"
  | "negotiation"
  | "agreement-signed"
  | "production-approved";

export const PIPELINE: { id: PipelineStage; n: number; label: string; note: string }[] = [
  { id: "identified", n: 1, label: "Brand identified",
    note: "Internal only. Nothing public, nothing sent." },
  { id: "concepts-created", n: 2, label: "Concepts created",
    note: "Our design work, held privately until the rights holder has seen it." },
  { id: "contacted", n: 3, label: "Rights holder contacted",
    note: "Approach made, usually with a private showcase link." },
  { id: "meeting-scheduled", n: 4, label: "Meeting scheduled",
    note: "They are willing to talk." },
  { id: "negotiation", n: 5, label: "Licensing negotiation",
    note: "Terms, territories and royalties under discussion." },
  { id: "agreement-signed", n: 6, label: "Agreement signed",
    note: "Executed. Only now may a concept be called officially licensed." },
  { id: "production-approved", n: 7, label: "Production approved",
    note: "Cleared for manufacture under the agreement." },
];

export const PIPELINE_STAGES = PIPELINE.map((p) => p.id);

export function stageNumber(s: PipelineStage): number {
  return PIPELINE.find((p) => p.id === s)?.n ?? 0;
}

/**
 * The status a concept may carry, given how far its brand has got.
 *
 * This is the rule that stops "officially licensed" appearing before
 * anyone has signed anything — the one claim in this portal that would
 * be a lie rather than an error.
 */
export function statusAllowedAt(stage: PipelineStage, status: ConceptStatus): boolean {
  const n = stageNumber(stage);
  switch (status) {
    case "concept-only":        return true;
    case "licensing-pending":   return n >= stageNumber("contacted");
    case "under-development":   return n >= stageNumber("negotiation");
    case "officially-licensed": return n >= stageNumber("agreement-signed");
    case "production-approved": return n >= stageNumber("production-approved");
  }
}

/* ----------------------- interest collection ----------------------- */

/**
 * What a visitor is voting on.
 *
 * A vote expresses interest in a FORMAT or a CATEGORY — never in a
 * named brand, because the public side has none. Interest is not
 * approval: a test asserts the copy says so.
 */
export type InterestTarget =
  | { kind: "format"; id: string }
  | { kind: "category"; id: string }
  /**
   * One published brand's concept, as "<brandId>:<formatId>".
   *
   * This is the vote that answers "which brand concepts do you want
   * brought to life": the format and category targets above say which
   * KIND of thing people want, not which brand.
   */
  | { kind: "brand-concept"; id: string };

/** Split a brand-concept target id. Null when it is not well formed. */
export function splitBrandConcept(
  id: string,
): { brandId: string; formatId: string } | null {
  const [brandId, formatId, ...rest] = id.split(":");
  if (!brandId || !formatId || rest.length > 0) return null;
  // The format must be one of ours; the brand's existence and whether
  // it is public is a database question, answered by the route.
  if (!CONCEPT_FORMATS.some((f) => f.id === formatId)) return null;
  return { brandId, formatId };
}

/**
 * Shape-check a target.
 *
 * Synchronous, so it can only check the static taxonomy. A
 * brand-concept target passes here if it is well formed; whether that
 * brand exists and is published is checked against the database before
 * any vote is recorded.
 */
export function validInterestTarget(t: InterestTarget): boolean {
  if (t.kind === "format") return CONCEPT_FORMATS.some((f) => f.id === t.id);
  if (t.kind === "category") return CATEGORIES.some((c) => c.id === t.id);
  return splitBrandConcept(t.id) !== null;
}

export const INTEREST_DISCLAIMER =
  "Registering interest tells us what people would like to see. It is not a vote that " +
  "approves anything, it does not commit any rights holder, and it does not mean a " +
  "product will be made.";

/* ===================================================================== *
 * Brand intake helpers
 *
 * Pure string handling, kept here rather than in the collection module
 * so they can be tested without a database and without tripping
 * `import "server-only"`.
 * ===================================================================== */

/** A URL segment from a brand name. */
export function brandSlug(name: string): string {
  return name
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export interface BulkBrandRow { name: string; categoryId: string; line: number }

/**
 * Parse a pasted list of brands.
 *
 * One per line, `Name, category-id`. Reporting problems per line beats
 * refusing the whole paste: a thousand-line list with three typos
 * should import 997 rows and tell you about the three.
 */
export function parseBrandList(
  text: string, validCategory: (id: string) => boolean,
): { rows: BulkBrandRow[]; errors: { line: number; text: string; why: string }[] } {
  const rows: BulkBrandRow[] = [];
  const errors: { line: number; text: string; why: string }[] = [];
  const seen = new Set<string>();

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) return;

    const parts = trimmed.split(",").map((p) => p.trim());
    const name = parts[0] ?? "";
    const categoryId = (parts[1] ?? "").toLowerCase();

    if (!name) { errors.push({ line, text: trimmed, why: "no name" }); return; }
    if (name.length > 120) {
      errors.push({ line, text: trimmed, why: "name is over 120 characters" }); return;
    }
    if (!categoryId) {
      errors.push({ line, text: trimmed, why: "no category — write “Name, sport”" }); return;
    }
    if (!validCategory(categoryId)) {
      errors.push({ line, text: trimmed, why: `“${categoryId}” is not a category` }); return;
    }
    const key = name.toLowerCase();
    if (seen.has(key)) {
      errors.push({ line, text: trimmed, why: "repeated in this list" }); return;
    }
    seen.add(key);
    rows.push({ name, categoryId, line });
  });

  return { rows, errors };
}
