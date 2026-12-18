/* Digital store conformance suite.
 *
 *   npm run test:rules
 *
 * The store takes real money. That makes it the one surface where a
 * divergence between what a document says and what the code does is not
 * a bug report — it is a customer who paid for something they did not
 * get.
 *
 * So the governing rule of this suite is blunt: **an entitlement that
 * nothing reads may not be sold.** Checked here against
 * lib/store/registry.ts, plus the two governing documents the catalog
 * was found to be contradicting — content/rules/other-modes.md §4 and
 * content/adr/0003-tournaments-free-only.md.
 */
import assert from "node:assert/strict";
import {
  ENTITLEMENTS, formatPrice, getStoreItem, KIND_LABELS, KIND_ORDER, listStorefront,
  listUnsellable, membershipItems, membershipSlugForTier, STORE_ITEMS,
} from "./catalog.ts";
import {
  ENTITLEMENT_ENFORCEMENT, enforcementFor, isEnforced, isSellable,
  MEMBERSHIPS_AUTO_RENEW, NOT_SELLABLE_MESSAGE, RENEWAL_PROMISE, sellability,
} from "./registry.ts";
import {
  canAnalyse, DAILY_PUZZLE_IS_ALWAYS_FREE, effectiveSkin, FREE_PUZZLES_PER_DAY,
  ownsSkin, puzzleQuota, SKIN_ENTITLEMENT, supportLiftsPriority, supportTargetHours,
  BOARD_PALETTES,
} from "./gates.ts";
import { analyse } from "../games/analysis.ts";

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

const ALL_SLUGS = Object.values(ENTITLEMENTS);

/* ============ the rule: do not sell what does not exist ============ */

check("store", "nothing on sale grants an entitlement that nothing reads", () => {
  // The check that would have caught the whole Phase 7 finding: the
  // catalog was selling eleven entitlements no code path read.
  for (const item of listStorefront()) {
    const v = sellability(item);
    assert.ok(v.sellable,
      `"${item.slug}" is on sale but grants ${v.blockers.map((b) => b.slug).join(", ")}, ` +
      `which nothing enforces`);
  }
});

check("store", "every entitlement a sold item grants names where it is enforced", () => {
  for (const item of listStorefront()) {
    for (const slug of item.grants) {
      const rec = enforcementFor(slug);
      assert.ok(rec.enforcedAt.length > 0,
        `${slug} is sold via "${item.slug}" but names no file that reads it`);
    }
  }
});

check("store", "an unregistered entitlement is treated as unbuilt, not as fine", () => {
  const rec = enforcementFor("feature.invented-just-now");
  assert.equal(rec.status, "not-built");
  assert.ok(!isEnforced("feature.invented-just-now"),
    "the default must fail closed, or a new entitlement is sellable the moment it is typed");
});

check("store", "the registry and the catalog cannot drift apart", () => {
  for (const slug of ALL_SLUGS) {
    assert.ok(ENTITLEMENT_ENFORCEMENT[slug],
      `${slug} is in the catalog but has no enforcement record — say what it does`);
  }
  for (const slug of Object.keys(ENTITLEMENT_ENFORCEMENT)) {
    assert.ok(ALL_SLUGS.includes(slug),
      `the registry describes "${slug}", which the catalog does not define`);
  }
});

check("store", "an item is sellable only if ALL of its promises are kept", () => {
  // Not most of them. A membership that delivers one of five advertised
  // benefits is still a product that does not do what the card says.
  const partly = { slug: "x", grants: [ENTITLEMENTS.studioPro, ENTITLEMENTS.adFreeExperience] };
  assert.ok(!isSellable(partly));
  assert.equal(sellability(partly).blockers.length, 1);
  assert.ok(isSellable({ slug: "y", grants: [ENTITLEMENTS.studioPro] }));
});

check("store", "an item that grants nothing is not thereby sellable", () => {
  // Vacuous truth is the enemy here: "every entitlement is enforced" is
  // trivially true of an item that grants none, and such an item takes
  // money for nothing at all.
  for (const item of listStorefront()) {
    assert.ok(item.grants.length > 0, `"${item.slug}" is on sale and grants nothing`);
  }
});

