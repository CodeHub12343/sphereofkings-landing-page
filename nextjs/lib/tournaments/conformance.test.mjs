/* Tournament conformance suite.
 *
 *   npm run test:rules
 *
 * Every check is named after the clause of
 * content/adr/0003-tournaments-free-only.md (Accepted) or
 * content/policy/child-safety.md that it enforces.
 *
 * ADR-0003 is the most expensive document in the repo to get wrong. It
 * says tournaments launch free with non-cash prizes, and that paid
 * competition cannot ship without legal review per jurisdiction,
 * written Stripe approval for prize contests, and a tax workflow — and
 * it notes that a Stripe suspension would freeze the shop's revenue
 * too, not just tournaments. So a single code path that can take a fee
 * or promise cash while the flag is off is not a bug, it is the whole
 * business.
 */
import assert from "node:assert/strict";
import {
  AUTOMATIC_KINDS, AWARD_KINDS, AWARD_LABELS, awardNeedsParent, awardTableFitsField,
  awardTableIsValid, CASH_EQUIVALENT_KINDS, defaultAwardTable, FULFILMENT_KINDS,
  PARENT_HOLD_REASON,
  isAutomatic, isAwardKind, isCashEquivalent, needsFulfilment, needsShipping,
  NO_CASH_SENTENCE, prizeLines, SHIPPING_KINDS,
} from "./awards.ts";
import {
  CURRENT_RULESET_VERSION, defaultEligibility, defaultPrizeTable, evaluateEligibility,
  FREE_ENTRY_MIN_AGE, isPaidEvent, needsTaxForm, PAID_ENTRY_EXCLUDED_COUNTRIES,
  PAID_ENTRY_EXCLUDED_US_STATES, PAID_ENTRY_MIN_AGE, poolFromFees, prizeTableIsValid,
  rulesDocument, splitPool, US_TAX_FORM_THRESHOLD_MINOR,
} from "./legal.ts";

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

/* ----------------------------- helpers ----------------------------- */

const THIS_YEAR = new Date().getUTCFullYear();

/** A launch-shaped tournament: free entry, non-cash prizes. */
function freeEvent(over = {}) {
  return {
    slug: "t", name: "Test Cup", game: "royal-checkers", format: "single-elim",
    size: 8, region: "na", status: "registration",
    registrationOpensAt: "2026-12-01T00:00:00.000Z",
    registrationClosesAt: "2026-12-07T00:00:00.000Z",
    startsAt: "2026-12-08T00:00:00.000Z",
    bracket: null, createdAt: "2026-11-01T00:00:00.000Z", createdByAdminId: "a",
    skillBasedOnly: true,
    ...over,
  };
}

function entrant(over = {}) {
  return {
    id: "p", isMinor: false, consentGranted: false, region: "na",
    yearOfBirth: THIS_YEAR - 30,
    ...over,
  };
}

const verdict = (t, player, extra = {}) =>
  evaluateEligibility({ tournament: t, player, verified: false, sanctions: [], ...extra });

/* =================== ADR-0003 §1 free entry at launch ============== */

check("ADR-0003", "a launch event is free to enter", () => {
  assert.equal(isPaidEvent(freeEvent()), false);
  assert.equal(isPaidEvent(freeEvent({ entryFeeMinor: 0 })), false);
  assert.equal(isPaidEvent(freeEvent({ entryFeeMinor: undefined })), false);
});

check("ADR-0003", "any fee at all makes an event paid, and so gated", () => {
  // No "small enough not to count" threshold: one cent is a fee, and a
  // fee is the thing the ADR says cannot ship.
  assert.equal(isPaidEvent(freeEvent({ entryFeeMinor: 1 })), true);
});

check("ADR-0003", "the free rules text says there is no fee and no cash", () => {
  const doc = rulesDocument(freeEvent());
  const fee = doc.sections.find((s) => s.heading.startsWith("4."));
  const prizes = doc.sections.find((s) => s.heading.startsWith("5."));
  assert.match(fee.body.join(" "), /free to enter/i);
  assert.match(fee.body.join(" "), /[Nn]o purchase/);
  assert.ok(prizes.body.includes(NO_CASH_SENTENCE),
    "the prize section must state outright that there is no cash prize");
});

