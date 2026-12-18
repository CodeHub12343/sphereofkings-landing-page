/* Imperial Kings™ — rules conformance suite.
 *
 *   npm run test:rules
 *
 * Every check is named after the section of
 * content/rules/imperial-kings.md that it enforces. That document is
 * the single source of truth: "if the engine disagrees with this
 * document, the engine is wrong."
 *
 * Where a rule is approved but not yet implemented, or where the rules
 * document contradicts itself, the check is recorded as a GAP and
 * printed at the end rather than failing the run — a permanently red
 * suite teaches people to ignore it. Gaps are listed in
 * docs/IMPLEMENTATION_PLAN.md and need an owner decision or a build.
 */
import assert from "node:assert/strict";
import {
  COLS, ROWS, apply, decode, encode, initial, KING_HOME_COLS, legalMoves,
  outcome, pieceAt, positionKey, wrapCol,
} from "./engine.ts";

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

function pos(pieces, toMove = "white") {
  const board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  for (const [col, row, color, kind] of pieces) {
    board[row - 1][col - 1] = { color, kind };
  }
  const s = { board, toMove, halfmoveClock: 0, positionHistory: [], variant: "standard" };
  return { ...s, positionHistory: [positionKey(s)] };
}

const at = (state, col, row) => pieceAt(state, { col, row });
const movesFrom = (state, col, row) =>
  legalMoves(state).filter((m) => m.from.col === col && m.from.row === row);
const goesTo = (moves, col, row) => moves.some((m) => m.to.col === col && m.to.row === row);
const countKind = (state, color, kind) => {
  let n = 0;
  for (let r = 1; r <= ROWS; r += 1) {
    for (let c = 1; c <= COLS; c += 1) {
      const p = at(state, c, r);
      if (p && p.color === color && p.kind === kind) n += 1;
    }
  }
  return n;
};

/* -------------------------- §1 The Board --------------------------- */

check("§1", "14 columns by 8 rows", () => {
  assert.equal(COLS, 14);
  assert.equal(ROWS, 8);
});

check("§1", "columns wrap, rows do not", () => {
  assert.equal(wrapCol(15), 1);
  assert.equal(wrapCol(0), 14);
});

check("§1", "white's home row is 1 and black's is 8", () => {
  const s = initial();
  assert.equal(at(s, 1, 1).color, "white");
  assert.equal(at(s, 1, ROWS).color, "black");
});

/* ----------------- §2 + §3 Starting Position ----------------------- */

check("§8", "each side starts with exactly two kings", () => {
  const s = initial();
  assert.equal(countKind(s, "white", "king"), 2, "white kings");
  assert.equal(countKind(s, "black", "king"), 2, "black kings");
});

check("§2", "each side starts with two queens", () => {
  const s = initial();
  assert.equal(countKind(s, "white", "queen"), 2);
  assert.equal(countKind(s, "black", "queen"), 2);
});

check("§2", "each side starts with fourteen pawns", () => {
  const s = initial();
  assert.equal(countKind(s, "white", "pawn"), 14);
  assert.equal(countKind(s, "black", "pawn"), 14);
});

// §2 and §3 disagree, and the engine follows neither cleanly.
//
//   §2 lists 4 rooks, 4 bishops, 4 knights → 30 pieces a side.
//   §3 gives the owner-signed back row as
//       R N B Q K B N R R N B K Q B
//     which is 3 rooks, 3 knights, 4 bishops -> 28 pieces a side.
//     Sixteen non-pawn pieces cannot fit on a 14-column back row.
//
// Settled by the owner decision of 2026-11-30 (item 1): §3 as signed
// wins, and §2's tally is corrected to 3 rooks and 3 knights. The
// engine previously used a back row from neither section plus two extra
// rooks on row 2.

const SIGNED_BACK_ROW = [
  "rook", "knight", "bishop", "queen", "king", "bishop", "knight",
  "rook", "rook", "knight", "bishop", "king", "queen", "bishop",
];

check("§3", "the back row is the owner-signed arrangement, exactly", () => {
  const s = initial();
  const backRow = [];
  for (let c = 1; c <= COLS; c += 1) backRow.push(at(s, c, 1).kind);
  assert.deepEqual(backRow, SIGNED_BACK_ROW);
});

