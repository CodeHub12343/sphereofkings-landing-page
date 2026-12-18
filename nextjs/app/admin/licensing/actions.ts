"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, readSessionToken } from "@/lib/auth/token";
import { findAdminById } from "@/lib/db/collections/admin-users";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import {
  addMessage, approveAiDraft, attachAiDraft, createBrand, discardAiDraft, LicensingError,
  rotateShareToken, setBrandNotes, setBrandStage, setConceptStatus, setInquiryStatus,
  setShareEnabled, setTerms, getBrand as getBrandForDraft,
  setBrandPublic, parseBrandList, createBrandsBulk, brandSlug,
} from "@/lib/db/collections/brand-licensing";
import { composeDraft } from "@/lib/licensing/concept-draft";
import type { CommercialTerms } from "@/lib/licensing/brand-portal";
import {
  CATEGORIES, CONCEPT_FORMATS, CONCEPT_STATUSES, PIPELINE_STAGES,
  type ConceptStatus, type PipelineStage,
} from "@/lib/licensing/studio";

/* =================================================================== *
 * Administration of the licensing pipeline.
 *
 * Every change writes an audit row naming the admin. Two rules are
 * enforced below the UI, in the collection module, so this file cannot
 * route around them:
 *
 *   - a concept cannot claim a licensing status its brand's pipeline
 *     stage does not support;
 *   - a brand's private showcase is off until someone turns it on.
 * =================================================================== */

type Result = { ok: true; message: string } | { error: string };

async function requireAdmin() {
  const jar = await cookies();
  const payload = await readSessionToken(jar.get(ADMIN_SESSION_COOKIE)?.value, "admin");
  if (!payload) throw new Error("admin only");
  const user = await findAdminById(payload.id);
  return { id: payload.id, label: user?.displayName ?? user?.email ?? payload.id };
}

function refresh(id?: string) {
  revalidatePath("/admin/licensing");
  if (id) revalidatePath(`/admin/licensing/${id}`);
  revalidatePath("/licensing/brands");
}

export async function createBrandAction(input: {
  name: string; categoryId: string; contactName?: string; contactEmail?: string;
}): Promise<Result> {
  const admin = await requireAdmin();
  const name = input.name?.trim() ?? "";
  if (name.length < 2) return { error: "Give the brand a name." };
  if (!CATEGORIES.some((c) => c.id === input.categoryId)) {
    return { error: "Choose an industry." };
  }
  const brand = await createBrand({ ...input, name });
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id, label: admin.label },
    action: "licensing.brand.created",
    target: { collection: "licensingBrands", id: brand.id },
    summary: `Added ${brand.name} to the licensing pipeline.`,
  });
  refresh();
  return { ok: true, message: `${brand.name} added. Its showcase link is off until you turn it on.` };
}

export async function setStageAction(
  id: string, from: string, to: string,
): Promise<Result> {
  const admin = await requireAdmin();
  if (!PIPELINE_STAGES.includes(to as PipelineStage)) return { error: "Unknown stage." };
  try {
    const brand = await setBrandStage(
      id, from as PipelineStage, to as PipelineStage, admin.label,
    );
    await recordAuditEvent({
      actor: { kind: "admin-session", id: admin.id, label: admin.label },
      action: "licensing.brand.stage",
      target: { collection: "licensingBrands", id },
      summary: `${brand.name}: ${from} → ${to}.`,
      details: { from, to },
    });
    refresh(id);
    return { ok: true, message: `Moved to ${to}.` };
  } catch (e) {
    return { error: e instanceof LicensingError ? e.message : "Could not move that brand." };
  }
}

