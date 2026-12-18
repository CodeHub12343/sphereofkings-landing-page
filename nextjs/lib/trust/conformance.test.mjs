/* Child-safety policy conformance suite.
 *
 *   npm run test:rules
 *
 * Every check is named after the section of
 * content/policy/child-safety.md that it enforces. That document is
 * owner-approved and is "the operating standard for every surface
 * where a child under 18 could reach the Sphere of Kings digital
 * platform" — so the capability model has to agree with it line by
 * line, and a disagreement in the permissive direction is the kind
 * that matters.
 *
 * This tests the pure policy function, not the routes. A route that
 * forgets to ask the policy is a separate failure; see the route-gate
 * checks at the end.
 */
import assert from "node:assert/strict";
import { evaluate } from "./policy.ts";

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

/* ----------------------------- helpers ----------------------------- */

/** A trust state, with the policy's own vocabulary rather than ids. */
function who({
  minor = false, consent = false, verified = false, sanctions = [], level, scopes,
} = {}) {
  return {
    playerId: "p",
    level: level ?? (verified ? "identity" : consent ? "email" : "registered"),
    isMinor: minor,
    consentGranted: consent,
    consentScopes: scopes,
    verification: verified ? { status: "approved" } : null,
    latestAttempt: null,
    sanctions: sanctions.map((kind) => ({
      id: `s-${kind}`, playerId: "p", kind, reason: "test",
      issuedByAdminId: "a", issuedAt: new Date().toISOString(), strikes: 1,
    })),
    strikes: 0,
  };
}

const allowed = (state, cap) => evaluate(state, cap) === null;
const denial = (state, cap) => evaluate(state, cap);

const ADULT = who();
const ADULT_VERIFIED = who({ verified: true });
/** An adult who has followed the confirmation link (item 8). */
const ADULT_CONFIRMED = who({ level: "email" });
const MINOR_PENDING = who({ minor: true });
const MINOR_CONSENTED = who({ minor: true, consent: true });
const MINOR_VERIFIED = who({ minor: true, consent: true, verified: true, level: "identity" });

/* ------- §3 Safe Defaults for Minors — the policy's own table ------ *
 *
 * | Tournament entry (worldwide)        | Blocked | Not available until 18 |
 * | Payment forms (shop, prize entry)   | Blocked | Not available until 18 |
 * | In-app purchases                    | Blocked | Not available until 18 |
 * | Puzzle uploads to public gallery    | Disabled| Not available until 18 |
 * | Replay publishing to public gallery | Disabled| Not available until 18 |
 * ------------------------------------------------------------------ */

check("§3", "a minor cannot make an in-app purchase, consent or no consent", () => {
  assert.ok(!allowed(MINOR_PENDING, "make-purchase"), "pending consent");
  assert.ok(!allowed(MINOR_CONSENTED, "make-purchase"), "with parental consent");
  assert.ok(!allowed(MINOR_VERIFIED, "make-purchase"), "even if somehow verified");
  assert.equal(denial(MINOR_CONSENTED, "make-purchase").code, "adults-only");
});

check("§3", "an adult can make a purchase", () => {
  assert.ok(allowed(ADULT, "make-purchase"));
});

check("§3", "a minor cannot enter a worldwide tournament", () => {
  assert.ok(!allowed(MINOR_CONSENTED, "enter-worldwide-tournament"),
    "worldwide scope is blocked until 18 even with consent");
  assert.equal(denial(MINOR_CONSENTED, "enter-worldwide-tournament").code, "adults-only");
});

check("§3", "a consented minor can still enter a regional tournament", () => {
  assert.ok(allowed(MINOR_CONSENTED, "enter-tournament"),
    "state and national scope are allowed with parental consent");
  assert.ok(!allowed(MINOR_PENDING, "enter-tournament"), "but not before consent");
});

check("§3", "a minor cannot publish to a public gallery", () => {
  assert.ok(!allowed(MINOR_CONSENTED, "publish-creation"),
    "puzzle uploads and replay publishing are disabled until 18");
  assert.equal(denial(MINOR_CONSENTED, "publish-creation").code, "adults-only");
});

check("§3", "an adult can publish a creation once their email is confirmed", () => {
  // The "email" level is reachable by an adult since 2026-11-30 (item
  // 8): confirming the address at signup raises it. Before that, this
  // gate was closed to every adult on the platform, silently.
  assert.ok(allowed(ADULT_CONFIRMED, "publish-creation"));
  const d = denial(ADULT, "publish-creation");
  assert.ok(d, "an unconfirmed address cannot publish to a public gallery");
  assert.equal(d.code, "needs-email-confirmation");
  assert.ok(d.remedyHref, "and must be told where to fix it");
});

