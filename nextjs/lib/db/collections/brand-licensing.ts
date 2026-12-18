import "server-only";
import { randomBytes } from "crypto";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db/mongo";
import {
  brandSlug, parseBrandList,
  type BulkBrandRow,
  type ConceptStatus, type PipelineStage, type InterestTarget,
  statusAllowedAt, validInterestTarget,
} from "@/lib/licensing/studio";
import {
  type BrandAsset, type BrandDecision, type CommercialTerms,
} from "@/lib/licensing/brand-portal";

/* =================================================================== *
 * Brand licensing — the outbound studio.
 *
 * Not to be confused with lib/db/collections/licensing.ts, which is
 * the INBOUND designer marketplace (people licensing their designs to
 * us). This file is the other direction: brands whose IP we would like
 * to build spherical products from.
 *
 * Brand rows are PRIVATE. There is no public query in this file that
 * returns a brand by anything other than its unguessable share token,
 * and the public pages do not call one. That is the whole point of the
 * Q7 arrangement: named brands exist only behind a link an
 * administrator issues.
 * =================================================================== */

export interface BrandConcept {
  formatId: string;          // one of CONCEPT_FORMATS
  /** OUR licensing status. Only an admin sets this. */
  status: ConceptStatus;
  /** Internal design note. Never rendered publicly. */
  note?: string;
  updatedAt: string;

  /* --- Phase 8: what the rights holder thinks of the drawing. --- */
  /** THEIR design decision. Never affects `status`. */
  decision?: BrandDecision;
  /** What they said when asking for changes. */
  feedback?: string;
  decidedISO?: string;
  /** A concept drafted with AI help, awaiting a human. Never public. */
  aiDraft?: { prompt: string; draft: string; createdISO: string; by: string };
  /** Set when a person has read the draft and kept it. */
  aiApprovedISO?: string;
  aiApprovedBy?: string;
}

export interface LicensingBrand {
  _id?: ObjectId;
  id: string;
  /** The rights holder's name. Private. */
  name: string;
  categoryId: string;
  stage: PipelineStage;
  concepts: BrandConcept[];
  /** Unguessable token for the private showcase link. */
  shareToken: string;
  /** When false the private link 404s, without deleting the record. */
  shareEnabled: boolean;
  contactName?: string;
  contactEmail?: string;
  notes?: string;
  history: { from: PipelineStage; to: PipelineStage; at: string; by: string }[];
  createdAt: string;
  updatedAt: string;

  /* ----------------------- Phase 8 additions ---------------------- */
  /** Our notes of what was discussed. Never public, never invented. */
  terms?: CommercialTerms;
  /** What the rights holder sent us. */
  assets?: BrandAsset[];
  /** Messages between us and them, newest last. */
  messages?: {
    id: string; from: "us" | "them"; by: string; body: string; at: string;
  }[];
  /** Set when the contact has signed in at least once. */
  lastSeenISO?: string;

  /* --------------------- public brand showcase -------------------- *
   * A brand is PRIVATE by default. Publishing it names a rights holder
   * on a public page, which is a decision only an administrator makes,
   * explicitly, per brand — never a default and never a side effect of
   * creating or importing one.
   * ---------------------------------------------------------------- */

  /** True once an administrator has published it publicly. */
  publicEnabled?: boolean;
  /** Readable URL segment, e.g. "northgate-rovers". Unique when set. */
  publicSlug?: string;
  publishedAt?: string;
  /** Who published it, for the audit trail. */
  publishedBy?: string;
  /**
   * The public one-liner. Written by an administrator — the private
   * `notes` field is internal and is never rendered publicly.
   */
  publicBlurb?: string;
}

/**
 * A visitor registering interest in a format, a category, or one
 * published brand concept.
 *
 * "brand-concept" targets are `<brandId>:<formatId>`; they are checked
 * against the brand's own published concepts before being accepted, so
 * a vote can never be recorded for a brand that is not public.
 */
export interface LicensingInterest {
  _id?: ObjectId;
  kind: "format" | "category" | "brand-concept";
  targetId: string;
  visitorHash: string;
  createdAt: string;
}