check("§3", "black mirrors white on row 8", () => {
  const s = initial();
  for (let c = 1; c <= COLS; c += 1) {
    assert.equal(at(s, c, ROWS).kind, SIGNED_BACK_ROW[c - 1], `column ${c}`);
    assert.equal(at(s, c, ROWS).color, "black");
  }
});

check("§3", "fourteen pawns on row 2, and row 3 is empty", () => {
  const s = initial();
  for (let c = 1; c <= COLS; c += 1) {
    assert.equal(at(s, c, 2)?.kind, "pawn", `white pawn at column ${c}`);
    assert.equal(at(s, c, ROWS - 1)?.kind, "pawn", `black pawn at column ${c}`);
    assert.equal(at(s, c, 3), null, `row 3 column ${c} must be empty`);
    assert.equal(at(s, c, ROWS - 2), null, `row 6 column ${c} must be empty`);
  }
});

check("§2", "28 pieces a side — 3 rooks, 3 knights, 4 bishops, 2 queens, 2 kings", () => {
  const s = initial();
  const tally = {};
  let total = 0;
  for (let r = 1; r <= ROWS; r += 1) {
    for (let c = 1; c <= COLS; c += 1) {
      const p = at(s, c, r);
      if (!p || p.color !== "white") continue;
      tally[p.kind] = (tally[p.kind] ?? 0) + 1;
      total += 1;
    }
  }
  assert.equal(total, 28, "§2's corrected tally");
  assert.deepEqual(tally, {
    rook: 3, knight: 3, bishop: 4, queen: 2, king: 2, pawn: 14,
  });
});

check("§3", "the two kings sit at columns 5 and 12", () => {
  const s = initial();
  assert.deepEqual([...KING_HOME_COLS], [5, 12]);
  for (const c of KING_HOME_COLS) {
    assert.equal(at(s, c, 1).kind, "king", `white king at ${c}`);
    assert.equal(at(s, c, ROWS).kind, "king", `black king at ${c}`);
  }
});

check("§3", "rooks stand at columns 1, 8 and 9", () => {
  const s = initial();
  const rookCols = [];
  for (let c = 1; c <= COLS; c += 1) if (at(s, c, 1).kind === "rook") rookCols.push(c);
  assert.deepEqual(rookCols, [1, 8, 9],
    "one on each wing and a pair meeting at the seam midpoint");
});

/* -------------------------- §4 Turn Order -------------------------- */

check("§4", "white moves first", () => {
  assert.equal(initial().toMove, "white");
});

check("§4", "the turn passes after a single move", () => {
  const s = initial();
  assert.equal(apply(s, legalMoves(s)[0]).toMove, "black");
});

/* --------------------------- §5 Movement --------------------------- */

check("§5", "a knight moves in an L and may cross the seam", () => {
  const s = pos([[14, 3, "white", "knight"]]);
  const moves = movesFrom(s, 14, 3);
  assert.ok(goesTo(moves, 1, 5), "a knight on column 14 must reach column 1");
  assert.ok(goesTo(moves, 2, 4), "and column 2");
  assert.equal(moves.length, 8, "an unobstructed knight has eight destinations");
});

check("§5", "a bishop slides diagonally and may cross the seam", () => {
  const s = pos([[14, 4, "white", "bishop"]]);
  const moves = movesFrom(s, 14, 4);
  assert.ok(goesTo(moves, 1, 5), "the diagonal continues past the seam");
  assert.ok(goesTo(moves, 2, 6));
});

check("§5", "a bishop's diagonal is bounded by rows 1 and 8", () => {
  const s = pos([[5, 1, "white", "bishop"]]);
  for (const m of movesFrom(s, 5, 1)) {
    assert.ok(m.to.row >= 1 && m.to.row <= ROWS, "no move may leave the board vertically");
  }
});

check("§5", "a rook wraps horizontally through the seam", () => {
  const s = pos([[5, 4, "white", "rook"]]);
  const moves = movesFrom(s, 5, 4);
  assert.ok(goesTo(moves, 14, 4), "a rook must be able to reach column 14 around the seam");
  assert.ok(goesTo(moves, 1, 4));
});

