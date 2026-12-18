"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, readSessionToken } from "@/lib/auth/token";
import { findAdminById } from "@/lib/db/collections/admin-users";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import {
  type ContestStatus, type SubmissionScore,
  getContest, updateContest, disqualifyEntrant, findEntrantById,
  scoreSubmission, setSubmissionStatus, getSubmission,
  eligibleEntrants, listSubmissions, entrantsByIds, latestDraw,
  setConceptShowcase,
} from "@/lib/db/collections/contests";
import { runSelection } from "@/lib/contests/draw";
import { notifyWinners } from "@/lib/contests/notify";
import { SELECTION_DELAY_DAYS } from "@/lib/contests/config";

/* =================================================================== *
 * Contest administration.
 *
 * Every state change here writes an audit row naming the admin who
 * made it. The draw and the judged selection are the two that matter
 * most: both are refused unless entries are closed, and both are
 * refused a second time.
 * =================================================================== */

type Result = { ok: true; message: string } | { error: string };

async function requireAdmin() {
  const jar = await cookies();
  const payload = await readSessionToken(jar.get(ADMIN_SESSION_COOKIE)?.value, "admin");
  if (!payload) throw new Error("admin only");
  const user = await findAdminById(payload.id);
  return {
    id: payload.id,
    email: user?.email,
    role: user?.role,
    label: user?.displayName ?? user?.email ?? payload.id,
  };
}

async function audit(
  actor: Awaited<ReturnType<typeof requireAdmin>>,
  action: string, targetId: string, summary: string,
  details?: Record<string, unknown>,
) {
  await recordAuditEvent({
    actor: { kind: "admin-session", id: actor.id, email: actor.email, role: actor.role },
    action, target: { collection: "contests", id: targetId }, summary, details,
  });
}

function refresh() {
  revalidatePath("/admin/contests");
  revalidatePath("/contests");
  revalidatePath("/contests/vote");
  revalidatePath("/contests/invent");
  revalidatePath("/contests/winners");
  revalidatePath("/contests/concepts");
}

/* ----------------------------- schedule ----------------------------- */

/**
 * Set the shared closing date. Both contests close on the day the
 * Kickstarter campaign ends, and winner selection is that date plus 15
 * days — so the selection date is derived here rather than typed, and
 * cannot drift away from the owner's instruction.
 */
export async function setCloseDateAction(contestIds: string[], closesAt: string): Promise<Result> {
  let actor;
  try { actor = await requireAdmin(); } catch { return { error: "Admin sign-in required." }; }

  const when = new Date(closesAt);
  if (Number.isNaN(when.getTime())) return { error: "That is not a valid date and time." };
  if (when.getTime() < Date.now()) {
    return { error: "The closing date is in the past. Pick the day the campaign ends." };
  }
  const selection = new Date(when.getTime() + SELECTION_DELAY_DAYS * 86400_000).toISOString();

  for (const id of contestIds) {
    const c = await getContest(id);
    if (!c) continue;
    if (c.status === "selected") continue;
    await updateContest(id, { closesAt: when.toISOString(), selectionAt: selection });
    await audit(actor, "contest.schedule", id,
      `Closing set to ${when.toISOString()}; selection ${selection}`,
      { previousClosesAt: c.closesAt ?? null, closesAt: when.toISOString(), selectionAt: selection });
  }
  refresh();
  return {
    ok: true,
    message: `Both contests now close ${when.toUTCString()}. Winners are selected ` +
      `${SELECTION_DELAY_DAYS} days later, on ${new Date(selection).toUTCString()}.`,
  };
}

export async function setStatusAction(contestId: string, status: ContestStatus): Promise<Result> {
  let actor;
  try { actor = await requireAdmin(); } catch { return { error: "Admin sign-in required." }; }

  const c = await getContest(contestId);
  if (!c) return { error: "No such contest." };
  if (c.status === "selected") {
    return { error: "Winners have already been selected. This contest cannot be reopened." };
  }
  if (status === "open" && !c.closesAt) {
    return { error: "Set the closing date before opening entries." };
  }
  await updateContest(contestId, { status });
  await audit(actor, "contest.status", contestId,
    `Status ${c.status} → ${status}`, { from: c.status, to: status });
  refresh();
  return { ok: true, message: `“${c.title}” is now ${status}.` };
}

/* --------------------------- eligibility ---------------------------- */

export async function disqualifyEntrantAction(
  entrantId: string, reason: string,
): Promise<Result> {
  let actor;
  try { actor = await requireAdmin(); } catch { return { error: "Admin sign-in required." }; }
  if (!reason.trim()) return { error: "Give a reason — it goes in the audit record." };

  const entrant = await findEntrantById(entrantId);
  if (!entrant) return { error: "No such entrant." };
  const contest = await getContest(entrant.contestId);
  if (contest?.status === "selected") {
    return { error: "Winners are already drawn. Disqualifying now would not change the result." };
  }
  await disqualifyEntrant(entrantId, reason.trim());
  await audit(actor, "contest.disqualify", entrant.contestId,
    `Disqualified ${entrant.email}: ${reason.trim()}`,
    { entrantId, email: entrant.email, reason: reason.trim() });
  refresh();
  return { ok: true, message: `${entrant.email} is out of the pool.` };
}