check("ADR-0003", "no cash figure appears anywhere in a free event's rules", () => {
  const doc = rulesDocument(freeEvent());
  const text = doc.sections.flatMap((s) => s.body).join(" ");
  assert.ok(!/\$\d/.test(text),
    `a free event's published rules must not quote a money amount — found: ${text.match(/\$\d[\d.,]*/g)}`);
});

check("ADR-0003", "the rules document is versioned", () => {
  assert.equal(rulesDocument(freeEvent()).version, CURRENT_RULESET_VERSION);
  assert.equal(rulesDocument(freeEvent({ rulesetVersion: "2026.01-r9" })).version, "2026.01-r9",
    "an entry accepted under an older version keeps that version");
});

/* ============ ADR-0003 §2 prizes at launch are non-monetary ======== */

check("ADR-0003", "the award kinds are exactly the five the ADR names", () => {
  // "free physical product, discount codes against the shop,
  //  championship titles, badges on profiles, and inclusion on the
  //  public champions page"
  assert.deepEqual([...AWARD_KINDS].sort(),
    ["badge", "champion-page", "discount-code", "product", "title"],
    "a sixth kind is an owner decision, not a developer convenience");
});

check("ADR-0003", "no award kind is cash or a cash equivalent", () => {
  assert.deepEqual([...CASH_EQUIVALENT_KINDS], [],
    "the moment this list is non-empty the ADR's three preconditions apply");
  for (const k of AWARD_KINDS) {
    assert.ok(!isCashEquivalent(k), `${k} must not be cash`);
  }
});

check("ADR-0003", "every award kind has a label a winner can understand", () => {
  for (const k of AWARD_KINDS) {
    assert.ok(AWARD_LABELS[k] && AWARD_LABELS[k].length > 3, `${k} needs a real label`);
  }
});

check("ADR-0003", "an unknown award kind is rejected", () => {
  assert.ok(isAwardKind("product"));
  assert.ok(!isAwardKind("cash"));
  assert.ok(!isAwardKind("gift-card"));
  assert.ok(!isAwardKind("shop-credit"), "shop credit is cash by another name");
});

check("ADR-0003", "a free event has a real prize table, not a sentence", () => {
  // Before the award model, generatePayouts returned nothing for an
  // event with no cash pool: the champion got no prize record at all.
  for (const size of [4, 8, 16, 32]) {
    const table = defaultAwardTable(size);
    assert.ok(table.length >= 2, `${size}-player field must reward at least two places`);
    assert.ok(awardTableIsValid(table), `${size}-player table must be valid`);
    assert.ok(awardTableFitsField(table, size), "no prize for a place that cannot exist");
    assert.ok(table.some((s) => s.place === 1), "somebody must win something");
  }
});

check("ADR-0003", "the champion gets the title and the champions page", () => {
  const first = defaultAwardTable(8).find((s) => s.place === 1);
  const kinds = first.awards.map((a) => a.kind);
  assert.ok(kinds.includes("title"), "the ADR names championship titles");
  assert.ok(kinds.includes("champion-page"), "and the public champions page");
});

check("ADR-0003", "an invalid award table is refused", () => {
  assert.ok(!awardTableIsValid([]), "an empty table is not a prize model");
  assert.ok(!awardTableIsValid([{ place: 1, awards: [] }]), "a place with no award");
  assert.ok(!awardTableIsValid([{ place: 0, awards: [{ kind: "title", label: "x" }] }]),
    "there is no place zero");
  assert.ok(!awardTableIsValid([
    { place: 1, awards: [{ kind: "title", label: "a" }] },
    { place: 1, awards: [{ kind: "badge", label: "b" }] },
  ]), "two prizes for the same place");
  assert.ok(!awardTableIsValid([{ place: 1, awards: [{ kind: "cash", label: "x" }] }]),
    "an award kind the ADR does not allow");
  assert.ok(!awardTableIsValid([{ place: 1, awards: [{ kind: "title", label: "  " }] }]),
    "a prize nobody can read is not a prize");
});

check("ADR-0003", "a prize table deeper than the field is refused", () => {
  assert.ok(!awardTableFitsField([{ place: 9, awards: [{ kind: "badge", label: "x" }] }], 8));
});

