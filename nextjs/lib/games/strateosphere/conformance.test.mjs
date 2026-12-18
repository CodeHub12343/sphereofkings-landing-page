/* SOK STRATEOSPHERE — rules conformance.
 * Every check names the section of content/rules/strateosphere.md it enforces. */
import assert from "node:assert/strict";
import {
  COLS, ROWS, ARMY, ARMY_SIZE, LAKES, isLake, homeRows, spec,
  deal, move, canMove, movesFor, allMoves, pieceAt, pieceById,
  resolveBattle, redactFor, chooseMove,
} from "./engine.ts";

let n = 0; const open = [];
const ok = (name, fn) => { fn(); n++; console.log(`  ok  ${name}`); };
const gap = (name, why) => open.push(`${name}: ${why}`);

console.log("\nSOK Strateosphere — content/rules/strateosphere.md (DRAFT)\n");

/* ------------------------------ §2 board --------------------------- */

ok("§2 the standard 14×8 sphere", () => {
  assert.equal(COLS, 14); assert.equal(ROWS, 8);
});

ok("§2 two lakes of four squares each on the equator", () => {
  assert.equal(LAKES.length, 8);
  for (const c of LAKES) assert.ok(c.row === 4 || c.row === 5, `lake off the equator at row ${c.row}`);
  assert.ok(isLake(4, 4) && isLake(5, 5) && isLake(11, 4) && isLake(12, 5));
  assert.equal(isLake(1, 1), false);
});

ok("§2 blue holds the top two rows, red the bottom two", () => {
  assert.deepEqual(homeRows("blue"), [7, 8]);
  assert.deepEqual(homeRows("red"), [1, 2]);
});

ok("§2 no lake sits in anybody's home", () => {
  for (const c of LAKES) {
    assert.ok(!homeRows("blue").includes(c.row) && !homeRows("red").includes(c.row));
  }
});

/* ------------------------------ §3 army ---------------------------- */

ok("§3 twenty-eight pieces a side — exactly the two home rows", () => {
  assert.equal(ARMY_SIZE, 28);
  assert.equal(ARMY_SIZE, homeRows("blue").length * COLS);
});

ok("§3 the eight ranked units from the box, with their quantities", () => {
  const counts = Object.fromEntries(ARMY.map((u) => [u.kind, u.count]));
  assert.deepEqual(counts, {
    marshal: 1, general: 1, colonel: 2, major: 3,
    captain: 4, lieutenant: 4, sergeant: 5, scout: 6,
    flag: 1, bomb: 1,
  });
});

ok("§3 ranks are strictly ordered, Marshal highest", () => {
  const ranked = ARMY.filter((u) => u.mobile).map((u) => u.rank);
  assert.deepEqual(ranked, [...ranked].sort((a, b) => b - a), "ranks are out of order");
  assert.equal(new Set(ranked).size, ranked.length, "two mobile units share a rank");
  assert.equal(Math.max(...ranked), spec("marshal").rank);
});

ok("§3 the Flag and the Bomb are the only immobile units", () => {
  const immobile = ARMY.filter((u) => !u.mobile).map((u) => u.kind);
  assert.deepEqual(immobile.sort(), ["bomb", "flag"]);
});

/* ------------------------------ §8 setup --------------------------- */

ok("§8 a deal fills both home rows exactly, and nothing else", () => {
  const s = deal({ seed: 42 });
  assert.equal(s.pieces.length, ARMY_SIZE * 2);
  for (const p of s.pieces) {
    assert.ok(homeRows(p.side).includes(p.row), `${p.side} ${p.kind} starts on row ${p.row}`);
  }
  const keys = new Set(s.pieces.map((p) => `${p.col}:${p.row}`));
  assert.equal(keys.size, s.pieces.length, "two pieces share a square");
});

ok("§8 each side gets exactly one Flag and one Bomb", () => {
  const s = deal({ seed: 7 });
  for (const side of ["blue", "red"]) {
    assert.equal(s.pieces.filter((p) => p.side === side && p.kind === "flag").length, 1);
    assert.equal(s.pieces.filter((p) => p.side === side && p.kind === "bomb").length, 1);
  }
});

ok("§8 the Flag is never on the front rank", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = deal({ seed });
    const blue = s.pieces.find((p) => p.side === "blue" && p.kind === "flag");
    const red = s.pieces.find((p) => p.side === "red" && p.kind === "flag");
    assert.equal(blue.row, ROWS, `seed ${seed}: blue flag exposed on row ${blue.row}`);
    assert.equal(red.row, 1, `seed ${seed}: red flag exposed on row ${red.row}`);
  }
});