/* ----------------------------- judging ------------------------------ */

export async function scoreSubmissionAction(
  submissionId: string,
  raw: Omit<SubmissionScore, "judge" | "scoredAt">,
): Promise<Result> {
  let actor;
  try { actor = await requireAdmin(); } catch { return { error: "Admin sign-in required." }; }

  const sub = await getSubmission(submissionId);
  if (!sub) return { error: "No such entry." };

  // The published weights are the maximums. A score above them would
  // quietly change the criteria entrants were shown.
  const limits: [keyof typeof raw, number, string][] = [
    ["originality", 25, "Originality and creativity"],
    ["printability", 25, "3D-printing feasibility"],
    ["gameplay", 20, "Gameplay and entertainment"],
    ["commercial", 15, "Commercial potential"],
    ["sphericalFit", 10, "Spherical design integration"],
    ["assembly", 5, "Ease of assembly"],
  ];
  for (const [key, max, label] of limits) {
    const v = Number(raw[key]);
    if (!Number.isFinite(v) || v < 0 || v > max) {
      return { error: `${label} must be between 0 and ${max}.` };
    }
  }

  await scoreSubmission(submissionId, {
    ...raw,
    originality: Number(raw.originality), printability: Number(raw.printability),
    gameplay: Number(raw.gameplay), commercial: Number(raw.commercial),
    sphericalFit: Number(raw.sphericalFit), assembly: Number(raw.assembly),
    judge: actor.label,
    scoredAt: new Date().toISOString(),
  });
  const total = limits.reduce((a, [k]) => a + Number(raw[k]), 0);
  await audit(actor, "contest.score", sub.contestId,
    `Scored “${sub.gameName}” ${total}/100`, { submissionId, total, judge: actor.label });
  revalidatePath("/admin/contests/judging");
  return { ok: true, message: `“${sub.gameName}” scored ${total}/100 by ${actor.label}.` };
}

export async function setSubmissionStatusAction(
  submissionId: string, status: "submitted" | "under-review" | "shortlisted" | "rejected",
  note?: string,
): Promise<Result> {
  let actor;
  try { actor = await requireAdmin(); } catch { return { error: "Admin sign-in required." }; }
  const sub = await getSubmission(submissionId);
  if (!sub) return { error: "No such entry." };
  await setSubmissionStatus(submissionId, status, note);
  await audit(actor, "contest.submission.status", sub.contestId,
    `“${sub.gameName}” ${sub.status} → ${status}`, { submissionId, from: sub.status, to: status, note });
  revalidatePath("/admin/contests/judging");
  return { ok: true, message: `“${sub.gameName}” is now ${status}.` };
}

/* -------------------------- winner selection ------------------------ */

export async function runSelectionAction(contestId: string): Promise<Result> {
  let actor;
  try { actor = await requireAdmin(); } catch { return { error: "Admin sign-in required." }; }

  const c = await getContest(contestId);
  if (!c) return { error: "No such contest." };

  try {
    const { draw, alreadyRun, short } = await runSelection(c, `admin:${actor.label}`);
    if (alreadyRun) {
      return { error: `Winners were already selected on ${new Date(draw.drawnAt ?? draw.sealedAt).toUTCString()}. A second run would change a published result.` };
    }
    await audit(actor, "contest.select", contestId,
      `${draw.kind === "random" ? "Drew" : "Selected"} ${draw.winnerEntrantIds.length} winners ` +
      `from a pool of ${draw.poolSize}`,
      { drawId: draw.id, poolHash: draw.poolHash, poolSize: draw.poolSize,
        winners: draw.winnerEntrantIds.length, method: draw.method, shortfall: draw.shortfall ?? 0 });
    refresh();
    return {
      ok: true,
      message: `${draw.winnerEntrantIds.length} winners recorded from a pool of ${draw.poolSize}.` +
        (short ? ` The pool was smaller than ${c.winnerCount}; the shortfall is recorded.` : "") +
        ` Pool hash ${draw.poolHash.slice(0, 16)}…`,
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "The selection failed." };
  }
}

export async function notifyWinnersAction(contestId: string): Promise<Result> {
  let actor;
  try { actor = await requireAdmin(); } catch { return { error: "Admin sign-in required." }; }
  const draw = await latestDraw(contestId);
  if (!draw) return { error: "No winners have been selected yet." };
  if (draw.notifiedAt) {
    return { error: `Winners were emailed on ${new Date(draw.notifiedAt).toUTCString()}. They are not emailed twice.` };
  }
  const result = await notifyWinners(contestId);
  if ("error" in result) return result;
  if (result.suppressed) {
    await audit(actor, "contest.notify", contestId,
      "Notification marked done without sending (winner emails are switched off)",
      { drawId: draw.id, suppressed: true });
    refresh();
    return {
      ok: true,
      message: "Winner emails are switched off, so nothing was sent — the draw is marked " +
        "notified so nobody is emailed twice later. Set FEATURE_CONTEST_WINNER_EMAILS=1 to send.",
    };
  }
  await audit(actor, "contest.notify", contestId,
    `Emailed ${result.sent} winners`, { drawId: draw.id, sent: result.sent, failed: result.failed });
  refresh();
  return {
    ok: true,
    message: `${result.sent} winner${result.sent === 1 ? "" : "s"} emailed` +
      (result.failed ? `, ${result.failed} failed — see the audit log.` : "."),
  };
}