export async function setConceptStatusAction(
  brandId: string, formatId: string, status: string, note?: string,
): Promise<Result> {
  const admin = await requireAdmin();
  if (!CONCEPT_FORMATS.some((f) => f.id === formatId)) return { error: "Unknown format." };
  if (!CONCEPT_STATUSES.includes(status as ConceptStatus)) return { error: "Unknown status." };
  try {
    const brand = await setConceptStatus(
      brandId, formatId, status as ConceptStatus, note,
    );
    await recordAuditEvent({
      actor: { kind: "admin-session", id: admin.id, label: admin.label },
      action: "licensing.concept.status",
      target: { collection: "licensingBrands", id: brandId },
      summary: `${brand.name} · ${formatId}: ${status}.`,
      details: { formatId, status },
    });
    refresh(brandId);
    return { ok: true, message: "Status set." };
  } catch (e) {
    return { error: e instanceof LicensingError ? e.message : "Could not set that status." };
  }
}

export async function setShareAction(id: string, enabled: boolean): Promise<Result> {
  const admin = await requireAdmin();
  await setShareEnabled(id, enabled);
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id, label: admin.label },
    action: enabled ? "licensing.share.enabled" : "licensing.share.disabled",
    target: { collection: "licensingBrands", id },
    summary: enabled
      ? "Private showcase link turned on."
      : "Private showcase link turned off.",
  });
  refresh(id);
  return {
    ok: true,
    message: enabled
      ? "The link works now. Anyone holding it can see this brand's concepts."
      : "The link is dead. Anyone who opens it gets a 404.",
  };
}

export async function rotateShareAction(id: string): Promise<Result> {
  const admin = await requireAdmin();
  await rotateShareToken(id);
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id, label: admin.label },
    action: "licensing.share.rotated",
    target: { collection: "licensingBrands", id },
    summary: "Private showcase link reissued; every link already sent stopped working.",
  });
  refresh(id);
  return { ok: true, message: "New link issued. Every link you sent before now 404s." };
}

export async function setNotesAction(id: string, notes: string): Promise<Result> {
  await requireAdmin();
  await setBrandNotes(id, notes.slice(0, 4000));
  refresh(id);
  return { ok: true, message: "Saved." };
}

export async function setInquiryStatusAction(
  id: string, status: string, notes?: string,
): Promise<Result> {
  const admin = await requireAdmin();
  const allowed = ["new", "reviewing", "replied", "closed"];
  if (!allowed.includes(status)) return { error: "Unknown status." };
  await setInquiryStatus(id, status as "new" | "reviewing" | "replied" | "closed", notes);
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id, label: admin.label },
    action: "licensing.inquiry.status",
    target: { collection: "licensingInquiries", id },
    summary: `Inquiry marked ${status}.`,
  });
  refresh();
  return { ok: true, message: `Marked ${status}.` };
}


/* =================================================================== *
 * Phase 8 — drafting, terms and messages.
 * =================================================================== */

/**
 * Assemble a draft for a concept.
 *
 * It is stored as a draft, not as the concept's text: nothing reaches
 * the rights holder until `keepAiDraftAction` records that a person
 * read it.
 */
export async function draftConceptAction(input: {
  brandId: string; formatId: string; angle?: string;
}): Promise<Result> {
  const admin = await requireAdmin();
  const brand = await getBrandForDraft(input.brandId);
  if (!brand) return { error: "Brand not found." };

  const draft = composeDraft({
    formatId: input.formatId,
    brandName: brand.name,
    categoryId: brand.categoryId,
    angle: input.angle,
  });
  if ("error" in draft) return { error: draft.error };

  try {
    await attachAiDraft(input.brandId, input.formatId, {
      prompt: input.angle?.trim() ?? "",
      draft: draft.text,
      by: admin.label,
    });
  } catch (e) {
    return { error: e instanceof LicensingError ? e.message : "Could not write that draft." };
  }

  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id, label: admin.label },
    action: "licensing.concept.drafted",
    target: { collection: "licensingBrands", id: input.brandId },
    summary: `Draft assembled for ${brand.name} · ${input.formatId}. Awaiting a human.`,
    details: { formatId: input.formatId, sources: draft.sources },
  });
  refresh(input.brandId);
  return {
    ok: true,
    message: "Draft written. Read it, then keep it or throw it away — until you do, it goes nowhere.",
  };
}

