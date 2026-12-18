/* Video-calling policy — the pure half.
 *
 * Player-to-player A/V is the highest-risk feature on this platform:
 * live, unrecorded, between people who met in a game. Everything that
 * decides whether a call may happen, continue, or be remembered is in
 * this file, with no database and no "server-only", so
 * lib/video/conformance.test.mjs can check it against the governing
 * documents the way the game engines are checked against their rules.
 *
 * Governing documents:
 *   · content/adr/0007-video-calling.md   — the gates (18+, both
 *     verified, mutual per-call consent, no recording, retention)
 *   · content/policy/child-safety.md      — §3 adults-only, §6 the
 *     urgent moderation lane, §5 data minimisation
 *   · content/adr/0004-realtime-pusher-channels.md — signalling
 *
 * ADR-0007 is **Proposed, not Accepted**, and child-safety.md still has
 * no A/V section. Until both are signed, `FEATURE_VIDEO_CALLS` stays
 * off and the endpoints answer 404. See docs/video-calling.md.
 *
 * If this file disagrees with those documents, this file is wrong.
 */

import type { SanctionKind } from "../trust/model";

/* ============================ the call gate ========================= *
 *
 * One capability covers all of it. child-safety.md §3 blocks A/V for
 * every minor outright, and ADR-0007 requires a live identity
 * verification on both sides; lib/trust/policy.ts holds both rows, and
 * lib/trust/conformance.test.mjs checks them. Named here so a reader of
 * the video code can see which gate applies without going looking.
 * ===================================================================== */

export const VIDEO_CAPABILITY = "video-call" as const;

/** Both sides, every time — not just the caller. */
export const BOTH_PARTIES_GATED = true;

/* ====================== per-call mutual consent ===================== *
 *
 * ADR-0007: consent is per call, never a setting. A player who took a
 * call yesterday has consented to nothing today, and no camera opens
 * until both sides have said yes to *this* call.
 * ===================================================================== */

export type CallStatus =
  | "requested"    // the caller consented; the callee is being rung
  | "connecting"   // 2/2 consent; SDP and candidates may flow
  | "live"         // media is flowing
  | "ended"
  | "declined"
  | "failed";

export interface ConsentRecord { grantedAt: string; ip?: string }

/** 2/2 consent, counted over the participants and nobody else. */
export function consentComplete(
  participantIds: readonly string[],
  consent: Record<string, ConsentRecord | undefined>,
): boolean {
  if (participantIds.length < 2) return false;
  return participantIds.every((p) => !!consent[p]);
}

/**
 * How long the callee's phone rings. The number the callee is told, so
 * it is also the number acceptance is judged against — a ring that
 * visibly expired must not still be answerable.
 */
export const CALL_RING_TIMEOUT_MS = 45_000;

/**
 * Clock skew and a slow round trip, and nothing more. Before this was
 * explicit the accept path allowed four ring timeouts — three minutes
 * on a request the callee was told expired in forty-five seconds.
 */
export const ACCEPT_GRACE_MS = 10_000;

export function ringExpired(createdAt: string, now: number = Date.now()): boolean {
  return now - Date.parse(createdAt) > CALL_RING_TIMEOUT_MS + ACCEPT_GRACE_MS;
}

/* ====================== what may happen when ======================== *
 *
 * A status machine, written out because every one of these was an
 * implicit rule in a route handler before, and two of them were wrong.
 * ===================================================================== */

/** A call that is still open in the sense that it can be acted on. */
export const OPEN_STATUSES: readonly CallStatus[] = ["requested", "connecting", "live"];