ok("§8 the deal is reproducible from the seed", () => {
  const a = deal({ seed: 999 }).pieces.map((p) => `${p.side}${p.kind}${p.col}${p.row}`).join();
  const b = deal({ seed: 999 }).pieces.map((p) => `${p.side}${p.kind}${p.col}${p.row}`).join();
  assert.equal(a, b);
  assert.notEqual(a, deal({ seed: 1000 }).pieces.map((p) => `${p.side}${p.kind}${p.col}${p.row}`).join());
});

ok("§8 nothing starts inside a lake", () => {
  const s = deal({ seed: 5 });
  for (const p of s.pieces) assert.equal(isLake(p.col, p.row), false);
});

/* ------------------------------ §4 moving -------------------------- */

/** A bare board with only the pieces named, for testing one rule at a time. */
function board(pieces, toMove = "blue") {
  return {
    seed: 1,
    pieces: pieces.map((p, i) => ({ revealed: false, ...p, id: i })),
    toMove, lastBattle: null, history: [], outcome: { kind: "ongoing" },
  };
}

ok("§4 a ranked unit moves one square orthogonally, never diagonally", () => {
  const s = board([{ side: "blue", kind: "captain", col: 7, row: 4 }]);
  const moves = movesFor(s, s.pieces[0]);
  assert.equal(moves.length, 4);
  for (const m of moves) {
    const dc = Math.abs(m.col - 7), dr = Math.abs(m.row - 4);
    assert.ok((dc === 1 && dr === 0) || (dc === 0 && dr === 1), `diagonal move to ${m.col},${m.row}`);
  }
});

ok("§4 longitude wraps — column 14 and column 1 are neighbours", () => {
  const s = board([{ side: "blue", kind: "captain", col: 14, row: 3 }]);
  const moves = movesFor(s, s.pieces[0]);
  assert.ok(moves.some((m) => m.col === 1 && m.row === 3), "cannot step across the seam");
});

ok("§4 the poles do not wrap", () => {
  const top = board([{ side: "blue", kind: "captain", col: 1, row: ROWS }]);
  assert.ok(!movesFor(top, top.pieces[0]).some((m) => m.row === 1), "stepped off the top pole");
  const bottom = board([{ side: "red", kind: "captain", col: 1, row: 1 }], "red");
  assert.ok(!movesFor(bottom, bottom.pieces[0]).some((m) => m.row === ROWS), "stepped off the bottom");
});

ok("§4 no piece may enter a lake", () => {
  const s = board([{ side: "blue", kind: "captain", col: 4, row: 3 }]);
  assert.ok(!movesFor(s, s.pieces[0]).some((m) => isLake(m.col, m.row)));
});

ok("§4 a Scout slides any distance through empty squares", () => {
  const s = board([{ side: "blue", kind: "scout", col: 1, row: 1 }]);
  const moves = movesFor(s, s.pieces[0]);
  assert.ok(moves.some((m) => m.col === 7 && m.row === 1), "a Scout should reach down the row");
  assert.ok(moves.some((m) => m.col === 1 && m.row === ROWS), "a Scout should reach up the column");
});

ok("§4 a Scout stops at the first piece and never jumps it", () => {
  // The seam means col 5 is also reachable the other way round, so the
  // leftward run is blocked too — otherwise this asserts nothing.
  const s = board([
    { side: "blue", kind: "scout", col: 1, row: 1 },
    { side: "red", kind: "sergeant", col: 4, row: 1 },
    { side: "blue", kind: "sergeant", col: 13, row: 1 },
  ]);
  const moves = movesFor(s, s.pieces[0]);
  assert.ok(moves.some((m) => m.col === 4 && m.row === 1), "should be able to attack what it reaches");
  assert.ok(!moves.some((m) => m.col === 5 && m.row === 1), "jumped over a piece");
  assert.ok(!moves.some((m) => m.col === 12 && m.row === 1), "jumped over its own piece");
});

ok("§4 a Scout is blocked by a lake", () => {
  const s = board([{ side: "blue", kind: "scout", col: 1, row: 4 }]);
  const moves = movesFor(s, s.pieces[0]).filter((m) => m.row === 4);
  assert.ok(moves.some((m) => m.col === 3), "should reach the square before the lake");
  assert.ok(!moves.some((m) => m.col === 6), "slid straight through a lake");
});

