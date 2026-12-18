/* Moderation conformance suite — child-safety policy §6 and §7.
 *
 *   npm run test:rules
 *
 * Every check is named after the sentence of
 * content/policy/child-safety.md that it enforces. The capability model
 * has its own suite (conformance.test.mjs); this one covers what
 * happens after a report is filed: triage, the automatic review of
 * minor-interactions, the response-time commitment, and the mapping
 * from a moderator's decision to an enforced restriction.
 *
 * A divergence in the permissive direction — a report that sinks down
 * the queue, a review that never happens, a resolution that restricts
 * nothing — is the kind that matters.
 */
import assert from "node:assert/strict";
import {
  APPEAL_RESPONSE_HOURS, canRedact, CATEGORY_LABELS, defaultSanctionDays, derivePriority,
  EXTRA_REPORT_CATEGORIES, isOverdue, isReportCategory, MAX_REPORTS_PER_DAY,
  minorAdultMessageReview, MODERATOR_ACTIONS, PILE_ON_THRESHOLD, POLICY_REPORT_CATEGORIES,
  PRIORITY_RESPONSE_HOURS, REPORT_CATEGORIES, REPORT_WINDOW_MS,
  sanctionForResolution, SYSTEM_REPORTER_ID,
} from "./moderation-policy.ts";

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

/* ===================== §7 Blocking and Reporting ==================== *
 *
 * "Reports go to the moderation queue with a required reason category
 *  (harassment, spam, inappropriate content, impersonation, cheating,
 *  other) and optional free text."
 * ==================================================================== */

check("§7", "every reason category the policy lists is offered", () => {
  for (const c of ["harassment", "spam", "inappropriate-content", "impersonation",
                   "cheating", "other"]) {
    assert.ok(REPORT_CATEGORIES.includes(c), `§7 lists "${c}" and the form must offer it`);
  }
});

check("§7", "the policy's list is recorded separately from our additions", () => {
  assert.equal(POLICY_REPORT_CATEGORIES.length, 6,
    "§7 names exactly six categories; a seventh in that list would be an undocumented change");
  for (const c of EXTRA_REPORT_CATEGORIES) {
    assert.ok(!POLICY_REPORT_CATEGORIES.includes(c),
      `"${c}" is ours, not the policy's, and must not be filed under the policy's list`);
  }
});

check("§7", "every category a reporter can pick has a plain-language label", () => {
  for (const c of REPORT_CATEGORIES) {
    assert.ok(CATEGORY_LABELS[c], `${c} needs a label a player can understand`);
    assert.ok(CATEGORY_LABELS[c].length > 3, `${c}'s label should be words, not the slug`);
  }
});

check("§7", "an unknown category is rejected rather than stored", () => {
  assert.ok(isReportCategory("harassment"));
  assert.ok(!isReportCategory("whatever"));
  assert.ok(!isReportCategory(""));
  assert.ok(!isReportCategory(undefined));
});

/* ========================== §6 triage order ========================= *
 *
 * §1 and §3 make child-safety the strictest lane. A live call has no
 * transcript, so the only moment a moderator can act on it is while it
 * is still happening.
 * ==================================================================== */

check("§6", "a child-safety report goes to the top of the queue", () => {
  assert.equal(derivePriority("player", "age"), "urgent");
  assert.equal(derivePriority("message", "age"), "urgent",
    "the category decides, whatever the report is attached to");
});

check("§6", "a live call report is urgent whatever the category", () => {
  for (const c of ["harassment", "spam", "cheating", "other", undefined]) {
    assert.equal(derivePriority("video-session", c), "urgent",
      "there is no transcript to read afterwards");
  }
});

check("§6", "harassment and inappropriate content are read the same day", () => {
  assert.equal(derivePriority("message", "harassment"), "high");
  assert.equal(derivePriority("creation", "inappropriate-content"), "high");
  assert.ok(PRIORITY_RESPONSE_HOURS.high <= 24, "'high' must mean within a day");
});

check("§6", "spam never outranks a complaint about a person", () => {
  const order = { urgent: 0, high: 1, normal: 2, low: 3 };
  assert.ok(order[derivePriority("message", "spam")] >
            order[derivePriority("message", "harassment")]);
});

check("§6", "an uncategorised report still gets a real place in the queue", () => {
  assert.equal(derivePriority("player", undefined), "normal",
    "free text with no category must not fall to the bottom");
});

/* ================= §6 response-time commitment (Phase 4) =========== */

check("§6", "the urgent lane has a same-hour commitment", () => {
  assert.ok(PRIORITY_RESPONSE_HOURS.urgent <= 1,
    "a child-safety allegation and a live call cannot wait for office hours");
});

