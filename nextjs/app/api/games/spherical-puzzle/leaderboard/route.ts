import { NextResponse } from "next/server";
import { dailyKey, isDifficulty } from "@/lib/games/spherical-puzzle/jigsaw";
import { allTimeLeaderboard, dailyLeaderboard } from "@/lib/db/collections/sphere-solves";
import { hasMongo } from "@/lib/db/mongo";

export const runtime = "nodejs";

export async function GET(req: Request) {
  if (!hasMongo()) return NextResponse.json({ daily: [], allTime: [] });
  const url = new URL(req.url);
  const difficulty = url.searchParams.get("difficulty") ?? "standard";
  if (!isDifficulty(difficulty)) {
    return NextResponse.json({ error: "unknown difficulty" }, { status: 400 });
  }
  const [daily, allTime] = await Promise.all([
    dailyLeaderboard(dailyKey(), difficulty, 25).catch(() => []),
    allTimeLeaderboard(difficulty, 25).catch(() => []),
  ]);
  const strip = (r: {
    displayName?: string; username?: string; score: number;
    pieces?: number; hintsUsed?: number; elapsedMs: number; stars: number;
  }) => ({
    name: r.displayName ?? r.username ?? "Anonymous",
    username: r.username ?? null,
    score: r.score,
    pieces: r.pieces ?? 0,
    hintsUsed: r.hintsUsed ?? 0,
    elapsedMs: r.elapsedMs,
    stars: r.stars,
  });
  return NextResponse.json({
    difficulty,
    dailyKey: dailyKey(),
    daily: daily.map(strip),
    allTime: allTime.map(strip),
  });
}
