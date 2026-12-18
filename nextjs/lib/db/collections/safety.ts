import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db/mongo";
import type {
  ReportCategory, ReportPriority as PolicyReportPriority,
  ReportSubjectKind, Resolution,
} from "@/lib/trust/moderation-policy";

export type ConsentMechanism = "micro-charge" | "manual-admin";
export type ConsentStatus = "pending" | "granted" | "revoked" | "expired";

/** The audit trail for every parental-consent event (ADR-0006). */
export interface PlayerConsent {
  _id?: ObjectId;
  playerId: string;
  parentEmail: string;
  mechanism: ConsentMechanism;
  status: ConsentStatus;
  // Stripe refs — present only for micro-charge consent.
  stripeChargeId?: string;
  stripeRefundId?: string;
  token: string;         // one-time token sent to the parent's email
  tokenExpiresAt: string;
  requestedAt: string;
  grantedAt?: string;
  revokedAt?: string;
  // Account summary digest the parent saw, snapshotted.
  digest: string;
  /**
   * Which capability scopes the parent approved — child-safety.md §3 as
   * clarified 2026-11-30. §4 step 3 shows them each capability being
   * requested, so the record stores what they were actually shown
   * rather than a single yes. Absent on a consent granted before this
   * existed; lib/trust/policy.ts reads that as LEGACY_CONSENT_SCOPES.
   */
  scopes?: string[];
}

export interface Conversation {
  _id?: ObjectId;
  id: string;                     // uuid
  participantIds: string[];       // length 2 at launch; group DMs are Phase 9
  participantUsernames: string[]; // mirrored for cheap listing
  participantDisplayNames: string[];
  // A conversation is "accepted" once the recipient opens it or
  // sends a reply. Before that the recipient can decline it, which
  // archives the conversation (both sides).
  status: "pending" | "accepted" | "archived" | "blocked";
  // Both sides may toggle muting. muted[playerId] = true suppresses
  // notifications for that side; the conversation still exists.
  muted: Record<string, boolean>;
  lastMessageAt: string;
  createdAt: string;
}

export interface Message {
  _id?: ObjectId;
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
  moderationStatus: "clean" | "flagged" | "blocked";
  moderationReason?: string;
  // Optional provider score (Perspective API toxicity 0..1).
  moderationScore?: number;
  /* §6 redaction. The original text is kept so an appeal and the audit
   * trail can show what was removed; it is never sent to a player. */
  redactedBody?: string;
  redactedAt?: string;
  redactedByAdminId?: string;
}

export type NotificationKind =
  | "challenge-received"
  | "opponent-joined"
  | "match-your-turn"
  | "match-ended"
  | "message-received"
  | "consent-granted"
  | "report-resolved"
  | "tournament-starting"
  | "verification-updated"
  | "sanction-issued"
  | "sanction-lifted"
  | "appeal-decided"
  | "video-call-request"
  | "entitlement-granted"
  | "merch-shipped"
  | "prize-awarded";

export interface Notification {
  _id?: ObjectId;
  id: string;
  recipientId: string;
  kind: NotificationKind;
  // Opaque small payload — enough to construct a click-through link.
  payload: Record<string, string | number | boolean | undefined>;
  createdAt: string;
  readAt?: string;
}

/**
 * What a report can be about.
 *
 * Aliases of the pure vocabulary in lib/trust/moderation-policy.ts so
 * the stored shape and the policy that triages it cannot drift apart.
 * "video-session" is a live or finished audio/video call: there is no
 * transcript to read, so a moderator must act on timing alone.
 */
export type ReportSubject = ReportSubjectKind;

export type ReportPriority = PolicyReportPriority;

export interface ModerationReport {
  _id?: ObjectId;
  id: string;
  reporterId: string;
  subjectKind: ReportSubject;
  subjectId: string;
  reason: string;              // free-text, 1..500
  /** Required reason category — child-safety policy §7. */
  category?: ReportCategory;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  resolution?: Resolution;
  resolvedByAdminId?: string;
  resolutionNote?: string;
  createdAt: string;
  resolvedAt?: string;
  /**
   * The account the report is ABOUT, resolved at filing time from the
   * subject. Without it a moderator cannot sanction anyone from a
   * message or match report, and the queue cannot group by offender.
   */
  offenderId?: string;
  offenderUsername?: string;
  /** Triage order. Age-safety and live A/V reports jump the queue. */
  priority: ReportPriority;
  /** Where it happened — matchId / conversationId / tournament slug. */
  context?: Record<string, string>;
  /**
   * Immutable snapshot of what the reporter was looking at, captured at
   * filing time. Evidence that can be edited after the fact is not
   * evidence.
   */
  evidence?: string[];
  /** Sanctions issued from this report. */
  sanctionIds?: string[];
}

export async function ensureSafetyIndexes(): Promise<void> {
  const db = await getDb();
  await Promise.all([
    db.collection<PlayerConsent>("playerConsents").createIndex({ playerId: 1 }),
    db.collection<PlayerConsent>("playerConsents").createIndex({ token: 1 }, { unique: true }),
    db.collection<Conversation>("conversations").createIndex({ id: 1 }, { unique: true }),
    db.collection<Conversation>("conversations").createIndex({ participantIds: 1, lastMessageAt: -1 }),
    db.collection<Message>("messages").createIndex({ conversationId: 1, createdAt: -1 }),
    db.collection<Notification>("notifications").createIndex({ recipientId: 1, readAt: 1, createdAt: -1 }),
    db.collection<ModerationReport>("moderationReports").createIndex({ status: 1, createdAt: -1 }),
    db.collection<ModerationReport>("moderationReports").createIndex({ subjectKind: 1, subjectId: 1 }),
  ]);
}
