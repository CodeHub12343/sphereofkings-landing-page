/**
 * The Licensing & Innovation Studio, against the real database — the
 * Phase 7 acceptance criteria that only a live database can settle.
 *
 *   npm run test:licensing              (dev server need not be running)
 *
 * The static rules — no third-party marks in public source, nothing
 * purchasable, the notice on every page — are in
 * lib/licensing/studio.test.mjs. This file drives the collection
 * module itself: that a brand is unreachable without its token, that a
 * licence cannot be claimed before it is signed, and that interest is
 * counted once.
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
const made = { brands: [], inquiries: [], interest: [] };

try {
  await client.connect();
  const db = client.db(dbn);
  const B = db.collection("licensingBrands");
  const I = db.collection("licensingInterest");
  const Q = db.collection("licensingInquiries");

  const before = {
    brands: await B.countDocuments(),
    interest: await I.countDocuments(),
    inquiries: await Q.countDocuments(),
  };

  const m = await import("../lib/db/collections/brand-licensing.ts");
  await m.ensureBrandLicensingIndexes();

  /* ------------------------ a brand is private ------------------- */
  console.log("\na brand is private until someone turns it on");

  const brand = await m.createBrand({
    name: "Smoke Test Rights Holder", categoryId: "sport",
    contactEmail: "smoke@example.invalid",
  });
  made.brands.push(brand.id);

  check("a new brand starts at the first stage", brand.stage === "identified", brand.stage);
  check("its showcase is off", brand.shareEnabled === false);
  check("its token is long and random", brand.shareToken.length >= 30);
  check("the token is not derived from the name",
        !brand.shareToken.toLowerCase().includes("smoke"));

  check("the token does not work while the share is off",
        (await m.getBrandByShareToken(brand.shareToken)) === null);
  check("a guessed token returns nothing",
        (await m.getBrandByShareToken("x".repeat(32))) === null);
  check("a short token is refused", (await m.getBrandByShareToken("abc")) === null);
  check("an empty token is refused", (await m.getBrandByShareToken("")) === null);

  await m.setShareEnabled(brand.id, true);
  const viaToken = await m.getBrandByShareToken(brand.shareToken);
  check("once on, the token reaches the brand", viaToken?.id === brand.id);
  check("a wrong token still reaches nothing",
        (await m.getBrandByShareToken("y".repeat(32))) === null);

  const oldToken = brand.shareToken;
  const newToken = await m.rotateShareToken(brand.id);
  check("reissuing kills the link already sent",
        (await m.getBrandByShareToken(oldToken)) === null);
  check("the new link works", (await m.getBrandByShareToken(newToken))?.id === brand.id);

  await m.setShareEnabled(brand.id, false);
  check("turning it off kills the new link too",
        (await m.getBrandByShareToken(newToken)) === null);
  check("the record itself survives being switched off",
        (await m.getBrand(brand.id))?.name === "Smoke Test Rights Holder");

  /* ------------------ a licence cannot be invented ---------------- */
  console.log("\na licence cannot be claimed before it is signed");

  let refused = false;
  try {
    await m.setConceptStatus(brand.id, "imperial-kings-edition", "officially-licensed");
  } catch (e) { refused = e instanceof m.LicensingError; }
  check("“officially licensed” is refused at stage 1", refused);

  const stillBare = await m.getBrand(brand.id);
  check("and nothing was written", stillBare.concepts.length === 0);

  await m.setConceptStatus(brand.id, "imperial-kings-edition", "concept-only");
  check("a concept-only study is allowed at stage 1",
        (await m.getBrand(brand.id)).concepts.length === 1);

  // Walk the pipeline to a signed agreement.
  const walk = ["concepts-created", "contacted", "meeting-scheduled",
                "negotiation", "agreement-signed"];
  let cur = "identified";
  for (const next of walk) { await m.setBrandStage(brand.id, cur, next, "smoke"); cur = next; }
  check("the brand walked to a signed agreement",
        (await m.getBrand(brand.id)).stage === "agreement-signed");

  await m.setConceptStatus(brand.id, "imperial-kings-edition", "officially-licensed");
  check("now the claim is allowed",
        (await m.getBrand(brand.id)).concepts[0].status === "officially-licensed");

  let prodRefused = false;
  try {
    await m.setConceptStatus(brand.id, "royal-checkers-edition", "production-approved");
  } catch (e) { prodRefused = e instanceof m.LicensingError; }
  check("“production approved” still needs the last stage", prodRefused);

  /* ------------- moving backwards withdraws the claim ------------- */
  console.log("\nmoving backwards withdraws the claim");

  await m.setBrandStage(brand.id, "agreement-signed", "negotiation", "smoke");
  const pulled = await m.getBrand(brand.id);
  check("the concept no longer says officially licensed",
        pulled.concepts[0].status === "concept-only", pulled.concepts[0].status);
  check("the brand sits at negotiation", pulled.stage === "negotiation");

  let staleRefused = false;
  try { await m.setBrandStage(brand.id, "identified", "contacted", "smoke"); }
  catch (e) { staleRefused = e instanceof m.LicensingError; }
  check("a move from the wrong expected stage is refused", staleRefused);

  const hist = (await m.getBrand(brand.id)).history;
  check("every move is in the history", hist.length === walk.length + 1, String(hist.length));
  check("each names who made it", hist.every((h) => h.by === "smoke"));

  /* ------------------------ interest counts ---------------------- */
  console.log("\ninterest is counted once");

  const hash = `smoke_${Date.now()}`;
  made.interest.push(hash);
  const first = await m.recordInterest({ kind: "format", id: "marble-maze" }, hash);
  const second = await m.recordInterest({ kind: "format", id: "marble-maze" }, hash);
  check("the first is counted", first === true);
  check("the second is not", second === false);
  check("the database holds exactly one",
        (await I.countDocuments({ visitorHash: hash, targetId: "marble-maze" })) === 1);

  const other = await m.recordInterest({ kind: "category", id: "sport" }, hash);
  check("a different target from the same visitor still counts", other === true);
  check("an invented target is refused",
        (await m.recordInterest({ kind: "format", id: "disney-edition" }, hash)) === false);
  check("and nothing was written for it",
        (await I.countDocuments({ targetId: "disney-edition" })) === 0);

  const tallies = await m.interestTallies();
  check("the tally matches a direct count",
        tallies["format:marble-maze"]
          === await I.countDocuments({ kind: "format", targetId: "marble-maze" }));
  check("hasRegisteredInterest agrees",
        (await m.hasRegisteredInterest({ kind: "format", id: "marble-maze" }, hash)) === true
        && (await m.hasRegisteredInterest({ kind: "format", id: "collector" }, hash)) === false);

  /* -------------------------- inquiries -------------------------- */
  console.log("\nan inquiry is stored privately");

  const q = await m.createInquiry({
    fullName: "Smoke Tester", brandName: "Smoke Brand",
    email: "Smoke@Example.Invalid", role: "Licensing manager",
    interest: "Licensing partnership",
    vision: "A smoke-test inquiry, created by the Phase 7 check and removed afterwards.",
  });
  made.inquiries.push(q.id);
  check("it is stored", (await Q.countDocuments({ id: q.id })) === 1);
  check("it starts as new", q.status === "new");
  check("the email is folded for lookup", q.emailLower === "smoke@example.invalid");

  await m.setInquiryStatus(q.id, "replied", "Answered in the smoke test.");
  const after = await Q.findOne({ id: q.id });
  check("the status can be moved on", after.status === "replied");
  check("notes are kept", after.adminNotes === "Answered in the smoke test.");

  /* ---------------- nothing leaks to the public side -------------- */
  console.log("\nnothing leaks to the public side");

  // There is no public listing: the only public lookup is by token,
  // and it is off.
  check("the brand cannot be reached by name through any token lookup",
        (await m.getBrandByShareToken(brand.name)) === null);
  check("listBrands is admin-only by construction (it takes no filter)",
        m.listBrands.length <= 1);

  /* ---------------------------- cleanup --------------------------- */
  console.log("\ncleanup");

  await B.deleteMany({ id: { $in: made.brands } });
  await Q.deleteMany({ id: { $in: made.inquiries } });
  await I.deleteMany({ visitorHash: { $in: made.interest } });

  const after2 = {
    brands: await B.countDocuments(),
    interest: await I.countDocuments(),
    inquiries: await Q.countDocuments(),
  };
  check("no brands left behind", after2.brands === before.brands);
  check("no interest rows left behind", after2.interest === before.interest);
  check("no inquiries left behind", after2.inquiries === before.inquiries);

} catch (e) {
  console.error("\nsmoke test threw:", e);
  failures += 1;
} finally {
  try {
    const db = client.db(dbn);
    await db.collection("licensingBrands").deleteMany({ id: { $in: made.brands } });
    await db.collection("licensingInquiries").deleteMany({ id: { $in: made.inquiries } });
    await db.collection("licensingInterest").deleteMany({ visitorHash: { $in: made.interest } });
  } catch {}
  await client.close();
}

console.log(`\nlicensing: ${failures ? `${failures} FAILED` : "all checks passed"}`);
// process.exitCode alone is not enough: the Mongo driver keeps a handle
// open after close(), so the process lingers and a CI run would hang on
// a suite that has already passed. Exit explicitly.
process.exit(failures ? 1 : 0);
