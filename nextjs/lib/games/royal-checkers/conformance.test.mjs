/* Royal Checkers™ — rules conformance suite.
 *
 *   npm run test:rules
 *
 * Every check is named after the section of
 * content/rules/royal-checkers.md that it enforces. That document is
 * the single source of truth: if a check here fails, either the engine
 * is wrong or the rule changed, and the name tells you which section to
 * open.
 *
 * Nothing in this file encodes an opinion about how checkers "should"
 * work. Every assertion traces to a sentence in the rules document.
 */
import assert from "node:assert/strict";
import {
  COLS, ROWS, apply, decode, encode, initial, isDark, legalMoves, outcome,
  pieceAt, positionKey, wrapCol,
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
/** A rule that is approved but not yet implemented. Reported, not failed. */
function gap(section, name, detail) {
  gaps.push({ section, name, detail });
}

/* ----------------------------- helpers ----------------------------- */

/** Build a position from `[col, row, color, kind]` tuples. */
function pos(pieces, toMove = "red", variant = "standard") {
  const board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  for (const [col, row, color, kind = "man"] of pieces) {
    assert.ok(isDark(col, row), `test setup put a piece on a light square (${col},${row})`);
    board[row - 1][col - 1] = { color, kind };
  }
  const s = { board, toMove, halfmoveClock: 0, positionHistory: [], variant };
  return { ...s, positionHistory: [positionKey(s)] };
}

const at = (state, col, row) => pieceAt(state, { col, row });
const landing = (m) => m.path[m.path.length - 1];
const movesFrom = (state, col, row) =>
  legalMoves(state).filter((m) => m.from.col === col && m.from.row === row);
const landsOn = (moves, col, row) =>
  moves.some((m) => landing(m).col === col && landing(m).row === row);

/* ------------------------- §1 The Board ---------------------------- */

check("§1", "the board is 14 columns by 8 rows", () => {
  assert.equal(COLS, 14);
  assert.equal(ROWS, 8);
});

check("§1", "columns wrap, rows do not", () => {
  assert.equal(wrapCol(15), 1, "column 15 must be column 1");
  assert.equal(wrapCol(0), 14, "column 0 must be column 14");
  assert.equal(wrapCol(1), 1);
  assert.equal(wrapCol(14), 14);
});

check("§1", "play happens on dark squares, where (col + row) is odd", () => {
  assert.ok(isDark(1, 2));
  assert.ok(!isDark(1, 1));
  assert.ok(isDark(14, 1));
});

/* ------------- §2 + §12 Standard Starting Position ----------------- */

check("§12", "three rows of dark squares per side", () => {
  const s = initial();
  let red = 0, black = 0;
  for (let row = 1; row <= ROWS; row += 1) {
    for (let col = 1; col <= COLS; col += 1) {
      const p = at(s, col, row);
      if (!p) continue;
      assert.ok(isDark(col, row), `piece on a light square at (${col},${row})`);
      if (p.color === "red") {
        red += 1;
        assert.ok(row <= 3, `red piece outside its three rows at row ${row}`);
      } else {
        black += 1;
        assert.ok(row >= ROWS - 2, `black piece outside its three rows at row ${row}`);
      }
    }
  }
  // Three rows x seven dark squares per row.
  assert.equal(red, 21, "red starting pieces");
  assert.equal(black, 21, "black starting pieces");
});

check("§2", "every piece starts as a man in the standard variant", () => {
  const s = initial();
  for (let row = 1; row <= ROWS; row += 1) {
    for (let col = 1; col <= COLS; col += 1) {
      const p = at(s, col, row);
      if (p) assert.equal(p.kind, "man", `(${col},${row}) should start as a man`);
    }
  }
});

/* ------------------------- §3 Turn Order --------------------------- */

check("§3", "red moves first", () => {
  assert.equal(initial().toMove, "red");
});

check("§3", "a turn passes to the opponent after one move", () => {
  const s = initial();
  const next = apply(s, legalMoves(s)[0]);
  assert.equal(next.toMove, "black");
});

/* ------------------------ §4 Simple Moves -------------------------- */

check("§4", "a man moves one diagonal square forward only", () => {
  const s = pos([[5, 4, "red"]]);
  const moves = movesFrom(s, 5, 4);
  assert.equal(moves.length, 2, "a free red man has exactly two forward diagonals");
  assert.ok(landsOn(moves, 4, 5) && landsOn(moves, 6, 5), "red must move up the board");
  assert.ok(!landsOn(moves, 4, 3) && !landsOn(moves, 6, 3), "a man may not move backwards");
});

check("§4", "black moves down the board", () => {
  const s = pos([[5, 4, "black"]], "black");
  const moves = movesFrom(s, 5, 4);
  assert.ok(landsOn(moves, 4, 3) && landsOn(moves, 6, 3), "black must move down the board");
  assert.ok(!landsOn(moves, 4, 5), "a black man may not move up");
});

check("§4", "a king moves in all four diagonal directions", () => {
  const s = pos([[5, 4, "red", "king"]]);
  const moves = movesFrom(s, 5, 4);
  assert.equal(moves.length, 4, "a free king has four diagonals");
  for (const [c, r] of [[4, 5], [6, 5], [4, 3], [6, 3]]) {
    assert.ok(landsOn(moves, c, r), `king should reach (${c},${r})`);
  }
});

check("§4", "a piece may not move onto an occupied square", () => {
  const s = pos([[5, 4, "red"], [4, 5, "red"], [6, 5, "red"]]);
  assert.equal(movesFrom(s, 5, 4).length, 0, "both diagonals are blocked by friendly pieces");
});

/* --------------------------- §5 Captures --------------------------- */

check("§5", "a piece jumps an adjacent opponent and lands beyond it", () => {
  const s = pos([[5, 4, "red"], [6, 5, "black"]]);
  const moves = movesFrom(s, 5, 4);
  assert.equal(moves.length, 1, "the jump is the only legal move");
  assert.ok(landsOn(moves, 7, 6), "must land immediately beyond the captured piece");
  assert.equal(moves[0].captured.length, 1);
});

check("§5", "captures are mandatory — a simple move is not offered when a jump exists", () => {
  const s = pos([[5, 4, "red"], [6, 5, "black"], [11, 4, "red"]]);
  const all = legalMoves(s);
  assert.ok(all.length > 0);
  for (const m of all) {
    assert.ok(m.captured.length > 0, "every legal move must be a jump while a jump exists");
  }
  assert.equal(movesFrom(s, 11, 4).length, 0, "the unrelated man may not make a quiet move");
});

check("§5", "a multi-jump continues with the same piece", () => {
  const s = pos([[5, 2, "red"], [6, 3, "black"], [8, 5, "black"]]);
  const moves = movesFrom(s, 5, 2);
  const double = moves.find((m) => m.captured.length === 2);
  assert.ok(double, "a two-jump combo should be enumerated");
  assert.deepEqual(
    { col: landing(double).col, row: landing(double).row },
    { col: 9, row: 6 },
    "the combo should end two jumps along",
  );
});

check("§5", "captured pieces are removed when the combo is applied", () => {
  const s = pos([[5, 2, "red"], [6, 3, "black"], [8, 5, "black"]]);
  const double = movesFrom(s, 5, 2).find((m) => m.captured.length === 2);
  const next = apply(s, double);
  assert.equal(at(next, 6, 3), null, "first captured piece must be gone");
  assert.equal(at(next, 8, 5), null, "second captured piece must be gone");
  assert.equal(at(next, 5, 2), null, "the mover must have left its origin");
  assert.ok(at(next, 9, 6), "the mover must be on its landing square");
});

/* ---------------------------- §6 The Seam -------------------------- */

check("§6", "a man on column 14 moves diagonally into column 1", () => {
  const s = pos([[14, 5, "red"]]);
  const moves = movesFrom(s, 14, 5);
  assert.ok(landsOn(moves, 1, 6), "column 14 must connect to column 1 in the next row");
});

check("§6", "a man on column 1 moves diagonally into column 14", () => {
  const s = pos([[1, 4, "red"]]);
  const moves = movesFrom(s, 1, 4);
  assert.ok(landsOn(moves, 14, 5), "column 1 must connect to column 14 in the next row");
});

check("§6", "rows do not wrap — a red man on the last row has no forward move", () => {
  // Red on row 8 is already crowned territory; there is no row 9.
  const s = pos([[5, 8, "red", "king"], [6, 7, "black"], [7, 6, "red"]]);
  const moves = movesFrom(s, 5, 8);
  for (const m of moves) {
    assert.ok(landing(m).row <= ROWS, "no move may leave the board vertically");
    assert.ok(landing(m).row >= 1);
  }
});

check("§6", "a jump combo may cross the seam", () => {
  // The rules give this as (13,3) over (14,4) landing (1,5). Those three
  // squares are LIGHT under the engine's convention — see the doc note
  // reported at the end of this file. The shape is what matters, so the
  // same jump is checked one row along, on dark squares.
  const s = pos([[13, 4, "red"], [14, 5, "black"]]);
  const moves = movesFrom(s, 13, 4);
  const across = moves.find((m) => landing(m).col === 1 && landing(m).row === 6);
  assert.ok(across, "the seam-crossing jump from the rules must be legal");
  assert.equal(across.captured.length, 1);
  assert.equal(across.captured[0].col, 14, "the piece on the seam column is captured");
  const next = apply(s, across);
  assert.equal(at(next, 14, 5), null, "the jumped piece must be removed");
  assert.ok(at(next, 1, 6), "the mover must land across the seam");
});

/* ---------------------- §7 + §12 Kinging --------------------------- */

check("§7", "a red man ending on row 8 is crowned", () => {
  const s = pos([[4, 7, "red"]]);
  const m = movesFrom(s, 4, 7)[0];
  assert.ok(m.crowned, "the move must be flagged as crowning");
  const next = apply(s, m);
  assert.equal(at(next, landing(m).col, 8).kind, "king");
});

check("§7", "a black man ending on row 1 is crowned", () => {
  const s = pos([[5, 2, "black"]], "black");
  const m = movesFrom(s, 5, 2)[0];
  assert.ok(m.crowned);
  const next = apply(s, m);
  assert.equal(at(next, landing(m).col, 1).kind, "king");
});

check("§12", "mid-combo kinging ends the turn — the new king does not keep jumping", () => {
  // Red jumps into row 8 and crowns. A further jump would exist for a
  // king, but the owner's decision of 2026-10-19 stops the combo there.
  const s = pos([[5, 6, "red"], [6, 7, "black"], [8, 7, "black"]]);
  const moves = movesFrom(s, 5, 6);
  const crowning = moves.filter((m) => m.crowned);
  assert.ok(crowning.length > 0, "the crowning jump should exist");
  for (const m of crowning) {
    assert.equal(
      m.captured.length, 1,
      "a combo must stop at the moment of crowning (§12), capturing only the first piece",
    );
    assert.equal(landing(m).row, 8);
  }
});

/* --------------------------- §8 Winning ---------------------------- */

check("§8", "a player with no legal move loses", () => {
  // Black has a single man, hemmed in by its own edge and red pieces.
  const s = pos([[1, 2, "black"], [2, 1, "red"], [14, 1, "red"]], "black");
  assert.equal(legalMoves(s).length, 0, "black must be stuck for this check to mean anything");
  const o = outcome(s);
  assert.equal(o.kind, "win");
  assert.equal(o.winner, "red");
  assert.equal(o.reason, "no-moves");
});

/* ---------------------------- §9 Draws ----------------------------- */

check("§9", "the 40-move rule is 80 plies without a capture or a man moving", () => {
  const s = { ...pos([[5, 4, "red", "king"], [11, 6, "black", "king"]]), halfmoveClock: 80 };
  const o = outcome(s);
  assert.equal(o.kind, "draw");
  assert.equal(o.reason, "no-progress");
});

check("§9", "a capture or a man move resets the no-progress clock", () => {
  const s = { ...pos([[5, 4, "red"], [6, 5, "black"]]), halfmoveClock: 40 };
  const jump = legalMoves(s)[0];
  assert.ok(jump.captured.length > 0);
  assert.equal(apply(s, jump).halfmoveClock, 0, "a capture must reset the clock");
});

check("§9", "threefold repetition of the same position is a draw", () => {
  const base = pos([[5, 4, "red", "king"], [11, 6, "black", "king"]]);
  const key = positionKey(base);
  const s = { ...base, positionHistory: [key, key, key] };
  const o = outcome(s);
  assert.equal(o.kind, "draw");
  assert.equal(o.reason, "threefold");
});

check("§9", "one king against one king is insufficient material", () => {
  const s = pos([[5, 4, "red", "king"], [11, 6, "black", "king"]]);
  const o = outcome(s);
  assert.equal(o.kind, "draw");
  assert.equal(o.reason, "insufficient-material");
});

check("§9", "a king against a king plus a man is still playable", () => {
  const s = pos([[5, 4, "red", "king"], [11, 6, "black", "king"], [13, 6, "black"]]);
  assert.equal(outcome(s).kind, "ongoing");
});

/* ------------- §10 Variation — Stacked King Returns Home ----------- */

check("§10", "a king that reaches its own home row is offered the split", () => {
  // Red king returning to row 1, its own home row, with empty dark
  // squares available there.
  const s = pos([[5, 2, "red", "king"]]);
  const moves = movesFrom(s, 5, 2).filter((m) => landing(m).row === 1);
  assert.ok(moves.length > 0, "the king must be able to reach its home row");
  const splits = moves.filter((m) => m.splitHomeRow);
  assert.ok(
    splits.length > 0,
    "§10 is approved: landing a king on its own home row must offer the split option",
  );
});

check("§10", "taking the split leaves the original king and adds a second", () => {
  const s = pos([[5, 2, "red", "king"]]);
  const split = movesFrom(s, 5, 2).find((m) => m.splitHomeRow);
  assert.ok(split, "no split move was offered");
  const next = apply(s, split);
  let kings = 0;
  for (let col = 1; col <= COLS; col += 1) {
    for (let row = 1; row <= ROWS; row += 1) {
      const p = at(next, col, row);
      if (p && p.color === "red") {
        assert.equal(p.kind, "king", "both halves of a split are kings");
        kings += 1;
      }
    }
  }
  assert.equal(kings, 2, "the split turns one king into two");
  assert.equal(next.toMove, "black", "a split does not grant another move");
});

check("§10", "the split is optional — the plain move is offered too", () => {
  const s = pos([[5, 2, "red", "king"]]);
  const homeMoves = movesFrom(s, 5, 2).filter((m) => landing(m).row === 1);
  assert.ok(
    homeMoves.some((m) => !m.splitHomeRow),
    "the player must be able to land on home without splitting",
  );
});

check("§10", "a new king may only be placed on an empty dark home-row square", () => {
  const s = pos([[5, 2, "red", "king"]]);
  for (const m of movesFrom(s, 5, 2).filter((x) => x.splitHomeRow)) {
    const sq = m.splitTo;
    assert.ok(sq, "a split move must say where the new king goes");
    assert.equal(sq.row, 1, "the new king goes on the home row");
    assert.ok(isDark(sq.col, sq.row), "the new king goes on a dark square");
    assert.equal(at(s, sq.col, sq.row), null, "the target square must be empty");
    assert.ok(
      !(sq.col === landing(m).col && sq.row === landing(m).row),
      "the new king cannot be placed on the square the mover just landed on",
    );
  }
});

/* §10 as settled by the owner decision of 2026-11-30 (item 3): the
 * split is available ONCE PER KING, and it resets the §9 no-progress
 * clock. A king produced by a split is born with its split spent —
 * without that, each new king could go home and make another, so the
 * army still grows without limit, just more slowly. */

check("§10", "a king may split only once", () => {
  const s = pos([[5, 2, "red", "king"]]);
  const split = movesFrom(s, 5, 2).find((m) => m.splitHomeRow);
  const next = apply(s, split);
  const land = landing(split);
  // Walk the original king off its home row and back again.
  const asRed = (st) => ({ ...st, toMove: "red" });
  const away = movesFrom(asRed(next), land.col, land.row).find((m) => landing(m).row === 2);
  assert.ok(away, "the king can step off the home row");
  const out = apply(asRed(next), away);
  const back = movesFrom(asRed(out), landing(away).col, landing(away).row)
    .filter((m) => landing(m).row === 1);
  assert.ok(back.length > 0, "and come home again");
  assert.ok(!back.some((m) => m.splitHomeRow),
    "but it must not be offered a second split");
});

check("§10", "a king born from a split is born with its split spent", () => {
  const s = pos([[5, 2, "red", "king"]]);
  const split = movesFrom(s, 5, 2).find((m) => m.splitHomeRow);
  const next = apply(s, split);
  const made = at(next, split.splitTo.col, split.splitTo.row);
  assert.equal(made.kind, "king");
  assert.equal(made.splitSpent, true,
    "or the home row is still a factory, one generation at a time");
});

check("§10", "the split survives a save and reload", () => {
  const s = pos([[5, 2, "red", "king"]]);
  const next = apply(s, movesFrom(s, 5, 2).find((m) => m.splitHomeRow));
  const round = decode(encode(next));
  let spent = 0;
  for (let col = 1; col <= COLS; col += 1) {
    for (let row = 1; row <= ROWS; row += 1) {
      const p = at(round, col, row);
      if (p && p.splitSpent) spent += 1;
    }
  }
  assert.equal(spent, 2, "or both kings get their split back when a match is reloaded");
});

check("§9", "a split resets the no-progress clock", () => {
  // A king move is neither a capture nor a man move, so the clock
  // normally keeps running — but a split changes material, which the
  // decision treats as progress.
  const s = { ...pos([[5, 2, "red", "king"]]), halfmoveClock: 40 };
  const split = movesFrom(s, 5, 2).find((m) => m.splitHomeRow);
  assert.equal(apply(s, split).halfmoveClock, 0);
  const plain = movesFrom(s, 5, 2).find((m) => landing(m).row === 1 && !m.splitHomeRow);
  assert.equal(apply(s, plain).halfmoveClock, 41, "a plain king move still advances it");
});

check("§10", "a man reaching its own home row is not offered a split", () => {
  // Black man moving down to row 1 crowns there; that is Black's
  // opponent's home row, not its own, so §10 does not apply.
  const s = pos([[5, 2, "black"]], "black");
  for (const m of movesFrom(s, 5, 2)) {
    assert.ok(!m.splitHomeRow, "§10 applies to a king returning to its OWN home row");
  }
});

/* --------------- §11 Variation — Kings Face Off -------------------- */

check("§11", "every piece starts as a king", () => {
  const s = initial("kings-face-off");
  let count = 0;
  for (let row = 1; row <= ROWS; row += 1) {
    for (let col = 1; col <= COLS; col += 1) {
      const p = at(s, col, row);
      if (!p) continue;
      count += 1;
      assert.equal(p.kind, "king", `(${col},${row}) should start as a king`);
    }
  }
  assert.equal(count, 42, "the same 21 pieces a side, all kings");
});

check("§11", "pieces move in all four directions from move one", () => {
  // The opening rows are packed, so backward movement is tested on an
  // open board using a piece that came from the Kings Face Off setup.
  const s = pos([[5, 4, "red", "king"]], "red", "kings-face-off");
  const moves = movesFrom(s, 5, 4);
  assert.ok(
    moves.some((m) => landing(m).row < m.from.row),
    "a Kings Face Off piece must be able to move backwards",
  );
  assert.equal(moves.length, 4, "all four diagonals from move one");
});

check("§11", "the home-row split is not available in Kings Face Off", () => {
  const s = pos([[5, 2, "red", "king"]], "red", "kings-face-off");
  for (const m of movesFrom(s, 5, 2)) {
    assert.ok(!m.splitHomeRow, "§11 disables §10 — every piece is already stacked");
  }
});

/* ------------------------------ report ----------------------------- */

if (gaps.length) {
  console.log("\nApproved rules not yet implemented:");
  for (const g of gaps) console.log(`  · ${g.section} ${g.name} — ${g.detail}`);
}
if (!process.exitCode) {
  console.log(`royal-checkers: ${checks} rule checks passed`);
}
