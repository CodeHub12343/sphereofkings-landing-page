/**
 * Public brand showcase + per-brand concept voting, as code.
 *
 * Run the dev server first, then:  node scripts/brand-public-smoke.mjs
 *
 * What it tries to break:
 *   - that an unpublished brand is invisible AND unvotable;
 *   - that voting cannot be used to discover an unpublished brand;
 *   - that a rights holder's contact details never reach a public page;
 *   - that one visitor cannot vote twice for the same concept;
 *   - that a bulk import publishes nothing;
 *   - that paging does not drop or duplicate a brand.
 *
 * Everything it creates is removed.
 */
import { MongoClient } from "mongodb";
import { readFileSync } from "fs";
import { randomBytes } from "crypto";

const BASE = process.env.SMOKE_BASE_URL || "http://localhost:3000";
const MARK = "ZZSmokeBrand";          // every row this test makes carries it

const env = readFileSync(".env.local", "utf8");
const uri = /^MONGODB_URI=(.*)$/m.exec(env)[1].trim();
const dbn = (/^MONGODB_DB=(.*)$/m.exec(env) || [])[1]?.trim() || "sphereofkings";

/*
 * Next loads .env.local by itself; a bare script does not. The
 * collection module reads process.env.MONGODB_URI, so put it there.
 */
process.env.MONGODB_URI ??= uri;
process.env.MONGODB_DB ??= dbn;

