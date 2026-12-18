// SOK STRATEOSPHERE — pure game engine.
//
// Source of truth: /content/rules/strateosphere.md (DRAFT).
// Deterministic, side-effect free, framework-free.

import { type Cell, wrapCol, sameCell, orthogonal, rng, shuffle } from "../shared/sphere";

export const COLS = 14;
export const ROWS = 8;

export type Side = "blue" | "red";

/** §3. Rank 10 is the Marshal; Flag and Bomb are immobile and rank 0. */
export type UnitKind =
  | "marshal" | "general" | "colonel" | "major"
  | "captain" | "lieutenant" | "sergeant" | "scout"
  | "flag" | "bomb";

export interface UnitSpec {
  kind: UnitKind;
  name: string;
  rank: number;
  count: number;
  icon: string;
  mobile: boolean;
}

/** §3, exactly the tokens printed on the box, with their quantities. */
export const ARMY: readonly UnitSpec[] = [
  { kind: "marshal",    name: "Marshal",    rank: 10, count: 1, icon: "♛", mobile: true },
  { kind: "general",    name: "General",    rank: 9,  count: 1, icon: "★", mobile: true },
  { kind: "colonel",    name: "Colonel",    rank: 8,  count: 2, icon: "⌃", mobile: true },
  { kind: "major",      name: "Major",      rank: 7,  count: 3, icon: "⚔", mobile: true },
  { kind: "captain",    name: "Captain",    rank: 6,  count: 4, icon: "♜", mobile: true },
  { kind: "lieutenant", name: "Lieutenant", rank: 5,  count: 4, icon: "♞", mobile: true },
  { kind: "sergeant",   name: "Sergeant",   rank: 4,  count: 5, icon: "✦", mobile: true },
  { kind: "scout",      name: "Scout",      rank: 3,  count: 6, icon: "⌂", mobile: true },
  { kind: "flag",       name: "War Flag",   rank: 0,  count: 1, icon: "⚑", mobile: false },
  { kind: "bomb",       name: "Bomb",       rank: 0,  count: 1, icon: "✸", mobile: false },
];

export const ARMY_SIZE = ARMY.reduce((n, u) => n + u.count, 0); // 28
const SPEC = new Map(ARMY.map((u) => [u.kind, u]));

export function spec(kind: UnitKind): UnitSpec {
  const s = SPEC.get(kind);
  if (!s) throw new Error(`unknown unit ${kind}`);
  return s;
}

export interface Piece {
  id: number;
  side: Side;
  kind: UnitKind;
  col: number;
  row: number;
  /** True once it has fought: its rank is public from then on. §7. */
  revealed: boolean;
}

/** §2. Two lakes moulded into the equator band. */
export const LAKES: readonly Cell[] = (() => {
  const out: Cell[] = [];
  for (const startCol of [4, 11]) {
    for (let c = startCol; c <= startCol + 1; c++) {
      for (let r = 4; r <= 5; r++) out.push({ col: c, row: r });
    }
  }
  return out;
})();

const LAKE_KEYS = new Set(LAKES.map((c) => `${c.col}:${c.row}`));

export function isLake(col: number, row: number): boolean {
  return LAKE_KEYS.has(`${col}:${row}`);
}

/** §2. Blue holds the top two rows, red the bottom two. */
export function homeRows(side: Side): number[] {
  return side === "blue" ? [ROWS - 1, ROWS] : [1, 2];
}

export type Outcome =
  | { kind: "ongoing" }
  | { kind: "win"; winner: Side; reason: "flag-captured" | "no-moves" };

export interface Battle {
  attacker: { kind: UnitKind; side: Side };
  defender: { kind: UnitKind; side: Side };
  at: Cell;
  result: "attacker-wins" | "defender-wins" | "both-removed" | "flag-captured";
  note: string;
}

export interface GameState {
  seed: number;
  pieces: Piece[];
  toMove: Side;
  /** The most recent fight, for the UI to narrate. */
  lastBattle: Battle | null;
  /** Every move so far, as "from→to", for replay and repetition checks. */
  history: string[];
  outcome: Outcome;
}

/* ------------------------------- Setup ------------------------------ */