/* ------------------------------ export ------------------------------ */

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The eligible pool as CSV, for the owner's own records. */
export async function exportPoolAction(contestId: string): Promise<{ csv: string } | { error: string }> {
  let actor;
  try { actor = await requireAdmin(); } catch { return { error: "Admin sign-in required." }; }
  const pool = await eligibleEntrants(contestId);
  const draw = await latestDraw(contestId);
  const winners = new Set(draw?.winnerEntrantIds ?? []);
  const rows = [
    ["entrantId", "email", "displayName", "confirmedAt", "enteredAt", "winner"].join(","),
    ...pool.map((e) => [
      e.id, e.email, e.displayName ?? "", e.emailVerifiedAt ?? "", e.createdAt,
      winners.has(e.id) ? "yes" : "no",
    ].map(csvCell).join(",")),
  ];
  await audit(actor, "contest.export", contestId,
    `Exported the eligible pool (${pool.length} rows)`, { rows: pool.length });
  return { csv: rows.join("\n") };
}

/** Every invention entry as CSV, scores included. */
export async function exportSubmissionsAction(
  contestId: string,
): Promise<{ csv: string } | { error: string }> {
  let actor;
  try { actor = await requireAdmin(); } catch { return { error: "Admin sign-in required." }; }
  const subs = await listSubmissions(contestId);
  const entrants = await entrantsByIds(subs.map((s) => s.entrantId));
  const byId = new Map(entrants.map((e) => [e.id, e]));
  const rows = [
    ["submissionId", "gameName", "category", "players", "email", "status", "totalScore",
      "judges", "concept", "rules", "pieces", "printing", "files", "submittedAt"].join(","),
    ...subs.map((s) => [
      s.id, s.gameName, s.category, s.players, byId.get(s.entrantId)?.email ?? "",
      s.status, s.totalScore ?? "", s.scores.map((x) => x.judge).join(" | "),
      s.concept, s.rules, s.pieces, s.printing, s.assetUrls.join(" | "), s.createdAt,
    ].map(csvCell).join(",")),
  ];
  await audit(actor, "contest.export", contestId,
    `Exported ${subs.length} invention entries`, { rows: subs.length });
  return { csv: rows.join("\n") };
}

/* ------------------------- concept gallery --------------------------- *
 * Publishing a concept makes an entrant's idea public, so it is a
 * deliberate act by a named administrator who has read the entry and
 * written a cleared summary. Nothing here can be automated.
 * --------------------------------------------------------------------- */

export async function publishConceptAction(
  _prev: unknown, form: FormData,
): Promise<Result> {
  const actor = await requireAdmin();
  const submissionId = String(form.get("submissionId") ?? "");
  const credit = String(form.get("credit") ?? "");
  const summary = String(form.get("summary") ?? "");
  const assetUrls = form.getAll("assetUrls").map(String);

  if (!submissionId) return { error: "No submission chosen." };

  const sub = await getSubmission(submissionId);
  if (!sub) return { error: "That submission does not exist." };

  const res = await setConceptShowcase({
    submissionId, showcased: true, credit, summary, assetUrls, by: actor.label,
  });
  if (!res.ok) return { error: res.error };

  await audit(actor, "contest.concept.publish", submissionId,
    `Published "${sub.gameName}" to the public concept gallery`,
    { credit: credit || "(unattributed)", images: assetUrls.length });
  refresh();
  return { ok: true, message: `"${sub.gameName}" is now in the public gallery.` };
}

export async function unpublishConceptAction(
  _prev: unknown, form: FormData,
): Promise<Result> {
  const actor = await requireAdmin();
  const submissionId = String(form.get("submissionId") ?? "");
  if (!submissionId) return { error: "No submission chosen." };

  const sub = await getSubmission(submissionId);
  if (!sub) return { error: "That submission does not exist." };

  const res = await setConceptShowcase({
    submissionId, showcased: false, by: actor.label,
  });
  if (!res.ok) return { error: res.error };

  // Votes already cast are deliberately kept. Removing a concept from
  // view is a publication decision; deleting the votes would quietly
  // rewrite the contest record, which has to stay auditable.
  await audit(actor, "contest.concept.unpublish", submissionId,
    `Removed "${sub.gameName}" from the public concept gallery (votes kept)`);
  refresh();
  return { ok: true, message: `"${sub.gameName}" is no longer public. Its votes are kept on record.` };
}
