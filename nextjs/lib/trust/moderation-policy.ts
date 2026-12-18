/* Moderation policy — the pure half.
 *
 * content/policy/child-safety.md §6 (Moderation) and §7 (Blocking and
 * Reporting) are owner-approved. They describe a two-step pipeline, a
 * human review queue, a required reason category, and a stricter rule
 * for anything involving a minor. Everything in this file is one of
 * those sentences turned into data.
 *
 * No database, no "server-only", no secrets — so lib/trust/moderation.test.mjs
 * can check it line by line against the document, the way the game
 * engines are checked against their rules. The server-only callers are
 * lib/trust/reports.ts (filing) and app/admin/reports/actions.ts
 * (resolving).
 *
 * If this file disagrees with content/policy/child-safety.md, this file
 * is wrong.
 */

import type { SanctionKind } from "./model";

/* ========================= §7 report categories ====================== *
 *
 * "Reports go to the moderation queue with a required reason category
 *  (harassment, spam, inappropriate content, impersonation, cheating,
 *  other) and optional free text."
 *
 * All six are listed, in the policy's own order. `age` is an addition,
 * not in the §7 list: §6 makes child-safety the strictest lane, and a
 * reporter who thinks an account belongs to a child under 13 has
 * nowhere else to put it. Adding a category is stricter than the
 * document, never looser, so it does not need an amendment — but it is
 * recorded here so the next reader can see which items are the
 * policy's and which are ours.
 * ===================================================================== */

export const POLICY_REPORT_CATEGORIES = [
  "harassment",
  "spam",
  "inappropriate-content",
  "impersonation",
  "cheating",
  "other",
] as const;

/** Categories added by engineering on top of the §7 list. */
export const EXTRA_REPORT_CATEGORIES = ["age"] as const;

export const REPORT_CATEGORIES = [
  ...POLICY_REPORT_CATEGORIES,
  ...EXTRA_REPORT_CATEGORIES,
] as const;

export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ReportCategory, string> = {
  harassment: "Harassment or bullying",
  spam: "Spam or scam",
  "inappropriate-content": "Inappropriate content",
  impersonation: "Impersonation",
  cheating: "Cheating",
  age: "I think this account belongs to a child",
  other: "Something else",
};

export function isReportCategory(value: unknown): value is ReportCategory {
  return typeof value === "string" && (REPORT_CATEGORIES as readonly string[]).includes(value);
}

/* ============================ triage order =========================== *
 *
 * §6: "Human review queue at /admin/reports". §1 and §3 make
 * child-safety the strictest lane, and a live call has no transcript a
 * moderator can read afterwards — the only way to act on it is while it
 * is still happening. Those two jump the queue.
 * ===================================================================== */

export type ReportPriority = "low" | "normal" | "high" | "urgent";

/** Report subjects, in the order they appear in the data model. */
export type ReportSubjectKind =
  | "player" | "message" | "match" | "conversation" | "profile"
  | "video-session" | "creation";

export function derivePriority(
  kind: ReportSubjectKind,
  category?: ReportCategory,
): ReportPriority {
  // Child-safety first, always. Then live A/V, then everything else.
  if (category === "age") return "urgent";
  if (kind === "video-session") return "urgent";
  if (category === "harassment") return "high";
  if (category === "inappropriate-content") return "high";
  if (category === "impersonation") return "normal";
  if (category === "cheating") return "normal";
  if (category === "spam") return "low";
  return "normal";
}

/**
 * The response-time commitment for the human review queue — the gate
 * Phase 4 of docs/IMPLEMENTATION_PLAN.md asks for. These are hours from
 * the report being filed to a moderator claiming it, not to resolution.
 *
 * The urgent lane is the one with a real-world deadline behind it: a
 * child-safety allegation and a live call cannot wait for office hours.
 * It is also the reason Phase 4 cannot ship on engineering alone — one
 * hour means a named person on a rota, not a queue nobody is watching.
 */
export const PRIORITY_RESPONSE_HOURS: Record<ReportPriority, number> = {
  urgent: 1,
  high: 24,
  normal: 72,
  low: 168,
};

/** §6: a decision on an appeal, from filing. See lib/trust/sanctions.ts. */
export const APPEAL_RESPONSE_HOURS = 72;

/** True when a report is past its response target and nobody has claimed it. */
export function isOverdue(
  report: { createdAt: string; status: string; priority: ReportPriority },
  now: number = Date.now(),
): boolean {
  if (report.status !== "open") return false;
  const target = PRIORITY_RESPONSE_HOURS[report.priority] * 3_600_000;
  return now - Date.parse(report.createdAt) > target;
}

