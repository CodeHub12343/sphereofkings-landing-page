/**
 * Winner-selection smoke test — the Phase 3 acceptance criteria.
 *
 * Run the dev server first, then:  node scripts/contest-selection-smoke.mjs
 *
 * It builds a throwaway contest with a synthetic pool, runs the real
 * cron route twice, and checks that the result is a proper audit: the
 * right number of distinct winners drawn from the whole pool, the pool
 * hash matching the pool, a refusal while entries are still open, one
 * selection from two cron runs, and an audit row for every state change.
 *
 * It touches only its own contest id and removes everything afterwards.
 * The two real contests are never opened, drawn or modified, and no
 * email leaves the machine unless FEATURE_CONTEST_WINNER_EMAILS=1.
 */
import { MongoClient } from "mongodb";
import { readFileSync } from "fs";
import { createHash } from "crypto";

const BASE = process.env.SMOKE_BASE_URL || "http://localhost:3000";
const CONTEST = "smoke-selection-contest";
const POOL = 120;
const WINNERS = 50;

const env = readFileSync(".env.local", "utf8");
const uri = /^MONGODB_URI=(.*)$/m.exec(env)[1].trim();
const dbn = (/^MONGODB_DB=(.*)$/m.exec(env) || [])[1]?.trim() || "sphereofkings";
const secret = (/^CRON_SECRET=(.*)$/m.exec(env) || [])[1]?.trim();

