import { randomBytes } from "crypto";

/* =================================================================== *
 * The randomness behind the 50-board draw, kept in its own module so
 * it can be tested on its own — it has no database and no server-only
 * import, so a conformance test can import it directly.
 * =================================================================== */

/**
 * One uniformly distributed index in [0, n).
 *
 * `randomBytes(4) % n` would be biased towards low indices whenever n
 * does not divide 2^32 evenly. Rejection sampling discards the short
 * tail of the range so every index is equally likely.
 */
export function randomIndex(n: number): number {
  if (!Number.isInteger(n) || n <= 0) throw new Error("randomIndex: empty range");
  const limit = Math.floor(0x100000000 / n) * n;
  let r: number;
  do {
    r = randomBytes(4).readUInt32BE(0);
  } while (r >= limit);
  return r % n;
}

/**
 * Draw `count` distinct members of `items`, uniformly, without
 * replacement. If `count` exceeds the pool, every member is returned —
 * the caller records the shortfall rather than padding it.
 */
export function drawWithoutReplacement<T>(items: T[], count: number): T[] {
  const pool = [...items];
  const take = Math.min(Math.max(count, 0), pool.length);
  const out: T[] = [];
  for (let i = 0; i < take; i++) {
    const idx = randomIndex(pool.length);
    out.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return out;
}
