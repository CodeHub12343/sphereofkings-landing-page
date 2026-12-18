"use server";

import { revalidatePath } from "next/cache";
import { currentBrand } from "@/lib/licensing/session";
import {
  addMessage, setConceptDecision, LicensingError,
} from "@/lib/db/collections/brand-licensing";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { BRAND_DECISIONS, type BrandDecision } from "@/lib/licensing/brand-portal";
import { CONCEPT_FORMATS } from "@/lib/licensing/studio";
import { moderateText } from "@/lib/creation-station/moderation";

/* =================================================================== *
 * What a rights holder may do on their own dashboard.
 *
 * Deliberately short. They can say what they think of a drawing and
 * they can write to us. They cannot change their licensing status,
 * their pipeline stage or their recorded terms — those are records of
 * what was agreed between two parties, not a setting.
 * =================================================================== */

type Result = { ok: true; message: string } | { error: string };

export async function decideAction(
  formatId: string, decision: string, feedback?: string,
): Promise<Result> {
  const brand = await currentBrand();
  if (!brand) return { error: "Your link is no longer active. Ask us for a new one." };

  if (!CONCEPT_FORMATS.some((f) => f.id === formatId)) {
    return { error: "We do not have that one." };
  }
  if (!BRAND_DECISIONS.includes(decision as BrandDecision)) {
    return { error: "Unknown decision." };
  }
  if (decision === "changes-requested" && !feedback?.trim()) {
    return { error: "Tell us what to change and we will redraw it." };
  }

  try {
    await setConceptDecision(
      brand.id, formatId, decision as BrandDecision, feedback?.slice(0, 2000),
    );
  } catch (e) {
    return { error: e instanceof LicensingError ? e.message : "We could not record that." };
  }

  await recordAuditEvent({
    actor: { kind: "system", label: brand.name },
    action: "licensing.concept.decision",
    target: { collection: "licensingBrands", id: brand.id },
    summary: `${brand.name} marked ${formatId} as ${decision}.`,
    details: { formatId, decision },
  }).catch(() => {});

  revalidatePath("/licensing/dashboard");
  revalidatePath("/admin/licensing");
  return { ok: true, message: "Thank you — noted." };
}

export async function messageAction(body: string): Promise<Result> {
  const brand = await currentBrand();
  if (!brand) return { error: "Your link is no longer active. Ask us for a new one." };

  const text = body.trim();
  if (text.length < 2) return { error: "Nothing to send." };
  if (text.length > 4000) return { error: "That is longer than we can take." };

  const mod = moderateText(text);
  if (mod.state === "blocked") {
    return { error: "We cannot accept that message. " + mod.notes.join(" ") };
  }

  await addMessage(brand.id, "them", brand.contactName ?? brand.name, text);
  revalidatePath("/licensing/dashboard");
  revalidatePath("/admin/licensing");
  return { ok: true, message: "Sent." };
}