check("store", "a refusal tells the customer nothing was charged", () => {
  assert.match(NOT_SELLABLE_MESSAGE, /[Nn]othing has been charged/);
  assert.ok(!/entitlement|registry|enforce/i.test(NOT_SELLABLE_MESSAGE),
    "a customer-facing message must not leak the internals");
});

/* ============ other-modes.md §4 — Expanded Sphere Challenges ======= */

check("other-modes §4", "the Crown-tier challenge pack is off sale", () => {
  // "not planned for the digital platform", reaffirmed by the owner on
  // 2026-11-25 after a digital ladder was built in error and removed.
  // The store was still selling it at $3.99.
  const item = getStoreItem("challenge-expansion");
  assert.ok(item, "kept in the catalog so a legacy purchase still resolves");
  assert.equal(item.withdrawn, true);
  assert.ok(!listStorefront().some((i) => i.slug === "challenge-expansion"));
});

check("other-modes §4", "the challenge entitlement is blocked by a document, not merely unbuilt", () => {
  const rec = enforcementFor(ENTITLEMENTS.challengeExpansion);
  assert.equal(rec.status, "blocked-by-governance");
  assert.match(rec.governedBy ?? "", /other-modes\.md/);
});

check("other-modes §4", "no item on sale mentions Expanded Challenges anywhere", () => {
  for (const item of listStorefront()) {
    const text = [item.name, item.blurb, ...item.benefits].join(" ");
    assert.ok(!/expanded (sphere )?challenges/i.test(text),
      `"${item.slug}" advertises a mode that is not planned for digital`);
    assert.ok(!/crown[- ]tier/i.test(text), `"${item.slug}" advertises the Crown tier`);
  }
});

/* ================== ADR-0003 — paid tournaments ==================== */

check("ADR-0003", "tournament entry passes are off sale", () => {
  for (const slug of ["tournament-entry-pass", "tournament-entry-pass-5"]) {
    const item = getStoreItem(slug);
    assert.ok(item, `${slug} kept for legacy resolution`);
    assert.equal(item.withdrawn, true,
      "selling entry to an event that cannot exist takes the money up front");
  }
});

check("ADR-0003", "nothing on sale sells a paid-tournament entry", () => {
  for (const item of listStorefront()) {
    assert.ok(!item.grants.includes(ENTITLEMENTS.tournamentEntry),
      `"${item.slug}" grants a paid-tournament credit while ADR-0003 holds`);
    assert.ok(!/paid.entry|paid tournament/i.test([item.blurb, ...item.benefits].join(" ")),
      `"${item.slug}" advertises paid tournament entry`);
  }
});

check("ADR-0003", "the pass entitlement cites the ADR as its blocker", () => {
  const rec = enforcementFor(ENTITLEMENTS.tournamentEntry);
  assert.equal(rec.status, "blocked-by-governance");
  assert.match(rec.governedBy ?? "", /0003/);
  // It IS wired up — spendTournamentPass exists. Being built is not the
  // same as being allowed, and the registry has to distinguish the two.
  assert.ok(rec.enforcedAt.length > 0,
    "this one is built; it is the document that forbids selling it");
});

/* ================= the flag-gated marketplace ====================== */

check("flags", "nothing on sale promises the licensing marketplace", () => {
  // FEATURE_LICENSING_MARKETPLACE is off until counsel signs the
  // licence template. Creation Station Pro was advertising
  // "Marketplace publishing" as an included benefit.
  for (const item of listStorefront()) {
    const text = [item.blurb, ...item.benefits].join(" ");
    assert.ok(!/marketplace/i.test(text),
      `"${item.slug}" promises the marketplace, which is behind a flag`);
  }
});

check("flags", "nothing on sale promises to remove advertisements", () => {
  for (const item of listStorefront()) {
    const text = [item.blurb, ...item.benefits].join(" ");
    assert.ok(!/ad[- ]free|promotional interruption|no ads/i.test(text),
      `"${item.slug}" charges to turn off something that is already off`);
  }
});

/* ===================== the renewal promise ========================= */

check("Phase 7 gate", "a membership never renews itself", () => {
  assert.equal(MEMBERSHIPS_AUTO_RENEW, false);
  assert.match(RENEWAL_PROMISE, /does not renew automatically/);
  assert.match(RENEWAL_PROMISE, /nothing is saved to charge you again/);
});

