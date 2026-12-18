/* =================================================================== *
 * MindSphere Quest — rules conformance.
 *
 * Every check is named after the section of
 * content/rules/mindsphere-quest.md it enforces. That document is a
 * DRAFT awaiting owner sign-off, so this suite is what makes the draft
 * falsifiable: when the owner corrects a clause, a check here fails
 * and points at the line of engine that has to change.
 *
 * Run: npx tsx lib/games/mindsphere-quest/conformance.test.mjs
 * =================================================================== */
import assert from "node:assert/strict";
import {
  COLS, ROWS, SIZE_ROWS, SYMBOLS, PEEK_MS, MIN_PLAYERS, MAX_PLAYERS,
  isSocket, socketAddresses, socketCount, pairCount, socketId,
  deal, lift, resolve, outcome, canLift, liftBlocker, getSocket,
  pairsRemaining, perfectLifts, wastedLifts, redact,
} from "./engine.ts";

let n = 0;
const open = [];
const ok = (name, fn) => { fn(); n++; console.log(`  ok  ${name}`); };
const gap = (name, why) => { open.push(`${name}: ${why}`); };

console.log("\nMindSphere Quest — content/rules/mindsphere-quest.md (DRAFT)\n");

/* ------------------------------ §2 board --------------------------- */

ok("§2 the sphere is the same 14×8 mould as the other titles", () => {
  assert.equal(COLS, 14);
  assert.equal(ROWS, 8);
});

ok("§2 a socket sits on a dark cell — (col + row) odd", () => {
  assert.equal(isSocket(1, 2), true);
  assert.equal(isSocket(1, 1), false);
  assert.equal(isSocket(14, 1), true);
});

ok("§2 seven sockets per row", () => {
  for (let row = 1; row <= ROWS; row++) {
    let cells = 0;
    for (let col = 1; col <= COLS; col++) if (isSocket(col, row)) cells++;
    assert.equal(cells, 7, `row ${row}`);
  }
});

ok("§2 the three board sizes have the socket counts the table states", () => {
  assert.equal(socketCount("equator"), 14);
  assert.equal(socketCount("hemisphere"), 28);
  assert.equal(socketCount("full"), 56);
});

ok("§2 every size pairs exactly — no odd board is dealable", () => {
  for (const size of ["equator", "hemisphere", "full"]) {
    assert.equal(socketCount(size) % 2, 0, size);
    assert.equal(pairCount(size), socketCount(size) / 2);
  }
});

ok("§2 the full sphere uses every row", () => {
  assert.deepEqual(SIZE_ROWS.full, [1, ROWS]);
});

ok("§2 socket addresses are unique", () => {
  for (const size of ["equator", "hemisphere", "full"]) {
    const ids = socketAddresses(size).map((a) => socketId(a.col, a.row));
    assert.equal(new Set(ids).size, ids.length, size);
  }
});

/* ------------------------------ §3 deal ---------------------------- */

ok("§3 every symbol is on exactly two sockets", () => {
  for (const size of ["equator", "hemisphere", "full"]) {
    const s = deal({ size, seed: 7 });
    const counts = new Map();
    for (const x of s.sockets) counts.set(x.symbol, (counts.get(x.symbol) ?? 0) + 1);
    assert.equal(counts.size, pairCount(size), `${size}: wrong number of distinct symbols`);
    for (const [sym, c] of counts) assert.equal(c, 2, `${size}: "${sym}" appears ${c} times`);
  }
});

ok("§3 the deal is reproducible from the seed", () => {
  const a = deal({ size: "hemisphere", seed: 12345 });
  const b = deal({ size: "hemisphere", seed: 12345 });
  assert.deepEqual(a.sockets.map((x) => x.symbol), b.sockets.map((x) => x.symbol));
});

ok("§3 a different seed gives a different board", () => {
  const a = deal({ size: "full", seed: 1 }).sockets.map((x) => x.symbol).join();
  const b = deal({ size: "full", seed: 2 }).sockets.map((x) => x.symbol).join();
  assert.notEqual(a, b);
});

ok("§3 the seed is carried in the state", () => {
  assert.equal(deal({ seed: 999 }).seed, 999);
});

ok("§3 the sphere opens fully covered", () => {
  const s = deal({ size: "full", seed: 3 });
  assert.ok(s.sockets.every((x) => x.state === "hidden"));
  assert.deepEqual(s.lifted, []);
  assert.equal(s.lifts, 0);
});

ok("§3 there are enough symbols for the largest board", () => {
  assert.ok(SYMBOLS.length >= pairCount("full"),
    `${SYMBOLS.length} symbols for ${pairCount("full")} pairs`);
  assert.equal(new Set(SYMBOLS).size, SYMBOLS.length, "a symbol is listed twice");
});

/* ------------------------------ §4 turn ---------------------------- */

/** Find a socket id whose partner is known, for a deterministic match. */
function matchingPair(s) {
  const bySymbol = new Map();
  for (const x of s.sockets) {
    if (x.state !== "hidden") continue;
    bySymbol.set(x.symbol, [...(bySymbol.get(x.symbol) ?? []), x.id]);
  }
  for (const [, ids] of bySymbol) if (ids.length === 2) return ids;
  throw new Error("no pair left");
}