let failures = 0;
function check(label, pass, detail = "") {
  console.log(`${pass ? "  ok  " : "  FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
  if (!pass) failures += 1;
}
/*
 * One browser, with its cookies.
 *
 * "One per visitor" is keyed on the visitor cookie the first request
 * issues. A bare fetch() drops it, so every call would look like a new
 * visitor and the duplicate check would appear to pass while proving
 * nothing. This keeps the jar, which is what a real browser does.
 */
let jar = "";
function remember(res) {
  const set = typeof res.headers.getSetCookie === "function"
    ? res.headers.getSetCookie()
    : [];
  for (const c of set) {
    const pair = c.split(";")[0];
    if (pair) jar = jar ? `${jar}; ${pair}` : pair;
  }
}
const post = (p, body) =>
  fetch(BASE + p, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(jar ? { cookie: jar } : {}),
    },
    body: JSON.stringify(body),
  }).then(async (r) => { remember(r); return [r.status, await r.json().catch(() => ({}))]; });

/** Visible text: React splits text nodes with HTML comments. */
function visibleText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ");
}
const get = (p) =>
  fetch(BASE + p, { headers: jar ? { cookie: jar } : {} })
    .then(async (r) => { remember(r); return [r.status, await r.text()]; });

const client = new MongoClient(uri);
await client.connect();
const db = client.db(dbn);
const brands = db.collection("licensingBrands");
const interest = db.collection("licensingInterest");

const BRAND_ID = `lb_${randomBytes(8).toString("hex")}`;
const SLUG = `zz-smoke-brand-${randomBytes(3).toString("hex")}`;
const SECRET_EMAIL = "secret.contact@zzsmoke.invalid";

async function cleanup() {
  const ids = (await brands.find({ name: { $regex: MARK } },
    { projection: { id: 1 } }).toArray()).map((b) => b.id);
  for (const id of [...ids, BRAND_ID]) {
    await interest.deleteMany({ targetId: { $regex: `^${id}:` } });
  }
  await brands.deleteMany({ name: { $regex: MARK } });
  await brands.deleteMany({ id: BRAND_ID });
}

try {
  await cleanup();
  await fetch(`${BASE}/licensing`);          // builds the indexes

  /* ------------------------------------------------------------- *
   * A brand starts private.
   * ------------------------------------------------------------- */
  console.log("\nA brand is private until published");

  const now = new Date().toISOString();
  await brands.insertOne({
    id: BRAND_ID,
    name: `${MARK} Rovers`,
    categoryId: "sport",
    stage: "identified",
    concepts: [
      { formatId: "imperial-kings-edition", status: "concept-only", updatedAt: now,
        note: "INTERNAL NOTE must never be public" },
      { formatId: "marble-maze", status: "concept-only", updatedAt: now },
    ],
    shareToken: randomBytes(24).toString("base64url"),
    shareEnabled: false,
    contactEmail: SECRET_EMAIL,
    contactName: "Private Contact Person",
    notes: "Internal: they asked for 8% royalty",
    history: [], createdAt: now, updatedAt: now,
  });

  let [, dir] = await get("/licensing/brands");
  check("an unpublished brand is absent from the public directory",
        !visibleText(dir).includes(`${MARK} Rovers`));

  const [slugStatus] = await get(`/licensing/brands/${SLUG}`);
  check("its public address 404s before publishing", slugStatus === 404,
        `status ${slugStatus}`);

  // Voting for it must be refused, with the SAME answer an unknown
  // format gets, so the endpoint cannot be used to discover it.
  const [unpubStatus, unpubBody] = await post("/api/licensing/interest", {
    kind: "brand-concept", id: `${BRAND_ID}:imperial-kings-edition`,
  });
  const [bogusStatus, bogusBody] = await post("/api/licensing/interest", {
    kind: "brand-concept", id: `lb_doesnotexist:imperial-kings-edition`,
  });
  check("voting for an unpublished brand is refused", unpubStatus === 404,
        `status ${unpubStatus}`);
  check("it is refused identically to a brand that does not exist",
        unpubStatus === bogusStatus && unpubBody.error === bogusBody.error,
        `${unpubStatus}/${bogusStatus}`);

  const noVotes = await interest.countDocuments({ targetId: `${BRAND_ID}:imperial-kings-edition` });
  check("no vote row was written", noVotes === 0, `${noVotes} rows`);

  /* ------------------------------------------------------------- *
   * Publish it, the way the admin action does.
   * ------------------------------------------------------------- */
  console.log("\nOnce published, only cleared fields are public");

  await brands.updateOne({ id: BRAND_ID }, {
    $set: {
      publicEnabled: true, publicSlug: SLUG,
      publicBlurb: "A cleared public description written by an administrator.",
      publishedAt: new Date().toISOString(), publishedBy: "smoke",
    },
  });

  let [showStatus, show] = await get(`/licensing/brands/${SLUG}`);
  check("the showcase now resolves", showStatus === 200, `status ${showStatus}`);
  const vis = visibleText(show);
  check("the brand is named on its page", vis.includes(`${MARK} Rovers`));
  check("the cleared description is shown", vis.includes("A cleared public description"));

  // The privacy claim, tested rather than asserted.
  check("the contact email is NOT on the page", !show.includes(SECRET_EMAIL));
  check("the contact name is NOT on the page", !show.includes("Private Contact Person"));
  check("the internal notes are NOT on the page", !show.includes("8% royalty"));
  check("the per-concept internal note is NOT on the page",
        !show.includes("INTERNAL NOTE"));
  check("the private share token is NOT on the page",
        !(await brands.findOne({ id: BRAND_ID }, { projection: { shareToken: 1 } })
            .then((b) => show.includes(b.shareToken))));

  // Status must be stated, and nothing purchasable.
  check("each concept states its licensing status", vis.includes("Concept only"));
  check("nothing on the page is for sale",
        !/add to cart|buy now|add to basket|checkout/i.test(vis));

  [, dir] = await get("/licensing/brands");
  check("it now appears in the public directory",
        visibleText(dir).includes(`${MARK} Rovers`));

  /* ------------------------------------------------------------- *
   * One vote per visitor per concept.
   * ------------------------------------------------------------- */
  console.log("\nPer-brand concept voting");

  const [v1s, v1] = await post("/api/licensing/interest", {
    kind: "brand-concept", id: `${BRAND_ID}:imperial-kings-edition`,
  });
  check("a vote for a published concept is accepted", v1s === 200 && v1.ok === true,
        JSON.stringify(v1).slice(0, 80));

  const [, v2] = await post("/api/licensing/interest", {
    kind: "brand-concept", id: `${BRAND_ID}:imperial-kings-edition`,
  });
  check("a second vote from the same visitor does not count",
        v2.ok === true && v2.counted === false, JSON.stringify(v2).slice(0, 80));

  const rows = await interest.countDocuments({ targetId: `${BRAND_ID}:imperial-kings-edition` });
  check("exactly one vote row exists", rows === 1, `${rows} rows`);

  // A format the brand does not have must be refused.
  const [absentStatus] = await post("/api/licensing/interest", {
    kind: "brand-concept", id: `${BRAND_ID}:collector`,
  });
  check("voting for a concept this brand has not been drawn is refused",
        absentStatus === 404, `status ${absentStatus}`);

  // A malformed target must not be accepted.
  const [badStatus] = await post("/api/licensing/interest", {
    kind: "brand-concept", id: BRAND_ID,
  });
  check("a target with no format is refused", badStatus === 404, `status ${badStatus}`);

  [, show] = await get(`/licensing/brands/${SLUG}`);
  check("the vote is shown on the page", /\b1 vote\b/.test(visibleText(show)));

  /* ------------------------------------------------------------- *
   * Taking it down keeps the votes.
   * ------------------------------------------------------------- */
  console.log("\nUnpublishing hides the brand but keeps its votes");
  await brands.updateOne({ id: BRAND_ID }, { $set: { publicEnabled: false } });
  const [downStatus] = await get(`/licensing/brands/${SLUG}`);
  check("the showcase 404s again", downStatus === 404, `status ${downStatus}`);
  const kept = await interest.countDocuments({ targetId: `${BRAND_ID}:imperial-kings-edition` });
  check("its votes are kept on record", kept === 1, `${kept} rows`);

  /* ------------------------------------------------------------- *
   * Bulk import, and paging.
   * ------------------------------------------------------------- */
  console.log("\nBulk import arrives private, and paging is sound");

  // studio.ts is not server-only, so the pure intake helpers import
  // directly. The collection module is; it loads because this script
  // runs under --conditions=react-server, which is the condition
  // `server-only` is written to allow (see package.json test script).
  const { parseBrandList, CATEGORIES } = await import("../lib/licensing/studio.ts");
  const dbmod = await import("../lib/db/collections/brand-licensing.ts");
  const { createBrandsBulk, listPublicBrands, listBrandsPaged } = dbmod.default ?? dbmod;
  const valid = (id) => CATEGORIES.some((c) => c.id === id);

  const list = [
    ...Array.from({ length: 60 }, (_, i) => `${MARK} Club ${i + 1}, sport`),
    `${MARK} Club 1, sport`,                 // repeated
    "No category here",                      // missing category
    `${MARK} Bad, not-a-category`,           // unknown category
    "# a comment",
    "",
  ].join("\n");

  const parsed = parseBrandList(list, valid);
  check("the parser accepts the good rows", parsed.rows.length === 60,
        `${parsed.rows.length} rows`);
  check("it reports each bad line with a reason", parsed.errors.length === 3,
        parsed.errors.map((e) => `${e.line}:${e.why}`).join(", "));

  const imported = await createBrandsBulk(parsed.rows, "smoke");
  check("every row was created", imported.created === 60, `${imported.created}`);

  // The point of the whole design: importing publishes nothing.
  const leaked = await brands.countDocuments({
    name: { $regex: MARK }, publicEnabled: true,
  });
  check("NOT ONE imported brand is public", leaked === 0, `${leaked} public`);

  const pub = await listPublicBrands({ limit: 100 });
  check("the public directory still shows none of them",
        !pub.brands.some((b) => b.name.includes(MARK)));

  // Importing the same list again must not duplicate.
  const again = await createBrandsBulk(parsed.rows, "smoke");
  check("re-importing creates nothing and says why",
        again.created === 0 && again.skipped.length === 60,
        `created ${again.created}, skipped ${again.skipped.length}`);

  // Paging must not drop or duplicate.
  const p1 = await listBrandsPaged({ q: MARK, skip: 0, limit: 25 });
  const p2 = await listBrandsPaged({ q: MARK, skip: 25, limit: 25 });
  const p3 = await listBrandsPaged({ q: MARK, skip: 50, limit: 25 });
  const seen = new Set([...p1.brands, ...p2.brands, ...p3.brands].map((b) => b.id));
  check("the search total counts every imported brand", p1.total === 61,
        `${p1.total} (60 clubs + the Rovers)`);
  check("three pages return every one, with no duplicate", seen.size === 61,
        `${seen.size} distinct of ${p1.total}`);
  check("a page is capped at its limit", p1.brands.length === 25,
        `${p1.brands.length}`);

  // A regex in the search box must be treated as text.
  const evil = await listBrandsPaged({ q: ".*" });
  check("a regex typed into search matches nothing by itself",
        evil.total === 0, `${evil.total} matched`);

} finally {
  await cleanup();
  const left = await brands.countDocuments({ name: { $regex: MARK } });
  check("the test cleaned up after itself", left === 0, `${left} rows left`);
  await client.close();
}

console.log(failures
  ? `\nbrand showcase: ${failures} FAILED`
  : "\nbrand showcase: all checks passed");
process.exit(failures ? 1 : 0);
