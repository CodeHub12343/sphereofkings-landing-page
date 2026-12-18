/**
 * Concept gallery smoke test — Contest #2's public half, as code.
 *
 * Run the dev server first, then:  node scripts/concept-smoke.mjs
 *
 * It drives the real HTTP routes and the real database. What it is
 * actually trying to break:
 *
 *   - that an unpublished entry can never be seen or voted for;
 *   - that an inventor's email cannot reach the public page;
 *   - that one person cannot vote twice, even racing;
 *   - that an inventor cannot vote for their own concept;
 *   - that an unconfirmed vote does not count toward the tally.
 *
 * Everything it creates is removed and both contests are returned to
 * the status they were found in.
 */
import { MongoClient } from "mongodb";
import { readFileSync } from "fs";
import { randomUUID } from "crypto";

const BASE = process.env.SMOKE_BASE_URL || "http://localhost:3000";
const INVENT = "invention-challenge-2027";
const INVENTOR = "concept-smoke-inventor@resend.dev";
const VOTER = "concept-smoke-voter@resend.dev";
const VOTER2 = "concept-smoke-voter2@resend.dev";

const env = readFileSync(".env.local", "utf8");
const uri = /^MONGODB_URI=(.*)$/m.exec(env)[1].trim();
const dbn = (/^MONGODB_DB=(.*)$/m.exec(env) || [])[1]?.trim() || "sphereofkings";

/**
 * The page's visible text.
 *
 * React splits adjacent text nodes with HTML comments, so a rendered
 * "0 votes" is literally `0<!-- --> <!-- -->votes` in the markup and a
 * naive regex never matches it. Strip comments and tags first, then
 * assert on what a reader would actually see.
 */
function visibleText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ");
}

