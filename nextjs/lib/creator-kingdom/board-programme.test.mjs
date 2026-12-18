/**
 * The two-video board programme's rules, tested without a database.
 *
 * The assertion that matters most: a partner cannot submit the second
 * video before the board has been recorded as fulfilled. It is checked
 * here against the transition table, and again against MongoDB in
 * scripts/partner-smoke.mjs.
 */
import {
  STAGE_ORDER, TERMINAL_STAGES, canTransition, nextStages, stageIndex,
  submittableVideo, refusalFor, stepsFor, progressFraction, STAGE_LABEL,
  PARTNER_AGREEMENT_VERSION, BOARDS_PER_PARTNER, VIDEOS_REQUIRED,
} from "./board-programme.ts";

let pass = 0, fail = 0;
const ok = (label, cond, detail = "") => {
  if (cond) { pass++; console.log(`  ok  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
};

console.log("\nboard programme rules");

/* --- the gate --- */
ok("video 2 is submittable only once fulfilled",
   STAGE_ORDER.concat(TERMINAL_STAGES)
     .filter((s) => submittableVideo(s) === 2).join(",") === "fulfilled");

ok("no stage before fulfilment allows video 2",
   STAGE_ORDER.slice(0, stageIndex("fulfilled"))
     .every((s) => !canTransition(s, "video2_submitted")));

ok("only 'fulfilled' transitions into video2_submitted",
   STAGE_ORDER.concat(TERMINAL_STAGES)
     .filter((s) => canTransition(s, "video2_submitted")).join(",") === "fulfilled");

ok("a partner awaiting a board is told why, not just refused",
   /after your board arrives/i.test(refusalFor("awaiting_fulfilment", 2) ?? ""));

/* --- video 1 --- */
ok("video 1 is submittable only when approved",
   STAGE_ORDER.filter((s) => submittableVideo(s) === 1).join(",") === "approved");
ok("a rejected first video returns the partner to 'approved'",
   canTransition("video1_submitted", "approved"));
ok("and from there video 1 can be sent again",
   submittableVideo("approved") === 1);

/* --- terminal stages --- */
for (const s of TERMINAL_STAGES.concat(["complete"])) {
  ok(`${s} has no onward moves`, nextStages(s).length === 0);
  ok(`${s} allows no video submission`, submittableVideo(s) === null);
}
ok("a closed partnership says so", refusalFor("withdrawn", 1) === "This partnership is closed.");

/* --- no skipping --- */
ok("approval cannot jump straight to fulfilment",
   !canTransition("approved", "fulfilled"));
ok("a partnership cannot complete without the second video",
   !canTransition("fulfilled", "complete") && !canTransition("awaiting_fulfilment", "complete"));
ok("every happy-path step is reachable from the one before",
   STAGE_ORDER.slice(0, -1).every((s, i) => {
     // Boosting is optional: the path may skip it.
     const direct = canTransition(s, STAGE_ORDER[i + 1]);
     const skip = i + 2 < STAGE_ORDER.length && canTransition(s, STAGE_ORDER[i + 2]);
     return direct || skip;
   }));
ok("boosting may be skipped, but fulfilment may not",
   canTransition("video1_approved", "awaiting_fulfilment") &&
   !canTransition("video1_approved", "fulfilled"));

/* --- the dashboard cannot disagree with the database --- */
ok("there are seven steps", stepsFor("approved").length === 7);
for (const s of STAGE_ORDER) {
  const steps = stepsFor(s);
  const states = steps.map((x) => x.state).join(",");
  ok(`${s}: no 'done' step follows a 'todo' one`,
     !/todo,(current,|)done/.test(states), states);
  ok(`${s}: at most one current step`,
     steps.filter((x) => x.state === "current").length <= 1);
}
ok("complete shows every step done",
   stepsFor("complete").every((s) => s.state === "done"));
ok("a rejected application shows no step as done",
   stepsFor("rejected").every((s) => s.state === "todo"));
ok("the chosen board is named on the step when known",
   stepsFor("approved", "Royal Checkers")[1].detail.includes("Royal Checkers"));

/* --- promises --- */
ok("no step promises a delivery date",
   stepsFor("awaiting_fulfilment").every(
     (s) => !/\b(january|february|march|2026|2027)\b/i.test(s.detail)));
ok("fulfilment is stated as conditional",
   /after a successful campaign/i.test(
     stepsFor("awaiting_fulfilment").find((s) => s.key === "fulfil").detail));
ok("no stage label promises a date",
   Object.values(STAGE_LABEL).every((l) => !/\d{4}|january|february/i.test(l)));

/* --- misc --- */
ok("progress rises along the path",
   STAGE_ORDER.every((s, i) => i === 0 || progressFraction(s) > progressFraction(STAGE_ORDER[i - 1])));
ok("a terminal stage reports no progress",
   TERMINAL_STAGES.every((s) => progressFraction(s) === 0));
ok("every stage has a label",
   STAGE_ORDER.concat(TERMINAL_STAGES).every((s) => !!STAGE_LABEL[s]));
ok("the agreement is versioned", /\d/.test(PARTNER_AGREEMENT_VERSION));
ok("one board, two videos", BOARDS_PER_PARTNER === 1 && VIDEOS_REQUIRED === 2);

console.log(`\nboard programme: ${pass} checks passed${fail ? `, ${fail} FAILED` : ""}`);
if (fail) process.exitCode = 1;
