/* Winner-draw conformance suite.
 *
 *   npm run test:rules
 *
 * The 50 free game boards are drawn at random from the ENTIRE eligible
 * pool. That promise is made to entrants in the official rules, so the
 * draw has to keep it in three ways, each checked here:
 *
 *   • it returns the right number of DISTINCT winners;
 *   • it never favours early entrants, which is exactly what the
 *     superseded "first 50" rule would have done;
 *   • its index generator is unbiased, so no position in the pool is
 *     quietly more likely than another.
 *
 * This tests the pure drawing functions. The database side — sealing,
 * the pool fingerprint, refusing to draw twice — is covered by
 * scripts/contest-smoke.mjs against a running server.
 */
import assert from "node:assert/strict";
import { randomIndex, drawWithoutReplacement } from "./random.ts";

let checks = 0;
const ok = (label) => { checks += 1; console.log(`  ok  ${label}`); };

/* ----------------------------- shape ------------------------------- */

const pool = Array.from({ length: 1000 }, (_, i) => `entrant-${i}`);

{
  const winners = drawWithoutReplacement(pool, 50);
  assert.equal(winners.length, 50, "draw returns the requested count");
  assert.equal(new Set(winners).size, 50, "no winner is drawn twice");
  assert.ok(winners.every((w) => pool.includes(w)), "every winner came from the pool");
  ok("50 distinct winners come out of a 1000-entrant pool");
}

{
  const small = pool.slice(0, 12);
  const winners = drawWithoutReplacement(small, 50);
  assert.equal(winners.length, 12, "a short pool yields the whole pool, not padding");
  assert.equal(new Set(winners).size, 12);
  ok("a pool smaller than the winner count returns everyone, once each");
}

{
  assert.deepEqual(drawWithoutReplacement([], 50), []);
  assert.deepEqual(drawWithoutReplacement(pool, 0), []);
  ok("an empty pool and a zero count are handled without throwing");
}

/* --------------------- the promise that matters --------------------- */

{
  // If the draw favoured early entrants at all, the mean winning index
  // would sit below the middle of the pool. Over 400 draws of 50 from
  // 1000 that mean should land very close to 499.5.
  const N = 1000, DRAWS = 400, PICK = 50;
  const p = Array.from({ length: N }, (_, i) => i);
  let sum = 0, count = 0, firstTenth = 0;
  for (let d = 0; d < DRAWS; d++) {
    for (const idx of drawWithoutReplacement(p, PICK)) {
      sum += idx; count += 1;
      if (idx < N / 10) firstTenth += 1;
    }
  }
  const mean = sum / count;
  assert.ok(Math.abs(mean - (N - 1) / 2) < 20,
    `mean winning position ${mean.toFixed(1)} should sit near ${(N - 1) / 2}`);
  // The first tenth of the pool should win about a tenth of the time,
  // not more. "First 50" would make this number 100%.
  const share = firstTenth / count;
  assert.ok(Math.abs(share - 0.1) < 0.02,
    `the earliest tenth won ${(share * 100).toFixed(1)}% of places, expected about 10%`);
  ok("entering early confers no advantage — the superseded 'first 50' rule is not in force");
}

{
  // Every member of a small pool should appear about equally often.
  const p = Array.from({ length: 10 }, (_, i) => i);
  const seen = new Array(10).fill(0);
  const DRAWS = 20000;
  for (let d = 0; d < DRAWS; d++) for (const i of drawWithoutReplacement(p, 3)) seen[i] += 1;
  const expected = (DRAWS * 3) / 10;
  for (const [i, n] of seen.entries()) {
    assert.ok(Math.abs(n - expected) / expected < 0.08,
      `entrant ${i} was drawn ${n} times, expected about ${expected}`);
  }
  ok("every entrant in the pool is drawn about equally often");
}

{
  // Rejection sampling: the modulo bias it removes would show up as the
  // low indices appearing more often than the high ones.
  const N = 7; // does not divide 2^32
  const seen = new Array(N).fill(0);
  const ROUNDS = 70000;
  for (let i = 0; i < ROUNDS; i++) seen[randomIndex(N)] += 1;
  const expected = ROUNDS / N;
  for (const [i, n] of seen.entries()) {
    assert.ok(Math.abs(n - expected) / expected < 0.05,
      `index ${i} came up ${n} times, expected about ${expected}`);
  }
  ok("randomIndex is unbiased on a range that does not divide 2^32");
}

{
  assert.throws(() => randomIndex(0), /empty range/);
  assert.throws(() => randomIndex(-1), /empty range/);
  ok("randomIndex refuses an empty range rather than returning 0");
}

console.log(`\ncontest draw: ${checks} checks passed`);
