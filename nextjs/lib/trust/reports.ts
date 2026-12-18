import "server-only";
import {
  countReportsBy, createReport, distinctOpenReporters, duplicateReport,
  getConversation, listMessages,
} from "@/lib/db/collections/safety-io";
import type { ModerationReport, ReportSubject } from "@/lib/db/collections/safety";
import {
  derivePriority, MAX_REPORTS_PER_DAY, PILE_ON_THRESHOLD, REPORT_WINDOW_MS,
} from "./moderation-policy";
import { getMatch } from "@/lib/db/collections/matches";
import { findPlayerById } from "@/lib/db/collections/players";
import { getVideoSession, updateVideoSession } from "@/lib/db/collections/trust";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { sendEmail } from "@/lib/email/send";
import { addBlock } from "@/lib/db/collections/trust";

/* =================================================================== *
 * Filing a report.
 *
 * Three things the raw route handler did not do, and which a real
 * moderation queue cannot work without:
 *
 *   1. resolve WHO the report is about, so a sanction is possible
 *   2. snapshot the evidence, so it cannot be edited away
 *   3. rate-limit and de-duplicate, so reporting is not a weapon
 * =================================================================== */

/* Triage order, rate limits and the pile-on threshold all live in
 * lib/trust/moderation-policy.ts, which is pure and has a conformance
 * suite against content/policy/child-safety.md §6/§7. */

export type FileReportResult =
  | { ok: true; report: ModerationReport; escalated: boolean }
  | { ok: false; error: string; code: "rate-limited" | "duplicate" | "bad-subject" | "self" };

export interface FileReportInput {
  reporterId: string;
  subjectKind: ReportSubject;
  subjectId: string;
  reason: string;
  category?: ModerationReport["category"];
  /** Also block the reported player for the reporter. */
  alsoBlock?: boolean;
}

export async function fileReport(input: FileReportInput): Promise<FileReportResult> {
  const since = new Date(Date.now() - REPORT_WINDOW_MS).toISOString();

  const recent = await countReportsBy(input.reporterId, since);
  if (recent >= MAX_REPORTS_PER_DAY) {
    return {
      ok: false,
      code: "rate-limited",
      error:
        "You have filed a lot of reports today. Our moderators are already working through them — please try again tomorrow.",
    };
  }

  const dupe = await duplicateReport(input.reporterId, input.subjectKind, input.subjectId, since);
  if (dupe) {
    return {
      ok: false,
      code: "duplicate",
      error: "You have already reported this. A moderator will look at it shortly.",
    };
  }

  const resolved = await resolveSubject(input.subjectKind, input.subjectId, input.reporterId);
  if (!resolved) {
    return { ok: false, code: "bad-subject", error: "We could not find what you are reporting." };
  }
  if (resolved.offenderId && resolved.offenderId === input.reporterId) {
    return { ok: false, code: "self", error: "You cannot report your own account." };
  }

  let priority = derivePriority(input.subjectKind, input.category);

  /* feature.priority-support (decision item 12). A paying member's
   * report is lifted one step up the queue — and never into the urgent
   * lane, which is child-safety and live A/V. Nothing bought on this
   * platform buys priority over a child's safety; supportLiftsPriority
   * enforces that, not a comment. */
  try {
    const { entitlementSlugs } = await import("@/lib/store/entitlements");
    const { supportLiftsPriority } = await import("@/lib/store/gates");
    priority = supportLiftsPriority(await entitlementSlugs(input.reporterId), priority);
  } catch { /* no entitlement store configured — ordinary priority */ }

  const report = await createReport({
    reporterId: input.reporterId,
    subjectKind: input.subjectKind,
    subjectId: input.subjectId,
    reason: input.reason,
    category: input.category,
    offenderId: resolved.offenderId,
    offenderUsername: resolved.offenderUsername,
    priority,
    context: resolved.context,
    evidence: resolved.evidence,
  });

  // A video report is time-critical: end the call immediately rather
  // than leave the reporter in it waiting for a human.
  if (input.subjectKind === "video-session") {
    await updateVideoSession(input.subjectId, {
      status: "ended",
      endedAt: new Date().toISOString(),
      endedBy: input.reporterId,
      endReason: "reported",
    }).catch(() => {});
  }

  if (input.alsoBlock && resolved.offenderId) {
    await addBlock(input.reporterId, resolved.offenderId).catch(() => {});
  }

  let escalated = false;
  if (resolved.offenderId) {
    const complainants = await distinctOpenReporters(resolved.offenderId);
    escalated = complainants >= PILE_ON_THRESHOLD || priority === "urgent";
  }

  await recordAuditEvent({
    actor: { kind: "player", id: input.reporterId },
    action: "report.filed",
    target: { collection: "moderationReports", id: report.id },
    summary: `Report filed against ${resolved.offenderUsername ?? resolved.offenderId ?? "unknown"} (${input.subjectKind}, ${priority})`,
    details: {
      subjectKind: input.subjectKind,
      subjectId: input.subjectId,
      category: input.category ?? null,
      priority,
      escalated,
    },
  }).catch(() => {});

  const notify = process.env.MODERATION_NOTIFY_EMAIL;
  if (notify && (priority === "urgent" || priority === "high" || escalated)) {
    const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sphereofkings.com").replace(/\/$/, "");
    await sendEmail({
      to: notify,
      subject: `${priority === "urgent" ? "🚨 URGENT" : "⚠️"} report · ${input.subjectKind} · ${resolved.offenderUsername ?? "unknown"}`,
      html: `<p>A ${priority} report was filed${escalated ? " and the account is now auto-escalated" : ""}.</p>
        <ul>
          <li><strong>Subject:</strong> ${input.subjectKind} / ${input.subjectId}</li>
          <li><strong>About:</strong> ${resolved.offenderUsername ?? resolved.offenderId ?? "unknown"}</li>
          <li><strong>Category:</strong> ${input.category ?? "unspecified"}</li>
        </ul>
        <p><strong>Reason:</strong> ${escapeHtml(input.reason)}</p>
        <p><a href="${site}/admin/reports">Open the moderation queue</a></p>`,
    }).catch(() => {});
  }

  return { ok: true, report, escalated };
}