let failures = 0;
function check(label, pass, detail = "") {
  console.log(`${pass ? "  ok  " : "  FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
  if (!pass) failures += 1;
}

if (!secret) {
  console.log("\nCRON_SECRET is not set in .env.local.");
  console.log("Add one and re-run — the scheduler refuses every request without it:");
  console.log('  node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"\n');
  process.exit(1);
}

const client = new MongoClient(uri);
await client.connect();
const db = client.db(dbn);
const contests = db.collection("contests");
const entrants = db.collection("contestEntrants");
const draws = db.collection("contestDraws");
const audit = db.collection("auditEvents");

const cron = () =>
  fetch(`${BASE}/api/cron/contests`, { headers: { authorization: `Bearer ${secret}` } });

async function cleanup() {
  await entrants.deleteMany({ contestId: CONTEST });
  await draws.deleteMany({ contestId: CONTEST });
  await contests.deleteMany({ id: CONTEST });
  await audit.deleteMany({ "target.id": CONTEST });
}

try {
  await cleanup();

  console.log("\nthe scheduler's front door");
  check("an unauthenticated request is refused",
    (await fetch(`${BASE}/api/cron/contests`)).status === 401);
  check("a wrong secret is refused",
    (await fetch(`${BASE}/api/cron/contests`,
      { headers: { authorization: "Bearer not-the-secret" } })).status === 401);
  check("the right secret is accepted", (await cron()).status === 200);

  console.log("\na contest with a pool of " + POOL);
  const now = Date.now();
  const past = new Date(now - 86400_000).toISOString();          // closed yesterday
  const due = new Date(now - 3600_000).toISOString();            // selection due an hour ago
  await contests.insertOne({
    id: CONTEST, kind: "vote", title: "Smoke selection contest", status: "open",
    closesAt: past, selectionAt: due, winnerCount: WINNERS, rulesVersion: "smoke",
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  });
  await entrants.insertMany(Array.from({ length: POOL }, (_, i) => ({
    id: `smoke-e-${i}`, contestId: CONTEST, entrantKey: `smoke-${i}`,
    email: `smoke-${i}@resend.dev`, emailVerifiedAt: new Date().toISOString(),
    flagged: false, disqualified: false,
    // Entry order matters: a biased draw would favour the earliest.
    createdAt: new Date(now - (POOL - i) * 1000).toISOString(),
  })));
  // Two entrants who must never be drawn.
  await entrants.insertMany([
    { id: "smoke-x-unconfirmed", contestId: CONTEST, entrantKey: "smoke-x1",
      email: "x1@resend.dev", flagged: false, disqualified: false,
      createdAt: new Date().toISOString() },
    { id: "smoke-x-disqualified", contestId: CONTEST, entrantKey: "smoke-x2",
      email: "x2@resend.dev", emailVerifiedAt: new Date().toISOString(),
      flagged: false, disqualified: true, disqualifiedReason: "smoke test",
      createdAt: new Date().toISOString() },
  ]);

  console.log("\nthe draw");
  await cron();
  let row = await contests.findOne({ id: CONTEST });
  check("the cron closed entries whose date had passed", row.status !== "open", row.status);

  const draw = await draws.findOne({ contestId: CONTEST });
  check("a draw record was written", Boolean(draw));
  check(`exactly ${WINNERS} winners`, draw?.winnerEntrantIds.length === WINNERS,
    String(draw?.winnerEntrantIds.length));
  check("every winner is distinct",
    new Set(draw?.winnerEntrantIds ?? []).size === WINNERS);
  check("the pool was the whole eligible pool, not the whole collection",
    draw?.poolSize === POOL, `${draw?.poolSize} drawn from, ${POOL} eligible of ${POOL + 2} rows`);

  const ids = new Set(draw?.winnerEntrantIds ?? []);
  check("an unconfirmed entrant was not drawn", !ids.has("smoke-x-unconfirmed"));
  check("a disqualified entrant was not drawn", !ids.has("smoke-x-disqualified"));

  // The published fingerprint has to match the pool it claims.
  const pool = await entrants.find({
    contestId: CONTEST, emailVerifiedAt: { $type: "string" },
    flagged: false, disqualified: false,
  }).toArray();
  const expected = createHash("sha256")
    .update(pool.map((e) => e.entrantKey).sort().join("\n")).digest("hex");
  check("the pool fingerprint reproduces from the pool itself",
    draw?.poolHash === expected, draw?.poolHash?.slice(0, 16) + "…");
  check("the method is recorded for an auditor",
    typeof draw?.method === "string" && /rejection sampling/i.test(draw.method));
  check("the run is attributed", draw?.runBy === "cron", draw?.runBy);

  // Winners should not cluster at the start of the pool.
  const positions = [...ids].map((id) => Number(id.replace("smoke-e-", "")));
  const mean = positions.reduce((a, b) => a + b, 0) / positions.length;
  check("the winners are spread across the pool, not the earliest entries",
    Math.abs(mean - (POOL - 1) / 2) < POOL * 0.18, `mean position ${mean.toFixed(1)} of ${POOL - 1}`);

  console.log("\nidempotency");
  await cron();
  check("running the cron twice selects once",
    await draws.countDocuments({ contestId: CONTEST }) === 1);
  const after = await draws.findOne({ contestId: CONTEST });
  check("the second run did not change the winners",
    JSON.stringify(after.winnerEntrantIds) === JSON.stringify(draw.winnerEntrantIds));
  check("the notification is claimed exactly once, so nobody is emailed twice",
    Boolean(after.notifiedAt) && (after.notifiedCount ?? 0) <= WINNERS,
    `notifiedAt ${after.notifiedAt}, sent ${after.notifiedCount ?? 0}`);

  console.log("\nrefusals");
  await contests.updateOne({ id: CONTEST }, { $set: { status: "open" } });
  await draws.deleteMany({ contestId: CONTEST });
  // The draw engine is server-only, so the refusal is driven through
  // the cron route: an open contest must be closed before it is drawn.
  await contests.updateOne({ id: CONTEST },
    { $set: { closesAt: new Date(Date.now() + 86400_000).toISOString() } });
  await cron();
  check("a contest still taking entries is not drawn",
    await draws.countDocuments({ contestId: CONTEST }) === 0);
  check("and it was not closed early either",
    (await contests.findOne({ id: CONTEST })).status === "open");

  console.log("\nthe audit trail");
  const rows = await audit.find({ "target.id": CONTEST }).toArray();
  const actions = rows.map((r) => r.action);
  check("closing wrote an audit row", actions.includes("contest.status"));
  check("the selection wrote an audit row", actions.includes("contest.select"));
  check("every audit row names who did it",
    rows.every((r) => r.actor && (r.actor.id || r.actor.label || r.actor.kind)));
  const sel = rows.find((r) => r.action === "contest.select");
  check("the audit row carries the pool hash",
    typeof sel?.details?.poolHash === "string" && sel.details.poolHash.length === 64);
} catch (err) {
  // Without this the finally's process.exit would swallow the error and
  // report a pass. A crashed run is a failed run.
  failures += 1;
  console.log(`\n  FAIL  the suite threw: ${err instanceof Error ? err.message : err}`);
} finally {
  await cleanup();
  await client.close();
  console.log(`\n${failures === 0 ? "selection smoke: all checks passed" : `selection smoke: ${failures} FAILED`}`);
  process.exit(failures === 0 ? 0 : 1);
}