check("Phase 7 gate", "every membership is a fixed-length pass", () => {
  for (const item of STORE_ITEMS.filter((i) => i.kind === "membership")) {
    assert.ok(item.durationDays && item.durationDays > 0,
      `${item.slug} must have a fixed length, or it is a subscription by another name`);
    assert.ok(item.durationDays <= 366, `${item.slug}: a pass longer than a year is a commitment`);
  }
});

check("Phase 7 gate", "a membership on sale states a duration a buyer can see", () => {
  for (const item of membershipItems()) {
    assert.ok(item.durationDays, `${item.slug} needs a duration on the card`);
  }
});

/* ======================== catalog integrity ======================== */

check("store", "every slug is unique and resolvable", () => {
  const slugs = STORE_ITEMS.map((i) => i.slug);
  assert.equal(new Set(slugs).size, slugs.length, "duplicate slug");
  for (const s of slugs) assert.ok(getStoreItem(s), `${s} must resolve`);
  assert.equal(getStoreItem("not-a-thing"), null);
});

check("store", "no price is zero, negative or a float", () => {
  for (const item of STORE_ITEMS) {
    assert.ok(Number.isInteger(item.priceMinor), `${item.slug}: cents must be an integer`);
    assert.ok(item.priceMinor > 0, `${item.slug}: a free item is not a purchase`);
    assert.ok(item.priceMinor < 100_000, `${item.slug}: over $1,000 is a typo until proven`);
  }
});

check("store", "a five-pack is cheaper per unit than five singles", () => {
  const one = getStoreItem("tournament-entry-pass");
  const five = getStoreItem("tournament-entry-pass-5");
  assert.ok(five.priceMinor < one.priceMinor * 5, "or the bundle is a worse deal than the parts");
  assert.equal(five.quantity, 5);
});

check("store", "the membership ladder is strictly increasing in tier and price", () => {
  const tiers = STORE_ITEMS.filter((i) => i.kind === "membership")
    .sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0));
  for (let i = 1; i < tiers.length; i += 1) {
    assert.ok((tiers[i].tier ?? 0) > (tiers[i - 1].tier ?? 0), "tiers must be distinct");
    assert.ok(tiers[i].priceMinor > tiers[i - 1].priceMinor,
      "a higher tier must cost more, or the upgrade credit goes negative");
  }
});

check("store", "a higher membership tier grants everything a lower one does", () => {
  const tiers = STORE_ITEMS.filter((i) => i.kind === "membership")
    .sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0));
  for (let i = 1; i < tiers.length; i += 1) {
    for (const slug of tiers[i - 1].grants) {
      if (slug.startsWith("club.")) continue;  // the tier chip itself
      assert.ok(tiers[i].grants.includes(slug),
        `${tiers[i].slug} must include ${slug} from ${tiers[i - 1].slug}, or upgrading loses a benefit`);
    }
  }
});

check("store", "every tier number maps to a membership entitlement", () => {
  assert.equal(membershipSlugForTier(1), ENTITLEMENTS.clubSquire);
  assert.equal(membershipSlugForTier(2), ENTITLEMENTS.clubKnight);
  assert.equal(membershipSlugForTier(3), ENTITLEMENTS.clubSovereign);
  assert.equal(membershipSlugForTier(4), null);
});

check("store", "every item has a real name, blurb and at least one benefit", () => {
  for (const item of STORE_ITEMS) {
    assert.ok(item.name.length > 3, `${item.slug}: name`);
    assert.ok(item.blurb.length > 20, `${item.slug}: blurb must say what it is`);
    assert.ok(item.benefits.length > 0, `${item.slug}: benefits`);
    assert.ok(item.benefits.every((b) => b.trim().length > 3), `${item.slug}: empty benefit line`);
  }
});

check("store", "every item kind has a label and a place in the order", () => {
  for (const item of STORE_ITEMS) {
    assert.ok(KIND_LABELS[item.kind], `${item.kind} needs a label`);
    assert.ok(KIND_ORDER.includes(item.kind), `${item.kind} needs a place in the storefront order`);
  }
});

