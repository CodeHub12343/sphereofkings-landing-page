import "server-only";
import { randomUUID } from "crypto";
import { getMatch } from "@/lib/db/collections/matches";
import { findPlayerById } from "@/lib/db/collections/players";
import {
  getVideoSession, insertVideoSession, isBlockedEitherWay,
  openVideoSessionForMatch, openVideoSessionsForPlayer, updateVideoSession,
  type VideoSession,
} from "@/lib/db/collections/trust";
import { evaluate } from "@/lib/trust/policy";
import { loadTrustState } from "@/lib/trust/state";
import { broadcast } from "@/lib/realtime/pusher";
import { pushNotification } from "@/lib/notifications";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import {
  canAccept, canEnd, canMarkLive, consentComplete, isParticipant, ringExpired,
  CALL_RING_TIMEOUT_MS as RING_MS,
} from "./policy";

/* =================================================================== *
 * Video-call lifecycle.
 *
 * Policy, in one place, because A/V between strangers is the single
 * highest-risk feature on the platform:
 *
 *   · adults only — never available to an under-18 account
 *   · both sides must hold a live identity verification
 *   · both must be parties to the same ACTIVE match
 *   · neither may have blocked the other
 *   · the call connects only after BOTH sides consent, per call
 *   · every call is logged (who, when, how long, how it ended) with no
 *     media recorded — the stream is peer-to-peer and never touches us
 *   · a report during a call ends it immediately
 * =================================================================== */

/* The gates, the status machine and the retention rule live in
 * lib/video/policy.ts, which is pure and has a conformance suite against
 * content/adr/0007-video-calling.md and the child-safety policy. */
export const CALL_RING_TIMEOUT_MS = RING_MS;

/** The actor id used when the platform, not a player, ends a call. */
export const SYSTEM_ACTOR = "system:trust-and-safety";

export type StartFailure =
  | { code: "no-match"; message: string }
  | { code: "not-a-party"; message: string }
  | { code: "match-not-active"; message: string }
  | { code: "denied"; message: string; remedyHref?: string }
  | { code: "peer-denied"; message: string }
  | { code: "blocked"; message: string }
  | { code: "already-open"; message: string; sessionId: string };

export type StartResult =
  | { ok: true; session: VideoSession; peerId: string }
  | { ok: false; failure: StartFailure };

export function videoChannel(matchId: string): string {
  return `private-rtc-${matchId}`;
}

/** Ring the other player. Creates the session with the caller consented. */
export async function requestCall(opts: {
  matchId: string;
  callerId: string;
  ip?: string;
}): Promise<StartResult> {
  const match = await getMatch(opts.matchId);
  if (!match) return fail({ code: "no-match", message: "That match could not be found." });

  const parties = [match.challenger.playerId, match.opponent.playerId];
  if (!parties.includes(opts.callerId)) {
    return fail({ code: "not-a-party", message: "You are not a player in this match." });
  }
  if (match.status !== "active") {
    return fail({
      code: "match-not-active",
      message: "Video is available while a match is in play.",
    });
  }

  const peerId = parties.find((p) => p !== opts.callerId);
  if (!peerId) {
    return fail({ code: "not-a-party", message: "This match has no second player yet." });
  }

  const [caller, peer] = await Promise.all([
    findPlayerById(opts.callerId),
    findPlayerById(peerId),
  ]);
  if (!caller || !peer) {
    return fail({ code: "no-match", message: "That match could not be found." });
  }

  const callerTrust = await loadTrustState(caller);
  const callerDenial = evaluate(callerTrust, "video-call");
  if (callerDenial) {
    return fail({
      code: "denied",
      message: callerDenial.message,
      remedyHref: callerDenial.remedyHref,
    });
  }

  const peerTrust = await loadTrustState(peer);
  if (evaluate(peerTrust, "video-call")) {
    // Deliberately generic: the caller must not learn the peer's age,
    // verification state or sanctions from a failed call attempt.
    return fail({
      code: "peer-denied",
      message: "Your opponent cannot take video calls. You can still use match chat.",
    });
  }

  if (await isBlockedEitherWay(opts.callerId, peerId)) {
    return fail({ code: "blocked", message: "Video is not available with this player." });
  }

  const existing = await openVideoSessionForMatch(opts.matchId);
  if (existing) {
    return fail({
      code: "already-open",
      message: "A call is already open for this match.",
      sessionId: existing.id,
    });
  }

  const now = new Date().toISOString();
  const session: VideoSession = {
    id: randomUUID(),
    matchId: opts.matchId,
    participantIds: [opts.callerId, peerId],
    consent: { [opts.callerId]: { grantedAt: now, ip: opts.ip } },
    status: "requested",
    createdAt: now,
  };
  await insertVideoSession(session);

  await broadcast(videoChannel(opts.matchId), "call-request", {
    sessionId: session.id,
    fromPlayerId: opts.callerId,
    fromDisplayName: caller.displayName,
    expiresInMs: CALL_RING_TIMEOUT_MS,
  });
  await pushNotification({
    recipientId: peerId,
    kind: "video-call-request",
    payload: { matchId: opts.matchId, sessionId: session.id, fromDisplayName: caller.displayName },
  });
  await recordAuditEvent({
    actor: { kind: "player", id: opts.callerId },
    action: "video.requested",
    target: { collection: "videoSessions", id: session.id },
    summary: `Video call requested in match ${opts.matchId}`,
    details: { matchId: opts.matchId, peerId },
  }).catch(() => {});

  return { ok: true, session, peerId };
}

