/* Video-calling conformance suite.
 *
 *   npm run test:rules
 *
 * Every check is named after the clause of
 * content/adr/0007-video-calling.md or content/policy/child-safety.md
 * that it enforces.
 *
 * A/V between people who met in a game is the highest-risk thing this
 * platform does, and the two failure modes are not symmetric: a call
 * that should not have happened cannot be undone, while a call that
 * failed to connect is an annoyance. So every check below is written to
 * fail closed, and a divergence in the permissive direction is the kind
 * that matters.
 *
 * ADR-0007 is Proposed, not Accepted, and child-safety.md has no signed
 * A/V section yet. This suite therefore checks that the FLAG holds —
 * not that calling works.
 */
import assert from "node:assert/strict";
import {
  ACCEPT_GRACE_MS, ALWAYS_OPEN_ROUTES, BOTH_PARTIES_GATED, CALL_RING_TIMEOUT_MS,
  canAccept, canEnd, canMarkLive, canSignal, consentComplete, FLAG_GATED_ROUTES,
  FORBIDDEN_METADATA_FIELDS, isOpen, isParticipant, METADATA_RETENTION_DAYS,
  OPEN_STATUSES, RECORDS_MEDIA, relayAdvisory, RETAINED_METADATA_FIELDS,
  ringExpired, SANCTIONS_ENDING_CALLS, sanctionEndsCalls,
  TURN_CREDENTIAL_TTL_SECONDS, videoRecordExpired, VIDEO_CAPABILITY,
} from "./policy.ts";
import { evaluate } from "../trust/policy.ts";

let checks = 0;
const gaps = [];
function check(section, name, fn) {
  try {
    fn();
    checks += 1;
  } catch (err) {
    console.error(`\n✗ ${section} — ${name}\n  ${err.message}\n`);
    process.exitCode = 1;
  }
}
function gap(section, name, detail) {
  gaps.push({ section, name, detail });
}

const ALL_STATUSES = ["requested", "connecting", "live", "ended", "declined", "failed"];

/** The same trust-state helper the child-safety suite uses. */
function who({ minor = false, consent = false, verified = false, sanctions = [], level } = {}) {
  return {
    playerId: "p",
    level: level ?? (verified ? "identity" : consent ? "email" : "registered"),
    isMinor: minor,
    consentGranted: consent,
    verification: verified ? { status: "approved" } : null,
    latestAttempt: null,
    sanctions: sanctions.map((kind) => ({
      id: `s-${kind}`, playerId: "p", kind, reason: "test",
      issuedByAdminId: "a", issuedAt: new Date().toISOString(), strikes: 1,
    })),
    strikes: 0,
  };
}

/* ======================= ADR-0007 §1 who may call ================== */

check("ADR-0007", "no minor can take a call, in any state", () => {
  for (const state of [
    who({ minor: true }),
    who({ minor: true, consent: true }),
    who({ minor: true, consent: true, verified: true, level: "identity" }),
  ]) {
    const d = evaluate(state, VIDEO_CAPABILITY);
    assert.ok(d, "A/V must be closed to every minor state");
    assert.equal(d.code, "adults-only",
      "and the reason must be age — not consent, which a parent could grant");
  }
});

check("ADR-0007", "an unverified adult cannot call", () => {
  const d = evaluate(who(), VIDEO_CAPABILITY);
  assert.ok(d, "identity verification is required, not optional");
  assert.equal(d.code, "needs-verification");
  assert.equal(d.remedyHref, "/me/verify");
});

check("ADR-0007", "a verified adult can call", () => {
  assert.equal(evaluate(who({ verified: true }), VIDEO_CAPABILITY), null);
});

check("ADR-0007", "a video-ban closes calling and leaves the game alone", () => {
  const banned = who({ verified: true, sanctions: ["video-ban"] });
  assert.equal(evaluate(banned, VIDEO_CAPABILITY).code, "sanctioned");
  assert.equal(evaluate(banned, "play-online"), null, "a video ban is not a match ban");
});

check("ADR-0007", "the gate applies to both parties, not just the caller", () => {
  assert.equal(BOTH_PARTIES_GATED, true,
    "a verified adult must not be able to ring an account that may not take calls");
});

/* ================= ADR-0007 §2 per-call mutual consent ============= */

check("ADR-0007", "one side's yes is not consent", () => {
  assert.ok(!consentComplete(["a", "b"], { a: { grantedAt: "now" } }));
  assert.ok(consentComplete(["a", "b"], { a: { grantedAt: "now" }, b: { grantedAt: "now" } }));
});

