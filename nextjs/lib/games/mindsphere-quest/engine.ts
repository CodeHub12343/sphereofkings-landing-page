// MindSphere Quest — pure game engine.
//
// Source of truth: /content/rules/mindsphere-quest.md (DRAFT, awaiting
// owner sign-off). Keep this file deterministic, side-effect free and
// framework-free. Rendering, persistence and any future networking
// import from here but must not reach in to touch internals.
//
// Board model (§2):
//   The same moulded sphere as the other titles — 14 columns × 8 rows,
//   sockets on the dark cells only, longitude wrapping at the seam.
//   Adjacency is irrelevant here: sockets are addresses to remember,
//   not squares to move between.

/* ------------------------------- Types ------------------------------ */

export const COLS = 14;
export const ROWS = 8;

/** §2. A cell carries a socket when (col + row) is odd. */
export function isSocket(col: number, row: number): boolean {
  return (col + row) % 2 === 1;
}

export type BoardSize = "equator" | "hemisphere" | "full";

/** §2 board sizes. Row bands are inclusive and 1-indexed from the bottom. */
export const SIZE_ROWS: Record<BoardSize, [number, number]> = {
  equator: [4, 5],
  hemisphere: [3, 6],
  full: [1, ROWS],
};

export const SIZE_LABEL: Record<BoardSize, string> = {
  equator: "Equator",
  hemisphere: "Hemisphere",
  full: "Full sphere",
};

export type SocketState = "hidden" | "revealed" | "claimed";

export interface Socket {
  /** Stable id, "c<col>r<row>". Used by the UI and by every rule below. */
  id: string;
  col: number; // 1..14
  row: number; // 1..8
  symbol: string;
  state: SocketState;
  /** Index of the player who claimed it, once claimed. */
  claimedBy?: number;
}

export interface Player {
  name: string;
  pairs: number;
}

/**
 * §4. "lifting" is the normal state: the player may lift.
 * "resolving" means two non-matching sockets are face up and the peek
 * window is running — nothing may be lifted until resolve() is called.
 */
export type Phase = "lifting" | "resolving" | "finished";

export interface GameState {
  size: BoardSize;
  /** §3: part of the state, so a board can be replayed or reported. */
  seed: number;
  sockets: Socket[];
  players: Player[];
  /** Index into players. */
  toMove: number;
  phase: Phase;
  /** Socket ids face up this turn: 0, 1 or 2 of them. */
  lifted: string[];
  /** §6/solo scoring: every successful lift, all players combined. */
  lifts: number;
}

export type Outcome =
  | { kind: "ongoing" }
  /** §6: an exact tie at the top is a shared win, not a tie-break. */
  | { kind: "win"; winners: number[]; pairs: number };

/* ----------------------------- Constants ---------------------------- */

/**
 * §4 peek window. Decision #4 — engineering's number, not the owner's.
 * The engine only states it; enforcing the wait is the UI's job, and the
 * rules let the lifting player cut it short.
 */
export const PEEK_MS = 4000;

/** §6. Decision #5. */
export const MIN_PLAYERS = 1;
export const MAX_PLAYERS = 4;

/**
 * §3/§9 decision #3: placeholder symbols. The physical set has real
 * artwork; these are names the UI maps to glyphs, deliberately easy to
 * swap wholesale once the owner supplies the icon set.
 */
export const SYMBOLS: readonly string[] = [
  "crown", "sword", "shield", "castle", "anchor", "compass", "lantern",
  "key", "scroll", "chalice", "harp", "feather", "hourglass", "bell",
  "star", "moon", "sun", "comet", "mountain", "wave", "leaf",
  "flame", "snowflake", "acorn", "beacon", "bridge", "gate", "throne",
];

/* ------------------------------ Geometry ---------------------------- */

export function socketId(col: number, row: number): string {
  return `c${col}r${row}`;
}

/** Every socket address for a size, in a stable order. §2. */
export function socketAddresses(size: BoardSize): { col: number; row: number }[] {
  const [lo, hi] = SIZE_ROWS[size];
  const out: { col: number; row: number }[] = [];
  for (let row = lo; row <= hi; row++) {
    for (let col = 1; col <= COLS; col++) {
      if (isSocket(col, row)) out.push({ col, row });
    }
  }
  return out;
}

export function socketCount(size: BoardSize): number {
  return socketAddresses(size).length;
}

export function pairCount(size: BoardSize): number {
  return socketCount(size) / 2;
}

/* ------------------------------ The deal ---------------------------- */

/**
 * Deterministic PRNG (mulberry32). §3 requires the deal to be
 * reproducible from the seed — for replays, for sharing a board, and so
 * the conformance suite can assert on an exact layout.
 */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], next: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function deal(opts: {
  size?: BoardSize;
  seed?: number;
  players?: string[];
}): GameState {
  const size = opts.size ?? "hemisphere";
  const addresses = socketAddresses(size);

  // §2: "a board that cannot be fully paired is not a memory game."
  if (addresses.length % 2 !== 0) {
    throw new Error(`MindSphere Quest: size "${size}" has an odd socket count`);
  }
  const pairs = addresses.length / 2;
  if (pairs > SYMBOLS.length) {
    throw new Error(`MindSphere Quest: size "${size}" needs ${pairs} symbols, ${SYMBOLS.length} exist`);
  }

  const names = (opts.players ?? ["You"]).slice(0, MAX_PLAYERS);
  if (names.length < MIN_PLAYERS) throw new Error("MindSphere Quest: at least one player");

  const seed = opts.seed ?? (Date.now() >>> 0);
  const next = rng(seed);

  // §3: each symbol on exactly two sockets.
  const deck: string[] = [];
  for (let i = 0; i < pairs; i++) deck.push(SYMBOLS[i], SYMBOLS[i]);
  const shuffled = shuffle(deck, next);

  return {
    size,
    seed,
    sockets: addresses.map((a, i) => ({
      id: socketId(a.col, a.row),
      col: a.col,
      row: a.row,
      symbol: shuffled[i],
      state: "hidden" as SocketState,
    })),
    players: names.map((name) => ({ name, pairs: 0 })),
    toMove: 0,
    phase: "lifting",
    lifted: [],
    lifts: 0,
  };
}