export type ConsentResult =
  | { ok: true; session: VideoSession; bothConsented: boolean }
  | { ok: false; error: string };

/** The callee accepts. At 2/2 consent the session flips to connecting. */
export async function acceptCall(opts: {
  sessionId: string;
  playerId: string;
  ip?: string;
}): Promise<ConsentResult> {
  const session = await getVideoSession(opts.sessionId);
  if (!session) return { ok: false, error: "That call has ended." };
  if (!session.participantIds.includes(opts.playerId)) {
    return { ok: false, error: "You are not part of this call." };
  }
  if (!canAccept(session.status)) {
    return { ok: false, error: "That call is no longer open." };
  }
  // The callee was told the ring expires in CALL_RING_TIMEOUT_MS. It
  // has to actually expire then, give or take clock skew.
  if (ringExpired(session.createdAt)) {
    await endCall({ sessionId: session.id, playerId: opts.playerId, reason: "timeout" });
    return { ok: false, error: "That call request timed out." };
  }

  // Re-check the accepting side's gates: a sanction could have landed
  // between the ring and the answer.
  const me = await findPlayerById(opts.playerId);
  if (!me) return { ok: false, error: "Account not found." };
  const denial = evaluate(await loadTrustState(me), "video-call");
  if (denial) return { ok: false, error: denial.message };

  const consent = {
    ...session.consent,
    [opts.playerId]: { grantedAt: new Date().toISOString(), ip: opts.ip },
  };
  const bothConsented = consentComplete(session.participantIds, consent);
  await updateVideoSession(session.id, {
    consent,
    status: bothConsented ? "connecting" : session.status,
  });

  if (bothConsented) {
    await broadcast(videoChannel(session.matchId), "call-accepted", {
      sessionId: session.id,
      byPlayerId: opts.playerId,
    });
    await recordAuditEvent({
      actor: { kind: "player", id: opts.playerId },
      action: "video.accepted",
      target: { collection: "videoSessions", id: session.id },
      summary: `Video call accepted in match ${session.matchId}`,
    }).catch(() => {});
  }

  return { ok: true, session: { ...session, consent }, bothConsented };
}

export async function declineCall(opts: {
  sessionId: string;
  playerId: string;
}): Promise<{ ok: boolean }> {
  const session = await getVideoSession(opts.sessionId);
  if (!session || !session.participantIds.includes(opts.playerId)) return { ok: false };
  await updateVideoSession(session.id, {
    status: "declined",
    endedAt: new Date().toISOString(),
    endedBy: opts.playerId,
    endReason: "declined",
  });
  await broadcast(videoChannel(session.matchId), "call-declined", {
    sessionId: session.id,
    byPlayerId: opts.playerId,
  });
  return { ok: true };
}