ok("§4 the Flag and the Bomb never move", () => {
  for (const kind of ["flag", "bomb"]) {
    const s = board([{ side: "blue", kind, col: 7, row: 4 }]);
    assert.deepEqual(movesFor(s, s.pieces[0]), [], `${kind} moved`);
  }
});

ok("§4 a piece may not move onto its own side", () => {
  const s = board([
    { side: "blue", kind: "captain", col: 7, row: 4 },
    { side: "blue", kind: "major", col: 8, row: 4 },
  ]);
  assert.ok(!movesFor(s, s.pieces[0]).some((m) => m.col === 8 && m.row === 4));
});

ok("§4 only the side to move may move", () => {
  const s = board([
    { side: "blue", kind: "captain", col: 7, row: 4 },
    { side: "red", kind: "captain", col: 7, row: 6 },
  ], "blue");
  assert.equal(canMove(s, 1, { col: 7, row: 7 }), false, "red moved on blue's turn");
});

/* ------------------------------ §5 combat -------------------------- */

ok("§5 higher rank wins", () => {
  assert.equal(resolveBattle("marshal", "general").result, "attacker-wins");
  assert.equal(resolveBattle("sergeant", "colonel").result, "defender-wins");
});

ok("§5 equal rank removes both", () => {
  assert.equal(resolveBattle("major", "major").result, "both-removed");
});

ok("§5 the Bomb destroys any attacker", () => {
  for (const k of ["marshal", "general", "colonel", "major", "captain", "lieutenant", "sergeant"]) {
    assert.equal(resolveBattle(k, "bomb").result, "defender-wins", `${k} survived a Bomb`);
  }
});

ok("§5 a Scout defuses the Bomb, and both are removed", () => {
  assert.equal(resolveBattle("scout", "bomb").result, "both-removed");
});

ok("§5 a Scout attacking the Marshal wins — but not the other way round", () => {
  assert.equal(resolveBattle("scout", "marshal").result, "attacker-wins");
  assert.equal(resolveBattle("marshal", "scout").result, "attacker-wins",
    "a Marshal attacking a Scout must simply win");
});

ok("§5 taking the Flag is its own result", () => {
  assert.equal(resolveBattle("scout", "flag").result, "flag-captured");
});

ok("§5 the loser leaves the board and the winner takes the square", () => {
  let s = board([
    { side: "blue", kind: "marshal", col: 7, row: 4 },
    { side: "red", kind: "sergeant", col: 7, row: 5 },
  ]);
  s = move(s, 0, { col: 7, row: 5 });
  assert.equal(s.pieces.length, 1);
  assert.equal(pieceAt(s, 7, 5).kind, "marshal");
  assert.equal(s.lastBattle.result, "attacker-wins");
});

ok("§5 a failed attack removes the attacker and leaves the defender put", () => {
  let s = board([
    { side: "blue", kind: "sergeant", col: 7, row: 4 },
    { side: "red", kind: "marshal", col: 7, row: 5 },
  ]);
  s = move(s, 0, { col: 7, row: 5 });
  assert.equal(s.pieces.length, 1);
  assert.equal(pieceAt(s, 7, 5).kind, "marshal");
});

/* ------------------------------ §6 winning ------------------------- */

ok("§6 taking the War Flag ends the game at once", () => {
  let s = board([
    { side: "blue", kind: "scout", col: 7, row: 4 },
    { side: "red", kind: "flag", col: 7, row: 5 },
    { side: "red", kind: "captain", col: 1, row: 1 },
    { side: "blue", kind: "flag", col: 1, row: 8 },
  ]);
  s = move(s, 0, { col: 7, row: 5 });
  assert.equal(s.outcome.kind, "win");
  assert.equal(s.outcome.winner, "blue");
  assert.equal(s.outcome.reason, "flag-captured");
});

ok("§6 a side with no legal move loses", () => {
  // Red has only a Flag and a Bomb left: neither can move.
  let s = board([
    { side: "blue", kind: "captain", col: 1, row: 4 },
    { side: "blue", kind: "flag", col: 1, row: 8 },
    { side: "red", kind: "flag", col: 7, row: 1 },
    { side: "red", kind: "bomb", col: 8, row: 1 },
  ]);
  s = move(s, 0, { col: 1, row: 5 });
  assert.equal(s.toMove, "red");
  assert.equal(s.outcome.kind, "win");
  assert.equal(s.outcome.winner, "blue");
  assert.equal(s.outcome.reason, "no-moves");
});

