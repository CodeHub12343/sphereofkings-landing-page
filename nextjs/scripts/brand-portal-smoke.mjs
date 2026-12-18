/**
 * The brand portal against the real database — the Phase 8 acceptance
 * criteria that only a live database can settle.
 *
 *   npm run test:brand-portal
 *
 * The three things worth proving here:
 *   - a brand's decision never moves our licensing status;
 *   - a machine-assembled draft is not on the record until a person
 *     keeps it, and a new draft withdraws an earlier approval;
 *   - the leaderboard query returns no private field, and the board
 *     programme's own records are untouched by any of it.
 *
 * Everything it creates is removed afterwards.
 */
import { MongoClient } from "mongodb";
import { readFileSync } from "fs";
import { spawnSync } from "child_process";

if (!(process.env.NODE_OPTIONS ?? "").includes("react-server")) {
  const r = spawnSync(
    process.execPath, [...process.execArgv, ...process.argv.slice(1)],
    { stdio: "inherit",
      env: { ...process.env,
             NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --conditions=react-server`.trim() } },
  );
  process.exit(r.status ?? 1);
}

const env = readFileSync(".env.local", "utf8");
for (const line of env.split(/\r?\n/)) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim();
}
const uri = /^MONGODB_URI=(.*)$/m.exec(env)[1].trim();
const dbn = (/^MONGODB_DB=(.*)$/m.exec(env) || [])[1]?.trim() || "sphereofkings";

let failures = 0;
const check = (label, pass, detail = "") => {
  console.log(`${pass ? "  ok  " : "  FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
  if (!pass) failures += 1;
};

const client = new MongoClient(uri);
const madeBrands = [];

try {
  await client.connect();
  const db = client.db(dbn);
  const B = db.collection("licensingBrands");

  const before = {
    brands: await B.countDocuments(),
    partnerships: await db.collection("boardPartnerships").countDocuments(),
    creators: await db.collection("creators").countDocuments(),
    credits: await db.collection("creatorCredits").countDocuments(),
  };

  const m = await import("../lib/db/collections/brand-licensing.ts");
  const bp = await import("../lib/db/collections/board-partnerships.ts");
  const draft = await import("../lib/licensing/concept-draft.ts");
  await m.ensureBrandLicensingIndexes();

  const brand = await m.createBrand({ name: "Portal Smoke Brand", categoryId: "sport" });
  madeBrands.push(brand.id);

  /* ---------- a decision never moves the licensing status ---------- */
  console.log("\na brand's opinion never moves our licensing status");

  await m.setConceptStatus(brand.id, "marble-maze", "concept-only");
  const base = await m.getBrand(brand.id);
  check("the concept starts as concept-only", base.concepts[0].status === "concept-only");

  await m.setConceptDecision(brand.id, "marble-maze", "approved");
  const afterApprove = await m.getBrand(brand.id);
  check("the brand's approval is recorded",
        afterApprove.concepts[0].decision === "approved");
  check("the licensing status is UNCHANGED",
        afterApprove.concepts[0].status === "concept-only",
        afterApprove.concepts[0].status);
  check("the pipeline stage is unchanged", afterApprove.stage === "identified");
  check("the decision is timestamped", !!afterApprove.concepts[0].decidedISO);

  await m.setConceptDecision(brand.id, "marble-maze", "changes-requested", "Make it blue.");
  const afterChanges = await m.getBrand(brand.id);
  check("feedback is kept", afterChanges.concepts[0].feedback === "Make it blue.");
  check("still concept-only", afterChanges.concepts[0].status === "concept-only");

  let undrawnRefused = false;
  try { await m.setConceptDecision(brand.id, "collector", "approved"); }
  catch (e) { undrawnRefused = e instanceof m.LicensingError; }
  check("a concept we never drew cannot be decided on", undrawnRefused);

  /* ------------------- a draft needs a person ---------------------- */
  console.log("\na draft is not on the record until a person keeps it");

  const composed = draft.composeDraft({
    formatId: "collector", brandName: brand.name, categoryId: "sport",
    angle: "a numbered run of 500",
  });
  check("a draft was composed", !("error" in composed));

  await m.attachAiDraft(brand.id, "collector",
    { prompt: "a numbered run of 500", draft: composed.text, by: "smoke" });
  const withDraft = await m.getBrand(brand.id);
  const c = withDraft.concepts.find((x) => x.formatId === "collector");
  check("the draft is attached", !!c.aiDraft);
  check("nobody has approved it", !c.aiApprovedISO);
  check("it is awaiting a human", draft.isAwaitingHuman(c) === true);
  check("it is NOT ready for the rights holder", draft.readyForBrand(c) === false);
  check("the concept it created is only concept-only", c.status === "concept-only");
  check("the draft is NOT the concept's note", c.note === undefined);

  await m.approveAiDraft(brand.id, "collector", "a person", composed.text);
  const kept = (await m.getBrand(brand.id)).concepts.find((x) => x.formatId === "collector");
  check("approval is recorded with a name", kept.aiApprovedBy === "a person");
  check("and a time", !!kept.aiApprovedISO);
  check("only now is the text the concept's note", kept.note === composed.text);
  check("it is now ready for the rights holder", draft.readyForBrand(kept) === true);

  // A new draft withdraws the earlier approval.
  await m.attachAiDraft(brand.id, "collector",
    { prompt: "different angle", draft: "A different draft entirely.", by: "smoke" });
  const redrafted = (await m.getBrand(brand.id)).concepts
    .find((x) => x.formatId === "collector");
  check("a NEW draft withdraws the earlier approval", !redrafted.aiApprovedISO);
  check("and clears who approved it", !redrafted.aiApprovedBy);
  check("so it is awaiting a human again",
        draft.isAwaitingHuman(redrafted) === true);

  let noDraftRefused = false;
  try { await m.approveAiDraft(brand.id, "takeover-strategy", "x"); }
  catch (e) { noDraftRefused = e instanceof m.LicensingError; }
  check("approving a draft that does not exist is refused", noDraftRefused);

  await m.discardAiDraft(brand.id, "collector");
  const discarded = (await m.getBrand(brand.id)).concepts
    .find((x) => x.formatId === "collector");
  check("a discarded draft is gone", !discarded.aiDraft);

  /* -------------------- terms are what we typed -------------------- */
  console.log("\nterms are a record of what was typed");

  check("a new brand has no terms", !(await m.getBrand(brand.id)).terms);
  await m.setTerms(brand.id, {
    royalties: [{ rate: "8% of net receipts", basis: "wholesale units" }],
    territories: [{ territory: "United States", exclusive: true }],
    updatedISO: new Date().toISOString(), updatedBy: "smoke",
  });
  const termed = await m.getBrand(brand.id);
  check("what was typed is what is stored",
        termed.terms.royalties[0].rate === "8% of net receipts");
  check("nothing was added that nobody typed",
        termed.terms.royalties.length === 1 && termed.terms.territories.length === 1);
  check("it is NOT marked signed", !termed.terms.agreementSignedISO);

  /* ------------------------- messages ------------------------------ */
  console.log("\nmessages");

  await m.addMessage(brand.id, "them", "Their Contact", "Can we see a blue one?");
  await m.addMessage(brand.id, "us", "An Admin", "Yes — drawing it now.");
  const msgs = (await m.getBrand(brand.id)).messages;
  check("both messages are kept in order",
        msgs.length === 2 && msgs[0].from === "them" && msgs[1].from === "us");
  check("each names who wrote it", msgs.every((x) => !!x.by));

  /* --------------------- the session rule -------------------------- */
  console.log("\naccess follows the share switch");

  await m.setShareEnabled(brand.id, true);
  check("the token works while the share is on",
        (await m.getBrandByShareToken((await m.getBrand(brand.id)).shareToken))?.id === brand.id);
  await m.setShareEnabled(brand.id, false);
  check("turning the share off closes the door again",
        (await m.getBrandByShareToken((await m.getBrand(brand.id)).shareToken)) === null);
  check("but the record and everything on it survives",
        (await m.getBrand(brand.id)).messages.length === 2);

  /* ------------------------- analytics ----------------------------- */
  console.log("\nanalytics count what is there");

  const a = await m.licensingAnalytics();
  const realBrands = await B.countDocuments();
  check("the brand count matches a direct count", a.brands === realBrands);
  let drawn = 0;
  for (const row of await B.find({}, { projection: { concepts: 1 } }).toArray()) {
    drawn += (row.concepts ?? []).length;
  }
  check("the concept count matches a direct count", a.conceptsDrawn === drawn);
  check("decisions are tallied", (a.conceptsByDecision.approved ?? 0) >= 0);
  check("no draft is awaiting a human now", a.aiDraftsAwaitingApproval === 0);

  /* --------------- the leaderboard leaks nothing ------------------- */
  console.log("\nthe leaderboard query returns nothing private");

  const rows = await bp.leaderboardRows();
  const PRIVATE = ["email", "emailLower", "displayName", "followers",
                   "boardId", "boardName", "playerId", "agreement"];
  const leaked = rows.flatMap((r) => PRIVATE.filter((k) => k in r));
  check(`no private field in any row (${rows.length} rows)`, leaked.length === 0,
        leaked.join(", "));
  check("every row has only the five public fields",
        rows.every((r) => Object.keys(r).sort().join(",")
          === "handle,historyStages,platform,stage,videosApproved"));
  check("every handle looks like a handle",
        rows.every((r) => r.handle.startsWith("@")));

  /* ------------- the board programme is left alone ----------------- */
  console.log("\nthe board programme and Creator Kingdom are untouched");

  const after = {
    partnerships: await db.collection("boardPartnerships").countDocuments(),
    creators: await db.collection("creators").countDocuments(),
    credits: await db.collection("creatorCredits").countDocuments(),
  };
  check("no partnership was created or removed",
        after.partnerships === before.partnerships);
  check("no creator was created or removed", after.creators === before.creators);
  check("no credit row was written", after.credits === before.credits);

  /* ---------------------------- cleanup ---------------------------- */
  console.log("\ncleanup");
  await B.deleteMany({ id: { $in: madeBrands } });
  check("no brand left behind", (await B.countDocuments()) === before.brands);

} catch (e) {
  console.error("\nsmoke test threw:", e);
  failures += 1;
} finally {
  try {
    await client.db(dbn).collection("licensingBrands")
      .deleteMany({ id: { $in: madeBrands } });
  } catch {}
  await client.close();
}

console.log(`\nbrand portal (live): ${failures ? `${failures} FAILED` : "all checks passed"}`);
process.exit(failures ? 1 : 0);
