"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { ADMIN_SESSION_COOKIE, readSessionToken } from "@/lib/auth/token";
import {
  attachSanctionToReport, findReport, redactMessages, resolveReport, setReportStatus,
} from "@/lib/db/collections/safety-io";
import { findPlayerById, updatePlayer } from "@/lib/db/collections/players";
import type { ModerationReport } from "@/lib/db/collections/safety";
import type { SanctionKind } from "@/lib/db/collections/trust";
import { pushNotification } from "@/lib/notifications";
import { issueSanction } from "@/lib/trust/sanctions";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import {
  defaultSanctionDays, sanctionForResolution, SYSTEM_REPORTER_ID,
} from "@/lib/trust/moderation-policy";

async function requireAdmin() {
  const jar = await cookies();
  const admin = await readSessionToken(jar.get(ADMIN_SESSION_COOKIE)?.value, "admin");
  if (!admin) throw new Error("admin only");
  return admin;
}

/**
 * Resolve a report AND, where the resolution implies a restriction,
 * issue the sanction that actually enforces it.
 *
 * Before this, choosing "suspension" recorded the word "suspension" on
 * the report and changed nothing about the account. The sanction row is
 * what every gate reads, so it is created here in the same step.
 */
export async function resolveReportAction(opts: {
  reportId: string;
  resolution: NonNullable<ModerationReport["resolution"]>;
  note?: string;
  /** Duration for a time-boxed sanction; ignored for ban / no-action. */
  days?: number;
  /** Override the sanction kind the resolution would imply. */
  sanctionKind?: SanctionKind;
}) {
  const admin = await requireAdmin();
  const report = await findReport(opts.reportId);
  if (!report) throw new Error("report not found");

  await resolveReport(opts.reportId, {
    resolution: opts.resolution,
    resolvedByAdminId: admin.id,
    resolutionNote: opts.note,
  });

  const kind = opts.sanctionKind ?? sanctionForResolution(opts.resolution);
  if (kind && report.offenderId) {
    const sanction = await issueSanction({
      playerId: report.offenderId,
      kind,
      reason: opts.note?.trim()
        ? `${opts.note.trim()} (report ${report.id})`
        : `Breach of the community rules, reported ${new Date(report.createdAt).toDateString()}`,
      days: kind === "ban" ? undefined : (opts.days ?? defaultSanctionDays(kind)),
      reportId: report.id,
      issuedByAdminId: admin.id,
    });
    await attachSanctionToReport(report.id, sanction.id);
  } else if (kind && !report.offenderId) {
    // A report with no resolved offender cannot be enforced. Audit the
    // gap loudly rather than let the moderator believe they acted.
    await recordAuditEvent({
      actor: { kind: "admin-session", id: admin.id },
      action: "report.unenforceable",
      target: { collection: "moderationReports", id: report.id },
      summary: `Resolution "${opts.resolution}" could not be enforced — no offender account on the report`,
      details: { subjectKind: report.subjectKind, subjectId: report.subjectId },
    }).catch(() => {});
  }

  // An automatic §6 review has no human reporter to tell.
  if (report.reporterId !== SYSTEM_REPORTER_ID) {
    await pushNotification({
      recipientId: report.reporterId,
      kind: "report-resolved",
      payload: { reportId: opts.reportId, resolution: opts.resolution },
    });
  }

  revalidatePath("/admin/reports");
  revalidatePath("/admin/trust/sanctions");
}

/** Park a report as "being looked at" so two moderators don't collide. */
export async function claimReportAction(reportId: string) {
  const admin = await requireAdmin();
  await setReportStatus(reportId, "reviewing", admin.id);
  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id },
    action: "report.claimed",
    target: { collection: "moderationReports", id: reportId },
    summary: "Report claimed for review",
  }).catch(() => {});
  revalidatePath("/admin/reports");
}

/** Dismiss without action and without notifying anyone of a sanction. */
export async function dismissReportAction(reportId: string, note?: string) {
  const admin = await requireAdmin();
  const report = await findReport(reportId);
  await resolveReport(reportId, {
    resolution: "no-action",
    resolvedByAdminId: admin.id,
    resolutionNote: note ?? "Dismissed — no breach found",
  });
  await setReportStatus(reportId, "dismissed", admin.id);
  if (report && report.reporterId !== SYSTEM_REPORTER_ID) {
    await pushNotification({
      recipientId: report.reporterId,
      kind: "report-resolved",
      payload: { reportId, resolution: "no-action" },
    });
  }
  revalidatePath("/admin/reports");
}


/**
 * child-safety.md §6: "Admin can suspend, redact, or dismiss."
 *
 * Redaction is the lightest real action: the offending text goes, the
 * account keeps its access. Without it the mildest thing a moderator
 * could do about one bad message was warn the person and leave the
 * message up.
 *
 * The report is NOT resolved here — a moderator may redact and then
 * still decide on a restriction — but the removal is audited either
 * way, with a count of what went.
 */
export async function redactSubjectAction(opts: { reportId: string; note?: string }) {
  const admin = await requireAdmin();
  const report = await findReport(opts.reportId);
  if (!report) throw new Error("report not found");

  let removed = 0;
  let what = "";

  switch (report.subjectKind) {
    case "message": {
      removed = await redactMessages({ messageId: report.subjectId }, admin.id);
      if (removed === 0 && report.context?.conversationId) {
        // Message reports filed against a thread carry the conversation
        // id instead; fall through to the offender's side of it.
        removed = await redactMessages(
          { conversationId: report.context.conversationId, senderId: report.offenderId },
          admin.id,
        );
      }
      what = `${removed} message${removed === 1 ? "" : "s"}`;
      break;
    }
    case "conversation": {
      removed = await redactMessages(
        { conversationId: report.subjectId, senderId: report.offenderId }, admin.id,
      );
      what = `${removed} message${removed === 1 ? "" : "s"} from the thread`;
      break;
    }
    case "player":
    case "profile": {
      const p = report.offenderId ? await findPlayerById(report.offenderId) : null;
      if (!p) throw new Error("no account on this report to redact");
      await updatePlayer(p.id, { bio: "" });
      removed = p.bio ? 1 : 0;
      what = removed ? "the profile bio" : "nothing — the bio was already empty";
      break;
    }
    default:
      // A match's chat, a live call and a published creation each live
      // in another collection with its own visibility rules. Say so
      // rather than report a redaction that did not happen.
      throw new Error(
        `Redaction is not available for a ${report.subjectKind} report yet — ` +
        `apply a restriction or dismiss it.`,
      );
  }

  await recordAuditEvent({
    actor: { kind: "admin-session", id: admin.id },
    action: "report.redacted",
    target: { collection: "moderationReports", id: report.id },
    summary: `Redacted ${what} on report ${report.id}`,
    details: {
      subjectKind: report.subjectKind,
      subjectId: report.subjectId,
      offenderId: report.offenderId ?? null,
      removed,
      note: opts.note ?? null,
    },
  }).catch(() => {});

  revalidatePath("/admin/reports");
  return { removed, what };
}