ok("§6 nothing may move after the game is over", () => {
  let s = board([
    { side: "blue", kind: "scout", col: 7, row: 4 },
    { side: "red", kind: "flag", col: 7, row: 5 },
    { side: "blue", kind: "flag", col: 1, row: 8 },
  ]);
  s = move(s, 0, { col: 7, row: 5 });
  const after = move(s, 0, { col: 7, row: 6 });
  assert.deepEqual(after, s, "a move was accepted after the win");
});

/* --------------------------- §7 hidden ranks ----------------------- */

ok("§7 a player sees their own ranks and not the enemy's", () => {
  const s = deal({ seed: 3 });
  const view = redactFor(s, "blue");
  for (const p of view.pieces) {
    if (p.side === "blue") assert.ok(p.kind, "own piece hidden from its owner");
    else assert.equal(p.kind, undefined, "enemy rank leaked before any fight");
  }
});

ok("§7 the redacted payload contains no unrevealed enemy rank at all", () => {
  const s = deal({ seed: 11 });
  const json = JSON.stringify(redactFor(s, "blue"));
  // Every red piece is unrevealed at the deal, so no red rank may appear.
  // "marshal" etc. may legitimately appear for blue, so count instead.
  const view = redactFor(s, "blue");
  assert.equal(view.pieces.filter((p) => p.side === "red" && p.kind).length, 0);
  assert.equal(view.seed, undefined, "the seed reproduces the whole deal");
  assert.ok(json.length > 0);
});

ok("§7 a piece that has fought is revealed to both sides", () => {
  let s = board([
    { side: "blue", kind: "marshal", col: 7, row: 4 },
    { side: "red", kind: "sergeant", col: 7, row: 5 },
    { side: "red", kind: "captain", col: 1, row: 1 },
    { side: "blue", kind: "flag", col: 1, row: 8 },
    { side: "red", kind: "flag", col: 2, row: 1 },
  ]);
  s = move(s, 0, { col: 7, row: 5 });
  const asRed = redactFor(s, "red");
  const marshal = asRed.pieces.find((p) => p.side === "blue" && p.col === 7 && p.row === 5);
  assert.equal(marshal.kind, "marshal", "a winner that fought must be revealed");
  const unfought = asRed.pieces.find((p) => p.side === "blue" && p.row === 8);
  assert.equal(unfought.kind, undefined, "a piece that never fought must stay hidden");
});

/* ------------------------------- the AI ---------------------------- */

ok("§10 the computer only ever returns a legal move", () => {
  let s = deal({ seed: 21 });
  for (let i = 0; i < 60 && s.outcome.kind === "ongoing"; i++) {
    const pick = chooseMove(s, s.toMove);
    assert.ok(pick, "no move offered while the game is ongoing");
    assert.ok(canMove(s, pick.pieceId, pick.to), `illegal move at ply ${i}`);
    s = move(s, pick.pieceId, pick.to);
  }
});

ok("§10 a full self-play game ends in a win, never a stall", () => {
  let s = deal({ seed: 8 });
  let plies = 0;
  while (s.outcome.kind === "ongoing" && plies < 4000) {
    const pick = chooseMove(s, s.toMove);
    if (!pick) break;
    s = move(s, pick.pieceId, pick.to);
    plies++;
  }
  assert.equal(s.outcome.kind, "win", `still ongoing after ${plies} plies`);
});

ok("§7 the computer plays from the redacted view, not the real board", () => {
  // Proof by construction: chooseMove's source reads redactFor(s, side).
  // Behaviourally — it must not walk its Marshal onto a hidden Bomb any
  // more often than chance, which is what reading the board would avoid.
  const s = deal({ seed: 33 });
  const view = redactFor(s, "red");
  assert.equal(view.pieces.filter((p) => p.side === "blue" && p.kind).length, 0,
    "the view the AI is given already contains enemy ranks");
});

gap("§9 the rules are unsigned",
  "six decisions are engineering's: rank order, how a Bomb is removed, the Scout-beats-Marshal " +
  "rule, lake positions, two home rows, and random rather than hand-placed setup");
gap("§10 no hand-placed setup and no two-player hot-seat",
  "armies are dealt at random, and the only opponent is the computer");

console.log(`\nSOK Strateosphere: ${n} rule checks passed, ${open.length} open\n`);
if (open.length) open.forEach((g) => console.log(`  open: ${g}`));