check("§5", "a wrapping rook does not come all the way round onto itself", () => {
  const s = pos([[5, 4, "white", "rook"]]);
  const moves = movesFrom(s, 5, 4);
  assert.ok(!goesTo(moves, 5, 4), "a rook may not end where it started");
  const horizontals = moves.filter((m) => m.to.row === 4);
  assert.equal(
    horizontals.length, COLS - 1,
    "an unobstructed rook reaches every other column on its row exactly once",
  );
});

check("§5", "a rook stops at the first occupied square", () => {
  const s = pos([[5, 4, "white", "rook"], [8, 4, "black", "pawn"], [3, 4, "white", "pawn"]]);
  const moves = movesFrom(s, 5, 4);
  assert.ok(goesTo(moves, 8, 4), "it may capture the black pawn");
  assert.ok(!goesTo(moves, 9, 4), "but not pass through it");
  assert.ok(!goesTo(moves, 3, 4), "and may not capture its own pawn");
  assert.ok(!goesTo(moves, 2, 4), "nor pass through it");
});

check("§5", "a king steps one square in any of eight directions", () => {
  const s = pos([[5, 4, "white", "king"]]);
  assert.equal(movesFrom(s, 5, 4).length, 8);
});

check("§5", "a pawn advances one, or two from its starting row", () => {
  const s = pos([[5, 2, "white", "pawn"]]);
  const moves = movesFrom(s, 5, 2);
  assert.ok(goesTo(moves, 5, 3), "one square forward");
  assert.ok(goesTo(moves, 5, 4), "two squares from the starting row");
  const moved = pos([[5, 3, "white", "pawn"]]);
  assert.ok(!goesTo(movesFrom(moved, 5, 3), 5, 5), "no double step once off the starting row");
});

check("§5", "a pawn captures diagonally forward only", () => {
  const s = pos([[5, 4, "white", "pawn"], [6, 5, "black", "pawn"], [4, 3, "black", "pawn"]]);
  const moves = movesFrom(s, 5, 4);
  assert.ok(goesTo(moves, 6, 5), "it captures diagonally forward");
  assert.ok(!goesTo(moves, 4, 3), "it may not capture backwards");
});

check("§5", "a pawn may not capture straight ahead", () => {
  const s = pos([[5, 4, "white", "pawn"], [5, 5, "black", "pawn"]]);
  assert.ok(!goesTo(movesFrom(s, 5, 4), 5, 5), "a blocked pawn cannot take the blocker");
});

/* -------------------------- §6 Promotion --------------------------- */

check("§6", "a pawn reaching the last row promotes, and the player chooses", () => {
  const s = pos([[5, 7, "white", "pawn"]]);
  const moves = movesFrom(s, 5, 7).filter((m) => m.to.row === 8);
  const kinds = new Set(moves.map((m) => m.promotion));
  for (const k of ["queen", "rook", "bishop", "knight"]) {
    assert.ok(kinds.has(k), `promotion to ${k} must be offered`);
  }
});

check("§6", "promotion to a king is not permitted", () => {
  const s = pos([[5, 7, "white", "pawn"]]);
  for (const m of movesFrom(s, 5, 7)) {
    assert.notEqual(m.promotion, "king", "a pawn may never become a third king");
    assert.notEqual(m.promotion, "pawn");
  }
});

check("§6", "the promoted piece is what lands on the board", () => {
  const s = pos([[5, 7, "white", "pawn"]]);
  const toKnight = movesFrom(s, 5, 7).find((m) => m.promotion === "knight");
  assert.ok(toKnight);
  assert.equal(at(apply(s, toKnight), toKnight.to.col, 8).kind, "knight");
});

check("§6", "black promotes on row 1", () => {
  const s = pos([[5, 2, "black", "pawn"]], "black");
  const moves = movesFrom(s, 5, 2).filter((m) => m.to.row === 1);
  assert.ok(moves.length > 0 && moves.every((m) => !!m.promotion));
});