check("§6", "the response targets get slower, never faster, down the queue", () => {
  const ladder = ["urgent", "high", "normal", "low"];
  for (let i = 1; i < ladder.length; i += 1) {
    assert.ok(PRIORITY_RESPONSE_HOURS[ladder[i]] > PRIORITY_RESPONSE_HOURS[ladder[i - 1]],
      `${ladder[i]} must not be answered sooner than ${ladder[i - 1]}`);
  }
});

check("§6", "an unclaimed report goes overdue at its own target", () => {
  const now = Date.parse("2026-11-30T12:00:00.000Z");
  const at = (minutesAgo) => new Date(now - minutesAgo * 60_000).toISOString();
  assert.ok(!isOverdue({ createdAt: at(30), status: "open", priority: "urgent" }, now),
    "30 minutes is inside the one-hour urgent target");
  assert.ok(isOverdue({ createdAt: at(90), status: "open", priority: "urgent" }, now),
    "90 minutes is not");
  assert.ok(!isOverdue({ createdAt: at(90), status: "open", priority: "high" }, now),
    "the same age is fine in the 24-hour lane");
});

check("§6", "a claimed or resolved report is not counted as overdue", () => {
  const now = Date.now();
  const old = new Date(now - 30 * 86_400_000).toISOString();
  for (const status of ["reviewing", "resolved", "dismissed"]) {
    assert.ok(!isOverdue({ createdAt: old, status, priority: "urgent" }, now),
      `${status} means a human already has it`);
  }
});

check("§6", "an appeal gets a decision inside three days", () => {
  assert.ok(APPEAL_RESPONSE_HOURS <= 72,
    "a restriction the player disputes must not sit unanswered");
});

/* ============== §6 stricter moderation for minor-interactions ======= *
 *
 * "Any text message between a minor and an adult triggers an automatic
 *  review."
 * ==================================================================== */

const clean = (senderIsMinor, recipientIsMinor) =>
  minorAdultMessageReview({ senderIsMinor, recipientIsMinor, moderationStatus: "clean" });

check("§6", "a clean message from an adult to a minor is reviewed anyway", () => {
  const r = clean(false, true);
  assert.ok(r, "a polite message is exactly the one the sentence is about");
  assert.equal(r.priority, "high");
  assert.match(r.reason, /§6/, "the moderator should be told why it is in their queue");
});

check("§6", "a clean message from a minor to an adult is reviewed anyway", () => {
  const r = clean(true, false);
  assert.ok(r);
  assert.equal(r.priority, "high");
});

check("§6", "the automated score does not excuse the review", () => {
  // The whole point: Perspective scores hostility, and grooming is not
  // hostile. A clean verdict must still produce a review.
  assert.ok(clean(false, true), "clean must still be reviewed");
  assert.equal(
    minorAdultMessageReview({
      senderIsMinor: false, recipientIsMinor: true, moderationStatus: "flagged",
    }).priority,
    "urgent",
    "a flagged message to a minor jumps the queue",
  );
});

check("§6", "adult-to-adult and minor-to-minor are not auto-queued", () => {
  assert.equal(clean(false, false), null, "the sentence says 'between a minor and an adult'");
  assert.equal(clean(true, true), null);
});

check("§6", "a blocked message creates no review", () => {
  assert.equal(
    minorAdultMessageReview({
      senderIsMinor: true, recipientIsMinor: false, moderationStatus: "blocked",
    }),
    null,
    "it was never delivered, so there is nothing for a moderator to read",
  );
});

check("§6", "an automatic review is filed under an identity that is not a player", () => {
  assert.ok(SYSTEM_REPORTER_ID.startsWith("system:"),
    "it must not be mistakable for an account, or the queue will notify a player who never reported");
});

/* ==================== §7 reporting is not a weapon ================= */

check("§7", "a reporter cannot flood the queue", () => {
  assert.ok(MAX_REPORTS_PER_DAY > 0 && MAX_REPORTS_PER_DAY <= 25,
    "high enough for a bad day, low enough that reporting is not a weapon");
  assert.equal(REPORT_WINDOW_MS, 24 * 60 * 60 * 1000);
});

check("§6", "several separate complainants escalate an account", () => {
  assert.ok(PILE_ON_THRESHOLD >= 2,
    "one reporter is a complaint; several independent ones are a pattern");
  assert.ok(PILE_ON_THRESHOLD <= MAX_REPORTS_PER_DAY,
    "the threshold must be reachable by distinct reporters");
});

