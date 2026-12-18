/* =================================================================== *
 * Spherical Puzzle™ — the digital twin of the physical product.
 *
 * Source of truth: /content/rules/spherical-puzzle.md.
 * If this engine disagrees with that document, this engine is wrong.
 *
 * The real puzzle is a jigsaw whose pieces clip onto a spherical frame
 * to build a picture: Earth, Galaxy, Lion, Moon, Ocean. You pick a
 * piece off the table and press it into place. That is the game this
 * module models — pieces and slots, not rotations.
 *
 * Geometry: the sphere is divided into a latitude x longitude grid, the
 * same way the physical sphere is moulded. Each piece owns a patch of
 * the surface defined by a longitude range (phi) and a latitude range
 * (theta). Those ranges are exactly what three.js SphereGeometry takes,
 * and because a sphere's default UVs are equirectangular, a piece
 * automatically shows the correct part of the design image with no
 * manual UV work.
 *
 * Pure, deterministic, dependency-free and importable from both the
 * browser and the server. The server issues the seed, derives the same
 * piece layout and tray order from it, and replays the player's
 * placement log before a result reaches a leaderboard.
 * =================================================================== */

export type Difficulty = "gentle" | "standard" | "royal" | "sovereign";

export interface DifficultySpec {
  id: Difficulty;
  label: string;
  /** Latitude bands. */
  rows: number;
  /** Longitude segments per band. */
  cols: number;
  /** Target completion time in seconds, used for the star rating. */
  parSeconds: number;
  /** Hints allowed before the third star is lost. */
  freeHints: number;
}

/**
 * Piece counts mirror the physical SKUs rather than being arbitrary:
 * a starter sphere, the standard retail sphere, and the two collector
 * densities.
 */
export const DIFFICULTIES: Record<Difficulty, DifficultySpec> = {
  gentle:    { id: "gentle",    label: "24 pieces",  rows: 4,  cols: 6,  parSeconds: 180,  freeHints: 3 },
  standard:  { id: "standard",  label: "60 pieces",  rows: 6,  cols: 10, parSeconds: 480,  freeHints: 2 },
  royal:     { id: "royal",     label: "120 pieces", rows: 8,  cols: 15, parSeconds: 1200, freeHints: 1 },
  sovereign: { id: "sovereign", label: "240 pieces", rows: 12, cols: 20, parSeconds: 2700, freeHints: 0 },
};

export const DIFFICULTY_IDS: Difficulty[] = ["gentle", "standard", "royal", "sovereign"];

export function isDifficulty(v: unknown): v is Difficulty {
  return typeof v === "string" && (DIFFICULTY_IDS as string[]).includes(v);
}

export function pieceCount(d: Difficulty): number {
  const spec = DIFFICULTIES[d];
  return spec.rows * spec.cols;
}

/* ------------------------------ Pieces ----------------------------- */

export interface Piece {
  /** Stable id; also the index of the slot it belongs in. */
  id: number;
  /** Latitude band, 0 at the north pole. */
  row: number;
  /** Longitude segment, 0 at the seam. */
  col: number;
  /** Longitude start, radians 0..2π — SphereGeometry phiStart. */
  phiStart: number;
  phiLength: number;
  /** Polar angle start, radians 0..π — SphereGeometry thetaStart. */
  thetaStart: number;
  thetaLength: number;
  /**
   * The patch of an equirectangular design image this piece shows,
   * as fractions of the image 0..1. Used to cut tray thumbnails.
   */
  uv: { x: number; y: number; w: number; h: number };
  /** True for the two polar bands, which are the fiddly ones. */
  polar: boolean;
}

export function buildPieces(d: Difficulty): Piece[] {
  const { rows, cols } = DIFFICULTIES[d];
  const pieces: Piece[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const phiStart = (col / cols) * Math.PI * 2;
      const phiLength = (Math.PI * 2) / cols;
      const thetaStart = (row / rows) * Math.PI;
      const thetaLength = Math.PI / rows;
      pieces.push({
        id: row * cols + col,
        row,
        col,
        phiStart,
        phiLength,
        thetaStart,
        thetaLength,
        uv: {
          x: col / cols,
          y: row / rows,
          w: 1 / cols,
          h: 1 / rows,
        },
        polar: row === 0 || row === rows - 1,
      });
    }
  }
  return pieces;
}