/* --------------------------- §7 Captures --------------------------- */

check("§7", "a capture removes the opponent piece", () => {
  const s = pos([[5, 4, "white", "rook"], [5, 6, "black", "bishop"]]);
  const take = movesFrom(s, 5, 4).find((m) => m.to.col === 5 && m.to.row === 6);
  assert.ok(take);
  assert.ok(take.captured, "the move must record what it captured");
  const next = apply(s, take);
  assert.equal(at(next, 5, 6).color, "white", "the capturing piece occupies the square");
});

check("§7", "a piece may not capture its own side", () => {
  const s = pos([[5, 4, "white", "rook"], [5, 6, "white", "bishop"]]);
  assert.ok(!goesTo(movesFrom(s, 5, 4), 5, 6));
});

/* ------------------- §8 Winning — the Two-King Rule ---------------- */

check("§8", "capturing one king does not end the game", () => {
  const s = pos([
    [5, 4, "white", "rook"], [5, 6, "black", "king"], [9, 8, "black", "king"],
    [1, 1, "white", "king"], [2, 1, "white", "king"],
  ]);
  const take = movesFrom(s, 5, 4).find((m) => m.to.col === 5 && m.to.row === 6);
  assert.ok(take, "the rook must be able to take the king");
  const next = apply(s, take);
  assert.equal(outcome(next).kind, "ongoing", "one king down is not a loss");
  assert.equal(countKind(next, "black", "king"), 1);
});

check("§8", "capturing the second king wins", () => {
  const s = pos([
    [5, 4, "white", "rook"], [5, 6, "black", "king"],
    [1, 1, "white", "king"], [2, 1, "white", "king"], [7, 7, "black", "pawn"],
  ]);
  const take = movesFrom(s, 5, 4).find((m) => m.to.col === 5 && m.to.row === 6);
  const next = apply(s, take);
  const o = outcome(next);
  assert.equal(o.kind, "win", "taking the last king must win");
  assert.equal(o.winner, "white");
});

check("§8", "a king may move into an attacked square — there is no check", () => {
  // The black rook attacks the whole of row 5. The white king may step in.
  const s = pos([
    [5, 4, "white", "king"], [6, 4, "white", "king"], [14, 5, "black", "rook"],
  ]);
  assert.ok(
    goesTo(movesFrom(s, 5, 4), 5, 5),
    "classical chess would forbid this; Imperial Kings does not",
  );
});

check("§8", "a player may leave a king attacked — no obligation to defend", () => {
  const s = pos([
    [5, 4, "white", "king"], [1, 1, "white", "king"], [5, 8, "black", "rook"],
    [10, 1, "white", "pawn"],
  ]);
  assert.ok(
    movesFrom(s, 10, 1).length > 0,
    "an unrelated move must stay legal while a king is attacked",
  );
});

/* ---------------------------- §10 Draws ---------------------------- */

check("§10", "the 50-move rule is 100 plies", () => {
  const s = {
    ...pos([[5, 4, "white", "king"], [1, 1, "white", "king"],
            [9, 6, "black", "king"], [12, 8, "black", "king"]]),
    halfmoveClock: 100,
  };
  const o = outcome(s);
  assert.equal(o.kind, "draw");
  assert.equal(o.reason, "50-move");
});

check("§10", "threefold repetition is a draw", () => {
  const base = pos([[5, 4, "white", "king"], [1, 1, "white", "king"],
                    [9, 6, "black", "king"], [12, 8, "black", "king"]]);
  const key = positionKey(base);
  const o = outcome({ ...base, positionHistory: [key, key, key] });
  assert.equal(o.kind, "draw");
  assert.equal(o.reason, "threefold");
});

check("§10", "a capture or a pawn move resets the no-progress clock", () => {
  const s = { ...pos([[5, 4, "white", "pawn"], [1, 1, "white", "king"]]), halfmoveClock: 60 };
  const push = movesFrom(s, 5, 4)[0];
  assert.equal(apply(s, push).halfmoveClock, 0, "a pawn move must reset the clock");
});

/* ---------------------------- §11 The Seam ------------------------- */