check("ADR-0007", "a third party's yes does not count toward the two", () => {
  assert.ok(!consentComplete(["a", "b"], { a: { grantedAt: "n" }, c: { grantedAt: "n" } }),
    "consent is counted over the participants and nobody else");
});

check("ADR-0007", "a one-sided session is never complete", () => {
  assert.ok(!consentComplete(["a"], { a: { grantedAt: "n" } }));
  assert.ok(!consentComplete([], {}));
});

check("ADR-0007", "media cannot be declared live before both have consented", () => {
  // The single most important line in this file. This record is the
  // evidence that consent preceded the camera.
  assert.ok(!canMarkLive("requested"),
    "a caller must not be able to drive their own session to live");
  assert.ok(canMarkLive("connecting"), "which only 2/2 consent produces");
  for (const s of ["ended", "declined", "failed"]) {
    assert.ok(!canMarkLive(s), `${s} must not become live`);
  }
});

check("ADR-0007", "signalling needs consent and an open call", () => {
  assert.ok(!canSignal("requested"), "no SDP before the callee says yes");
  assert.ok(canSignal("connecting"));
  assert.ok(canSignal("live"), "renegotiation during a call");
  for (const s of ["ended", "declined", "failed"]) {
    assert.ok(!canSignal(s), `${s} must not carry signalling`);
  }
});

/* ====================== the ring actually expires ================== */

check("ADR-0007", "a ring expires when the callee was told it would", () => {
  const now = Date.parse("2026-11-30T12:00:00.000Z");
  const at = (msAgo) => new Date(now - msAgo).toISOString();
  assert.ok(!ringExpired(at(CALL_RING_TIMEOUT_MS - 1000), now), "inside the window");
  assert.ok(!ringExpired(at(CALL_RING_TIMEOUT_MS + 1000), now), "clock-skew grace");
  assert.ok(ringExpired(at(CALL_RING_TIMEOUT_MS + ACCEPT_GRACE_MS + 1000), now), "past it");
});

check("ADR-0007", "the grace window is skew, not a second ring", () => {
  // It used to be four ring timeouts: three minutes on a request the
  // callee was told expired in forty-five seconds.
  assert.ok(ACCEPT_GRACE_MS < CALL_RING_TIMEOUT_MS / 2,
    "the grace must not materially extend the advertised expiry");
});

/* ================= authorisation: a session id is not a key ======== */

check("ADR-0007", "only a participant can act on a call", () => {
  assert.ok(isParticipant(["a", "b"], "a"));
  assert.ok(!isParticipant(["a", "b"], "c"),
    "knowing a session id must not let an outsider end somebody's call");
});

check("ADR-0007", "hanging up works from any open state and is idempotent", () => {
  for (const s of OPEN_STATUSES) assert.ok(canEnd(s), `${s} must be hang-up-able`);
  for (const s of ["ended", "declined"]) {
    assert.ok(!canEnd(s), "ending an ended call changes nothing");
  }
});

check("ADR-0007", "only a live ring can be accepted", () => {
  assert.ok(canAccept("requested"));
  assert.ok(canAccept("connecting"), "a re-sent accept is harmless");
  for (const s of ["live", "ended", "declined", "failed"]) {
    assert.ok(!canAccept(s), `${s} must not be acceptable`);
  }
});

check("ADR-0007", "every status is either open or closed, with no third answer", () => {
  for (const s of ALL_STATUSES) {
    assert.equal(typeof isOpen(s), "boolean", `${s} must be classified`);
  }
  assert.deepEqual([...OPEN_STATUSES], ["requested", "connecting", "live"]);
});

/* ======================= the flag holds the gate =================== */

check("ADR-0007", "every endpoint that could start or sustain a call is behind the flag", () => {
  for (const r of ["/api/video/request", "/api/video/accept", "/api/video/signal",
                   "/api/video/live", "/api/video/ice"]) {
    assert.ok(FLAG_GATED_ROUTES.includes(r), `${r} must not answer while A/V is unsigned`);
  }
});

check("ADR-0007", "turning the flag off never traps anyone in a call", () => {
  for (const r of ALWAYS_OPEN_ROUTES) {
    assert.ok(!FLAG_GATED_ROUTES.includes(r),
      `${r} ends a call, so gating it would make the emergency stop unsafe`);
  }
  assert.ok(ALWAYS_OPEN_ROUTES.includes("/api/video/end"));
  assert.ok(ALWAYS_OPEN_ROUTES.includes("/api/video/decline"));
});

/* ============ §6 a restriction reaches a call in progress ========== */

check("§6", "a ban, suspension or video-ban ends a call already running", () => {
  for (const kind of ["ban", "suspension", "video-ban"]) {
    assert.ok(sanctionEndsCalls(kind),
      `a ${kind} that leaves the account talking to somebody is not a ${kind}`);
  }
});