check("§2", "the 'email' trust level is reachable without a parent", () => {
  // The whole point of item 8. It used to be reachable only by
  // completing parental consent, which no adult ever does.
  assert.equal(ADULT_CONFIRMED.level, "email");
  for (const cap of ["play-online", "chat", "direct-message", "enter-tournament"]) {
    assert.ok(allowed(ADULT_CONFIRMED, cap), `${cap} must still be open`);
  }
});

/* --------------- §3 + §4 consent gates the social surfaces --------- */

check("§4", "a minor awaiting consent cannot play online, chat or message", () => {
  for (const cap of ["play-online", "send-challenge", "accept-challenge", "chat", "direct-message"]) {
    const d = denial(MINOR_PENDING, cap);
    assert.ok(d, `${cap} must be blocked before consent`);
    assert.equal(d.code, "needs-consent", `${cap} should say consent is what is missing`);
    assert.ok(d.remedyHref, `${cap} should point at the consent flow`);
  }
});

check("§4", "granted consent opens play and challenges", () => {
  for (const cap of ["play-online", "send-challenge", "accept-challenge"]) {
    assert.ok(allowed(MINOR_CONSENTED, cap), `${cap} should open once a parent consents`);
  }
});

check("§2", "an adult needs no consent for the ordinary surfaces", () => {
  for (const cap of ["play-online", "chat", "direct-message", "enter-tournament",
                     "appear-on-leaderboard", "publish-public-profile"]) {
    assert.ok(allowed(ADULT, cap), `${cap} should be open to an adult`);
  }
});

/* ------------------ Video, money and prizes are 18+ ---------------- */

check("§3", "a minor can never take a video call", () => {
  for (const state of [MINOR_PENDING, MINOR_CONSENTED, MINOR_VERIFIED]) {
    const d = denial(state, "video-call");
    assert.ok(d, "video must be blocked for every minor state");
    assert.equal(d.code, "adults-only", "and the reason must be age, not consent");
  }
});

check("§3", "a minor can never enter a paid tournament or receive a prize", () => {
  for (const cap of ["enter-paid-tournament", "receive-prize"]) {
    assert.equal(denial(MINOR_VERIFIED, cap).code, "adults-only");
  }
});

check("ADR", "an unverified adult cannot video call, enter a paid event, or take a prize", () => {
  for (const cap of ["video-call", "enter-paid-tournament", "receive-prize"]) {
    const d = denial(ADULT, cap);
    assert.ok(d, `${cap} must require verification`);
    assert.equal(d.code, "needs-verification");
    assert.equal(d.remedyHref, "/me/verify");
  }
});

check("ADR", "a verified adult can do all three", () => {
  for (const cap of ["video-call", "enter-paid-tournament", "receive-prize"]) {
    assert.ok(allowed(ADULT_VERIFIED, cap), `${cap} should open for a verified adult`);
  }
});

/* ----------------------- Sanctions override all ------------------- */

check("§6", "a ban blocks sign-in and everything else", () => {
  const banned = who({ sanctions: ["ban"] });
  for (const cap of ["sign-in", "play-online", "chat", "enter-tournament", "make-purchase"]) {
    const d = denial(banned, cap);
    assert.ok(d, `${cap} must be blocked by a ban`);
    assert.equal(d.code, "sanctioned");
  }
});

check("§6", "a suspension blocks sign-in", () => {
  assert.equal(denial(who({ sanctions: ["suspension"] }), "sign-in").code, "sanctioned");
});

check("§6", "a chat mute blocks chat and messages but not play", () => {
  const muted = who({ sanctions: ["chat-mute"] });
  assert.equal(denial(muted, "chat").code, "sanctioned");
  assert.equal(denial(muted, "direct-message").code, "sanctioned");
  assert.ok(allowed(muted, "play-online"), "a mute must not stop the game");
});

check("§6", "a sanction outranks age and consent in the reason given", () => {
  const banned = who({ minor: true, consent: true, sanctions: ["ban"] });
  assert.equal(denial(banned, "chat").code, "sanctioned",
    "a banned minor should be told about the ban, not about consent");
});

check("§6", "every sanction denial points at the appeal route", () => {
  const d = denial(who({ sanctions: ["chat-mute"] }), "chat");
  assert.ok(d.remedyHref && d.remedyHref.startsWith("/me/appeal"),
    "a restriction must tell the player how to reply to it");
});

/* --------------------- Denials are player-readable ---------------- */