/* ====================== reporting is not a weapon ==================== */

export const REPORT_WINDOW_MS = 24 * 60 * 60 * 1000;
export const MAX_REPORTS_PER_DAY = 12;
/** Distinct complainants that auto-escalates an account for review. */
export const PILE_ON_THRESHOLD = 3;

/* =================== §6 automatic review of minors =================== *
 *
 * "Moderation for minor-interactions is stricter:
 *   - Any text message between a minor and an adult triggers an
 *     automatic review.
 *   - Any image uploaded by a minor is reviewed before being made
 *     visible to any other user."
 *
 * The first bullet is unconditional: a clean toxicity score does not
 * excuse the message from review, because the risk the sentence is
 * about — grooming — reads as perfectly polite to a classifier. So the
 * review is triggered by WHO is talking, not by what was said.
 *
 * The second bullet is satisfied today by §3 instead: a minor cannot
 * publish a creation or upload to the public gallery at all, so no
 * image of theirs is ever made visible to another user. If that gate is
 * ever opened, this is where the pre-publication review belongs.
 * ===================================================================== */

/** The filing identity for a review nobody reported. */
export const SYSTEM_REPORTER_ID = "system:auto-review";

export interface AutoReview {
  priority: ReportPriority;
  /** Shown to the moderator as the reason the item is in the queue. */
  reason: string;
}

/**
 * §6 bullet 1. Returns the review to queue, or null when none is owed.
 *
 * Priority is ours, not the document's: an automatic review is a
 * precaution rather than an allegation, so it does not take the
 * one-hour urgent lane unless the automated pass also had something to
 * say about the text. `high` means read today.
 */
export function minorAdultMessageReview(input: {
  senderIsMinor: boolean;
  recipientIsMinor: boolean;
  /** Verdict from the automated first pass (§6 step 1). */
  moderationStatus: "clean" | "flagged" | "blocked";
}): AutoReview | null {
  // A blocked message was never delivered — there is nothing to review.
  if (input.moderationStatus === "blocked") return null;
  // "between a minor and an adult" — exactly one side is a minor.
  if (input.senderIsMinor === input.recipientIsMinor) return null;
  const who = input.senderIsMinor ? "A minor messaged an adult" : "An adult messaged a minor";
  if (input.moderationStatus === "flagged") {
    return {
      priority: "urgent",
      reason: `${who}, and the automated pass flagged the text. Child-safety policy §6.`,
    };
  }
  return {
    priority: "high",
    reason: `${who}. Child-safety policy §6 requires a review of every message between a minor and an adult.`,
  };
}

/* ===================== resolution → enforcement ====================== *
 *
 * §6: "Admin can suspend, redact, or dismiss. Every decision is
 * audited." A resolution is only a word on a report; the sanction row
 * is what every capability gate reads. This mapping is what keeps the
 * two in step — before it existed, a resolution of "suspension"
 * restricted nothing at all.
 * ===================================================================== */

export type Resolution = "no-action" | "warning" | "suspension" | "ban";

export function sanctionForResolution(resolution: Resolution): SanctionKind | null {
  switch (resolution) {
    case "warning": return "warning";
    case "suspension": return "suspension";
    case "ban": return "ban";
    case "no-action": return null;
  }
}

/* §6 names three things a moderator can do. All three must exist, or
 * the only lever is the heaviest one. */
export const MODERATOR_ACTIONS = ["suspend", "redact", "dismiss"] as const;

/**
 * Subjects whose content can actually be removed. A match's chat, a
 * live call and a published creation each live in another collection
 * with its own visibility rules; redaction has not reached them, and
 * the admin UI must not offer a button that does nothing.
 */
export const REDACTABLE_SUBJECTS: readonly ReportSubjectKind[] = [
  "message", "conversation", "player", "profile",
];

export function canRedact(kind: ReportSubjectKind): boolean {
  return REDACTABLE_SUBJECTS.includes(kind);
}

export function defaultSanctionDays(kind: SanctionKind): number | undefined {
  switch (kind) {
    case "warning": return undefined;       // a warning does not expire
    case "chat-mute": return 3;
    case "video-ban": return 30;
    case "match-ban": return 7;
    case "tournament-ban": return 30;
    case "suspension": return 7;
    case "ban": return undefined;           // permanent
  }
}