function mismatchedPair(s) {
  const hidden = s.sockets.filter((x) => x.state === "hidden");
  for (const a of hidden) {
    for (const b of hidden) {
      if (a.id !== b.id && a.symbol !== b.symbol) return [a.id, b.id];
    }
  }
  throw new Error("no mismatch available");
}

ok("§4.3 a match is claimed, scores one, and the same player goes again", () => {
  let s = deal({ size: "equator", seed: 5, players: ["A", "B"] });
  const [a, b] = matchingPair(s);
  s = lift(s, a);
  s = lift(s, b);
  assert.equal(getSocket(s, a).state, "claimed");
  assert.equal(getSocket(s, b).state, "claimed");
  assert.equal(getSocket(s, a).claimedBy, 0);
  assert.equal(s.players[0].pairs, 1);
  assert.equal(s.players[1].pairs, 0);
  assert.equal(s.toMove, 0, "a match must not pass the turn");
  assert.equal(s.phase, "lifting");
  assert.deepEqual(s.lifted, []);
});

ok("§4.4 a miss keeps both visible until resolve, then passes the turn", () => {
  let s = deal({ size: "equator", seed: 5, players: ["A", "B"] });
  const [a, b] = mismatchedPair(s);
  s = lift(s, a);
  s = lift(s, b);
  assert.equal(s.phase, "resolving");
  assert.equal(getSocket(s, a).state, "revealed");
  assert.equal(getSocket(s, b).state, "revealed");
  assert.equal(s.toMove, 0, "the turn must not pass before the peek window ends");

  s = resolve(s);
  assert.equal(s.phase, "lifting");
  assert.equal(getSocket(s, a).state, "hidden");
  assert.equal(getSocket(s, b).state, "hidden");
  assert.equal(s.toMove, 1);
  assert.deepEqual(s.lifted, []);
});

ok("§4 nothing may be lifted while two misses are face up", () => {
  let s = deal({ size: "equator", seed: 5, players: ["A", "B"] });
  const [a, b] = mismatchedPair(s);
  s = lift(s, a);
  s = lift(s, b);
  const third = s.sockets.find((x) => x.state === "hidden").id;
  assert.equal(canLift(s, third), false);
  assert.match(liftBlocker(s, third), /did not match/);
  assert.deepEqual(lift(s, third), s, "an illegal lift must change nothing");
});

ok("§4 lifting the same socket twice is refused, not scored as a pair", () => {
  let s = deal({ size: "equator", seed: 5, players: ["A", "B"] });
  const a = s.sockets[0].id;
  s = lift(s, a);
  assert.equal(canLift(s, a), false);
  assert.match(liftBlocker(s, a), /already face up/);
  const after = lift(s, a);
  assert.equal(after.players[0].pairs, 0, "a socket must never pair with itself");
  assert.equal(after.lifts, s.lifts, "a refused lift must not count");
});

ok("§4 a claimed socket can never be lifted again", () => {
  let s = deal({ size: "equator", seed: 5, players: ["A", "B"] });
  const [a, b] = matchingPair(s);
  s = lift(s, a);
  s = lift(s, b);
  assert.equal(canLift(s, a), false);
  assert.match(liftBlocker(s, a), /already been taken/);
});

ok("§4 resolve on a non-resolving state is a no-op", () => {
  const s = deal({ size: "equator", seed: 5, players: ["A", "B"] });
  assert.deepEqual(resolve(s), s);
});

ok("§4 the peek window is the number the rules state", () => {
  assert.equal(PEEK_MS, 4000);
});

/* --------------------------- §6 end of game ------------------------ */

/** Play a whole game perfectly for one player: every pair, no misses. */
function playOut(size, seed, players) {
  let s = deal({ size, seed, players });
  let guard = 0;
  while (outcome(s).kind === "ongoing") {
    if (guard++ > 500) throw new Error("game did not end");
    const [a, b] = matchingPair(s);
    s = lift(s, a);
    s = lift(s, b);
  }
  return s;
}

ok("§6 the game ends when every pair is claimed", () => {
  const s = playOut("equator", 11, ["A", "B"]);
  assert.equal(s.phase, "finished");
  assert.ok(s.sockets.every((x) => x.state === "claimed"));
  assert.equal(pairsRemaining(s), 0);
});

ok("§6 every pair on the board is accounted for in the scores", () => {
  const s = playOut("hemisphere", 21, ["A", "B", "C"]);
  const scored = s.players.reduce((t, p) => t + p.pairs, 0);
  assert.equal(scored, pairCount("hemisphere"));
});

ok("§6 most pairs wins", () => {
  const s = playOut("equator", 11, ["A", "B"]);
  const res = outcome(s);
  assert.equal(res.kind, "win");
  // Perfect play by the opener takes every pair, since a match repeats.
  assert.deepEqual(res.winners, [0]);
  assert.equal(res.pairs, pairCount("equator"));
});