check("§6", "a chat mute does not end a call", () => {
  for (const kind of ["chat-mute", "warning", "match-ban", "tournament-ban"]) {
    assert.ok(!sanctionEndsCalls(kind),
      `${kind} does not restrict A/V, so it must not drop a call in progress`);
  }
});

check("§6", "every call-ending sanction also closes the capability", () => {
  for (const kind of SANCTIONS_ENDING_CALLS) {
    const d = evaluate(who({ verified: true, sanctions: [kind] }), VIDEO_CAPABILITY);
    assert.ok(d, `${kind} must also stop the next call being placed`);
    assert.equal(d.code, "sanctioned");
  }
});

/* =================== no media, and what we keep ==================== */

check("ADR-0007", "no media of any kind is recorded", () => {
  assert.equal(RECORDS_MEDIA, false,
    "the stream is peer-to-peer; there must be nothing to subpoena or leak");
});

check("ADR-0007", "no field that could hold media is permitted on a session", () => {
  for (const f of FORBIDDEN_METADATA_FIELDS) {
    assert.ok(!RETAINED_METADATA_FIELDS.includes(f),
      `"${f}" would be a breach of the no-recording promise`);
  }
});

check("§5", "the retained fields are an exhaustive list, not a minimum", () => {
  // child-safety.md §5 is data minimisation: who, when, how long, how
  // it ended — and nothing that identifies what was said or shown.
  assert.ok(RETAINED_METADATA_FIELDS.length <= 12,
    "a growing list is how minimisation stops being true");
  for (const f of ["participantIds", "consent", "status", "startedAt", "endedAt", "endReason"]) {
    assert.ok(RETAINED_METADATA_FIELDS.includes(f), `${f} is needed to answer a report`);
  }
});

check("§5", "call metadata expires", () => {
  assert.ok(METADATA_RETENTION_DAYS > 0 && METADATA_RETENTION_DAYS <= 180,
    "long enough for a late report, short enough not to be a permanent social graph");
  const old = new Date(Date.now() - (METADATA_RETENTION_DAYS + 1) * 86_400_000).toISOString();
  const fresh = new Date().toISOString();
  assert.ok(videoRecordExpired({ createdAt: old }));
  assert.ok(!videoRecordExpired({ createdAt: fresh }));
});

check("§6", "evidence outlives the retention window", () => {
  const old = new Date(Date.now() - (METADATA_RETENTION_DAYS + 400) * 86_400_000).toISOString();
  assert.ok(!videoRecordExpired({ createdAt: old, reportIds: ["r1"] }),
    "a reported call must not be purged out from under the moderator");
  assert.ok(videoRecordExpired({ createdAt: old, reportIds: [] }),
    "an empty report list is not evidence");
});

/* ============================ the relay =========================== */

check("ADR-0007", "a missing relay is told to the player, not hidden", () => {
  assert.ok(relayAdvisory(false), "the client must say so rather than spin");
  assert.equal(relayAdvisory(true), null, "and say nothing when there is one");
});

check("ADR-0007", "a missing relay does not block a call that could connect", () => {
  // An advisory, not a gate. Most home networks connect on STUN alone.
  assert.equal(typeof relayAdvisory(false), "string");
});

check("ADR-0007", "relay credentials are short-lived", () => {
  assert.ok(TURN_CREDENTIAL_TTL_SECONDS <= 6 * 3600,
    "a leaked TURN credential must expire on its own");
  assert.ok(TURN_CREDENTIAL_TTL_SECONDS >= 1800,
    "but not mid-call");
});

/* ------------------ Approved but not yet implemented -------------- */



gap(
  "ADR-0007",
  "no TURN relay is provisioned",
  "lib/video/ice.ts supports coturn REST auth with time-limited credentials and static " +
  "credentials, and reports hasRelay=false when neither is set. Nothing is deployed, so roughly " +
  "one call pair in eight could not connect. An ops task, not a code one: see docs/video-calling.md.",
);

gap(
  "ADR-0007",
  "the signalling path has not been load-tested",
  "SDP and ICE go over a private Pusher channel per match (ADR-0004). Nothing has measured what " +
  "concurrent calls cost in Pusher messages, and the plan asks for it before launch.",
);

/* ------------------------------ report ----------------------------- */

if (gaps.length) {
  console.log("\n  Open against ADR-0007 / child-safety.md:");
  for (const g of gaps) console.log(`   · ${g.section} ${g.name}\n     ${g.detail}\n`);
}
if (!process.exitCode) {
  console.log(`video calling: ${checks} checks passed, ${gaps.length} open`);
}
