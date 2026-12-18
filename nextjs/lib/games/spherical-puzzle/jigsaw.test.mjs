/* Spherical Puzzle engine checks. Run with:
 *   npm run test:engines
 *
 * No test runner is configured in this repo, so these are plain
 * assertions that exit non-zero on failure — enough to catch an engine
 * regression in CI without adding a dependency.
 */
import assert from "node:assert/strict";
import {
  DIFFICULTIES, DIFFICULTY_IDS, buildPieces, buildPuzzle, emptyBoard, fits,
  isComplete, neighbours, pieceCount, progress, trayOrder, verifySolve,
} from "./jigsaw.ts";

/* ----------------------------- geometry ---------------------------- */

for (const d of DIFFICULTY_IDS) {
  const spec = DIFFICULTIES[d];
  const pieces = buildPieces(d);
  assert.equal(pieces.length, spec.rows * spec.cols, `${d}: wrong piece count`);

  // Ids are dense and unique.
  assert.deepEqual(
    pieces.map((p) => p.id).sort((a, b) => a - b),
    Array.from({ length: pieces.length }, (_, i) => i),
    `${d}: piece ids are not 0..n-1`,
  );

  // The pieces tile the whole sphere exactly once: longitude covers 2π
  // in every band, latitude covers π in every meridian.
  for (let row = 0; row < spec.rows; row += 1) {
    const band = pieces.filter((p) => p.row === row);
    const span = band.reduce((n, p) => n + p.phiLength, 0);
    assert.ok(Math.abs(span - Math.PI * 2) < 1e-9, `${d}: band ${row} does not wrap the sphere`);
  }
  for (let col = 0; col < spec.cols; col += 1) {
    const meridian = pieces.filter((p) => p.col === col);
    const span = meridian.reduce((n, p) => n + p.thetaLength, 0);
    assert.ok(Math.abs(span - Math.PI) < 1e-9, `${d}: meridian ${col} does not reach both poles`);
  }

  // UV windows tile the image with no gaps and no overlap.
  const area = pieces.reduce((n, p) => n + p.uv.w * p.uv.h, 0);
  assert.ok(Math.abs(area - 1) < 1e-9, `${d}: uv windows do not cover the image exactly once`);
  for (const p of pieces) {
    assert.ok(p.uv.x >= 0 && p.uv.x + p.uv.w <= 1 + 1e-9, `${d}: uv x out of range`);
    assert.ok(p.uv.y >= 0 && p.uv.y + p.uv.h <= 1 + 1e-9, `${d}: uv y out of range`);
  }
}

/* ------------------------------- tray ------------------------------ */

for (const d of DIFFICULTY_IDS) {
  const a = trayOrder("seed-1", d);
  const b = trayOrder("seed-1", d);
  assert.deepEqual(a, b, `${d}: tray order is not deterministic`);
  assert.deepEqual(
    a.slice().sort((x, y) => x - y),
    Array.from({ length: pieceCount(d) }, (_, i) => i),
    `${d}: tray is not a permutation of the pieces`,
  );
}
assert.notDeepEqual(
  trayOrder("seed-1", "standard"),
  trayOrder("seed-2", "standard"),
  "different seeds produced the same tray",
);

/* ------------------------------ progress --------------------------- */

{
  const board = emptyBoard("gentle");
  assert.equal(progress(board), 0);
  assert.ok(!isComplete(board));
  board.fill(true);
  assert.equal(progress(board), 1);
  assert.ok(isComplete(board));
}

/* ------------------------------ fitting ---------------------------- */

assert.ok(fits(7, 7), "a piece must fit its own slot");
assert.ok(!fits(7, 8), "a piece must not fit another slot");

{
  // Longitude wraps, latitude does not.
  const { cols, rows } = DIFFICULTIES.gentle;
  const topLeft = 0;
  const n = neighbours(topLeft, "gentle");
  assert.ok(n.includes(cols - 1), "west neighbour should wrap around the seam");
  assert.ok(n.includes(1), "east neighbour missing");
  assert.ok(n.includes(cols), "south neighbour missing");
  assert.ok(!n.some((id) => id < 0 || id >= rows * cols), "neighbour out of range");
}

/* --------------------------- verification -------------------------- */

const goodRun = (d, { hints = 0, pace = 1500 } = {}) => {
  const puzzle = buildPuzzle("verify-me", d);
  const placements = puzzle.tray.map((piece, i) => ({
    piece, slot: piece, atMs: (i + 1) * pace,
  }));
  return {
    seed: "verify-me",
    difficulty: d,
    placements,
    elapsedMs: placements.length * pace,
    hintsUsed: hints,
  };
};

{
  const claim = goodRun("gentle");
  const out = verifySolve(claim);
  assert.ok(out.ok, `a genuine build was rejected: ${out.ok ? "" : out.reason}`);
  assert.equal(out.pieces, 24);
  assert.equal(out.stars, 3, "an unhinted build inside par should be three stars");
  assert.ok(out.score > 0);
}

{
  // Hints cost a star once past the allowance.
  const out = verifySolve(goodRun("gentle", { hints: 9 }));
  assert.ok(out.ok);
  assert.ok(out.stars < 3, "hints beyond the allowance should cost a star");
}

{
  // An unfinished sphere is not a solve.
  const claim = goodRun("gentle");
  claim.placements = claim.placements.slice(0, -1);
  const out = verifySolve(claim);
  assert.ok(!out.ok, "an unfinished sphere was accepted");
}

{
  // A piece in the wrong socket is rejected.
  const claim = goodRun("gentle");
  claim.placements[3] = { ...claim.placements[3], slot: (claim.placements[3].slot + 1) % 24 };
  const out = verifySolve(claim);
  assert.ok(!out.ok, "a misplaced piece was accepted");
}

{
  // The same piece cannot be placed twice to fake a full board.
  const claim = goodRun("gentle");
  claim.placements[5] = { ...claim.placements[4] };
  const out = verifySolve(claim);
  assert.ok(!out.ok, "a duplicated piece was accepted");
}

{
  // Bot-speed completion is refused.
  const claim = goodRun("gentle");
  claim.elapsedMs = 50;
  const out = verifySolve(claim);
  assert.ok(!out.ok, "an impossible pace was accepted");
}

{
  // Times must not run backwards.
  const claim = goodRun("gentle");
  claim.placements[6] = { ...claim.placements[6], atMs: 1 };
  const out = verifySolve(claim);
  assert.ok(!out.ok, "out-of-order placement times were accepted");
}

{
  // Out-of-range piece ids are refused.
  const claim = goodRun("gentle");
  claim.placements[0] = { piece: 999, slot: 999, atMs: 10 };
  const out = verifySolve(claim);
  assert.ok(!out.ok, "an out-of-range piece was accepted");
}

{
  // Every size verifies end to end.
  for (const d of DIFFICULTY_IDS) {
    const out = verifySolve(goodRun(d, { pace: 1200 }));
    assert.ok(out.ok, `${d}: a genuine build was rejected`);
    assert.equal(out.pieces, pieceCount(d));
  }
}

console.log("spherical-puzzle jigsaw engine: all checks passed");