ok("§6 an exact tie at the top is a shared win, not a tie-break", () => {
  const s = playOut("equator", 11, ["A", "B"]);
  const tied = { ...s, players: [{ name: "A", pairs: 3 }, { name: "B", pairs: 3 }] };
  const res = outcome(tied);
  assert.equal(res.kind, "win");
  assert.deepEqual(res.winners, [0, 1]);
});

ok("§6 the game is never ongoing once the board is empty", () => {
  const s = playOut("equator", 11, ["A"]);
  assert.notEqual(outcome(s).kind, "ongoing");
  assert.match(liftBlocker(s, s.sockets[0].id), /every pair has been found/);
});

ok("§6 player count is bounded", () => {
  assert.equal(MIN_PLAYERS, 1);
  assert.equal(MAX_PLAYERS, 4);
  const s = deal({ seed: 1, players: ["A", "B", "C", "D", "E"] });
  assert.equal(s.players.length, MAX_PLAYERS, "a fifth player must not be seated");
});

ok("§6 solo scoring: a perfect game wastes no lifts", () => {
  const s = playOut("equator", 11, ["Solo"]);
  assert.equal(s.lifts, perfectLifts("equator"));
  assert.equal(wastedLifts(s), 0);
});

ok("§6 solo scoring: a miss costs two lifts", () => {
  let s = deal({ size: "equator", seed: 5, players: ["Solo"] });
  const [a, b] = mismatchedPair(s);
  s = resolve(lift(lift(s, a), b));
  assert.equal(s.lifts, 2);
});

/* ------------------------- §7 what players rely on ----------------- */

ok("§7 a symbol never moves once dealt", () => {
  let s = deal({ size: "equator", seed: 5, players: ["A", "B"] });
  const before = new Map(s.sockets.map((x) => [x.id, x.symbol]));
  const [a, b] = mismatchedPair(s);
  s = resolve(lift(lift(s, a), b));
  for (const x of s.sockets) assert.equal(x.symbol, before.get(x.id), x.id);
});

ok("§7 a claimed pair never returns to the board", () => {
  let s = deal({ size: "equator", seed: 5, players: ["A", "B"] });
  const [a, b] = matchingPair(s);
  s = lift(s, a);
  s = lift(s, b);
  s = resolve(s); // should do nothing: a match does not enter resolving
  assert.equal(getSocket(s, a).state, "claimed");
  assert.equal(getSocket(s, b).state, "claimed");
});

ok("§7 a redacted board leaks no unlifted symbol", () => {
  let s = deal({ size: "full", seed: 77, players: ["A", "B"] });
  const a = s.sockets[0].id;
  s = lift(s, a);
  const pub = redact(s);
  assert.equal(pub.seed, undefined, "the seed reproduces the whole board");
  for (const x of pub.sockets) {
    if (x.state === "hidden") {
      assert.equal(x.symbol, undefined, `${x.id} leaked its symbol`);
    } else {
      assert.ok(x.symbol, `${x.id} is face up and should show a symbol`);
    }
  }
  const serialised = JSON.stringify(pub);
  const hiddenSymbols = s.sockets.filter((x) => x.state === "hidden").map((x) => x.symbol);
  const faceUp = new Set(s.sockets.filter((x) => x.state !== "hidden").map((x) => x.symbol));
  for (const sym of hiddenSymbols) {
    if (faceUp.has(sym)) continue; // its partner is legitimately showing
    assert.ok(!serialised.includes(`"${sym}"`), `redacted payload contains "${sym}"`);
  }
});

ok("§7 redaction keeps everything a player is entitled to see", () => {
  let s = deal({ size: "equator", seed: 5, players: ["A", "B"] });
  const [a, b] = matchingPair(s);
  s = lift(s, a);
  s = lift(s, b);
  const pub = redact(s);
  assert.equal(pub.players[0].pairs, 1);
  assert.equal(pub.toMove, 0);
  assert.equal(pub.phase, "lifting");
  const claimed = pub.sockets.find((x) => x.id === a);
  assert.equal(claimed.claimedBy, 0);
  assert.ok(claimed.symbol, "a claimed socket stays face up");
});

/* --------------------------- §8 fair play -------------------------- */

ok("§8 the mode is not ranked or tournament-ready while the rules are a draft", async () => {
  const { getGame } = await import("../catalog.ts");
  const g = getGame("mindsphere-quest");
  assert.ok(g, "not registered in the game catalog");
  assert.equal(g.ranked, false);
  assert.equal(g.tournamentReady, false);
  assert.equal(g.online, false, "§8: hot-seat and solo only until §7 is enforced server-side");
});

/* --------------------------- open decisions ------------------------ */

gap("§9 the rules are unsigned",
  "all seven decisions are engineering's assumptions — socket count, repeat turn on a match, " +
  "symbol artwork, peek window, player cap, tie handling and solo scoring");

console.log(`\nMindSphere Quest: ${n} rule checks passed, ${open.length} open\n`);
if (open.length) open.forEach((g) => console.log(`  open: ${g}`));