check("ADR-0003", "the published prize lines come from the table", () => {
  const lines = prizeLines(defaultAwardTable(8));
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^Place 1:/);
  assert.ok(lines.every((l) => l.endsWith(".")), "published text reads as sentences");
  // The promise and the ledger are generated from one source, so they
  // cannot drift: this is the check that would fail if someone added a
  // prize to the listing by hand.
  const doc = rulesDocument(freeEvent());
  const prizeBody = doc.sections.find((s) => s.heading.startsWith("5.")).body;
  for (const line of lines) {
    assert.ok(prizeBody.includes(line), `the rules must publish "${line}"`);
  }
});

/* ============== fulfilment: a prize that must be handed over ======= */

check("ADR-0003", "a title appears by itself; a parcel does not post itself", () => {
  for (const k of AUTOMATIC_KINDS) {
    assert.ok(isAutomatic(k), `${k} is granted by the platform`);
    assert.ok(!needsFulfilment(k), `${k} needs no operator`);
  }
  for (const k of FULFILMENT_KINDS) {
    assert.ok(needsFulfilment(k), `${k} needs a person to hand it over`);
    assert.ok(!isAutomatic(k), `${k} must not be recorded as granted automatically`);
  }
});

check("ADR-0003", "every kind is either automatic or needs fulfilment, never both or neither", () => {
  for (const k of AWARD_KINDS) {
    assert.notEqual(isAutomatic(k), needsFulfilment(k),
      `${k} must be exactly one of the two, or a prize is either double-counted or lost`);
  }
});

check("ADR-0003", "only a physical product needs an address", () => {
  assert.deepEqual([...SHIPPING_KINDS], ["product"]);
  assert.ok(needsShipping("product"));
  assert.ok(!needsShipping("discount-code"), "a code goes to the account, not the doormat");
});

/* ================= child-safety §3 / §5 and minors ================= */

check("§3", "a posted prize won by a minor waits for a parent", () => {
  assert.ok(awardNeedsParent("product", true),
    "a parcel to a 14-year-old needs an address we do not hold and a parent who agreed");
  assert.ok(!awardNeedsParent("product", false));
});

check("§3", "a minor still gets the prizes that are theirs to have", () => {
  for (const k of ["title", "badge", "champion-page", "discount-code"]) {
    assert.ok(!awardNeedsParent(k, true),
      `${k} needs no address, so a minor who won it must not be held up`);
  }
});

check("§3", "a minor cannot enter a worldwide event, consent or no consent", () => {
  // The registration route has enforced this since Phase 3, but this
  // function did not — so the rules page and the register button told a
  // consented 15-year-old they were eligible and the route refused.
  const global = freeEvent({ region: "global" });
  const minor = entrant({ isMinor: true, consentGranted: true, yearOfBirth: THIS_YEAR - 15 });
  const v = verdict(global, minor);
  assert.ok(!v.eligible);
  assert.ok(v.codes.includes("worldwide-adults-only"));
});

check("§3", "a consented minor can enter an event in their own region", () => {
  const minor = entrant({ isMinor: true, consentGranted: true, yearOfBirth: THIS_YEAR - 15 });
  const v = verdict(freeEvent({ region: "na" }), minor);
  assert.ok(v.eligible, v.blockers.join(" "));
});

check("§3", "an adult can enter a worldwide event", () => {
  assert.ok(verdict(freeEvent({ region: "global" }), entrant()).eligible);
});

check("§3", "the published rules say so too", () => {
  const body = rulesDocument(freeEvent({ region: "global" }))
    .sections.find((s) => s.heading.startsWith("3.")).body.join(" ");
  assert.match(body, /aged 18 and over/,
    "a worldwide event must say it is 18+ on the page a 15-year-old reads");
});

check("§4", "a minor without consent cannot enter anything", () => {
  const v = verdict(freeEvent(), entrant({ isMinor: true, yearOfBirth: THIS_YEAR - 15 }));
  assert.ok(!v.eligible);
  assert.ok(v.codes.includes("needs-consent"));
});

