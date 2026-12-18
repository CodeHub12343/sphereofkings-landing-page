import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import { getMatch } from "@/lib/db/collections/matches";
import { entitlementSlugs } from "@/lib/store/entitlements";
import { canAnalyse } from "@/lib/store/gates";
import {
  analyse, materialBalance, CHECKERS_VALUES,
} from "@/lib/games/analysis";

export const runtime = "nodejs";

/* Post-game analysis — the enforcement point for
 * `feature.advanced-analysis` (decision item 12).
 *
 * Every match stores the full engine state after each ply, so the
 * evaluation curve is derived exactly: no search, no engine run, no
 * estimate. What it reports is material balance per move and where it
 * turned, which is what the card now promises. */

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentPlayer();
  if (!me) return NextResponse.json({ error: "not signed in" }, { status: 401 });

  const { id } = await params;
  const match = await getMatch(id);
  if (!match) return NextResponse.json({ error: "no such match" }, { status: 404 });

  const parties = [match.challenger.playerId, match.opponent.playerId];
  if (!parties.includes(me.id)) {
    return NextResponse.json({ error: "not your match" }, { status: 403 });
  }
  if (match.status !== "finished") {
    return NextResponse.json(
      { error: "Analysis is available once the game is over.", code: "not-finished" },
      { status: 409 },
    );
  }

  const entitlements = await entitlementSlugs(me.id).catch(() => [] as string[]);
  if (!canAnalyse(entitlements)) {
    return NextResponse.json(
      {
        error:
          "Post-game analysis is part of a Kings Club membership. It shows how material swung through the game and which move turned it.",
        code: "needs-analysis",
        remedyHref: "/store#club-knight-month",
      },
      { status: 402 },
    );
  }

  // Decode each stored state with the right engine and take material.
  const balances: number[] = [];
  const playedAt: string[] = [];
  try {
    if (match.game === "imperial-kings") {
      const { decode, PIECE_VALUES } = await import("@/lib/games/imperial-kings/engine");
      for (const mv of match.moves) {
        const state = decode(mv.resultingState);
        balances.push(materialBalance(state.board, "white", PIECE_VALUES));
        playedAt.push(mv.playedAt);
      }
    } else {
      const { decode } = await import("@/lib/games/royal-checkers/engine");
      for (const mv of match.moves) {
        const state = decode(mv.resultingState);
        balances.push(materialBalance(state.board, "red", CHECKERS_VALUES));
        playedAt.push(mv.playedAt);
      }
    }
  } catch {
    // A state written by an older engine format is not an error worth
    // showing a player — there is simply nothing to chart.
    return NextResponse.json(
      { error: "This game was recorded before analysis existed.", code: "unreadable" },
      { status: 409 },
    );
  }

  const analysis = analyse(balances, { playedAt });

  return NextResponse.json({
    ok: true,
    game: match.game,
    // Who "first" is, so the client can label the curve with names
    // rather than colours.
    first: {
      playerId: match.challenger.playerId,
      username: match.challenger.username,
    },
    second: {
      playerId: match.opponent.playerId,
      username: match.opponent.username,
    },
    ...analysis,
  });
}