/* ------------------------------- Rules ------------------------------ */

export function getSocket(s: GameState, id: string): Socket | undefined {
  return s.sockets.find((x) => x.id === id);
}

/**
 * §4. Why a socket may not be lifted right now, or null when it may.
 * Returning the reason rather than a boolean is what lets the UI say
 * something true instead of ignoring the click.
 */
export function liftBlocker(s: GameState, id: string): string | null {
  if (s.phase === "finished") return "The sphere is empty — every pair has been found.";
  if (s.phase === "resolving") return "Those two did not match. Cover them to continue.";
  const socket = getSocket(s, id);
  if (!socket) return "No socket there.";
  if (socket.state === "claimed") return "That pair has already been taken.";
  // §4: "lifting the same socket twice is not a pair."
  if (socket.state === "revealed") return "That one is already face up — pick a different socket.";
  return null;
}

export function canLift(s: GameState, id: string): boolean {
  return liftBlocker(s, id) === null;
}

/**
 * §4, steps 1–4. Lifts a socket and, when it is the second of the turn,
 * settles the pair immediately: a match is claimed and the same player
 * continues; a miss moves to "resolving" and waits for resolve().
 *
 * Returns the unchanged state when the lift is illegal — callers that
 * care should ask liftBlocker() first.
 */
export function lift(s: GameState, id: string): GameState {
  if (!canLift(s, id)) return s;

  const sockets = s.sockets.map((x) => (x.id === id ? { ...x, state: "revealed" as SocketState } : x));
  const lifted = [...s.lifted, id];
  const next: GameState = { ...s, sockets, lifted, lifts: s.lifts + 1 };

  if (lifted.length < 2) return next;

  const [a, b] = lifted.map((lid) => sockets.find((x) => x.id === lid)!);

  if (a.symbol === b.symbol) {
    // §4.3 — claimed, +1, and the same player goes again (decision #2).
    const claimed = sockets.map((x) =>
      x.id === a.id || x.id === b.id
        ? { ...x, state: "claimed" as SocketState, claimedBy: s.toMove }
        : x,
    );
    const players = next.players.map((p, i) =>
      i === s.toMove ? { ...p, pairs: p.pairs + 1 } : p,
    );
    const done = claimed.every((x) => x.state === "claimed");
    return {
      ...next,
      sockets: claimed,
      players,
      lifted: [],
      phase: done ? "finished" : "lifting",
    };
  }

  // §4.4 — both stay visible until resolve().
  return { ...next, phase: "resolving" };
}

/**
 * §4.4. Ends the peek window: re-covers the two misses and passes the
 * turn. Safe to call at any time — the UI calls it on a timer and the
 * player may also call it early, which is what "the pace belongs to
 * whoever is playing" means.
 */
export function resolve(s: GameState): GameState {
  if (s.phase !== "resolving") return s;
  const sockets = s.sockets.map((x) =>
    s.lifted.includes(x.id) ? { ...x, state: "hidden" as SocketState } : x,
  );
  return {
    ...s,
    sockets,
    lifted: [],
    phase: "lifting",
    toMove: (s.toMove + 1) % s.players.length,
  };
}

/** §6. The board always empties, so this is the only ending. */
export function outcome(s: GameState): Outcome {
  if (!s.sockets.every((x) => x.state === "claimed")) return { kind: "ongoing" };
  const best = Math.max(...s.players.map((p) => p.pairs));
  const winners = s.players.map((p, i) => (p.pairs === best ? i : -1)).filter((i) => i >= 0);
  return { kind: "win", winners, pairs: best };
}

export function pairsRemaining(s: GameState): number {
  return s.sockets.filter((x) => x.state !== "claimed").length / 2;
}

/**
 * §6, solo scoring. The floor is two lifts per pair — a perfect game
 * lifts every socket exactly once. Anything above is the cost of
 * forgetting, so 0 wasted lifts is perfect play.
 */
export function perfectLifts(size: BoardSize): number {
  return socketCount(size);
}

export function wastedLifts(s: GameState): number {
  return Math.max(0, s.lifts - perfectLifts(s.size));
}

/* ----------------------------- Redaction ---------------------------- */

/**
 * §7, last clause: "the engine never reveals a symbol the player has
 * not lifted — not in the state it sends to the screen, and not in a
 * network payload."
 *
 * This is a rule, not an implementation note. Any state that crosses a
 * boundary goes through here, and the conformance suite asserts that a
 * redacted board leaks nothing.
 */
export interface PublicSocket {
  id: string;
  col: number;
  row: number;
  state: SocketState;
  /** Present only for a socket that is face up or already claimed. */
  symbol?: string;
  claimedBy?: number;
}

export interface PublicState extends Omit<GameState, "sockets" | "seed"> {
  sockets: PublicSocket[];
}

export function redact(s: GameState): PublicState {
  const { seed: _seed, sockets, ...rest } = s;
  return {
    ...rest,
    sockets: sockets.map((x) => {
      const base: PublicSocket = { id: x.id, col: x.col, row: x.row, state: x.state };
      if (x.state === "hidden") return base;
      return { ...base, symbol: x.symbol, claimedBy: x.claimedBy };
    }),
  };
}