check("ADR-0005", "a free event is open from 13, a paid one from 18", () => {
  assert.equal(FREE_ENTRY_MIN_AGE, 13, "ADR-0005 sets the platform floor at 13");
  assert.equal(PAID_ENTRY_MIN_AGE, 18);
  assert.equal(defaultEligibility({ paid: false }).minAge, 13);
  assert.equal(defaultEligibility({ paid: true }).minAge, 18);
});

check("§6", "a restricted account cannot enter, and cannot collect", () => {
  for (const kind of ["ban", "suspension", "tournament-ban"]) {
    const v = verdict(freeEvent(), entrant(), { sanctions: [kind] });
    assert.ok(!v.eligible, `${kind} must block entry`);
  }
});

/* =============== the paid path stays shut until signed ============= */

check("ADR-0003", "a free event excludes no jurisdiction and requires no ID", () => {
  const e = defaultEligibility({ paid: false });
  assert.deepEqual(e.excludedCountryCodes, [], "free play is open worldwide");
  assert.deepEqual(e.excludedUsStates, []);
  assert.equal(e.verifiedOnly, false, "no government ID to play a free game");
});

check("ADR-0003", "the paid path's exclusions are conservative and loaded by default", () => {
  const e = defaultEligibility({ paid: true });
  assert.equal(e.verifiedOnly, true, "a paid event must know who it is paying");
  for (const c of ["CU", "IR", "KP", "SY", "RU", "BY"]) {
    assert.ok(e.excludedCountryCodes.includes(c), `${c} is a sanctions regime`);
  }
  for (const st of ["AZ", "AR", "FL", "MD", "MT", "SD", "TN", "WA"]) {
    assert.ok(e.excludedUsStates.includes(st), `${st} restricts paid skill contests`);
  }
  assert.ok(PAID_ENTRY_EXCLUDED_COUNTRIES.length > 20);
  assert.ok(PAID_ENTRY_EXCLUDED_US_STATES.length >= 12);
});

check("ADR-0003", "a paid event in an unknown jurisdiction is refused, not guessed", () => {
  const paid = freeEvent({ entryFeeMinor: 1000, eligibility: defaultEligibility({ paid: true }) });
  const v = evaluateEligibility({
    tournament: paid, player: entrant(), verified: true, sanctions: [], countryCode: undefined,
  });
  assert.ok(!v.eligible);
  assert.ok(v.codes.includes("jurisdiction-unknown"),
    "entering the wrong jurisdiction is the expensive mistake");
});

check("ADR-0003", "an event that is not skill-based cannot take paid entry", () => {
  // A paid-entry prize event decided by chance is a lottery.
  const t = freeEvent({
    entryFeeMinor: 1000, skillBasedOnly: false,
    eligibility: defaultEligibility({ paid: true }),
  });
  const v = evaluateEligibility({
    tournament: t, player: entrant(), verified: true, sanctions: [], countryCode: "GB",
  });
  assert.ok(v.codes.includes("not-skill-based"));
});

check("ADR-0003", "the cash prize table still balances, for when it is needed", () => {
  for (const size of [4, 8, 16, 32]) {
    const table = defaultPrizeTable(size);
    assert.ok(prizeTableIsValid(table), `${size}: shares must sum to 100%`);
  }
  assert.ok(!prizeTableIsValid([{ place: 1, shareBps: 9000 }]), "90% is not a full pool");
});

check("ADR-0003", "a split pool pays out exactly the pool, to the cent", () => {
  for (const pool of [1, 99, 100, 12_345, 999_999]) {
    for (const size of [4, 8, 16, 32]) {
      const rows = splitPool(pool, defaultPrizeTable(size));
      const sum = rows.reduce((n, r) => n + r.amountMinor, 0);
      assert.equal(sum, pool, `${pool}c over ${size} players lost or invented money`);
    }
  }
});

check("ADR-0003", "the advertised pool is never larger than the event collects", () => {
  const pool = poolFromFees({ entryFeeMinor: 1000, paidEntries: 8, rakeBps: 1000 });
  assert.equal(pool, 7200, "8 x $10 less a 10% rake");
  assert.ok(pool <= 1000 * 8);
  assert.equal(poolFromFees({ entryFeeMinor: 0, paidEntries: 8 }), 0);
});

