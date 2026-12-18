/**
 * Contest smoke test — the Phase 2 acceptance criteria, as code.
 *
 * Run the dev server first, then:   node scripts/contest-smoke.mjs
 *
 * It opens both contests, drives a real entry through the real HTTP
 * routes, checks that the database refuses a duplicate on its own, that
 * the public counters match a direct collection count, and that every
 * submitted field is stored. It removes everything it created and
 * returns both contests to the status it found them in.
 */
import { MongoClient } from "mongodb";
import { readFileSync } from "fs";

const BASE = process.env.SMOKE_BASE_URL || "http://localhost:3000";
const VOTE = "peoples-choice-2027";
const INVENT = "invention-challenge-2027";
const VOTER = "smoke-voter@resend.dev";
const INVENTOR = "smoke-inventor@resend.dev";

const env = readFileSync(".env.local", "utf8");
const uri = /^MONGODB_URI=(.*)$/m.exec(env)[1].trim();
const dbn = (/^MONGODB_DB=(.*)$/m.exec(env) || [])[1]?.trim() || "sphereofkings";

let failures = 0;
function check(label, pass, detail = "") {
  console.log(`${pass ? "  ok  " : "  FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
  if (!pass) failures += 1;
}
const post = (p, body) =>
  fetch(BASE + p, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then(async (r) => [r.status, await r.json()]);

const client = new MongoClient(uri);
await client.connect();
const db = client.db(dbn);
const entrants = db.collection("contestEntrants");
const votes = db.collection("contestVotes");
const subs = db.collection("contestSubmissions");

// Make sure the rows exist, then remember how to put them back.
await fetch(`${BASE}/contests`);
const before = await db.collection("contests").find({}).toArray();
await db.collection("contests").updateMany({}, { $set: { status: "open" } });

try {
  console.log("\nthe board vote");
  const [vs, vote] = await post("/api/contests/vote", {
    boardId: "royal-checkers", email: VOTER, age13Plus: true, agreeRules: true,
  });
  check("a vote is accepted", vs === 200 && vote.ok === true, vote.message);
  check("it does not count before confirmation", vote.needsConfirmation === true);

  const unconfirmed = await entrants.findOne({ email: VOTER });
  check("no emailVerifiedAt field is written yet",
    !("emailVerifiedAt" in unconfirmed), JSON.stringify(unconfirmed.emailVerifiedAt));
  check("the pool excludes an unconfirmed entrant",
    await entrants.countDocuments({
      contestId: VOTE, emailVerifiedAt: { $type: "string" }, flagged: false, disqualified: false,
    }) === 0);

  const [, second] = await post("/api/contests/vote", {
    boardId: "imperial-kings", email: VOTER, age13Plus: true, agreeRules: true,
  });
  check("a second vote is refused", second.alreadyVoted === true, second.message);
  check("the first choice is not overwritten", second.boardId === "royal-checkers");

  let dbRefused = false;
  const existing = await votes.findOne({});
  try {
    await votes.insertOne({
      id: "smoke-dupe", contestId: existing.contestId, entrantId: existing.entrantId,
      boardId: "imperial-kings", createdAt: new Date().toISOString(),
    });
  } catch { dbRefused = true; }
  check("the database itself refuses the duplicate", dbRefused);

  const r = await fetch(`${BASE}/contests/verify/${unconfirmed.verifyToken}`);
  check("the confirmation link works", r.status === 200);
  const confirmed = await entrants.findOne({ email: VOTER });
  check("the entrant is now in the pool", Boolean(confirmed.emailVerifiedAt));

  console.log("\nthe invention challenge");
  const payload = {
    email: INVENTOR, gameName: "Smoke Sphere", category: "Puzzle", players: "1-2 players",
    concept: "A smoke-test concept long enough to pass the minimum length the entry route enforces on this field.",
    rules: "A smoke-test rule set long enough to pass the minimum length the entry route enforces on this field.",
    pieces: "Twelve printed pegs and one rotating band.",
    printing: "Prints in two halves with a snap seam and a flat band that clips on.",
    ipDeclaration: true, age13Plus: true, agreeRules: true,
  };
  const [bs, bad] = await post("/api/contests/entries", { ...payload, concept: "too short" });
  check("a short answer is refused with the field named", bs === 400 && bad.field === "concept", bad.error);

  const [us, up] = await post("/api/contests/upload", {
    dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    filename: "smoke.png",
  });
  check("a supporting file uploads", us === 200 && Boolean(up.url), up.url);

  const [es, entry] = await post("/api/contests/entries", { ...payload, assetUrls: [up.url] });
  check("the entry is accepted", es === 200 && entry.ok === true, entry.message);

  const stored = await subs.findOne({ id: entry.submissionId });
  for (const f of ["gameName", "category", "players", "concept", "rules", "pieces", "printing"]) {
    check(`${f} is stored`, stored?.[f] === payload[f]);
  }
  check("the uploaded file is stored with the entry",
    stored?.assetUrls?.[0] === up.url);
  check("the declaration text is stored verbatim",
    typeof stored?.ipDeclarationText === "string" && stored.ipDeclarationText.length > 40);
  if (up.url?.startsWith("/")) {
    const served = await fetch(BASE + up.url);
    check("the uploaded file is served back", served.status === 200,
      `${served.headers.get("content-type")}`);
  }

  console.log("\npublic counters");
  const inventor = await entrants.findOne({ email: INVENTOR });
  await fetch(`${BASE}/contests/verify/${inventor.verifyToken}`);
  const page = await (await fetch(`${BASE}/contests/vote`)).text();
  const dbVotes = await votes.aggregate([
    { $match: { contestId: VOTE } },
    { $lookup: { from: "contestEntrants", localField: "entrantId", foreignField: "id", as: "e" } },
    { $unwind: "$e" },
    { $match: { "e.emailVerifiedAt": { $type: "string" }, "e.flagged": false, "e.disqualified": false } },
    { $count: "n" },
  ]).toArray();
  // React leaves <!-- --> markers between text nodes; drop them first.
  const flat = page.replace(/<!--.*?-->/g, "").replace(/\s+/g, " ");
  const shown = Number(/>(\d+)<\/strong> ?confirmed/.exec(flat)?.[1] ?? NaN);
  check("the ballot's counter matches the database",
    shown === (dbVotes[0]?.n ?? 0), `page ${shown}, database ${dbVotes[0]?.n ?? 0}`);
  check("the page never says 'first 50'", !/first\s+(50|fifty)/i.test(page));
} finally {
  const ids = (await entrants.find({ email: { $in: [VOTER, INVENTOR] } }).toArray()).map((e) => e.id);
  await votes.deleteMany({ entrantId: { $in: ids } });
  await subs.deleteMany({ entrantId: { $in: ids } });
  await entrants.deleteMany({ id: { $in: ids } });
  await db.collection("contestAssets").deleteMany({ filename: "smoke.png" });
  for (const row of before) {
    await db.collection("contests").updateOne({ id: row.id }, { $set: { status: row.status } });
  }
  await client.close();
  console.log(`\n${failures === 0 ? "contest smoke: all checks passed" : `contest smoke: ${failures} FAILED`}`);
  process.exit(failures === 0 ? 0 : 1);
}