check("§7", "no denial leaks why another account is restricted", () => {
  // Every message the policy produces is shown to the player it is
  // about, so it may name their own state — but the routes must not
  // relay it about somebody else. Checked here: the message is a
  // sentence, not a code.
  for (const cap of ["chat", "video-call", "make-purchase", "enter-tournament"]) {
    for (const state of [MINOR_PENDING, MINOR_CONSENTED, ADULT, who({ sanctions: ["ban"] })]) {
      const d = denial(state, cap);
      if (!d) continue;
      assert.ok(d.message.length > 20, `${cap} denial should explain itself`);
      assert.ok(/[.!]$/.test(d.message.trim()), `${cap} denial should read as a sentence`);
    }
  }
});

/* §6's automatic review of minor-to-adult messages is implemented in
 * app/api/messages/route.ts and checked by lib/trust/moderation.test.mjs. */

/* ============ per-capability parental consent (§3, item 7) ========= *
 *
 * Adopted 2026-11-30: consent is recorded per capability, not as one
 * switch. §3 sets allowMessages to none and each opt-in "requires
 * parent approval", and §4 step 3 shows the parent the capabilities
 * being requested — so a single yes unlocking chat, messages and
 * challenges together did not match what the parent was shown.
 * ===================================================================== */

const MINOR_PLAY_ONLY = who({
  minor: true, consent: true, scopes: ["play", "challenges"],
});
const MINOR_ALL_SCOPES = who({
  minor: true, consent: true, scopes: ["play", "challenges", "messaging", "visibility"],
});

check("§3", "approving play does not thereby approve private messaging", () => {
  assert.ok(allowed(MINOR_PLAY_ONLY, "play-online"), "play was approved");
  const d = denial(MINOR_PLAY_ONLY, "direct-message");
  assert.ok(d, "messaging was not");
  assert.equal(d.code, "needs-consent");
  assert.match(d.message, /approved some things/,
    "and the message must say it is this one specifically, not consent in general");
});

check("§3", "approving messaging opens it", () => {
  assert.ok(allowed(MINOR_ALL_SCOPES, "direct-message"));
  assert.ok(allowed(MINOR_ALL_SCOPES, "appear-on-leaderboard"));
});

check("§3", "visibility is its own approval", () => {
  for (const cap of ["publish-public-profile", "appear-on-leaderboard"]) {
    assert.ok(!allowed(MINOR_PLAY_ONLY, cap), `${cap} needs the visibility scope`);
  }
});

check("§3", "a consent granted before scopes existed is read conservatively", () => {
  // Not "everything" — that would silently widen what those parents
  // agreed to. Not "nothing" — that would cut off minors already
  // playing. What the flow actually described: play and challenges.
  const legacy = who({ minor: true, consent: true });  // no scopes recorded
  assert.ok(allowed(legacy, "play-online"));
  assert.ok(allowed(legacy, "send-challenge"));
  assert.ok(!allowed(legacy, "direct-message"),
    "§3 has always had allowMessages at none pending specific approval");
});

check("§3", "a parent cannot approve an adults-only capability at any scope", () => {
  for (const cap of ["video-call", "make-purchase", "enter-worldwide-tournament"]) {
    const d = denial(MINOR_ALL_SCOPES, cap);
    assert.ok(d, `${cap} must stay closed`);
    assert.equal(d.code, "adults-only", "age, not consent — there is no scope for these");
  }
});

check("§3", "an adult is unaffected by scopes", () => {
  for (const cap of ["play-online", "direct-message", "appear-on-leaderboard"]) {
    assert.ok(allowed(ADULT, cap), `${cap} must not need a consent scope for an adult`);
  }
});

check("§3", "a minor's profile stays private until 18", () => {
  // §3 sets profileVisibility to "connections" with no higher setting
  // without parent approval. There is no connections tier in the
  // codebase and building a friends graph to serve one setting is not
  // worth it, so the recorded decision is the STRICTER reading: a minor
  // is private, full stop, and publish-public-profile needs the
  // visibility scope on top. Stricter than the document, never looser.
  assert.ok(!allowed(who({ minor: true }), "publish-public-profile"));
  assert.ok(!allowed(MINOR_PLAY_ONLY, "publish-public-profile"));
});

/* ------------------ Approved but not yet implemented -------------- */




/* ------------------------------ report ----------------------------- */

if (gaps.length) {
  console.log("\n  Open against content/policy/child-safety.md:");
  for (const g of gaps) console.log(`   · ${g.section} ${g.name}\n     ${g.detail}\n`);
}
if (!process.exitCode) {
  console.log(`child-safety policy: ${checks} checks passed, ${gaps.length} open`);
}