export function deal(opts: { seed?: number } = {}): GameState {
  const seed = opts.seed ?? (Date.now() >>> 0);
  const next = rng(seed);
  const pieces: Piece[] = [];
  let id = 0;

  for (const side of ["blue", "red"] as Side[]) {
    const kinds: UnitKind[] = [];
    for (const u of ARMY) for (let i = 0; i < u.count; i++) kinds.push(u.kind);

    const squares: Cell[] = [];
    for (const row of homeRows(side)) {
      for (let col = 1; col <= COLS; col++) squares.push({ col, row });
    }
    if (squares.length !== kinds.length) {
      throw new Error(`Strateosphere: ${side} has ${squares.length} squares for ${kinds.length} pieces`);
    }

    // The flag is kept off the very front rank — a flag a scout can
    // reach on move one is not a game.
    const backRow = side === "blue" ? ROWS : 1;
    const shuffled = shuffle(kinds, next);
    const flagAt = shuffled.indexOf("flag");
    const backIdx = squares.findIndex((s) => s.row === backRow);
    if (flagAt >= 0 && squares[flagAt].row !== backRow && backIdx >= 0) {
      const swapWith = backIdx + Math.floor(next() * COLS);
      [shuffled[flagAt], shuffled[swapWith]] = [shuffled[swapWith], shuffled[flagAt]];
    }

    shuffled.forEach((kind, i) => {
      pieces.push({ id: id++, side, kind, col: squares[i].col, row: squares[i].row, revealed: false });
    });
  }

  return { seed, pieces, toMove: "blue", lastBattle: null, history: [], outcome: { kind: "ongoing" } };
}

/* ------------------------------ Queries ----------------------------- */

export function pieceAt(s: GameState, col: number, row: number): Piece | undefined {
  return s.pieces.find((p) => p.col === col && p.row === row);
}

export function pieceById(s: GameState, id: number): Piece | undefined {
  return s.pieces.find((p) => p.id === id);
}

/**
 * §4. Every square this piece may legally move to. A Scout slides; every
 * other mobile unit steps one square. Lakes and friendly pieces block.
 */
export function movesFor(s: GameState, piece: Piece): Cell[] {
  if (!spec(piece.kind).mobile) return [];
  const from: Cell = { col: piece.col, row: piece.row };

  if (piece.kind !== "scout") {
    return orthogonal(from, COLS, ROWS).filter((c) => {
      if (isLake(c.col, c.row)) return false;
      const occupant = pieceAt(s, c.col, c.row);
      return !occupant || occupant.side !== piece.side;
    });
  }

  // Scout: any distance in a straight line through empty squares.
  const out: Cell[] = [];
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    let col = piece.col;
    let row = piece.row;
    for (let n = 0; n < Math.max(COLS, ROWS); n++) {
      col = wrapCol(col + dc, COLS);
      row += dr;
      if (row < 1 || row > ROWS) break;
      if (isLake(col, row)) break;
      // A full lap would return it to its own square.
      if (col === piece.col && row === piece.row) break;
      const occupant = pieceAt(s, col, row);
      if (!occupant) { out.push({ col, row }); continue; }
      if (occupant.side !== piece.side) out.push({ col, row });
      break;
    }
  }
  return out;
}

export function allMoves(s: GameState, side: Side): { piece: Piece; to: Cell }[] {
  const out: { piece: Piece; to: Cell }[] = [];
  for (const p of s.pieces) {
    if (p.side !== side) continue;
    for (const to of movesFor(s, p)) out.push({ piece: p, to });
  }
  return out;
}

/* ------------------------------ Combat ------------------------------ */

/**
 * §5. Who survives. Pure, and separated from board mutation so the
 * suite can assert every clause of the rules without a board.
 */
export function resolveBattle(
  attacker: UnitKind,
  defender: UnitKind,
): { result: Battle["result"]; note: string } {
  if (defender === "flag") {
    return { result: "flag-captured", note: "The War Flag is taken — the game ends here." };
  }
  if (defender === "bomb") {
    return attacker === "scout"
      ? { result: "both-removed", note: "A Scout defused the Bomb. Both are gone." }
      : { result: "defender-wins", note: "A Bomb. The attacker is destroyed and the Bomb holds." };
  }
  if (attacker === "scout" && defender === "marshal") {
    return { result: "attacker-wins", note: "A Scout took the Marshal — the one unit that can." };
  }
  const a = spec(attacker).rank;
  const d = spec(defender).rank;
  if (a === d) return { result: "both-removed", note: "Equal rank. Both are removed." };
  return a > d
    ? { result: "attacker-wins", note: `${spec(attacker).name} beats ${spec(defender).name}.` }
    : { result: "defender-wins", note: `${spec(defender).name} holds against ${spec(attacker).name}.` };
}

/* ------------------------------- Moving ----------------------------- */

export function canMove(s: GameState, pieceId: number, to: Cell): boolean {
  if (s.outcome.kind !== "ongoing") return false;
  const piece = pieceById(s, pieceId);
  if (!piece || piece.side !== s.toMove) return false;
  return movesFor(s, piece).some((c) => sameCell(c, to));
}