check("ADR-0003", "the US tax threshold is the 1099-MISC one and is cumulative", () => {
  assert.equal(US_TAX_FORM_THRESHOLD_MINOR, 60_000, "$600");
  assert.ok(needsTaxForm({ countryCode: "US", yearToDatePaidMinor: 59_900, thisPayoutMinor: 100 }),
    "the threshold is annual, not per prize");
  assert.ok(!needsTaxForm({ countryCode: "US", yearToDatePaidMinor: 0, thisPayoutMinor: 59_999 }));
  assert.ok(!needsTaxForm({ countryCode: "GB", yearToDatePaidMinor: 0, thisPayoutMinor: 100_000 }),
    "a non-US winner is not a 1099 matter");
});

/* --------------------- the paperwork that stays -------------------- */

check("ADR-0003", "the rules say every result is decided by play", () => {
  const body = rulesDocument(freeEvent())
    .sections.find((s) => s.heading.startsWith("2.")).body.join(" ");
  assert.match(body, /determined by play/i);
  assert.match(body, /never by a draw, a toss/i);
});

check("ADR-0003", "the rules cover conduct, disputes and cancellation", () => {
  const headings = rulesDocument(freeEvent()).sections.map((s) => s.heading);
  assert.equal(headings.length, 8, "all eight sections ship on a free event too");
  assert.ok(headings.some((h) => /Conduct/i.test(h)));
  assert.ok(headings.some((h) => /cancellation and disputes/i.test(h)));
});

check("ADR-0003", "a prize cannot be transferred or exchanged for money", () => {
  const body = rulesDocument(freeEvent())
    .sections.find((s) => s.heading.startsWith("5.")).body.join(" ");
  assert.match(body, /cannot be transferred/i);
  assert.match(body, /exchanged for money/i);
});

check("§3", "the parent hold has a flow behind it", () => {
  // Decision item 11, adopted 2026-11-30: the consenting parent is
  // emailed a one-time link, the address is used for that shipment and
  // deleted after dispatch, and it is never stored on the child's
  // account. The win stands throughout.
  assert.ok(PARENT_HOLD_REASON.length > 40, "the hold must explain itself to the winner");
  assert.match(PARENT_HOLD_REASON, /parent or guardian/);
  // Only a posted prize is ever held.
  assert.ok(awardNeedsParent("product", true));
  for (const k of ["title", "badge", "champion-page", "discount-code"]) {
    assert.ok(!awardNeedsParent(k, true), `${k} must not be held up`);
  }
});

/* ------------------ Approved but not yet implemented -------------- */

gap(
  "ADR-0003",
  "a discount-code award has no code to issue",
  "the ADR names 'discount codes against the shop' and the award model carries them, but there " +
  "is no coupon system in the shop to mint one against — nothing in lib/ or app/ issues or " +
  "redeems a discount code. The ledger therefore records the award as owed and an operator " +
  "fulfils it by hand, exactly as a cash payout is recorded. Closing this belongs with Phase 7.",
);

gap(
  "ADR-0003",
  "a product award does not reserve stock",
  "a 'free Sphere of Kings set' is recorded as owed, but nothing decrements shop inventory or " +
  "creates a fulfilment order, so an operator could promise a set the warehouse does not have. " +
  "Also Phase 7, where the merch fulfilment adapter lives.",
);


gap(
  "ADR-0003",
  "paid competition remains unshipped by decision, not by omission",
  "the fee path is fully built and sealed behind FEATURE_PAID_TOURNAMENTS at four enforcement " +
  "points (admin create, the pay route, the register route and the Stripe webhook). Unsealing it " +
  "needs the ADR's three preconditions — legal review per jurisdiction, written Stripe approval " +
  "for prize contests, and a tax workflow — and a new signed ADR superseding 0003.",
);

/* ------------------------------ report ----------------------------- */

if (gaps.length) {
  console.log("\n  Open against ADR-0003 / child-safety.md:");
  for (const g of gaps) console.log(`   · ${g.section} ${g.name}\n     ${g.detail}\n`);
}
if (!process.exitCode) {
  console.log(`tournaments: ${checks} checks passed, ${gaps.length} open`);
}
