/* =================================================================== *
 * Shared spherical-board geometry.
 *
 * Every Sphere of Kings board is a cylinder: longitude wraps (the last
 * column and the first are neighbours), latitude does not (the top and
 * bottom bands are the poles). Royal Checkers and Imperial Kings each
 * grew their own copy of this logic; the newer titles share it, so a
 * seam bug is fixed once rather than five times.
 *
 * All coordinates are 1-indexed, matching the signed rules documents.
 * =================================================================== */

export interface Cell {
  col: number;
  row: number;
}

export function wrapCol(col: number, cols: number): number {
  return ((col - 1) % cols + cols) % cols + 1;
}

export function cellKey(c: Cell): string {
  return `${c.col}:${c.row}`;
}

/** True when two cells are the same square. */
export function sameCell(a: Cell, b: Cell): boolean {
  return a.col === b.col && a.row === b.row;
}

/**
 * Shortest distance between two columns, going either way round. The
 * seam means column 1 and column 14 are one step apart, not thirteen —
 * which is the single most common bug in code that forgets the board
 * is a cylinder.
 */
export function colDistance(a: number, b: number, cols: number): number {
  const d = Math.abs(a - b) % cols;
  return Math.min(d, cols - d);
}

/** The four orthogonal neighbours, with longitude wrapping. */
export function orthogonal(c: Cell, cols: number, rows: number): Cell[] {
  const out: Cell[] = [
    { col: wrapCol(c.col - 1, cols), row: c.row },
    { col: wrapCol(c.col + 1, cols), row: c.row },
  ];
  if (c.row > 1) out.push({ col: c.col, row: c.row - 1 });
  if (c.row < rows) out.push({ col: c.col, row: c.row + 1 });
  return out;
}

/** Orthogonal plus diagonal, with longitude wrapping. */
export function surrounding(c: Cell, cols: number, rows: number): Cell[] {
  const out: Cell[] = [];
  for (let dc = -1; dc <= 1; dc++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (dc === 0 && dr === 0) continue;
      const row = c.row + dr;
      if (row < 1 || row > rows) continue;
      out.push({ col: wrapCol(c.col + dc, cols), row });
    }
  }
  return out;
}

/** Unit steps usable by a sliding piece: N, S, E, W. */
export const STEPS: { dc: number; dr: number }[] = [
  { dc: 1, dr: 0 }, { dc: -1, dr: 0 }, { dc: 0, dr: 1 }, { dc: 0, dr: -1 },
];

/** Step once from a cell, or null if it would leave the poles. */
export function step(c: Cell, dc: number, dr: number, cols: number, rows: number): Cell | null {
  const row = c.row + dr;
  if (row < 1 || row > rows) return null;
  return { col: wrapCol(c.col + dc, cols), row };
}

/* --------------------------- Deterministic RNG --------------------- */

/**
 * mulberry32. Every engine that shuffles or rolls takes a seed, so a
 * game can be replayed exactly — for a bug report, for a replay, and
 * so a conformance suite can assert on a specific outcome instead of
 * hoping.
 */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], next: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A six-sided die. */
export function d6(next: () => number): number {
  return 1 + Math.floor(next() * 6);
}