check("§11", "columns 1 and 14 are adjacent in the same row", () => {
  const s = pos([[1, 4, "white", "king"]]);
  assert.ok(goesTo(movesFrom(s, 1, 4), 14, 4), "a king steps across the seam");
});

check("§11", "a queen wraps on both its horizontal and its diagonal", () => {
  const s = pos([[14, 4, "white", "queen"]]);
  const moves = movesFrom(s, 14, 4);
  assert.ok(goesTo(moves, 1, 4), "horizontal across the seam");
  assert.ok(goesTo(moves, 1, 5), "diagonal across the seam");
});

/* ---------------------------- §9 Castling -------------------------- *
 *
 * Settled by the owner decision of 2026-11-30 (item 2): each king may
 * castle once per game, with any rook of its own colour on the same
 * row, all squares between empty, no seam wrapping. The king moves two
 * squares toward the rook; the rook moves to the square the king passed
 * over. The attacked-square clause is dropped, consistent with §8
 * removing check from the game.
 * ------------------------------------------------------------------- */

const castlesFrom = (s, col, row) =>
  movesFrom(s, col, row).filter((m) => !!m.castle);

/** apply() hands the turn over, so asking about white again must say so. */
const asWhite = (s) => ({ ...s, toMove: "white" });

check("§9", "a king castles with a rook on its own row", () => {
  const s = pos([[5, 1, "white", "king"], [8, 1, "white", "rook"]]);
  const castles = castlesFrom(s, 5, 1);
  assert.equal(castles.length, 1);
  const m = castles[0];
  assert.equal(m.to.col, 7, "the king moves two squares toward the rook");
  assert.equal(m.castle.rookFrom.col, 8);
  assert.equal(m.castle.rookTo.col, 6, "the rook takes the square the king passed over");
});

check("§9", "castling works in both directions", () => {
  const s = pos([
    [5, 1, "white", "king"], [8, 1, "white", "rook"], [1, 1, "white", "rook"],
  ]);
  const cols = castlesFrom(s, 5, 1).map((m) => m.to.col).sort((a, b) => a - b);
  assert.deepEqual(cols, [3, 7], "toward column 1 and toward column 8");
});

check("§9", "the king and rook actually move when it is applied", () => {
  const s = pos([[5, 1, "white", "king"], [8, 1, "white", "rook"]]);
  const next = apply(s, castlesFrom(s, 5, 1)[0]);
  assert.equal(at(next, 7, 1).kind, "king");
  assert.equal(at(next, 6, 1).kind, "rook");
  assert.equal(at(next, 5, 1), null);
  assert.equal(at(next, 8, 1), null);
});

check("§9", "every square between the king and the rook must be empty", () => {
  const blocked = pos([
    [5, 1, "white", "king"], [8, 1, "white", "rook"], [6, 1, "white", "bishop"],
  ]);
  assert.equal(castlesFrom(blocked, 5, 1).length, 0);
});

check("§9", "a king cannot castle with the opponent's rook", () => {
  const s = pos([[5, 1, "white", "king"], [8, 1, "black", "rook"]]);
  assert.equal(castlesFrom(s, 5, 1).length, 0);
});

check("§9", "castling does not wrap across the seam", () => {
  // A rook reachable ONLY by going round the cylinder. Column 8 is
  // blocked, so neither direction along the row reaches column 14 from
  // column 2 — a wrapping implementation would still find it by
  // stepping down from 2 through 1 into 14.
  const s = pos([
    [2, 1, "white", "king"], [14, 1, "white", "rook"], [8, 1, "white", "bishop"],
  ]);
  assert.equal(castlesFrom(s, 2, 1).length, 0,
    "castling is a move along the row, not around the cylinder");
});

check("§9", "a rook the long way down the row is still a legal partner", () => {
  // Not wrapping: column 1 is reached from column 12 by travelling
  // along the row. Unusual on a 14-wide board, and confirmed as
  // intended by the decision rather than capped by distance.
  const s = pos([[12, 1, "white", "king"], [1, 1, "white", "rook"]]);
  const castles = castlesFrom(s, 12, 1);
  assert.equal(castles.length, 1);
  assert.equal(castles[0].to.col, 10, "two squares toward the rook");
  assert.equal(castles[0].castle.rookTo.col, 11, "the square the king passed over");
});