interface ResolvedSubject {
  offenderId?: string;
  offenderUsername?: string;
  context?: Record<string, string>;
  evidence?: string[];
}

/**
 * Map a report subject onto the account responsible, plus a snapshot of
 * the surrounding content. Returns null when the subject does not exist.
 */
async function resolveSubject(
  kind: ReportSubject,
  id: string,
  reporterId: string,
): Promise<ResolvedSubject | null> {
  switch (kind) {
    case "player":
    case "profile": {
      const p = await findPlayerById(id);
      if (!p) return null;
      return {
        offenderId: p.id,
        offenderUsername: p.username,
        evidence: [`displayName: ${p.displayName}`, `bio: ${p.bio ?? "(none)"}`],
      };
    }
    case "match": {
      const m = await getMatch(id);
      if (!m) return null;
      const other =
        m.challenger.playerId === reporterId ? m.opponent : m.challenger;
      const chat = (m.chatMessages ?? []).slice(-20)
        .map((c) => `[${c.iso}] ${c.displayName}: ${c.text}`);
      return {
        offenderId: other.playerId || undefined,
        offenderUsername: other.username || undefined,
        context: { matchId: m.id, game: m.game, status: m.status },
        evidence: chat.length ? chat : ["(no in-match chat)"],
      };
    }
    case "conversation":
    case "message": {
      // For a message report the id may be the message or the thread;
      // resolve through the conversation either way.
      const conv = await getConversation(id);
      if (conv) {
        const otherIdx = conv.participantIds.findIndex((p) => p !== reporterId);
        const msgs = await listMessages(conv.id);
        return {
          offenderId: conv.participantIds[otherIdx],
          offenderUsername: conv.participantUsernames[otherIdx],
          context: { conversationId: conv.id },
          evidence: msgs.slice(-20).map((m) => `[${m.createdAt}] ${m.senderId}: ${m.body}`),
        };
      }
      return { context: { messageId: id }, evidence: [`messageId: ${id}`] };
    }
    case "video-session": {
      const s = await getVideoSession(id);
      if (!s) return null;
      const other = s.participantIds.find((p) => p !== reporterId);
      const p = other ? await findPlayerById(other) : null;
      return {
        offenderId: other,
        offenderUsername: p?.username,
        context: { videoSessionId: s.id, matchId: s.matchId, status: s.status },
        evidence: [
          `call started: ${s.startedAt ?? "(never connected)"}`,
          `call status at report: ${s.status}`,
        ],
      };
    }
    case "creation":
      return { context: { creationId: id }, evidence: [`creationId: ${id}`] };
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