/* ------------------------------ Seeding ---------------------------- */

/** mulberry32 — small, fast, identical in every JS runtime. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable 32-bit hash so a string seed is usable directly. */
export function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/**
 * The order pieces are scattered on the table. Deterministic from the
 * seed, so every player gets the same daily puzzle and the server can
 * re-derive it to check a submitted solve.
 */
export function trayOrder(seed: string, d: Difficulty): number[] {
  const n = pieceCount(d);
  const order = Array.from({ length: n }, (_, i) => i);
  const rand = prng(hashSeed(`${seed}:${d}:tray`));
  for (let i = n - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export interface PuzzleLayout {
  seed: string;
  difficulty: Difficulty;
  rows: number;
  cols: number;
  pieces: Piece[];
  /** Piece ids in the order they appear in the tray. */
  tray: number[];
}

export function buildPuzzle(seed: string, difficulty: Difficulty): PuzzleLayout {
  const spec = DIFFICULTIES[difficulty];
  return {
    seed,
    difficulty,
    rows: spec.rows,
    cols: spec.cols,
    pieces: buildPieces(difficulty),
    tray: trayOrder(seed, difficulty),
  };
}

/* ---------------------------- Progress ----------------------------- */

/** Which slots are filled. Index is the slot id. */
export type Board = boolean[];

export function emptyBoard(d: Difficulty): Board {
  return Array<boolean>(pieceCount(d)).fill(false);
}

export function isComplete(board: Board): boolean {
  return board.every(Boolean);
}

export function progress(board: Board): number {
  if (board.length === 0) return 0;
  return board.filter(Boolean).length / board.length;
}

/**
 * Can this piece go in this slot?
 *
 * The frame holds each piece on its own pegs, so a piece only fits
 * where it belongs — the same as the physical product, and the right
 * call for a game a child plays. A wrong attempt is rejected rather
 * than left sitting in the wrong place.
 *
 * Flip ALLOW_MISPLACEMENT if you ever want the stricter jigsaw feel
 * where a wrong piece can sit until the player notices.
 */
/** Rules §5, owner decision 2026-11-25: a piece fits only its own socket. */
export const ALLOW_MISPLACEMENT = false;

export function fits(pieceId: number, slotId: number): boolean {
  return ALLOW_MISPLACEMENT ? true : pieceId === slotId;
}

/** Neighbouring slots, used to light up the area around a hint. */
export function neighbours(slotId: number, d: Difficulty): number[] {
  const { rows, cols } = DIFFICULTIES[d];
  const row = Math.floor(slotId / cols);
  const col = slotId % cols;
  const out: number[] = [];
  const push = (r: number, c: number) => {
    if (r < 0 || r >= rows) return;
    out.push(r * cols + ((c % cols) + cols) % cols); // longitude wraps
  };
  push(row, col - 1); push(row, col + 1);
  push(row - 1, col); push(row + 1, col);
  return out;
}

/* --------------------------- Verification -------------------------- */

export interface Placement {
  /** Piece taken from the tray. */
  piece: number;
  /** Slot it was pressed into. */
  slot: number;
  /** Milliseconds since the puzzle started. */
  atMs: number;
}

export interface SolveClaim {
  seed: string;
  difficulty: Difficulty;
  placements: Placement[];
  elapsedMs: number;
  hintsUsed: number;
}

export type VerifyResult =
  | {
      ok: true;
      pieces: number;
      elapsedMs: number;
      hintsUsed: number;
      stars: 1 | 2 | 3;
      score: number;
    }
  | { ok: false; reason: string };

/**
 * The slowest a placement can be and still count as one action, and the
 * fastest a person can physically place a piece. Below the floor it is
 * a script; a leaderboard that accepts scripts is worth nothing.
 */
const MIN_MS_PER_PIECE = 350;
const MAX_ELAPSED_MS = 6 * 60 * 60 * 1000;

export function verifySolve(claim: SolveClaim): VerifyResult {
  if (!isDifficulty(claim.difficulty)) return { ok: false, reason: "unknown difficulty" };
  if (!Array.isArray(claim.placements)) return { ok: false, reason: "placements must be an array" };

  const expected = pieceCount(claim.difficulty);
  if (claim.placements.length !== expected) {
    return {
      ok: false,
      reason: `the sphere is not finished — ${claim.placements.length} of ${expected} pieces placed`,
    };
  }
  if (!Number.isFinite(claim.elapsedMs) || claim.elapsedMs < 0) {
    return { ok: false, reason: "bad elapsed time" };
  }
  if (claim.elapsedMs > MAX_ELAPSED_MS) {
    return { ok: false, reason: "solve took too long to score" };
  }

  const seen = new Set<number>();
  let lastAt = -1;
  for (const p of claim.placements) {
    if (
      !p || typeof p.piece !== "number" || typeof p.slot !== "number" ||
      !Number.isInteger(p.piece) || !Number.isInteger(p.slot)
    ) {
      return { ok: false, reason: "malformed placement" };
    }
    if (p.piece < 0 || p.piece >= expected || p.slot < 0 || p.slot >= expected) {
      return { ok: false, reason: "placement refers to a piece that does not exist" };
    }
    if (seen.has(p.piece)) return { ok: false, reason: "the same piece was placed twice" };
    seen.add(p.piece);
    if (!fits(p.piece, p.slot)) {
      return { ok: false, reason: "a piece was recorded in a slot it does not fit" };
    }
    if (typeof p.atMs !== "number" || !Number.isFinite(p.atMs) || p.atMs < lastAt) {
      return { ok: false, reason: "placement times are out of order" };
    }
    lastAt = p.atMs;
  }
  if (seen.size !== expected) return { ok: false, reason: "not every piece was placed" };
  if (lastAt > claim.elapsedMs + 1000) {
    return { ok: false, reason: "placement times run past the end of the solve" };
  }
  if (claim.elapsedMs < expected * MIN_MS_PER_PIECE) {
    return { ok: false, reason: "pieces were placed faster than a person can place them" };
  }

  const hintsUsed = Math.max(0, Math.floor(claim.hintsUsed || 0));
  const spec = DIFFICULTIES[claim.difficulty];
  return {
    ok: true,
    pieces: expected,
    elapsedMs: claim.elapsedMs,
    hintsUsed,
    stars: starRating(claim.elapsedMs, hintsUsed, spec),
    score: scoreFor(claim.elapsedMs, hintsUsed, spec),
  };
}

export function starRating(
  elapsedMs: number, hintsUsed: number, spec: DifficultySpec,
): 1 | 2 | 3 {
  const underPar = elapsedMs / 1000 <= spec.parSeconds;
  const cleanHints = hintsUsed <= spec.freeHints;
  if (underPar && cleanHints) return 3;
  if (underPar || cleanHints) return 2;
  return 1;
}

/**
 * Leaderboard score. A jigsaw is a time trial, so time carries it,
 * with a penalty per hint and a weighting by piece count so a 240-piece
 * finish always outranks a 24-piece one.
 */
export function scoreFor(elapsedMs: number, hintsUsed: number, spec: DifficultySpec): number {
  const seconds = Math.max(elapsedMs / 1000, 1);
  const pace = spec.parSeconds / seconds;          // 1.0 = exactly par
  const hintPenalty = Math.max(0, hintsUsed - spec.freeHints) * 0.08;
  const weight = 1 + (spec.rows * spec.cols) / 60;
  return Math.max(1, Math.round(Math.max(0.1, pace - hintPenalty) * weight * 500));
}

/* ------------------------------ Daily ------------------------------ */

/** The shared daily puzzle — identical for every player, worldwide. */
export function dailySeed(date = new Date()): string {
  return `sok-daily-${date.toISOString().slice(0, 10)}`;
}

export function dailyKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** Which design today's daily uses, rotating through what is available. */
export function dailyDesignIndex(date = new Date(), available: number): number {
  if (available <= 0) return 0;
  return hashSeed(dailyKey(date)) % available;
}