export function isOpen(status: CallStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

/** Only an outstanding ring can be accepted. */
export function canAccept(status: CallStatus): boolean {
  return status === "requested" || status === "connecting";
}

/**
 * Media may only be declared flowing from `connecting` — which is the
 * state 2/2 consent produces and nothing else does.
 *
 * This is the record that says consent preceded the camera, so it has
 * to be unforgeable: a caller must not be able to drive a session
 * straight from `requested` to `live` and leave an audit trail saying
 * the callee agreed.
 */
export function canMarkLive(status: CallStatus): boolean {
  return status === "connecting";
}

/** SDP and ICE belong to a call that has consent and has not ended. */
export function canSignal(status: CallStatus): boolean {
  return status === "connecting" || status === "live";
}

/** Hanging up is always allowed on an open call, and is idempotent. */
export function canEnd(status: CallStatus): boolean {
  return isOpen(status);
}

/**
 * Nobody outside the call may touch it. A session id is not a
 * capability: before this check existed, any signed-in player who knew
 * one could end somebody else's call, and the audit trail would name
 * them as having done it.
 */
export function isParticipant(participantIds: readonly string[], playerId: string): boolean {
  return participantIds.includes(playerId);
}

/* ======================== the flag, and hang-ups ==================== *
 *
 * FEATURE_VIDEO_CALLS gates A/V until ADR-0007 is accepted and
 * child-safety.md has a signed A/V section. The gate closes every
 * endpoint that could *start or sustain* a call.
 *
 * It deliberately does NOT close the two that end one. Turning the flag
 * off is an emergency stop, and an emergency stop that leaves people
 * unable to hang up, and sessions stuck open in the database, is not a
 * safety control. Those two routes answer whatever the flag says.
 * ===================================================================== */

export const FLAG_GATED_ROUTES = [
  "/api/video/request",
  "/api/video/accept",
  "/api/video/signal",
  "/api/video/live",
  "/api/video/ice",
] as const;

export const ALWAYS_OPEN_ROUTES = [
  "/api/video/end",
  "/api/video/decline",
] as const;

/* ==================== a sanction stops a live call ================== *
 *
 * child-safety.md §6 puts live A/V reports in the one-hour urgent lane.
 * The point of answering inside an hour is that the call is probably
 * still happening — so the restriction has to reach it. A ban that
 * leaves the banned account talking to someone is not a ban.
 *
 * (A report filed from inside a call already ends it immediately; this
 * covers the moderator acting on anything else.)
 * ===================================================================== */

export const SANCTIONS_ENDING_CALLS: readonly SanctionKind[] = [
  "video-ban",    // the specific restriction
  "suspension",   // cannot sign in, so cannot be in a call either
  "ban",
];

export function sanctionEndsCalls(kind: SanctionKind): boolean {
  return SANCTIONS_ENDING_CALLS.includes(kind);
}

/* ===================== no media, and what we keep =================== *
 *
 * ADR-0007: the stream is peer-to-peer and never touches our servers.
 * We hold no media of any kind, and there is nothing to subpoena,
 * leak, or mis-retain. What we DO keep is the metadata a moderator
 * needs to answer a report: who, when, how long, how it ended.
 *
 * child-safety.md §5 is data minimisation, so that metadata is listed
 * exhaustively and has an expiry.
 * ===================================================================== */

export const RECORDS_MEDIA = false;

/** Every field a video session may store. Nothing else is permitted. */
export const RETAINED_METADATA_FIELDS = [
  "id", "matchId", "participantIds", "consent", "status",
  "startedAt", "endedAt", "endedBy", "endReason", "reportIds", "createdAt",
] as const;

/** Fields that would be a breach of ADR-0007 if they ever appeared. */
export const FORBIDDEN_METADATA_FIELDS = [
  "recordingUrl", "recording", "mediaUrl", "transcript", "transcriptUrl",
  "thumbnail", "snapshot", "frameUrl", "audioUrl", "streamKey",
] as const;

/**
 * How long a call record is kept. Long enough that a report filed days
 * later still has something behind it, short enough that the platform
 * is not holding a log of who spoke to whom indefinitely.
 *
 * A session referenced by a moderation report is kept regardless, until
 * the report is resolved — see `videoRecordExpired`.
 */
export const METADATA_RETENTION_DAYS = 90;

export function videoRecordExpired(
  record: { createdAt: string; reportIds?: string[] },
  now: number = Date.now(),
): boolean {
  // Evidence outlives the retention window.
  if (record.reportIds && record.reportIds.length > 0) return false;
  return now - Date.parse(record.createdAt) > METADATA_RETENTION_DAYS * 86_400_000;
}

/* =========================== the relay ============================= *
 *
 * STUN alone fails for symmetric NAT and a lot of mobile carriers. The
 * client is told, rather than left spinning, when no relay is
 * configured — but an advisory is not a gate: a call that can connect
 * directly should still connect.
 * ===================================================================== */

/** Share of peer pairs that cannot connect without a relay. */
export const NO_RELAY_FAILURE_RATE = 0.12;

export function relayAdvisory(hasRelay: boolean): string | null {
  if (hasRelay) return null;
  return "Video is running without a relay on this environment, so a call may fail to connect on some networks.";
}

/** Credential lifetime for coturn REST auth. A leak expires quickly. */
export const TURN_CREDENTIAL_TTL_SECONDS = 2 * 60 * 60;