/** A person read the draft and kept it. Only now does it become the concept's note. */
export async function keepAiDraftAction(
  brandId: string, formatId: string, text: string,
): Promise<Result> {
  const admin = await requireAdmin();
  if (!text.trim()) return { error: "There is nothing to keep." };
  try {
    await approveAiDraft(brandId, formatId, admin.label, text.trim().slice(0, 4000));
  } catch (e) {
    return { error: e instanceof LicensingError ? e.message : "Could not keep that." };
  }
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id, label: admin.label },
    action: "licensing.concept.draft.kept",
    target: { collection: "licensingBrands", id: brandId },
    summary: `Draft read and kept for ${formatId}.`,
    details: { formatId },
  });
  refresh(brandId);
  return { ok: true, message: "Kept, with your name on it." };
}

export async function discardAiDraftAction(
  brandId: string, formatId: string,
): Promise<Result> {
  const admin = await requireAdmin();
  await discardAiDraft(brandId, formatId);
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id, label: admin.label },
    action: "licensing.concept.draft.discarded",
    target: { collection: "licensingBrands", id: brandId },
    summary: `Draft thrown away for ${formatId}.`,
  });
  refresh(brandId);
  return { ok: true, message: "Thrown away." };
}

/**
 * Record what was agreed.
 *
 * Every value is typed by the administrator. Nothing here suggests a
 * rate, a territory or a term: that would be inventing a commercial
 * agreement nobody made.
 */
export async function setTermsAction(brandId: string, terms: {
  royalties: { rate: string; basis: string; reportingCadence?: string }[];
  territories: { territory: string; exclusive: boolean }[];
  agreementSignedISO?: string;
  agreementReference?: string;
}): Promise<Result> {
  const admin = await requireAdmin();

  const royalties = terms.royalties
    .filter((r) => r.rate?.trim() && r.basis?.trim())
    .map((r) => ({
      rate: r.rate.trim(), basis: r.basis.trim(),
      ...(r.reportingCadence?.trim() ? { reportingCadence: r.reportingCadence.trim() } : {}),
    }));
  const territories = terms.territories
    .filter((t) => t.territory?.trim())
    .map((t) => ({ territory: t.territory.trim(), exclusive: !!t.exclusive }));

  if (terms.agreementSignedISO && Number.isNaN(Date.parse(terms.agreementSignedISO))) {
    return { error: "That signing date is not a date." };
  }

  const record: CommercialTerms = {
    royalties, territories,
    ...(terms.agreementSignedISO ? { agreementSignedISO: terms.agreementSignedISO } : {}),
    ...(terms.agreementReference?.trim()
      ? { agreementReference: terms.agreementReference.trim() } : {}),
    updatedISO: new Date().toISOString(),
    updatedBy: admin.label,
  };

  await setTerms(brandId, record);
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id, label: admin.label },
    action: "licensing.terms.recorded",
    target: { collection: "licensingBrands", id: brandId },
    summary: `Terms noted: ${royalties.length} royalty, ${territories.length} territory.`,
    details: { signed: !!terms.agreementSignedISO },
  });
  refresh(brandId);
  return {
    ok: true,
    message: terms.agreementSignedISO
      ? "Saved, marked as signed."
      : "Saved as notes of a conversation — not marked signed.",
  };
}

export async function replyAction(brandId: string, body: string): Promise<Result> {
  const admin = await requireAdmin();
  if (body.trim().length < 2) return { error: "Nothing to send." };
  await addMessage(brandId, "us", admin.label, body.trim());
  refresh(brandId);
  return { ok: true, message: "Sent." };
}

/* =================================================================== *
 * Public brand showcases
 *
 * Publishing names a rights holder on a public page. It is one
 * deliberate act per brand by a named administrator, it writes an
 * audit row, and no other path can set it — a bulk import cannot, and
 * creating a brand cannot.
 * =================================================================== */

