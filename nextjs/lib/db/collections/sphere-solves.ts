import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db/mongo";
import type { Difficulty } from "@/lib/games/spherical-puzzle/jigsaw";

/** One verified Spherical Puzzle solve. Only verified solves are stored. */
export interface SphereSolve {
  _id?: ObjectId;
  id: string;
  /** Absent for a signed-out guest solve (kept for the player's own view). */
  playerId?: string;
  username?: string;
  displayName?: string;
  seed: string;
  /** UTC date key when the solve was for that day's shared puzzle. */
  dailyKey?: string;
  difficulty: Difficulty;
  /** How many pieces the sphere had. */
  pieces: number;
  /** Hints taken; a clean build is worth more. */
  hintsUsed: number;
  /** Which picture was built. */
  designSlug?: string;
  elapsedMs: number;
  stars: 1 | 2 | 3;
  score: number;
  createdAt: string;
}

const COL = "sphereSolves";

export async function ensureSphereSolveIndexes(): Promise<void> {
  const db = await getDb();
  await Promise.all([
    db.collection<SphereSolve>(COL).createIndex({ id: 1 }, { unique: true }),
    db.collection<SphereSolve>(COL).createIndex({ dailyKey: 1, difficulty: 1, score: -1 }),
    db.collection<SphereSolve>(COL).createIndex({ difficulty: 1, score: -1 }),
    db.collection<SphereSolve>(COL).createIndex({ playerId: 1, createdAt: -1 }),
    // One scored daily entry per player per difficulty — the first solve
    // counts, so a player cannot farm the same puzzle for a better run.
    db.collection<SphereSolve>(COL).createIndex(
      { playerId: 1, dailyKey: 1, difficulty: 1 },
      { unique: true, partialFilterExpression: { dailyKey: { $exists: true }, playerId: { $exists: true } } },
    ),
  ]);
}

export async function insertSolve(solve: SphereSolve): Promise<"stored" | "duplicate"> {
  const db = await getDb();
  try {
    await db.collection<SphereSolve>(COL).insertOne(solve);
    return "stored";
  } catch (err) {
    // Unique-index violation = this player already has a scored run on
    // today's puzzle at this depth. Not an error, just not counted twice.
    if (typeof err === "object" && err && (err as { code?: number }).code === 11000) {
      return "duplicate";
    }
    throw err;
  }
}

export async function dailyLeaderboard(
  dailyKey: string, difficulty: Difficulty, limit = 25,
): Promise<SphereSolve[]> {
  const db = await getDb();
  return db.collection<SphereSolve>(COL)
    .find({ dailyKey, difficulty }, { projection: { _id: 0 } })
    .sort({ score: -1, elapsedMs: 1 }).limit(limit).toArray();
}

export async function allTimeLeaderboard(
  difficulty: Difficulty, limit = 25,
): Promise<SphereSolve[]> {
  const db = await getDb();
  return db.collection<SphereSolve>(COL)
    .find({ difficulty, playerId: { $exists: true } }, { projection: { _id: 0 } })
    .sort({ score: -1, elapsedMs: 1 }).limit(limit).toArray();
}

export async function playerBests(playerId: string): Promise<SphereSolve[]> {
  const db = await getDb();
  const rows = await db.collection<SphereSolve>(COL)
    .find({ playerId }, { projection: { _id: 0 } })
    .sort({ score: -1 }).limit(200).toArray();
  const best = new Map<string, SphereSolve>();
  for (const r of rows) {
    const current = best.get(r.difficulty);
    if (!current || r.score > current.score) best.set(r.difficulty, r);
  }
  return [...best.values()];
}

export async function countSolvesFor(playerId: string): Promise<number> {
  const db = await getDb();
  return db.collection<SphereSolve>(COL).countDocuments({ playerId });
}

/**
 * Non-daily solves recorded for a player since the given ISO instant.
 * The free-tier quota is measured against this; the shared daily puzzle
 * is excluded because it is free to everyone (lib/store/gates.ts).
 */
export async function countFreeQuotaSolvesSince(
  playerId: string, sinceIso: string,
): Promise<number> {
  const db = await getDb();
  return db.collection<SphereSolve>(COL).countDocuments({
    playerId,
    createdAt: { $gte: sinceIso },
    // A guest-era row may have no dailyKey at all; either shape counts
    // as "not the shared daily puzzle".
    dailyKey: { $in: [undefined, ""] },
  });
}

export async function hasSolvedDaily(
  playerId: string, dailyKey: string, difficulty: Difficulty,
): Promise<boolean> {
  const db = await getDb();
  const n = await db.collection<SphereSolve>(COL)
    .countDocuments({ playerId, dailyKey, difficulty });
  return n > 0;
}
