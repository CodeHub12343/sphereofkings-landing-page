"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, readSessionToken } from "@/lib/auth/token";
import { findAdminById } from "@/lib/db/collections/admin-users";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import {
  advance, getPartnership, markBoosting, reviewVideo, setAdminNotes, StageError,
  type BoardPartnership,
} from "@/lib/db/collections/board-partnerships";
import type { PartnerStage } from "@/lib/creator-kingdom/board-programme";

/* =================================================================== *
 * Administration of the two-video board programme.
 *
 * Every move writes an audit row naming the admin who made it. The
 * moves themselves are checked against the transition table in
 * lib/creator-kingdom/board-programme.ts, so this file cannot invent a
 * shortcut past fulfilment.
 * =================================================================== */

type Result = { ok: true; message: string } | { error: string };

async function requireAdmin() {
  const jar = await cookies();
  const payload = await readSessionToken(jar.get(ADMIN_SESSION_COOKIE)?.value, "admin");
  if (!payload) throw new Error("admin only");
  const user = await findAdminById(payload.id);
  return {
    id: payload.id,
    label: user?.displayName ?? user?.email ?? payload.id,
  };
}

async function move(
  id: string, from: PartnerStage, to: PartnerStage, summary: string,
  opts: { note?: string; patch?: Partial<BoardPartnership> } = {},
): Promise<Result> {
  const admin = await requireAdmin();
  try {
    await advance(id, from, to, admin.label, { note: opts.note, patch: opts.patch });
  } catch (e) {
    if (e instanceof StageError) return { error: e.message };
    throw e;
  }
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id, label: admin.label },
    action: `partner.${to}`,
    target: { collection: "boardPartnerships", id },
    summary: `${summary} (${from} → ${to})`,
    details: { from, to, note: opts.note ?? null },
  }).catch(() => {});
  revalidatePath("/admin/partners");
  return { ok: true, message: summary };
}

export async function approveAction(id: string): Promise<Result> {
  return move(id, "applied", "approved", "Approved a board partner");
}

export async function rejectAction(id: string, reason: string): Promise<Result> {
  const r = reason.trim();
  if (!r) return { error: "Give a reason. The partner is shown it." };
  return move(id, "applied", "rejected", "Declined a board partner application", {
    note: r, patch: { rejectionReason: r },
  });
}

export async function approveVideoAction(id: string, n: 1 | 2): Promise<Result> {
  const admin = await requireAdmin();
  const p = await getPartnership(id);
  if (!p) return { error: "Partnership not found." };
  const from: PartnerStage = n === 1 ? "video1_submitted" : "video2_submitted";
  const to: PartnerStage = n === 1 ? "video1_approved" : "video2_approved";
  if (p.stage !== from) return { error: `No video ${n} is waiting for review.` };
  await reviewVideo(id, n, true, admin.label);
  return move(id, from, to, `Approved video ${n}`);
}

export async function rejectVideoAction(id: string, n: 1 | 2, note: string): Promise<Result> {
  const admin = await requireAdmin();
  const note2 = note.trim();
  if (!note2) return { error: "Say what needs changing. The partner is shown it." };
  const p = await getPartnership(id);
  if (!p) return { error: "Partnership not found." };
  const from: PartnerStage = n === 1 ? "video1_submitted" : "video2_submitted";
  // A rejected video sends the partner back to the stage they can
  // submit from — for video 2 that is "fulfilled", never earlier.
  const to: PartnerStage = n === 1 ? "approved" : "fulfilled";
  if (p.stage !== from) return { error: `No video ${n} is waiting for review.` };
  await reviewVideo(id, n, false, admin.label, note2);
  return move(id, from, to, `Sent video ${n} back`, { note: note2 });
}

export async function startBoostAction(id: string, n: 1 | 2, note: string): Promise<Result> {
  const admin = await requireAdmin();
  const p = await getPartnership(id);
  if (!p) return { error: "Partnership not found." };
  const from: PartnerStage = n === 1 ? "video1_approved" : "video2_approved";
  const to: PartnerStage = n === 1 ? "video1_boosting" : "video2_boosting";
  if (p.stage !== from) return { error: `Video ${n} is not waiting to be boosted.` };
  await markBoosting(id, n, admin.label, note.trim() || undefined);
  return move(id, from, to, `Started boosting video ${n}`, { note: note.trim() || undefined });
}

export async function awaitFulfilmentAction(id: string): Promise<Result> {
  const p = await getPartnership(id);
  if (!p) return { error: "Partnership not found." };
  const from = p.stage === "video1_boosting" ? "video1_boosting" as const : "video1_approved" as const;
  return move(id, from, "awaiting_fulfilment", "Queued a board for fulfilment");
}

/**
 * Record that the board has actually been sent.
 *
 * This is the gate the whole programme turns on: until it is called,
 * the partner cannot submit their second video.
 */
export async function recordFulfilmentAction(
  id: string, carrier: string, tracking: string, note: string,
): Promise<Result> {
  const admin = await requireAdmin();
  const p = await getPartnership(id);
  if (!p) return { error: "Partnership not found." };
  if (p.stage !== "awaiting_fulfilment") {
    return { error: `This partnership is at “${p.stage}” and is not awaiting fulfilment.` };
  }
  return move(id, "awaiting_fulfilment", "fulfilled", "Recorded a board as sent", {
    note: carrier ? `${carrier} ${tracking}`.trim() : undefined,
    patch: {
      fulfilment: {
        recordedAt: new Date().toISOString(),
        recordedBy: admin.label,
        ...(carrier.trim() ? { carrier: carrier.trim() } : {}),
        ...(tracking.trim() ? { tracking: tracking.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      },
    },
  });
}

export async function completeAction(id: string): Promise<Result> {
  const p = await getPartnership(id);
  if (!p) return { error: "Partnership not found." };
  const from = p.stage === "video2_boosting" ? "video2_boosting" as const : "video2_approved" as const;
  return move(id, from, "complete", "Closed a partnership as complete");
}

export async function suspendAction(id: string, reason: string): Promise<Result> {
  const p = await getPartnership(id);
  if (!p) return { error: "Partnership not found." };
  const r = reason.trim();
  if (!r) return { error: "Give a reason." };
  return move(id, p.stage, "suspended", "Suspended a partnership", { note: r });
}

export async function notesAction(id: string, notes: string): Promise<Result> {
  const admin = await requireAdmin();
  await setAdminNotes(id, notes);
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id, label: admin.label },
    action: "partner.notes",
    target: { collection: "boardPartnerships", id },
    summary: "Updated partner notes",
    details: {},
  }).catch(() => {});
  revalidatePath("/admin/partners");
  return { ok: true, message: "Notes saved." };
}