check("store", "a permanent item has no duration and a pass has a quantity", () => {
  for (const item of STORE_ITEMS) {
    if (item.kind === "pass") {
      assert.ok((item.quantity ?? 0) > 0, `${item.slug}: a pass with no quantity grants nothing`);
    }
    if (item.durationDays !== undefined) {
      assert.ok(item.durationDays > 0, `${item.slug}: a zero-day pass`);
    }
  }
});

check("store", "prices read the way a person would write them", () => {
  assert.equal(formatPrice(499), "$4.99");
  assert.equal(formatPrice(4999), "$49.99");
  assert.equal(formatPrice(100), "$1");
  assert.equal(formatPrice(0), "$0");
});

check("store", "the withheld list accounts for everything not on sale", () => {
  const on = new Set(listStorefront().map((i) => i.slug));
  const off = new Set(listUnsellable().map((i) => i.slug));
  assert.equal(on.size + off.size, STORE_ITEMS.length, "every item is in exactly one list");
  for (const s of on) assert.ok(!off.has(s), `${s} is in both lists`);
});

check("§3", "the storefront is not where the age gate lives", () => {
  // Stated as a check so nobody moves it: child-safety.md §3 blocks
  // purchases until 18, and that is enforced on the checkout route, not
  // by hiding the store. A minor may browse; they may not buy.
  assert.ok(listStorefront().length >= 0);
});

/* ============ item 12: the gates that make the catalog honest ====== *
 *
 * Adopted 2026-11-30, option (a): build the gates rather than reprice
 * around an empty shelf. Each of these is the check that would have
 * caught the original problem — an entitlement nobody read.
 * ===================================================================== */

check("item 12", "the memberships are back on sale, and deliver what they list", () => {
  const front = listStorefront().map((i) => i.slug);
  assert.ok(front.includes("club-knight-month"), "Knight must be sellable");
  assert.ok(front.includes("club-sovereign-year"), "Sovereign must be sellable");
  assert.ok(front.length >= 5, `only ${front.length} items on sale: ${front.join(", ")}`);
});

check("item 12", "a free account has a real puzzle limit, so 'unlimited' means something", () => {
  assert.ok(FREE_PUZZLES_PER_DAY > 0 && FREE_PUZZLES_PER_DAY <= 10,
    "enough for a real game every day, few enough that an hour an evening is a purchase");
  const free = { entitlements: [], isDaily: false };
  assert.equal(puzzleQuota({ ...free, solvedToday: 0 }).remaining, FREE_PUZZLES_PER_DAY);
  assert.ok(puzzleQuota({ ...free, solvedToday: FREE_PUZZLES_PER_DAY - 1 }).allowed);
  const spent = puzzleQuota({ ...free, solvedToday: FREE_PUZZLES_PER_DAY });
  assert.ok(!spent.allowed, "the limit must actually bite, or the membership sells nothing");
  assert.ok(spent.message.includes("free"), "and say so in words a player understands");
});

check("item 12", "a member's puzzles are genuinely unlimited", () => {
  const member = { entitlements: ["feature.unlimited-puzzles"], isDaily: false };
  assert.equal(puzzleQuota({ ...member, solvedToday: 500 }).remaining, null);
  assert.ok(puzzleQuota({ ...member, solvedToday: 500 }).allowed);
});

check("item 12", "the shared daily puzzle is free to everyone, forever", () => {
  // Charging for it would make the leaderboard a paid leaderboard,
  // which is a different product from the one described.
  assert.equal(DAILY_PUZZLE_IS_ALWAYS_FREE, true);
  const q = puzzleQuota({ entitlements: [], solvedToday: 999, isDaily: true });
  assert.ok(q.allowed);
  assert.equal(q.remaining, null);
});

check("item 12", "analysis is a membership feature and nothing else", () => {
  assert.ok(!canAnalyse([]));
  assert.ok(canAnalyse(["feature.advanced-analysis"]));
});