/** Mark the media as actually flowing — used for call-duration metrics. */
export async function markLive(sessionId: string, playerId: string): Promise<boolean> {
  const session = await getVideoSession(sessionId);
  if (!session || !isParticipant(session.participantIds, playerId)) return false;
  if (session.status === "live") return true;
  // Only from "connecting", which is the state 2/2 consent produces and
  // nothing else does. This record is the evidence that consent came
  // before the camera, so a caller must not be able to drive a session
  // from "requested" straight to "live" on their own.
  if (!canMarkLive(session.status)) return false;
  if (!consentComplete(session.participantIds, session.consent)) return false;
  await updateVideoSession(sessionId, { status: "live", startedAt: new Date().toISOString() });
  return true;
}

export async function endCall(opts: {
  sessionId: string;
  playerId: string;
  reason?: VideoSession["endReason"];
}): Promise<{ ok: boolean }> {
  const session = await getVideoSession(opts.sessionId);
  if (!session) return { ok: false };
  // A session id is not a capability. Without this, any signed-in
  // player who knew one could end somebody else's call — and the audit
  // trail would name them as the person who did it. `system` is the
  // moderator/automatic path, which goes through endCallsFor* below.
  if (opts.playerId !== SYSTEM_ACTOR && !isParticipant(session.participantIds, opts.playerId)) {
    return { ok: false };
  }
  if (!canEnd(session.status)) return { ok: true };

  const endedAt = new Date().toISOString();
  await updateVideoSession(opts.sessionId, {
    status: "ended",
    endedAt,
    endedBy: opts.playerId,
    endReason: opts.reason ?? "hangup",
  });
  await broadcast(videoChannel(session.matchId), "call-ended", {
    sessionId: session.id,
    byPlayerId: opts.playerId,
    reason: opts.reason ?? "hangup",
  });
  await recordAuditEvent({
    actor: opts.playerId === SYSTEM_ACTOR
      ? { kind: "system", id: SYSTEM_ACTOR }
      : { kind: "player", id: opts.playerId },
    action: "video.ended",
    target: { collection: "videoSessions", id: session.id },
    summary: `Video call ended (${opts.reason ?? "hangup"}) in match ${session.matchId}`,
    details: {
      matchId: session.matchId,
      durationSeconds: session.startedAt
        ? Math.round((Date.parse(endedAt) - Date.parse(session.startedAt)) / 1000)
        : 0,
    },
  }).catch(() => {});
  return { ok: true };
}

/** Called when a match finishes — a call must not outlive the game. */
export async function endCallsForMatch(matchId: string): Promise<void> {
  const open = await openVideoSessionForMatch(matchId);
  if (!open) return;
  await updateVideoSession(open.id, {
    status: "ended",
    endedAt: new Date().toISOString(),
    endReason: "match-ended",
  });
  await broadcast(videoChannel(matchId), "call-ended", {
    sessionId: open.id,
    reason: "match-ended",
  });
}

/**
 * End every open call a player is in.
 *
 * child-safety.md §6 puts live A/V reports in the one-hour urgent lane,
 * and the reason an hour matters is that the call is probably still
 * happening. So a restriction has to reach it: a ban that leaves the
 * banned account talking to somebody is not a ban. Called from
 * lib/trust/sanctions.ts for the sanctions in SANCTIONS_ENDING_CALLS.
 *
 * Returns how many calls were ended.
 */
export async function endCallsForPlayer(
  playerId: string,
  reason: VideoSession["endReason"] = "reported",
): Promise<number> {
  const open = await openVideoSessionsForPlayer(playerId);
  let ended = 0;
  for (const session of open) {
    const out = await endCall({ sessionId: session.id, playerId: SYSTEM_ACTOR, reason });
    if (out.ok) ended += 1;
  }
  return ended;
}

function fail(failure: StartFailure): StartResult {
  return { ok: false, failure };
}
