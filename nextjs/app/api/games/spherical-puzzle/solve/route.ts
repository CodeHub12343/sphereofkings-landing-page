import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { currentPlayer } from "@/lib/auth/player-session";
import {
  dailyKey, dailySeed, isDifficulty, verifySolve, type Placement,
} from "@/lib/games/spherical-puzzle/jigsaw";
import {
  countFreeQuotaSolvesSince, ensureSphereSolveIndexes, insertSolve,
  type SphereSolve,
} from "@/lib/db/collections/sphere-solves";
import { entitlementSlugs } from "@/lib/store/entitlements";
import { puzzleQuota } from "@/lib/store/gates";
import { evaluate } from "@/lib/trust/policy";
import { loadTrustState } from "@/lib/trust/state";
import { hasMongo } from "@/lib/db/mongo";

export const runtime = "nodejs";

/**
 * Submit a finished sphere. The server replays the placement log
 * against the layout it derives from the seed it issued: every piece
 * present exactly once, every piece in a slot it fits, times in order,
 * and a pace a person could actually manage.
 */
export async function POST(req: Request) {
  let body: {
    seed?: string;
    difficulty?: string;
    placements?: Placement[];
    elapsedMs?: number;
    hintsUsed?: number;
    design?: string;
  };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  if (!body.seed || !isDifficulty(body.difficulty)) {
    return NextResponse.json({ error: "seed and difficulty are required" }, { status: 400 });
  }

  const verdict = verifySolve({
    seed: body.seed,
    difficulty: body.difficulty,
    placements: body.placements ?? [],
    elapsedMs: body.elapsedMs ?? 0,
    hintsUsed: body.hintsUsed ?? 0,
  });
  if (!verdict.ok) {
    return NextResponse.json({ error: verdict.reason, code: "rejected" }, { status: 422 });
  }

  const isDaily = body.seed === dailySeed();
  const me = await currentPlayer();

  // A guest can build and see the result; only an account is scored.
  if (!me || !hasMongo()) {
    return NextResponse.json({
      ok: true, verified: true, scored: false,
      reason: me ? null : "Sign in to put this build on the leaderboard.",
      pieces: verdict.pieces,
      elapsedMs: verdict.elapsedMs,
      hintsUsed: verdict.hintsUsed,
      stars: verdict.stars,
      score: verdict.score,
    });
  }

  const trust = await loadTrustState(me);
  if (evaluate(trust, "appear-on-leaderboard")) {
    return NextResponse.json({
      ok: true, verified: true, scored: false,
      reason: "This build is not published to the leaderboard on your account.",
      pieces: verdict.pieces,
      elapsedMs: verdict.elapsedMs,
      hintsUsed: verdict.hintsUsed,
      stars: verdict.stars,
      score: verdict.score,
    });
  }

  await ensureSphereSolveIndexes().catch(() => {});

  /* The free tier (lib/store/gates.ts, decision item 12). The build is
   * always verified and always shown to the player — what the quota
   * limits is SCORING it. Refusing to acknowledge a puzzle somebody
   * just finished would be a worse product than the one we are
   * charging to improve.
   *
   * The shared daily puzzle never counts: it is the same board for
   * everyone and the leaderboard is built on it, so charging for it
   * would make that a paid leaderboard. */
  const entitlements = await entitlementSlugs(me.id).catch(() => [] as string[]);
  const startOfDayUtc = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
  const solvedToday = isDaily
    ? 0
    : await countFreeQuotaSolvesSince(me.id, startOfDayUtc).catch(() => 0);
  const quota = puzzleQuota({ entitlements, solvedToday, isDaily });
  if (!quota.allowed) {
    return NextResponse.json({
      ok: true, verified: true, scored: false,
      reason: quota.message,
      code: "free-quota-reached",
      remedyHref: quota.remedyHref,
      pieces: verdict.pieces,
      elapsedMs: verdict.elapsedMs,
      hintsUsed: verdict.hintsUsed,
      stars: verdict.stars,
      score: verdict.score,
    });
  }

  const solve: SphereSolve = {
    id: randomUUID(),
    playerId: me.id,
    username: me.username,
    displayName: me.displayName,
    seed: body.seed,
    dailyKey: isDaily ? dailyKey() : undefined,
    difficulty: body.difficulty,
    pieces: verdict.pieces,
    hintsUsed: verdict.hintsUsed,
    designSlug: typeof body.design === "string" ? body.design.slice(0, 40) : undefined,
    elapsedMs: verdict.elapsedMs,
    stars: verdict.stars,
    score: verdict.score,
    createdAt: new Date().toISOString(),
  };
  const outcome = await insertSolve(solve);

  return NextResponse.json({
    ok: true,
    verified: true,
    scored: outcome === "stored",
    reason:
      outcome === "duplicate"
        ? "Your first build of today's sphere at this size is the one that counts."
        : null,
    pieces: verdict.pieces,
    elapsedMs: verdict.elapsedMs,
    hintsUsed: verdict.hintsUsed,
    stars: verdict.stars,
    score: verdict.score,
    // How many free scored builds are left today; null when unlimited.
    freeBuildsLeft: quota.remaining,
  });
}
