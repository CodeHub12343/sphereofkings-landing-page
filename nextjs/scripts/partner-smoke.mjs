/**
 * The two-video board programme, against the real database — the
 * Phase 5 acceptance criteria.
 *
 *   npm run test:partners               (dev server need not be running)
 *
 * It runs under --conditions=react-server so the `server-only` guard
 * resolves to its empty module and the real collection code can be
 * driven directly, rather than re-implemented here.
 *
 * It creates throwaway partnerships, drives them through the real
 * collection module, and removes everything afterwards. It never reads
 * or writes `creators`, `creatorCredits`, `creatorAssignments` or
 * `referralEvents` — except to prove it has not changed them.
 */
import { MongoClient } from "mongodb";
import { readFileSync } from "fs";
import { spawnSync } from "child_process";

// The collection module starts with `import "server-only"`, which
// throws outside a server context. Node resolves that package to an
// empty module under the react-server condition, so re-exec once with
// it set rather than re-implementing the collection here.
if (!(process.env.NODE_OPTIONS ?? "").includes("react-server")) {
  const r = spawnSync(
    process.execPath,
    [...process.execArgv, ...process.argv.slice(1)],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --conditions=react-server`.trim(),
      },
    },
  );
  process.exit(r.status ?? 1);
}

const env = readFileSync(".env.local", "utf8");
// The collection module reads process.env itself, the way it does in
// the app. Load .env.local in rather than teaching it a second path.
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

const TAG = `smoke_${Date.now()}`;
const client = new MongoClient(uri);

try {
  await client.connect();
  const db = client.db(dbn);
  const C = db.collection("boardPartnerships");
  const R = db.collection("boardPartnerReferrals");

  const {
    ensureBoardPartnershipIndexes, createPartnership, advance, attachVideo,
    getPartnership, getPartnershipByPlayer, reviewVideo, videoAlreadyClaimed,
    recordReferralClick, countByStage, StageError,
  } = await import("../lib/db/collections/board-partnerships.ts");
  const {
    canTransition, submittableVideo, PARTNER_AGREEMENT_VERSION,
  } = await import("../lib/creator-kingdom/board-programme.ts");

  console.log("\nIndexes and the one-per-person rule");
  await ensureBoardPartnershipIndexes();
  const idx = (await C.indexes()).map((i) => i.name);
  check("playerId is unique at the database level",
        (await C.indexes()).some((i) => i.key?.playerId === 1 && i.unique));
  check("email is unique at the database level",
        (await C.indexes()).some((i) => i.key?.emailLower === 1 && i.unique));
  check("a visitor can be counted once per code",
        (await R.indexes()).some((i) => i.unique && i.key?.code === 1 && i.key?.visitorHash === 1),
        idx.join(","));

  const mk = (n) => ({
    playerId: `${TAG}_p${n}`,
    email: `${TAG}_p${n}@example.invalid`,
    displayName: `Smoke Partner ${n}`,
    platform: "tiktok",
    profileUrl: `https://www.tiktok.com/@${TAG}${n}`,
    followers: n === 2 ? null : 1200,
    boardId: "royal-checkers",
    boardName: "Royal Checkers",
  });

  const a = await createPartnership(mk(1));
  check("an application is created at stage 'applied'", a.stage === "applied", a.stage);
  check("the agreement is recorded with a version and a date",
        a.agreement.version === PARTNER_AGREEMENT_VERSION && !!a.agreement.acceptedAt,
        JSON.stringify(a.agreement));
  check("a referral code is issued", /^[A-Z0-9]{7}$/.test(a.referralCode), a.referralCode);

  let dupRefused = false;
  try { await createPartnership(mk(1)); }
  catch (e) { dupRefused = String(e.message).includes("E11000"); }
  check("a second application from the same person is refused by MongoDB", dupRefused);

  const b = await createPartnership(mk(2));
  check("followers may be left unanswered", b.followers === null);

  /* ---------------- the gate: video 2 before fulfilment ---------------- */
  console.log("\nThe gate: no second video before the board is sent");

  const vid = (n, id) => ({
    n, url: `https://www.youtube.com/watch?v=${id}`,
    normalizedUrl: `https://www.youtube.com/watch?v=${id}`,
    platform: "youtube", canonicalId: id, submittedAt: new Date().toISOString(),
  });

  // Walk partner A up to just before fulfilment, trying video 2 at
  // every single step along the way.
  const path = [
    ["applied", "approved"],
    ["approved", "video1_submitted"],
    ["video1_submitted", "video1_approved"],
    ["video1_approved", "video1_boosting"],
    ["video1_boosting", "awaiting_fulfilment"],
  ];

  let blockedEverywhere = true;
  let blockedCount = 0;
  for (const [from, to] of path) {
    const cur = (await getPartnership(a.id)).stage;
    // Try to force video 2 in from wherever we are.
    try {
      await attachVideo(a.id, cur, "video2_submitted", vid(2, `forced${blockedCount}`), "smoke");
      blockedEverywhere = false;
    } catch (e) {
      if (e instanceof StageError) blockedCount += 1;
      else throw e;
    }
    check(`video 2 refused at '${cur}'`, submittableVideo(cur) !== 2);

    if (from === "approved") {
      await attachVideo(a.id, "approved", "video1_submitted", vid(1, "firstvideo1"), "smoke");
      await reviewVideo(a.id, 1, true, "smoke");
    } else {
      await advance(a.id, from, to, "smoke");
    }
  }
  check("video 2 was refused at every stage before fulfilment", blockedEverywhere);
  check("each refusal was a StageError, not a silent write", blockedCount === path.length,
        `${blockedCount} of ${path.length}`);

  const beforeFulfil = await getPartnership(a.id);
  check("no video 2 was written while refused",
        beforeFulfil.videos.filter((v) => v.n === 2).length === 0,
        JSON.stringify(beforeFulfil.videos.map((v) => v.n)));
  check("the partnership is awaiting fulfilment",
        beforeFulfil.stage === "awaiting_fulfilment", beforeFulfil.stage);

  // Record fulfilment, exactly as the admin action does.
  await advance(a.id, "awaiting_fulfilment", "fulfilled", "smoke-admin", {
    patch: { fulfilment: {
      recordedAt: new Date().toISOString(), recordedBy: "smoke-admin", carrier: "Test",
    } },
  });
  const fulfilled = await getPartnership(a.id);
  check("fulfilment is recorded with who recorded it",
        fulfilled.fulfilment?.recordedBy === "smoke-admin");
  check("only now may video 2 be submitted", submittableVideo(fulfilled.stage) === 2);

  await attachVideo(a.id, "fulfilled", "video2_submitted", vid(2, "secondvideo"), "smoke");
  const withV2 = await getPartnership(a.id);
  check("video 2 is accepted after fulfilment",
        withV2.videos.some((v) => v.n === 2) && withV2.stage === "video2_submitted");

  /* ------------------------ duplicate videos ------------------------- */
  console.log("\nA video may be claimed once");
  check("the same post is seen as already claimed",
        await videoAlreadyClaimed("youtube", "secondvideo"));
  check("a post nobody submitted is not claimed",
        !(await videoAlreadyClaimed("youtube", "nobody-submitted-this")));

  /* --------------------------- stage races --------------------------- */
  console.log("\nTwo reviewers cannot both apply the same move");
  await reviewVideo(a.id, 2, true, "smoke");
  await advance(a.id, "video2_submitted", "video2_approved", "reviewer-one");
  let raceRefused = false;
  try { await advance(a.id, "video2_submitted", "video2_approved", "reviewer-two"); }
  catch (e) { raceRefused = e instanceof StageError; }
  check("the second reviewer's move is refused", raceRefused);

  let illegalRefused = false;
  try { await advance(a.id, "video2_approved", "applied", "smoke"); }
  catch (e) { illegalRefused = e instanceof StageError; }
  check("an illegal move never reaches the database", illegalRefused);
  check("the transition table agrees", !canTransition("video2_approved", "applied"));

  await advance(a.id, "video2_approved", "complete", "smoke");
  const done = await getPartnership(a.id);
  check("a completed partnership has both videos",
        done.videos.length === 2 && done.stage === "complete");
  check("every move was written to its history",
        done.history.length >= 8 && done.history.every((h) => !!h.by && !!h.at),
        `${done.history.length} entries`);

  /* --------------------------- referrals ----------------------------- */
  console.log("\nReferral counting, and where it does NOT go");
  const refBefore = await db.collection("referralEvents").countDocuments().catch(() => 0);
  check("a click is counted", await recordReferralClick(a.referralCode, `${TAG}_v1`));
  check("the same visitor is not counted twice",
        !(await recordReferralClick(a.referralCode, `${TAG}_v1`)));
  check("a different visitor is counted", await recordReferralClick(a.referralCode, `${TAG}_v2`));
  check("an unknown code is ignored", !(await recordReferralClick("ZZZZZZZ", `${TAG}_v3`)));
  const counted = await getPartnership(a.id);
  check("the partnership's own total matches", counted.referralClicks === 2,
        String(counted.referralClicks));
  const refAfter = await db.collection("referralEvents").countDocuments().catch(() => 0);
  check("the live giveaway's referralEvents table was NOT written to",
        refAfter === refBefore, `${refBefore} → ${refAfter}`);

  /* --------------- Creator Kingdom is left alone --------------------- */
  console.log("\nCreator Kingdom is untouched");
  const creatorsBefore = await db.collection("creators").find({}, {
    projection: { _id: 0, id: 1, creditsBalance: 1, tier: 1, lifetimePostsApproved: 1 },
  }).toArray().catch(() => []);
  const creditsCount = await db.collection("creatorCredits").countDocuments().catch(() => 0);
  const assignCount = await db.collection("creatorAssignments").countDocuments().catch(() => 0);

  // Drive the second partnership through its whole life, then compare.
  await advance(b.id, "applied", "approved", "smoke");
  await attachVideo(b.id, "approved", "video1_submitted", vid(1, "bvideo1"), "smoke");
  await advance(b.id, "video1_submitted", "video1_approved", "smoke");
  await advance(b.id, "video1_approved", "awaiting_fulfilment", "smoke");

  const creatorsAfter = await db.collection("creators").find({}, {
    projection: { _id: 0, id: 1, creditsBalance: 1, tier: 1, lifetimePostsApproved: 1 },
  }).toArray().catch(() => []);
  check("no creator's balance or tier moved",
        JSON.stringify(creatorsBefore) === JSON.stringify(creatorsAfter),
        `${creatorsBefore.length} creators`);
  check("no credit ledger row was written",
        (await db.collection("creatorCredits").countDocuments().catch(() => 0)) === creditsCount);
  check("no assignment was created",
        (await db.collection("creatorAssignments").countDocuments().catch(() => 0)) === assignCount);

  check("boosting may be skipped without skipping fulfilment",
        (await getPartnership(b.id)).stage === "awaiting_fulfilment");
  check("by-player lookup finds the partnership",
        (await getPartnershipByPlayer(`${TAG}_p2`))?.id === b.id);

  const counts = await countByStage();
  check("the admin summary counts what is there",
        (counts.complete ?? 0) >= 1 && (counts.awaiting_fulfilment ?? 0) >= 1,
        JSON.stringify(counts));

  /* ---------------------------- no dates ------------------------------ */
  console.log("\nNo page promises a delivery date");
  const files = [
    "app/influencers/boards/page.tsx",
    "app/influencers/boards/dashboard/PartnerDashboard.tsx",
    "app/influencers/boards/apply/PartnerApplyForm.tsx",
  ];
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    const promise = /(deliver|ship|arrive|receive)[^.]{0,80}\b(27 February|February 27|20\d\d)\b/i.test(src);
    check(`${f} promises no date`, !promise);
  }
  const landing = readFileSync("app/influencers/boards/page.tsx", "utf8");
  check("the landing page states fulfilment is conditional",
        /after a successful campaign/i.test(landing));
  check("the landing page says what happens if it does not fund",
        /does not fund/i.test(landing));
  check("the disclosure requirement is on the landing page",
        /disclose/i.test(landing) && /gift/i.test(landing));

} catch (e) {
  console.error("\nSMOKE ABORTED:", e);
  failures += 1;
} finally {
  try {
    const db = client.db(dbn);
    await db.collection("boardPartnerships").deleteMany({ playerId: { $regex: `^${TAG}` } });
    await db.collection("boardPartnerReferrals").deleteMany({ visitorHash: { $regex: `^${TAG}` } });
    const left = await db.collection("boardPartnerships")
      .countDocuments({ playerId: { $regex: `^${TAG}` } });
    check("the test removed everything it created", left === 0, `${left} left`);
  } catch { /* connection already gone */ }
  await client.close().catch(() => {});
  console.log(failures ? `\n${failures} FAILED` : "\nall checks passed");
  process.exit(failures ? 1 : 0);
}