/* ================= §6 decisions are actually enforced ============== *
 *
 * "Admin can suspend, redact, or dismiss. Every decision is audited."
 * A resolution is a word on a report; the sanction row is what every
 * capability gate reads. If these two disagree, a moderator believes
 * they acted and nothing happened — the original Phase 4 hole.
 * ==================================================================== */

check("§6", "every restricting resolution produces an enforceable sanction", () => {
  for (const r of ["warning", "suspension", "ban"]) {
    assert.ok(sanctionForResolution(r), `"${r}" must create a sanction, not just a label`);
  }
});

check("§6", "a suspension suspends and a ban bans", () => {
  assert.equal(sanctionForResolution("suspension"), "suspension");
  assert.equal(sanctionForResolution("ban"), "ban");
});

check("§6", "all three moderator actions in §6 exist", () => {
  // "Admin can suspend, redact, or dismiss."
  assert.deepEqual([...MODERATOR_ACTIONS], ["suspend", "redact", "dismiss"]);
  assert.ok(sanctionForResolution("suspension"), "suspend");
  assert.ok(canRedact("message"), "redact");
  assert.equal(sanctionForResolution("no-action"), null, "dismiss");
});

check("§6", "redaction reaches the surfaces that carry user text", () => {
  for (const kind of ["message", "conversation", "player", "profile"]) {
    assert.ok(canRedact(kind), `${kind} carries text a moderator must be able to remove`);
  }
});

check("§6", "redaction is not offered where it would do nothing", () => {
  for (const kind of ["match", "video-session", "creation"]) {
    assert.ok(!canRedact(kind),
      `${kind} redaction is not implemented, so the button must not be shown`);
  }
});

check("§6", "dismissing restricts nothing", () => {
  assert.equal(sanctionForResolution("no-action"), null);
});

check("§6", "only a ban and a warning are open-ended", () => {
  assert.equal(defaultSanctionDays("ban"), undefined, "a ban is permanent");
  assert.equal(defaultSanctionDays("warning"), undefined, "a warning does not expire, it accumulates");
  for (const kind of ["chat-mute", "video-ban", "match-ban", "tournament-ban", "suspension"]) {
    const d = defaultSanctionDays(kind);
    assert.ok(typeof d === "number" && d > 0,
      `${kind} must expire by itself — an indefinite restriction nobody lifts is a ban by neglect`);
  }
});

check("§6", "a sign-in suspension is the shortest of the restrictions", () => {
  // Losing the account entirely is heavier than losing one surface, so
  // its default must not outlast them.
  assert.ok(defaultSanctionDays("suspension") <= defaultSanctionDays("tournament-ban"));
  assert.ok(defaultSanctionDays("suspension") <= defaultSanctionDays("video-ban"));
});

/* ------------------ Approved but not yet implemented -------------- */

gap(
  "§6",
  "image moderation has no provider wired",
  "§6 step 1 sends images to 'AWS Rekognition or Hive'. lib/moderation.ts has moderateImage() " +
  "as a stub that returns clean. Nothing uploads a user image today — §3 blocks minors from the " +
  "public gallery entirely, which is what satisfies §6's second minor-interaction bullet — so " +
  "nothing is unmoderated right now. The provider has to be chosen before any upload surface " +
  "opens (Phase 7 merch artwork is the first).",
);

gap(
  "§6",
  "MODERATION_NOTIFY_EMAIL is unset on this environment",
  "child-safety.md §10 names the fulfillment admin as the owner of day-to-day moderation, and §6 " +
  "now carries the response-time commitment, so the rota question is answered. What is left is " +
  "one environment variable: with it unset, reports are still filed, triaged and enforceable, but " +
  "nobody is emailed when one arrives. It should be a shared inbox rather than a personal " +
  "address, so the rota can change without a deploy — and that address is the one thing here " +
  "that cannot be chosen from inside the repository.",
);

gap(
  "§6",
  "redaction does not reach matches, calls or creations",
  "§6's 'redact' is implemented for direct messages, whole threads and profile bios. A match's " +
  "in-game chat, a video session and a published creation each live in another collection with " +
  "its own visibility rules, so the admin UI does not offer the button there and says so. Worth " +
  "closing when the creation gallery opens.",
);

/* ------------------------------ report ----------------------------- */

if (gaps.length) {
  console.log("\n  Open against content/policy/child-safety.md §6–§7:");
  for (const g of gaps) console.log(`   · ${g.section} ${g.name}\n     ${g.detail}\n`);
}
if (!process.exitCode) {
  console.log(`moderation: ${checks} checks passed, ${gaps.length} open`);
}