check("§9", "a rook exactly two squares away: the king lands on its square", () => {
  // The direct consequence of "two squares toward the rook" plus "the
  // rook moves to the square the king passed over". They effectively
  // trade places, and nothing is lost — worth asserting because it
  // looks wrong the first time you see it.
  const s = pos([[12, 1, "white", "king"], [14, 1, "white", "rook"]]);
  const m = castlesFrom(s, 12, 1)[0];
  assert.equal(m.to.col, 14);
  assert.equal(m.castle.rookTo.col, 13);
  const next = apply(s, m);
  assert.equal(at(next, 14, 1).kind, "king");
  assert.equal(at(next, 13, 1).kind, "rook");
  assert.equal(at(next, 12, 1), null);
});

check("§9", "a rook one square away leaves the king nowhere to go", () => {
  const s = pos([[5, 1, "white", "king"], [6, 1, "white", "rook"]]);
  assert.equal(castlesFrom(s, 5, 1).length, 0);
});

check("§9", "each king may castle once, and only from its home square", () => {
  // A rook each, on opposite wings, so one castling does not block the
  // other king's path.
  const s = pos([
    [5, 1, "white", "king"], [1, 1, "white", "rook"],
    [12, 1, "white", "king"], [14, 1, "white", "rook"],
  ]);
  assert.equal(castlesFrom(s, 5, 1).length, 1);
  assert.equal(castlesFrom(s, 12, 1).length, 1);

  const after = apply(s, castlesFrom(s, 5, 1)[0]);
  assert.deepEqual(after.castledKingCols.white, [5]);
  assert.equal(at(after, 3, 1).kind, "king", "the king landed two squares along");
  assert.equal(castlesFrom(asWhite(after), 3, 1).length, 0,
    "a castled king cannot castle again");
  const other = castlesFrom(asWhite(after), 12, 1);
  assert.ok(other.length >= 1, "the other king still may");
  assert.ok(other.some((m) => m.castle.rookFrom.col === 14),
    "including with its own rook on the wing");
});

check("§9", "a castled king and its rook can block the other king's castling", () => {
  // Both kings sharing the rook at column 8: once the first castles,
  // the second meets a king before it meets a rook. Not a special
  // rule — just what the board now looks like.
  const s = pos([
    [5, 1, "white", "king"], [8, 1, "white", "rook"], [12, 1, "white", "king"],
  ]);
  const after = apply(s, castlesFrom(s, 5, 1)[0]);
  assert.equal(castlesFrom(asWhite(after), 12, 1).length, 0);
});

check("§9", "a king that merely moved away loses the right too", () => {
  const s = pos([[5, 1, "white", "king"], [8, 1, "white", "rook"]]);
  const step = movesFrom(s, 5, 1).find((m) => m.to.col === 5 && m.to.row === 2);
  const moved = apply(s, step);
  assert.deepEqual(moved.castledKingCols.white, [5]);
  // Walk it back home; the right does not come back.
  const back = apply(
    asWhite(moved),
    movesFrom(asWhite(moved), 5, 2).find((m) => m.to.col === 5 && m.to.row === 1),
  );
  assert.equal(castlesFrom(asWhite(back), 5, 1).length, 0);
});

check("§9", "castling survives a save and reload", () => {
  const s = pos([[5, 1, "white", "king"], [8, 1, "white", "rook"]]);
  const after = apply(s, castlesFrom(s, 5, 1)[0]);
  const round = decode(encode(after));
  assert.deepEqual(round.castledKingCols.white, [5],
    "or the right comes back when a match is reloaded");
});

check("§9", "who may still castle is part of the position", () => {
  const s = pos([[5, 1, "white", "king"], [8, 1, "white", "rook"]]);
  const spent = { ...s, castledKingCols: { white: [5], black: [] } };
  assert.notEqual(positionKey(s), positionKey(spent),
    "two positions differing only in castling rights are different positions");
});