/** An inquiry from someone who represents a brand. */
export interface LicensingInquiry {
  _id?: ObjectId;
  id: string;
  fullName: string;
  brandName: string;
  email: string;
  emailLower: string;
  role: string;
  categoryId?: string;
  interest: string;        // what they want
  vision: string;          // free text
  status: "new" | "reviewing" | "replied" | "closed";
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

const BRANDS = "licensingBrands";
const INTEREST = "licensingInterest";
const INQUIRIES = "licensingInquiries";

export async function ensureBrandLicensingIndexes(): Promise<void> {
  const db = await getDb();
  await Promise.all([
    db.collection<LicensingBrand>(BRANDS).createIndex({ id: 1 }, { unique: true }),
    db.collection<LicensingBrand>(BRANDS).createIndex({ shareToken: 1 }, { unique: true }),
    db.collection<LicensingBrand>(BRANDS).createIndex({ stage: 1, updatedAt: -1 }),
    // One interest per visitor per target, enforced by the database.
    db.collection<LicensingInterest>(INTEREST)
      .createIndex({ kind: 1, targetId: 1, visitorHash: 1 }, { unique: true }),
    db.collection<LicensingInquiry>(INQUIRIES).createIndex({ id: 1 }, { unique: true }),
    db.collection<LicensingInquiry>(INQUIRIES).createIndex({ status: 1, createdAt: -1 }),
    // The public directory reads this: published brands, newest first.
    db.collection<LicensingBrand>(BRANDS)
      .createIndex({ publicEnabled: 1, categoryId: 1, publishedAt: -1 }),
    // A readable public URL, unique among the brands that have one.
    // Sparse, because most brands never get published.
    db.collection<LicensingBrand>(BRANDS)
      .createIndex({ publicSlug: 1 }, { unique: true, sparse: true }),
    // Name search for an admin list that may hold a thousand brands.
    db.collection<LicensingBrand>(BRANDS).createIndex({ name: 1 }),
    // Matches the paged sorts, tiebreaker included.
    db.collection<LicensingBrand>(BRANDS).createIndex({ updatedAt: -1, id: 1 }),
    db.collection<LicensingBrand>(BRANDS)
      .createIndex({ publicEnabled: 1, publishedAt: -1, id: 1 }),
  ]);
}

function token(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}

/* ----------------------------- brands ------------------------------ */

export class LicensingError extends Error {}

export async function createBrand(input: {
  name: string; categoryId: string; contactName?: string; contactEmail?: string;
}): Promise<LicensingBrand> {
  const db = await getDb();
  const now = new Date().toISOString();
  const row: LicensingBrand = {
    id: `lb_${randomBytes(8).toString("hex")}`,
    name: input.name.trim(),
    categoryId: input.categoryId,
    stage: "identified",
    concepts: [],
    shareToken: token(),
    shareEnabled: false,
    ...(input.contactName?.trim() ? { contactName: input.contactName.trim() } : {}),
    ...(input.contactEmail?.trim() ? { contactEmail: input.contactEmail.trim() } : {}),
    history: [],
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<LicensingBrand>(BRANDS).insertOne(row);
  return row;
}

export async function listBrands(limit = 300): Promise<LicensingBrand[]> {
  const db = await getDb();
  return db.collection<LicensingBrand>(BRANDS)
    .find({}, { projection: { _id: 0 } })
    .sort({ updatedAt: -1 }).limit(limit).toArray();
}

export async function getBrand(id: string): Promise<LicensingBrand | null> {
  const db = await getDb();
  return db.collection<LicensingBrand>(BRANDS).findOne({ id }, { projection: { _id: 0 } });
}

/**
 * The ONLY lookup the public side may use, and only with a token an
 * administrator issued. A disabled share returns null rather than a
 * different error, so a guessed token cannot be told from a revoked one.
 */
export async function getBrandByShareToken(t: string): Promise<LicensingBrand | null> {
  if (!t || t.length < 20) return null;
  const db = await getDb();
  const row = await db.collection<LicensingBrand>(BRANDS)
    .findOne({ shareToken: t, shareEnabled: true }, { projection: { _id: 0 } });
  return row ?? null;
}

export async function setBrandStage(
  id: string, from: PipelineStage, to: PipelineStage, by: string,
): Promise<LicensingBrand> {
  const db = await getDb();
  const now = new Date().toISOString();
  const res = await db.collection<LicensingBrand>(BRANDS).findOneAndUpdate(
    { id, stage: from },
    {
      $set: { stage: to, updatedAt: now },
      $push: { history: { from, to, at: now, by } },
    },
    { returnDocument: "after", projection: { _id: 0 } },
  );
  if (!res) {
    const cur = await getBrand(id);
    throw new LicensingError(
      cur ? `This brand is at “${cur.stage}”, not “${from}”. Reload and try again.`
          : "Brand not found.",
    );
  }
  const row = res as LicensingBrand;

  // Moving backwards can invalidate a concept's claim. Rather than
  // leave "officially licensed" on a brand that is no longer signed,
  // pull every concept back to the strongest status its stage allows.
  const fixed = row.concepts.map((c) =>
    statusAllowedAt(to, c.status) ? c : { ...c, status: "concept-only" as ConceptStatus, updatedAt: now },
  );
  if (JSON.stringify(fixed) !== JSON.stringify(row.concepts)) {
    await db.collection<LicensingBrand>(BRANDS)
      .updateOne({ id }, { $set: { concepts: fixed, updatedAt: now } });
    return { ...row, concepts: fixed };
  }
  return row;
}

/**
 * Set a concept's status.
 *
 * Refused when the brand's pipeline stage does not support the claim:
 * a concept cannot be "officially licensed" before an agreement is
 * signed. This is enforced here, not only in the admin UI, because it
 * is the one claim in the portal that would be a lie.
 */
export async function setConceptStatus(
  brandId: string, formatId: string, status: ConceptStatus, note?: string,
): Promise<LicensingBrand> {
  const brand = await getBrand(brandId);
  if (!brand) throw new LicensingError("Brand not found.");
  if (!statusAllowedAt(brand.stage, status)) {
    throw new LicensingError(
      `A concept cannot be “${status}” while the brand is at “${brand.stage}”.`,
    );
  }
  const db = await getDb();
  const now = new Date().toISOString();
  const existing = brand.concepts.find((c) => c.formatId === formatId);
  const concepts = existing
    ? brand.concepts.map((c) =>
        c.formatId === formatId
          ? { ...c, status, updatedAt: now, ...(note !== undefined ? { note } : {}) }
          : c)
    : [...brand.concepts, { formatId, status, updatedAt: now, ...(note ? { note } : {}) }];
  await db.collection<LicensingBrand>(BRANDS)
    .updateOne({ id: brandId }, { $set: { concepts, updatedAt: now } });
  return { ...brand, concepts, updatedAt: now };
}

export async function setShareEnabled(id: string, enabled: boolean): Promise<void> {
  const db = await getDb();
  await db.collection<LicensingBrand>(BRANDS).updateOne(
    { id }, { $set: { shareEnabled: enabled, updatedAt: new Date().toISOString() } },
  );
}

/** Issue a fresh token, which makes every link already sent stop working. */
export async function rotateShareToken(id: string): Promise<string> {
  const db = await getDb();
  const t = token();
  await db.collection<LicensingBrand>(BRANDS).updateOne(
    { id }, { $set: { shareToken: t, updatedAt: new Date().toISOString() } },
  );
  return t;
}

export async function setBrandNotes(id: string, notes: string): Promise<void> {
  const db = await getDb();
  await db.collection<LicensingBrand>(BRANDS).updateOne(
    { id }, { $set: { notes, updatedAt: new Date().toISOString() } },
  );
}

export async function countBrandsByStage(): Promise<Record<string, number>> {
  const db = await getDb();
  const rows = await db.collection<LicensingBrand>(BRANDS)
    .aggregate<{ _id: string; n: number }>([{ $group: { _id: "$stage", n: { $sum: 1 } } }])
    .toArray();
  return Object.fromEntries(rows.map((r) => [r._id, r.n]));
}

/* ---------------------------- interest ----------------------------- */

/** Count one interest per visitor per target. Repeat = no-op. */
export async function recordInterest(
  target: InterestTarget, visitorHash: string,
): Promise<boolean> {
  if (!validInterestTarget(target)) return false;
  const db = await getDb();
  try {
    await db.collection<LicensingInterest>(INTEREST).insertOne({
      kind: target.kind, targetId: target.id, visitorHash,
      createdAt: new Date().toISOString(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function interestTallies(): Promise<Record<string, number>> {
  const db = await getDb();
  const rows = await db.collection<LicensingInterest>(INTEREST)
    .aggregate<{ _id: { kind: string; targetId: string }; n: number }>([
      { $group: { _id: { kind: "$kind", targetId: "$targetId" }, n: { $sum: 1 } } },
    ]).toArray();
  return Object.fromEntries(rows.map((r) => [`${r._id.kind}:${r._id.targetId}`, r.n]));
}

export async function hasRegisteredInterest(
  target: InterestTarget, visitorHash: string,
): Promise<boolean> {
  const db = await getDb();
  return (await db.collection<LicensingInterest>(INTEREST).countDocuments(
    { kind: target.kind, targetId: target.id, visitorHash }, { limit: 1 },
  )) > 0;
}

/* ---------------------------- inquiries ---------------------------- */

export async function createInquiry(input: Omit<
  LicensingInquiry, "_id" | "id" | "emailLower" | "status" | "createdAt" | "updatedAt"
>): Promise<LicensingInquiry> {
  const db = await getDb();
  const now = new Date().toISOString();
  const row: LicensingInquiry = {
    ...input,
    id: `li_${randomBytes(8).toString("hex")}`,
    emailLower: input.email.trim().toLowerCase(),
    status: "new",
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<LicensingInquiry>(INQUIRIES).insertOne(row);
  return row;
}

export async function listInquiries(limit = 200): Promise<LicensingInquiry[]> {
  const db = await getDb();
  return db.collection<LicensingInquiry>(INQUIRIES)
    .find({}, { projection: { _id: 0 } })
    .sort({ createdAt: -1 }).limit(limit).toArray();
}

export async function setInquiryStatus(
  id: string, status: LicensingInquiry["status"], adminNotes?: string,
): Promise<void> {
  const db = await getDb();
  await db.collection<LicensingInquiry>(INQUIRIES).updateOne(
    { id },
    { $set: {
        status, updatedAt: new Date().toISOString(),
        ...(adminNotes !== undefined ? { adminNotes } : {}),
    } },
  );
}

/* =================================================================== *
 * Phase 8 — the brand's own side.
 *
 * Everything below is reached either by an administrator, or by the
 * rights holder through a brand session minted from their share token.
 * None of it is public.
 * =================================================================== */

/**
 * Record what the rights holder thinks of a drawing.
 *
 * This writes `decision` and NEVER touches `status`. A brand approving
 * a design has not granted a licence, and this function is where that
 * promise is kept — see `decisionGrantsLicence` in brand-portal.ts.
 */
export async function setConceptDecision(
  brandId: string, formatId: string, decision: BrandDecision, feedback?: string,
): Promise<LicensingBrand> {
  const brand = await getBrand(brandId);
  if (!brand) throw new LicensingError("Brand not found.");
  const existing = brand.concepts.find((c) => c.formatId === formatId);
  if (!existing) {
    throw new LicensingError("We have not drawn that one for you yet.");
  }
  const db = await getDb();
  const now = new Date().toISOString();
  const concepts = brand.concepts.map((c) =>
    c.formatId === formatId
      ? {
          ...c,                       // status is carried through untouched
          decision,
          decidedISO: now,
          ...(feedback !== undefined ? { feedback } : {}),
        }
      : c);
  await db.collection<LicensingBrand>(BRANDS)
    .updateOne({ id: brandId }, { $set: { concepts, updatedAt: now } });
  return { ...brand, concepts, updatedAt: now };
}

/** Record what was agreed. No defaults; an admin types every value. */
export async function setTerms(
  brandId: string, terms: CommercialTerms,
): Promise<void> {
  const db = await getDb();
  await db.collection<LicensingBrand>(BRANDS).updateOne(
    { id: brandId },
    { $set: { terms, updatedAt: new Date().toISOString() } },
  );
}

export async function addAsset(brandId: string, asset: BrandAsset): Promise<void> {
  const db = await getDb();
  await db.collection<LicensingBrand>(BRANDS).updateOne(
    { id: brandId },
    { $push: { assets: asset }, $set: { updatedAt: new Date().toISOString() } },
  );
}

export async function removeAsset(brandId: string, assetId: string): Promise<void> {
  const db = await getDb();
  await db.collection<LicensingBrand>(BRANDS).updateOne(
    { id: brandId },
    {
      $pull: { assets: { id: assetId } },
      $set: { updatedAt: new Date().toISOString() },
    },
  );
}

export async function addMessage(
  brandId: string, from: "us" | "them", by: string, body: string,
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.collection<LicensingBrand>(BRANDS).updateOne(
    { id: brandId },
    {
      $push: {
        messages: {
          id: `m_${randomBytes(6).toString("hex")}`,
          from, by, body: body.slice(0, 4000), at: now,
        },
      },
      $set: { updatedAt: now },
    },
  );
}

export async function touchLastSeen(brandId: string): Promise<void> {
  const db = await getDb();
  await db.collection<LicensingBrand>(BRANDS)
    .updateOne({ id: brandId }, { $set: { lastSeenISO: new Date().toISOString() } });
}

/**
 * Attach an AI-assisted draft to a concept.
 *
 * A draft is NOT a concept. It is stored separately from the concept's
 * own copy, marked with who asked for it, and is never shown to the
 * rights holder or the public until a person has read it and kept it
 * with `approveAiDraft`. Nothing in the app publishes `aiDraft`.
 */
export async function attachAiDraft(
  brandId: string, formatId: string,
  draft: { prompt: string; draft: string; by: string },
): Promise<void> {
  const brand = await getBrand(brandId);
  if (!brand) throw new LicensingError("Brand not found.");
  const db = await getDb();
  const now = new Date().toISOString();
  const existing = brand.concepts.find((c) => c.formatId === formatId);
  const entry = { ...draft, createdISO: now };
  const concepts = existing
    ? brand.concepts.map((c) =>
        c.formatId === formatId
          // A new draft clears any previous human approval: what was
          // approved is not what is now on the record.
          ? { ...c, aiDraft: entry, aiApprovedISO: undefined, aiApprovedBy: undefined }
          : c)
    : [...brand.concepts, {
        formatId, status: "concept-only" as ConceptStatus, updatedAt: now, aiDraft: entry,
      }];
  await db.collection<LicensingBrand>(BRANDS)
    .updateOne({ id: brandId }, { $set: { concepts, updatedAt: now } });
}

/** A person has read the draft and kept it. Only now may it be used. */
export async function approveAiDraft(
  brandId: string, formatId: string, by: string, note?: string,
): Promise<void> {
  const brand = await getBrand(brandId);
  if (!brand) throw new LicensingError("Brand not found.");
  const c = brand.concepts.find((x) => x.formatId === formatId);
  if (!c?.aiDraft) throw new LicensingError("There is no draft to approve.");
  const db = await getDb();
  const now = new Date().toISOString();
  const concepts = brand.concepts.map((x) =>
    x.formatId === formatId
      ? { ...x, aiApprovedISO: now, aiApprovedBy: by,
          ...(note !== undefined ? { note } : {}) }
      : x);
  await db.collection<LicensingBrand>(BRANDS)
    .updateOne({ id: brandId }, { $set: { concepts, updatedAt: now } });
}

export async function discardAiDraft(brandId: string, formatId: string): Promise<void> {
  const brand = await getBrand(brandId);
  if (!brand) return;
  const db = await getDb();
  const concepts = brand.concepts.map((x) =>
    x.formatId === formatId
      ? { ...x, aiDraft: undefined, aiApprovedISO: undefined, aiApprovedBy: undefined }
      : x);
  await db.collection<LicensingBrand>(BRANDS).updateOne(
    { id: brandId },
    { $set: { concepts, updatedAt: new Date().toISOString() } },
  );
}

/* ------------------------ expanded analytics ----------------------- */

export interface LicensingAnalytics {
  brands: number;
  byStage: Record<string, number>;
  conceptsDrawn: number;
  conceptsByStatus: Record<string, number>;
  conceptsByDecision: Record<string, number>;
  /** Brands whose showcase link is live right now. */
  sharesLive: number;
  brandsSignedIn: number;
  inquiries: number;
  inquiriesByStatus: Record<string, number>;
  interestTotal: number;
  topInterest: { key: string; n: number }[];
  /** Drafts written with AI help that no person has kept yet. */
  aiDraftsAwaitingApproval: number;
}

/**
 * Every number here is counted from the database. Nothing is
 * estimated, projected or filled in when a collection is empty — an
 * empty pipeline reports zeros, which is the truth.
 */
export async function licensingAnalytics(): Promise<LicensingAnalytics> {
  const db = await getDb();
  const brands = await db.collection<LicensingBrand>(BRANDS)
    .find({}, { projection: { _id: 0 } }).toArray();
  const inquiries = await db.collection<LicensingInquiry>(INQUIRIES)
    .find({}, { projection: { _id: 0, status: 1 } }).toArray();
  const tallies = await interestTallies();

  const byStage: Record<string, number> = {};
  const conceptsByStatus: Record<string, number> = {};
  const conceptsByDecision: Record<string, number> = {};
  let conceptsDrawn = 0, sharesLive = 0, brandsSignedIn = 0, aiDrafts = 0;

  for (const b of brands) {
    byStage[b.stage] = (byStage[b.stage] ?? 0) + 1;
    if (b.shareEnabled) sharesLive += 1;
    if (b.lastSeenISO) brandsSignedIn += 1;
    for (const c of b.concepts) {
      conceptsDrawn += 1;
      conceptsByStatus[c.status] = (conceptsByStatus[c.status] ?? 0) + 1;
      const d = c.decision ?? "undecided";
      conceptsByDecision[d] = (conceptsByDecision[d] ?? 0) + 1;
      if (c.aiDraft && !c.aiApprovedISO) aiDrafts += 1;
    }
  }

  const inquiriesByStatus: Record<string, number> = {};
  for (const q of inquiries) {
    inquiriesByStatus[q.status] = (inquiriesByStatus[q.status] ?? 0) + 1;
  }

  const topInterest = Object.entries(tallies)
    .map(([key, n]) => ({ key, n }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 10);

  return {
    brands: brands.length,
    byStage,
    conceptsDrawn,
    conceptsByStatus,
    conceptsByDecision,
    sharesLive,
    brandsSignedIn,
    inquiries: inquiries.length,
    inquiriesByStatus,
    interestTotal: Object.values(tallies).reduce((a, b) => a + b, 0),
    topInterest,
    aiDraftsAwaitingApproval: aiDrafts,
  };
}

/* ===================================================================== *
 * Public brand showcases
 *
 * Publishing a brand puts a rights holder's name on a public page. It
 * is always an explicit administrator action, per brand, and never a
 * consequence of creating or importing one: every brand arrives with
 * publicEnabled unset, and a bulk import cannot set it.
 * ===================================================================== */

/**
 * What the public may see of a brand.
 *
 * A distinct type rather than a Partial<LicensingBrand>, so a field
 * added to the brand record — a contact email, a royalty rate, an
 * internal note — cannot become public by being spread into a page.
 */
export interface PublicBrand {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  blurb: string;
  /** Only the concepts an administrator has drawn, with their status. */
  concepts: { formatId: string; status: ConceptStatus; votes: number }[];
  publishedAt: string;
}

/**
 * The ONLY fields a public page may load.
 *
 * Note the per-concept paths. `concepts: 1` would fetch the whole
 * subdocument — including each concept's internal `note` and any
 * `aiDraft` — and Next.js serialises the awaited server data into the
 * RSC payload embedded in the HTML, so an internal note reached the
 * page even though nothing rendered it. Naming the two public concept
 * fields means the private ones are never in memory on a public path,
 * which is the only version of this that cannot be undone by someone
 * later spreading the object into a component.
 */
const PUBLIC_PROJECTION = {
  _id: 0, id: 1, name: 1, categoryId: 1, publicSlug: 1,
  publicBlurb: 1, publishedAt: 1,
  "concepts.formatId": 1, "concepts.status": 1,
} as const;

/**
 * Publish or unpublish a brand's public showcase.
 *
 * Publishing requires a public blurb: `notes` is internal and may hold
 * deal terms or a contact's opinion, so it is never promoted to public
 * copy automatically. A slug clash is reported rather than silently
 * suffixed, because two rights holders with similar names must not end
 * up sharing a page by accident.
 */
export async function setBrandPublic(args: {
  brandId: string;
  publish: boolean;
  blurb?: string;
  slug?: string;
  by: string;
}): Promise<{ ok: true; slug?: string } | { ok: false; error: string }> {
  const db = await getDb();
  const col = db.collection<LicensingBrand>(BRANDS);
  const row = await col.findOne({ id: args.brandId }, { projection: { _id: 0 } });
  if (!row) return { ok: false, error: "That brand does not exist." };

  if (!args.publish) {
    await col.updateOne({ id: args.brandId }, {
      $set: { publicEnabled: false, updatedAt: new Date().toISOString() },
    });
    return { ok: true };
  }

  const blurb = (args.blurb ?? row.publicBlurb ?? "").trim();
  if (blurb.length < 20) {
    return {
      ok: false,
      error: "Write a public description of at least 20 characters. The internal " +
             "notes are not published — they may hold deal terms or a contact's words.",
    };
  }

  const slug = brandSlug(args.slug?.trim() || row.publicSlug || row.name);
  if (!slug) return { ok: false, error: "That name does not make a usable web address." };

  const clash = await col.findOne(
    { publicSlug: slug, id: { $ne: args.brandId } }, { projection: { _id: 0, name: 1 } });
  if (clash) {
    return {
      ok: false,
      error: `“${clash.name}” already uses the address /licensing/brands/${slug}. ` +
             "Give this one a different address.",
    };
  }

  await col.updateOne({ id: args.brandId }, {
    $set: {
      publicEnabled: true,
      publicSlug: slug,
      publicBlurb: blurb,
      publishedAt: new Date().toISOString(),
      publishedBy: args.by,
      updatedAt: new Date().toISOString(),
    },
  });
  return { ok: true, slug };
}

/** Published brands for the public directory, paged. */
export async function listPublicBrands(opts: {
  skip?: number; limit?: number; categoryId?: string; q?: string;
} = {}): Promise<{ brands: PublicBrand[]; total: number }> {
  const db = await getDb();
  const col = db.collection<LicensingBrand>(BRANDS);

  const filter: Record<string, unknown> = { publicEnabled: true };
  if (opts.categoryId) filter.categoryId = opts.categoryId;
  if (opts.q?.trim()) {
    // Escaped: a visitor's search box must not be able to inject a regex.
    const needle = opts.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.name = { $regex: needle, $options: "i" };
  }

  const [rows, total, tallies] = await Promise.all([
    col.find(filter, { projection: PUBLIC_PROJECTION })
      // `id` breaks the tie: publishedAt alone is not unique, and an
      // unstable sort makes skip/limit drop and repeat rows.
      .sort({ publishedAt: -1, id: 1 })
      .skip(opts.skip ?? 0).limit(opts.limit ?? 48).toArray(),
    col.countDocuments(filter),
    interestTallies(),
  ]);

  return { brands: rows.map((r) => toPublicBrand(r, tallies)), total };
}

/** One published brand by its public address. */
export async function getPublicBrand(slug: string): Promise<PublicBrand | null> {
  if (!slug) return null;
  const db = await getDb();
  const row = await db.collection<LicensingBrand>(BRANDS).findOne(
    { publicSlug: slug, publicEnabled: true },
    { projection: PUBLIC_PROJECTION },
  );
  if (!row) return null;
  return toPublicBrand(row, await interestTallies());
}

function toPublicBrand(
  r: Partial<LicensingBrand>, tallies: Record<string, number>,
): PublicBrand {
  return {
    id: r.id ?? "",
    slug: r.publicSlug ?? "",
    name: r.name ?? "",
    categoryId: r.categoryId ?? "",
    blurb: r.publicBlurb ?? "",
    publishedAt: r.publishedAt ?? "",
    concepts: (r.concepts ?? []).map((c) => ({
      formatId: c.formatId,
      status: c.status,
      votes: tallies[`brand-concept:${r.id}:${c.formatId}`] ?? 0,
    })),
  };
}

/**
 * Is this brand-concept vote target real and public?
 *
 * `validInterestTarget` cannot answer this — it is synchronous and
 * knows only the static taxonomy — so the route asks here. An
 * unpublished brand answers false, which is also why voting cannot be
 * used to discover that an unpublished brand exists.
 */
export async function publicConceptExists(
  brandId: string, formatId: string,
): Promise<boolean> {
  const db = await getDb();
  const row = await db.collection<LicensingBrand>(BRANDS).findOne(
    { id: brandId, publicEnabled: true, "concepts.formatId": formatId },
    { projection: { _id: 0, id: 1 } },
  );
  return !!row;
}

/* --------------------------- admin paging --------------------------- */

/**
 * The admin brand list, paged and searchable.
 *
 * listBrands() caps at 300, which silently truncates a catalogue of a
 * thousand. This is the one the admin screen uses.
 */
export async function listBrandsPaged(opts: {
  skip?: number; limit?: number; q?: string; categoryId?: string; stage?: PipelineStage;
} = {}): Promise<{ brands: LicensingBrand[]; total: number }> {
  const db = await getDb();
  const col = db.collection<LicensingBrand>(BRANDS);

  const filter: Record<string, unknown> = {};
  if (opts.q?.trim()) {
    const needle = opts.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.name = { $regex: needle, $options: "i" };
  }
  if (opts.categoryId) filter.categoryId = opts.categoryId;
  if (opts.stage) filter.stage = opts.stage;

  const [brands, total] = await Promise.all([
    col.find(filter, { projection: { _id: 0 } })
      /*
       * `id` is the tiebreaker, and it is not decoration. A bulk
       * import writes every row with the same updatedAt; sorting on
       * that alone leaves the order undefined between equal keys, so
       * paging through 1,000 imported brands returned 41 of 61 in
       * testing — some twice, others not at all.
       */
      .sort({ updatedAt: -1, id: 1 })
      .skip(opts.skip ?? 0)
      .limit(Math.min(opts.limit ?? 50, 200))
      .toArray(),
    col.countDocuments(filter),
  ]);
  return { brands, total };
}

export async function countBrands(): Promise<number> {
  const db = await getDb();
  return db.collection<LicensingBrand>(BRANDS).countDocuments({});
}

export async function countPublicBrands(): Promise<number> {
  const db = await getDb();
  return db.collection<LicensingBrand>(BRANDS).countDocuments({ publicEnabled: true });
}

/* --------------------------- bulk import ---------------------------- */

/**
 * Create many brands at once.
 *
 * Every one arrives private: publicEnabled is not set here, and there
 * is no argument that would set it. Publishing stays one deliberate
 * act per brand. Names already present are skipped, not duplicated.
 */
export async function createBrandsBulk(
  rows: BulkBrandRow[], by: string,
): Promise<{ created: number; skipped: { name: string; why: string }[] }> {
  if (rows.length === 0) return { created: 0, skipped: [] };
  const db = await getDb();
  const col = db.collection<LicensingBrand>(BRANDS);

  const existing = new Set(
    (await col.find(
      { name: { $in: rows.map((r) => r.name) } }, { projection: { _id: 0, name: 1 } },
    ).toArray()).map((r) => r.name.toLowerCase()),
  );

  const now = new Date().toISOString();
  const fresh: LicensingBrand[] = [];
  const skipped: { name: string; why: string }[] = [];

  for (const r of rows) {
    if (existing.has(r.name.toLowerCase())) {
      skipped.push({ name: r.name, why: "already in the catalogue" });
      continue;
    }
    fresh.push({
      id: `lb_${randomBytes(8).toString("hex")}`,
      name: r.name,
      categoryId: r.categoryId,
      stage: "identified",
      concepts: [],
      shareToken: token(),
      shareEnabled: false,
      history: [{ from: "identified", to: "identified", at: now, by: `imported by ${by}` }],
      createdAt: now,
      updatedAt: now,
    });
  }

  if (fresh.length > 0) {
    // Unordered: one clashing row must not abandon the rest.
    await col.insertMany(fresh, { ordered: false }).catch(() => undefined);
  }
  return { created: fresh.length, skipped };
}

// Re-exported: these moved to lib/licensing/studio.ts, which is not
// server-only, so they can be unit-tested without a database.
export { brandSlug, parseBrandList };
export type { BulkBrandRow };