let failures = 0;
function check(label, pass, detail = "") {
  console.log(`${pass ? "  ok  " : "  FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
  if (!pass) failures += 1;
}
const post = (p, body) =>
  fetch(BASE + p, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then(async (r) => [r.status, await r.json().catch(() => ({}))]);

const client = new MongoClient(uri);
await client.connect();
const db = client.db(dbn);
const entrants = db.collection("contestEntrants");
const subs = db.collection("contestSubmissions");
const cvotes = db.collection("conceptVotes");
const contests = db.collection("contests");

await fetch(`${BASE}/contests`);          // bootstraps the contest rows
const before = await contests.find({}).toArray();

async function cleanup() {
  const ids = (await entrants.find({
    email: { $in: [INVENTOR, VOTER, VOTER2] },
  }).toArray()).map((e) => e.id);
  await cvotes.deleteMany({ entrantId: { $in: ids } });
  await subs.deleteMany({ entrantId: { $in: ids } });
  await entrants.deleteMany({ id: { $in: ids } });
  await cvotes.deleteMany({ submissionId: smokeSubmissionId });
  await subs.deleteMany({ id: smokeSubmissionId });
  for (const c of before) {
    await contests.updateOne({ id: c.id }, { $set: { status: c.status } });
  }
}

let smokeSubmissionId = null;

try {
  await cleanup();
  await contests.updateMany({}, { $set: { status: "open" } });

  /* ------------------------------------------------------------- *
   * An inventor submits. It must NOT be public.
   * ------------------------------------------------------------- */
  console.log("\nA new submission is private until published");

  const [subStatus] = await post("/api/contests/entries", {
    email: INVENTOR, displayName: "Concept Smoke",
    gameName: "Smoke Orbit Trial", category: "Strategy", players: "2-4",
    // Long enough to clear the route's published minimums (concept and
    // rules need 40 characters, printing 20). The personal details are
    // deliberate: the privacy checks below prove they never reach the
    // public page.
    concept: "A smoke-test concept for the gallery. Contact me at 555-0100, "
           + "Springfield High, and ask for the inventor by name.",
    rules: "Players take turns rotating the sphere to claim territory until "
         + "one player holds the majority of the surface.",
    pieces: "Smoke pieces, magnets and a spindle.",
    printing: "Printed in two hemispheres on any commercial FDM printer.",
    ipDeclaration: true, agreeRules: true, age13Plus: true,
  });
  check("the submission was accepted", subStatus === 200, `status ${subStatus}`);

  const sub = await subs.findOne({ contestId: INVENT, gameName: "Smoke Orbit Trial" });
  check("it is stored", !!sub);
  smokeSubmissionId = sub?.id ?? null;
  check("it is NOT showcased on arrival", !sub?.showcased);

  let gallery = await fetch(`${BASE}/contests/concepts`).then((r) => r.text());
  check("an unpublished concept is absent from the public gallery",
        !gallery.includes("Smoke Orbit Trial"));

  // Voting for something unpublished must be refused outright.
  const [unpubStatus] = await post("/api/contests/concept-vote", {
    submissionId: smokeSubmissionId, email: VOTER,
    agreeRules: true, age13Plus: true,
  });
  check("voting for an unpublished concept is refused", unpubStatus === 404,
        `status ${unpubStatus}`);

  /* ------------------------------------------------------------- *
   * Publish it the way the admin action does.
   * ------------------------------------------------------------- */
  console.log("\nOnce published, only cleared fields are public");

  const CLEARED = "A cleared public summary written by an administrator, naming nobody.";
  await subs.updateOne({ id: smokeSubmissionId }, {
    $set: {
      showcased: true, showcasedAt: new Date().toISOString(),
      showcasedBy: "smoke", showcaseCredit: "A. Tester",
      showcaseSummary: CLEARED, showcaseAssetUrls: [],
    },
  });

  gallery = await fetch(`${BASE}/contests/concepts`).then((r) => r.text());
  check("the published concept now appears", gallery.includes("Smoke Orbit Trial"));
  check("the cleared summary is what is shown", gallery.includes("A cleared public summary"));

  // The privacy claim, tested rather than asserted.
  check("the inventor's email is NOT on the public page", !gallery.includes(INVENTOR));
  check("the raw entrant text is NOT on the public page",
        !gallery.includes("555-0100") && !gallery.includes("Springfield High"));
  const inventorRow = await entrants.findOne({ contestId: INVENT, email: INVENTOR });
  check("the inventor's entrant id is NOT on the public page",
        !!inventorRow && !gallery.includes(inventorRow.id));

  /* ------------------------------------------------------------- *
   * One vote per person.
   * ------------------------------------------------------------- */
  console.log("\nOne vote per person, enforced by the database");

  const [v1s, v1] = await post("/api/contests/concept-vote", {
    submissionId: smokeSubmissionId, email: VOTER, displayName: "Voter One",
    agreeRules: true, age13Plus: true,
  });
  check("a first vote is accepted", v1s === 200 && v1.ok && !v1.alreadyVoted,
        JSON.stringify(v1).slice(0, 90));
  check("it is not counted until the email is confirmed", v1.needsConfirmation === true);

  const [, v2] = await post("/api/contests/concept-vote", {
    submissionId: smokeSubmissionId, email: VOTER,
    agreeRules: true, age13Plus: true,
  });
  check("a second vote from the same person is refused", v2.alreadyVoted === true);

  // Force the duplicate past the route, straight at the index.
  const voterRow = await entrants.findOne({ contestId: INVENT, email: VOTER });
  check("the voter was registered as an entrant", !!voterRow);
  let indexRefused = false;
  try {
    await cvotes.insertOne({
      id: randomUUID(), contestId: INVENT, entrantId: voterRow?.id ?? "__none__",
      submissionId: smokeSubmissionId, createdAt: new Date().toISOString(),
    });
  } catch (e) { indexRefused = e.code === 11000; }
  check("the database itself refuses the duplicate, not just the route",
        indexRefused, "expected E11000 on conceptVotes");

  /* ------------------------------------------------------------- *
   * An inventor cannot vote for their own concept.
   * ------------------------------------------------------------- */
  console.log("\nSelf-voting is refused");
  const [selfStatus, self] = await post("/api/contests/concept-vote", {
    submissionId: smokeSubmissionId, email: INVENTOR,
    agreeRules: true, age13Plus: true,
  });
  check("the inventor cannot vote for their own concept",
        selfStatus === 400 && /your own concept/i.test(self.error ?? ""),
        `status ${selfStatus}`);

  /* ------------------------------------------------------------- *
   * The tally counts confirmed votes only.
   * ------------------------------------------------------------- */
  console.log("\nThe tally counts confirmed votes only");

  const rawVotes = await cvotes.countDocuments({ submissionId: smokeSubmissionId });
  check("a vote row exists", rawVotes === 1, `${rawVotes} rows`);

  gallery = await fetch(`${BASE}/contests/concepts`).then((r) => r.text());
  check("an unconfirmed vote shows as 0 votes",
        /\b0 votes\b/.test(visibleText(gallery)));

  // Confirm the voter's email and the tally must move to 1.
  check("the voter has an entrant record", !!voterRow);
  await entrants.updateOne({ id: voterRow?.id ?? "__none__" },
    { $set: { emailVerifiedAt: new Date().toISOString() } });
  gallery = await fetch(`${BASE}/contests/concepts`).then((r) => r.text());
  check("a confirmed vote is counted", /\b1 vote\b/.test(visibleText(gallery)));

  /* ------------------------------------------------------------- *
   * Unpublishing hides it but keeps the record.
   * ------------------------------------------------------------- */
  console.log("\nUnpublishing hides the concept but keeps its votes");
  await subs.updateOne({ id: smokeSubmissionId }, { $set: { showcased: false } });
  gallery = await fetch(`${BASE}/contests/concepts`).then((r) => r.text());
  check("it disappears from the gallery", !gallery.includes("Smoke Orbit Trial"));
  const keptVotes = await cvotes.countDocuments({ submissionId: smokeSubmissionId });
  check("its votes are kept on record", keptVotes === 1, `${keptVotes} rows`);

} finally {
  await cleanup();
  const leftover = await cvotes.countDocuments({ submissionId: smokeSubmissionId });
  check("the test cleaned up after itself", leftover === 0, `${leftover} rows left`);
  await client.close();
}

console.log(failures
  ? `\nconcept smoke: ${failures} FAILED`
  : "\nconcept smoke: all checks passed");
process.exit(failures ? 1 : 0);