check("§8", "castling has no attacked-square restriction", () => {
  // A black rook bearing down on column 6 and 7 does not prevent it:
  // §8 removed check, and a king may walk into an attacked square on
  // any ordinary move.
  const s = pos([
    [5, 1, "white", "king"], [8, 1, "white", "rook"], [7, 8, "black", "rook"],
  ]);
  assert.equal(castlesFrom(s, 5, 1).length, 1,
    "dropping the clause was the recorded decision, not an oversight");
});

check("§9", "the opening position offers no castling", () => {
  // Both kings are walled in by their own pieces on the back row.
  const s = initial();
  for (const c of KING_HOME_COLS) {
    assert.equal(castlesFrom(s, c, 1).length, 0,
      "there is a bishop beside every king at the start");
  }
});


check("§7", "a pawn that has just double-stepped can be taken in passing", () => {
  const s = pos([[5, 5, "white", "pawn"], [6, 7, "black", "pawn"]], "black");
  const dbl = movesFrom(s, 6, 7).find((m) => m.to.row === 5);
  assert.ok(dbl, "black must be able to double-step from row 7");
  const after = apply(s, dbl);
  const ep = legalMoves(after).find(
    (m) => m.from.col === 5 && m.from.row === 5 && m.to.col === 6 && m.to.row === 6,
  );
  assert.ok(ep, "the white pawn must be able to capture in passing");
  assert.ok(ep.enPassantVictim, "the move must record the victim's square");
  assert.deepEqual(
    { col: ep.enPassantVictim.col, row: ep.enPassantVictim.row },
    { col: 6, row: 5 },
    "the captured pawn is beside the taker, not on the destination",
  );
  const done = apply(after, ep);
  assert.equal(at(done, 6, 5), null, "the double-stepped pawn must be removed");
  assert.equal(at(done, 6, 6).color, "white", "the taker lands behind it");
  assert.equal(at(done, 5, 5), null, "and has left its own square");
});

check("§7", "the chance expires after one ply", () => {
  const s = pos([
    [5, 5, "white", "pawn"], [6, 7, "black", "pawn"],
    [1, 1, "white", "king"], [14, 8, "black", "king"],
  ], "black");
  const dbl = movesFrom(s, 6, 7).find((m) => m.to.row === 5);
  const after = apply(s, dbl);
  // White plays something else; the window must close.
  const elsewhere = legalMoves(after).find((m) => m.from.col === 1 && m.from.row === 1);
  assert.ok(elsewhere, "white needs an unrelated move for this check");
  const later = apply(after, elsewhere);
  const black = legalMoves(later).find((m) => m.enPassantVictim);
  assert.ok(!black, "no en-passant capture may survive into a later ply");
  assert.equal(later.enPassant, undefined, "the target square must be cleared");
});

check("§7", "only a pawn beside the double-stepped pawn may take it", () => {
  // A white pawn two files away must not be offered the capture.
  const s = pos([[2, 5, "white", "pawn"], [6, 7, "black", "pawn"]], "black");
  const dbl = movesFrom(s, 6, 7).find((m) => m.to.row === 5);
  const after = apply(s, dbl);
  assert.ok(
    !legalMoves(after).some((m) => m.enPassantVictim),
    "a distant pawn cannot capture in passing",
  );
});

check("§7", "en passant survives a round trip through the wire format", () => {
  const s = pos([[5, 5, "white", "pawn"], [6, 7, "black", "pawn"]], "black");
  const dbl = movesFrom(s, 6, 7).find((m) => m.to.row === 5);
  const after = apply(s, dbl);
  const round = decode(encode(after));
  assert.deepEqual(round.enPassant, after.enPassant, "the target square must survive encoding");
  assert.ok(
    legalMoves(round).some((m) => m.enPassantVictim),
    "the capture must still be legal after a round trip",
  );
});

/* ------------------------------ report ----------------------------- */

if (gaps.length) {
  console.log("\n  Open against content/rules/imperial-kings.md:");
  for (const g of gaps) console.log(`   · ${g.section} ${g.name}\n     ${g.detail}\n`);
}
if (!process.exitCode) {
  console.log(`imperial-kings: ${checks} rule checks passed, ${gaps.length} open`);
}