export function move(s: GameState, pieceId: number, to: Cell): GameState {
  if (!canMove(s, pieceId, to)) return s;
  const piece = pieceById(s, pieceId)!;
  const defender = pieceAt(s, to.col, to.row);
  const other: Side = piece.side === "blue" ? "red" : "blue";
  const history = [...s.history, `${piece.col},${piece.row}>${to.col},${to.row}`];

  if (!defender) {
    const pieces = s.pieces.map((p) =>
      p.id === piece.id ? { ...p, col: to.col, row: to.row } : p,
    );
    return finish({ ...s, pieces, toMove: other, lastBattle: null, history });
  }

  const { result, note } = resolveBattle(piece.kind, defender.kind);
  const battle: Battle = {
    attacker: { kind: piece.kind, side: piece.side },
    defender: { kind: defender.kind, side: defender.side },
    at: to, result, note,
  };

  if (result === "flag-captured") {
    const pieces = s.pieces
      .filter((p) => p.id !== defender.id)
      .map((p) => (p.id === piece.id ? { ...p, col: to.col, row: to.row, revealed: true } : p));
    return {
      ...s, pieces, toMove: other, lastBattle: battle, history,
      outcome: { kind: "win", winner: piece.side, reason: "flag-captured" },
    };
  }

  // §5/§7: everyone who fights is revealed, winner included.
  let pieces = s.pieces.map((p) =>
    p.id === piece.id || p.id === defender.id ? { ...p, revealed: true } : p,
  );
  if (result === "attacker-wins") {
    pieces = pieces
      .filter((p) => p.id !== defender.id)
      .map((p) => (p.id === piece.id ? { ...p, col: to.col, row: to.row } : p));
  } else if (result === "defender-wins") {
    pieces = pieces.filter((p) => p.id !== piece.id);
  } else {
    pieces = pieces.filter((p) => p.id !== piece.id && p.id !== defender.id);
  }

  return finish({ ...s, pieces, toMove: other, lastBattle: battle, history });
}

/** §6. The two endings, checked after every move. */
function finish(s: GameState): GameState {
  for (const side of ["blue", "red"] as Side[]) {
    const other: Side = side === "blue" ? "red" : "blue";
    if (!s.pieces.some((p) => p.side === side && p.kind === "flag")) {
      return { ...s, outcome: { kind: "win", winner: other, reason: "flag-captured" } };
    }
  }
  if (allMoves(s, s.toMove).length === 0) {
    const other: Side = s.toMove === "blue" ? "red" : "blue";
    return { ...s, outcome: { kind: "win", winner: other, reason: "no-moves" } };
  }
  return s;
}

/* ----------------------------- Redaction ---------------------------- */

export interface PublicPiece {
  id: number;
  side: Side;
  col: number;
  row: number;
  revealed: boolean;
  /** Present only for your own pieces and revealed enemies. §7. */
  kind?: UnitKind;
}

export interface PublicState extends Omit<GameState, "pieces" | "seed"> {
  pieces: PublicPiece[];
}

/**
 * §7. The whole of the hidden-information guarantee. Both the screen
 * and the computer opponent read the game through this, so neither can
 * use a rank it has not earned the right to see.
 */
export function redactFor(s: GameState, viewer: Side): PublicState {
  const { seed: _seed, pieces, ...rest } = s;
  return {
    ...rest,
    pieces: pieces.map((p) => {
      const base: PublicPiece = {
        id: p.id, side: p.side, col: p.col, row: p.row, revealed: p.revealed,
      };
      if (p.side === viewer || p.revealed) base.kind = p.kind;
      return base;
    }),
  };
}

/* ------------------------------- The AI ----------------------------- */

/**
 * §10. A sparring partner, not a challenge — and, importantly, one that
 * plays from `redactFor`, so it never reads a rank the player could not
 * also see. An opponent that peeks is not difficult, it is unbeatable,
 * and nobody could ever prove it from the outside.
 */
export function chooseMove(s: GameState, side: Side): { pieceId: number; to: Cell } | null {
  const view = redactFor(s, side);
  const options = allMoves(s, side);
  if (options.length === 0) return null;
  const next = rng((s.seed ^ (s.history.length * 2654435761)) >>> 0);

  const scored = options.map(({ piece, to }) => {
    const target = view.pieces.find((p) => p.col === to.col && p.row === to.row);
    let score = next() * 0.9;

    if (target && target.side !== side) {
      if (target.kind) {
        // A known enemy: take it when the odds are good, avoid it otherwise.
        const { result } = resolveBattle(piece.kind, target.kind);
        if (result === "flag-captured") score += 1000;
        else if (result === "attacker-wins") score += 6 + spec(target.kind).rank;
        else if (result === "both-removed") score += 1;
        else score -= 8;
      } else {
        // Unknown: worth probing with something cheap, not with the Marshal.
        score += 3 - spec(piece.kind).rank * 0.35;
      }
    } else {
      // Advance toward the enemy's home rows.
      const forward = side === "blue" ? piece.row - to.row : to.row - piece.row;
      score += forward * 1.2;
    }
    return { piece, to, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return { pieceId: scored[0].piece.id, to: scored[0].to };
}