export async function publishBrandAction(
  _prev: unknown, form: FormData,
): Promise<Result> {
  const admin = await requireAdmin();
  const brandId = String(form.get("brandId") ?? "");
  const blurb = String(form.get("blurb") ?? "");
  const slug = String(form.get("slug") ?? "");
  if (!brandId) return { error: "No brand chosen." };

  const brand = await getBrandForDraft(brandId);
  if (!brand) return { error: "That brand does not exist." };

  const res = await setBrandPublic({
    brandId, publish: true, blurb, slug, by: admin.label,
  });
  if (!res.ok) return { error: res.error };

  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id, label: admin.label },
    action: "licensing.brand.published",
    target: { collection: "licensingBrands", id: brandId },
    summary: `Published ${brand.name}'s concept showcase publicly at ` +
             `/licensing/brands/${res.slug}.`,
    details: { slug: res.slug, concepts: brand.concepts.length },
  });
  refresh(brandId);
  return {
    ok: true,
    message: `${brand.name} is public at /licensing/brands/${res.slug}. ` +
             "Visitors can now vote on its concepts.",
  };
}

export async function unpublishBrandAction(
  _prev: unknown, form: FormData,
): Promise<Result> {
  const admin = await requireAdmin();
  const brandId = String(form.get("brandId") ?? "");
  if (!brandId) return { error: "No brand chosen." };

  const brand = await getBrandForDraft(brandId);
  if (!brand) return { error: "That brand does not exist." };

  const res = await setBrandPublic({ brandId, publish: false, by: admin.label });
  if (!res.ok) return { error: res.error };

  // Votes already cast are kept. Taking a showcase down is a
  // publication decision; deleting the votes would rewrite the record.
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id, label: admin.label },
    action: "licensing.brand.unpublished",
    target: { collection: "licensingBrands", id: brandId },
    summary: `Took ${brand.name}'s public showcase down. Votes kept on record.`,
  });
  refresh(brandId);
  return {
    ok: true,
    message: `${brand.name} is no longer public. Its votes are kept on record.`,
  };
}

/** Preview a pasted brand list without writing anything. */
export async function previewBrandImportAction(
  _prev: unknown, form: FormData,
): Promise<
  | { ok: true; message: string; rows: number; errors: { line: number; text: string; why: string }[] }
  | { error: string }
> {
  await requireAdmin();
  const text = String(form.get("list") ?? "");
  if (!text.trim()) return { error: "Paste a list first." };

  const { rows, errors } = parseBrandList(
    text, (id) => CATEGORIES.some((c) => c.id === id));

  return {
    ok: true,
    rows: rows.length,
    errors: errors.slice(0, 40),
    message: `${rows.length} ready to import` +
      (errors.length ? `, ${errors.length} line${errors.length === 1 ? "" : "s"} to fix.` : "."),
  };
}

/**
 * Import a pasted brand list.
 *
 * Every brand arrives PRIVATE. Importing a thousand names does not put
 * a single one on a public page: each still has to be published
 * individually, with a written public description.
 */
export async function importBrandsAction(
  _prev: unknown, form: FormData,
): Promise<Result> {
  const admin = await requireAdmin();
  const text = String(form.get("list") ?? "");
  if (!text.trim()) return { error: "Paste a list first." };

  const { rows, errors } = parseBrandList(
    text, (id) => CATEGORIES.some((c) => c.id === id));
  if (rows.length === 0) {
    return { error: `Nothing to import — ${errors.length} line(s) could not be read.` };
  }
  if (rows.length > 2000) {
    return { error: "That is over 2,000 rows. Import it in a few goes." };
  }

  const { created, skipped } = await createBrandsBulk(rows, admin.label);

  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id, label: admin.label },
    action: "licensing.brands.imported",
    target: { collection: "licensingBrands", id: "bulk" },
    summary: `Imported ${created} brand(s) into the pipeline, all private.`,
    details: { created, skipped: skipped.length, unreadable: errors.length },
  });

  refresh();
  const parts = [`${created} brand${created === 1 ? "" : "s"} added, all private.`];
  if (skipped.length) parts.push(`${skipped.length} already in the catalogue.`);
  if (errors.length) parts.push(`${errors.length} line(s) could not be read.`);
  return { ok: true, message: parts.join(" ") };
}

/** The address a brand would get, shown before publishing. */
export async function suggestBrandSlugAction(name: string): Promise<string> {
  await requireAdmin();
  return brandSlug(name);
}
