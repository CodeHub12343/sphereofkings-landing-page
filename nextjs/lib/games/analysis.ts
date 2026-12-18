/* Post-game analysis.
 *
 * The second thing the memberships advertised and the platform did not
 * have (decision item 12, adopted 2026-11-30). Every match already
 * stores the full engine state after each ply, so an evaluation curve
 * can be derived exactly rather than estimated — no search, no engine
 * run, no guessing.
 *
 * It is deliberately modest and the copy says what it is: **material
 * balance per ply, and the moves where it turned.** It is not a
 * commentary engine and does not pretend to judge positional ideas. A
 * player looking at "you were four points up until move 23" learns
 * something true; a player reading invented prose about their "space
 * advantage" learns something made up.
 *
 * Pure: takes decoded boards, returns numbers. The route that feeds it
 * is app/api/matches/[id]/analysis/route.ts, gated on
 * `feature.advanced-analysis`.
 */

export interface AnalysedPly {
  /** 1-based ply number. */
  ply: number;
  /** Who moved. */
  by: "first" | "second";
  /**
   * Material balance from the FIRST player's point of view, in
   * centipawn-equivalents. Positive favours the first player.
   */
  balance: number;
  /** Change in balance caused by this ply. */
  swing: number;
  playedAt?: string;
}

export interface MatchAnalysis {
  plies: AnalysedPly[];
  /** The ply with the largest swing against the player who moved. */
  turningPoint: AnalysedPly | null;
  /** The three largest swings, biggest first. */
  biggestSwings: AnalysedPly[];
  /** Final balance, from the first player's point of view. */
  finalBalance: number;
  /** How many plies either side had the advantage. */
  leadPlies: { first: number; second: number; level: number };
  summary: string;
}

/**
 * Build the analysis from a balance per ply.
 *
 * `balances[i]` is the material balance AFTER ply i+1, from the first
 * player's point of view. The caller derives these by decoding each
 * stored state with the right engine, which is why this function takes
 * numbers and knows nothing about either game.
 */
export function analyse(
  balances: readonly number[],
  opts: { startBalance?: number; playedAt?: readonly string[] } = {},
): MatchAnalysis {
  const start = opts.startBalance ?? 0;
  const plies: AnalysedPly[] = balances.map((balance, i) => {
    const previous = i === 0 ? start : balances[i - 1];
    return {
      ply: i + 1,
      by: i % 2 === 0 ? "first" : "second",
      balance,
      swing: balance - previous,
      playedAt: opts.playedAt?.[i],
    };
  });

  // A swing "against" the mover is negative for the first player and
  // positive for the second — a blunder costs you, whichever side you
  // are. Rank by how much the mover lost.
  const cost = (p: AnalysedPly) => (p.by === "first" ? -p.swing : p.swing);
  const ranked = [...plies].sort((a, b) => cost(b) - cost(a));
  const biggestSwings = ranked.filter((p) => cost(p) > 0).slice(0, 3);

  const leadPlies = { first: 0, second: 0, level: 0 };
  for (const p of plies) {
    if (p.balance > 0) leadPlies.first += 1;
    else if (p.balance < 0) leadPlies.second += 1;
    else leadPlies.level += 1;
  }

  const finalBalance = plies.length ? plies[plies.length - 1].balance : start;
  const turningPoint = biggestSwings[0] ?? null;

  return {
    plies,
    turningPoint,
    biggestSwings,
    finalBalance,
    leadPlies,
    summary: summarise(plies, turningPoint, finalBalance, leadPlies),
  };
}

function summarise(
  plies: readonly AnalysedPly[],
  turningPoint: AnalysedPly | null,
  finalBalance: number,
  leadPlies: { first: number; second: number; level: number },
): string {
  if (plies.length === 0) return "No moves were played.";

  const who = finalBalance > 0 ? "the first player" : finalBalance < 0 ? "the second player" : "neither player";
  const parts: string[] = [];

  if (leadPlies.level === plies.length) {
    parts.push("Material stayed level for the whole game.");
  } else {
    const ahead = leadPlies.first > leadPlies.second ? "The first player" : "The second player";
    const n = Math.max(leadPlies.first, leadPlies.second);
    parts.push(`${ahead} was ahead on material for ${n} of ${plies.length} moves.`);
  }

  if (turningPoint && Math.abs(turningPoint.swing) >= 100) {
    const mover = turningPoint.by === "first" ? "the first player" : "the second player";
    parts.push(
      `The biggest single swing was move ${turningPoint.ply}, where ${mover} gave up ` +
      `${Math.abs(turningPoint.swing) / 100} points of material.`,
    );
  } else {
    parts.push("No single move cost more than a piece.");
  }

  if (finalBalance !== 0) {
    parts.push(`${who[0].toUpperCase()}${who.slice(1)} finished ${Math.abs(finalBalance) / 100} points up.`);
  }

  return parts.join(" ");
}

/**
 * Material balance of a decoded board, from one colour's point of view.
 * Kings are excluded: in Imperial Kings they are the win condition
 * rather than material, and counting 20,000 a king would drown every
 * other number on the curve.
 */
export function materialBalance(
  board: ReadonlyArray<ReadonlyArray<{ color: string; kind: string } | null>>,
  firstColor: string,
  values: Record<string, number>,
  excludeKinds: readonly string[] = ["king"],
): number {
  let balance = 0;
  for (const row of board) {
    for (const piece of row) {
      if (!piece || excludeKinds.includes(piece.kind)) continue;
      const v = values[piece.kind] ?? 0;
      balance += piece.color === firstColor ? v : -v;
    }
  }
  return balance;
}

/** Royal Checkers has no piece table of its own; this is it. */
export const CHECKERS_VALUES: Record<string, number> = { man: 100, king: 250 };