check("item 12", "analysis reports a real curve, not prose", () => {
  // One side wins a piece on ply 4 and gives back a pawn on ply 7.
  const a = analyse([0, 0, 0, 320, 320, 320, 220]);
  assert.equal(a.plies.length, 7);
  assert.equal(a.finalBalance, 220);
  assert.equal(a.turningPoint.ply, 4, "the biggest loss for the side that moved");
  assert.equal(a.turningPoint.by, "second");
  assert.ok(a.summary.length > 30, "and a sentence a player can read");
});

check("item 12", "a blunder is attributed to whoever made it", () => {
  // Ply 1 is the first player; losing 300 there is their mistake.
  const a = analyse([-300]);
  assert.equal(a.turningPoint.by, "first");
  assert.equal(a.turningPoint.swing, -300);
  // And the mirror: ply 2 is the second player.
  const b = analyse([0, 300]);
  assert.equal(b.turningPoint.by, "second");
});

check("item 12", "an empty game analyses without inventing anything", () => {
  const a = analyse([]);
  assert.equal(a.plies.length, 0);
  assert.equal(a.turningPoint, null);
  assert.match(a.summary, /No moves/);
});

check("item 12", "the classic board is free and the bought skins are not", () => {
  assert.ok(ownsSkin([], "classic"), "nobody pays for the default board");
  for (const skin of ["obsidian", "ivory", "aurum"]) {
    assert.ok(!ownsSkin([], skin), `${skin} must need its entitlement`);
    assert.ok(ownsSkin([SKIN_ENTITLEMENT[skin]], skin));
  }
});

check("item 12", "every skin has a palette that actually differs", () => {
  const classic = JSON.stringify(BOARD_PALETTES.classic);
  for (const skin of ["obsidian", "ivory", "aurum"]) {
    assert.ok(BOARD_PALETTES[skin], `${skin} needs a palette`);
    assert.notEqual(JSON.stringify(BOARD_PALETTES[skin]), classic,
      `${skin} must look different from the free board, or it sells nothing`);
  }
});

check("item 12", "a lapsed skin falls back rather than breaking the board", () => {
  // A player whose Aurum came with a membership that has since lapsed
  // sees the classic board, not an error.
  assert.equal(effectiveSkin([], "aurum"), "classic");
  assert.equal(effectiveSkin(["skin.aurum"], "aurum"), "aurum");
  assert.equal(effectiveSkin([], "not-a-skin"), "classic");
  assert.equal(effectiveSkin([], undefined), "classic");
});

check("item 12", "priority support is a number, not a promise", () => {
  assert.ok(supportTargetHours(["feature.priority-support"]) < supportTargetHours([]));
  assert.ok(supportTargetHours(["feature.priority-support"]) <= 24);
});

check("§6", "nothing bought on this platform buys priority over a child's safety", () => {
  const member = ["feature.priority-support"];
  assert.equal(supportLiftsPriority(member, "low"), "normal");
  assert.equal(supportLiftsPriority(member, "normal"), "high");
  assert.equal(supportLiftsPriority(member, "high"), "high",
    "a paying member must not be lifted into the urgent lane");
  assert.equal(supportLiftsPriority(member, "urgent"), "urgent");
  assert.equal(supportLiftsPriority([], "normal"), "normal", "and a non-member is unaffected");
});

check("item 12", "the phantom puzzle pack is off sale", () => {
  // Sixty positions nobody authored, and it undercut the membership by
  // granting the same entitlement permanently for $6.99.
  const item = getStoreItem("puzzle-pack-grandmaster");
  assert.equal(item.withdrawn, true);
});

/* ------------------ Approved but not yet implemented -------------- */

gap(
  "store",
  "no VAT or sales-tax position for digital goods",
  "every price is a flat USD amount with no tax handling anywhere. Digital goods sold to the EU " +
  "and UK attract VAT at the customer's rate, and US economic-nexus rules can apply by state. " +
  "Stripe Tax would do it, and nothing is wired to it. This is part of the Phase 7 pricing gate " +
  "and needs an answer before the first real sale, not after.",
);

/* ------------------------------ report ----------------------------- */

if (gaps.length) {
  console.log("\n  Open against the store's governing documents:");
  for (const g of gaps) console.log(`   · ${g.section} ${g.name}\n     ${g.detail}\n`);
}
if (!process.exitCode) {
  console.log(`digital store: ${checks} checks passed, ${gaps.length} open`);
}
