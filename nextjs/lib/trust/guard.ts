import "server-only";
import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/auth/player-session";
import type { PlayerProfile } from "@/lib/db/collections/players";
import { evaluate, type Capability, type TrustState } from "./policy";
import { loadTrustState } from "./state";

/* Route-handler helpers so every API gate reads the same three lines. */

export type GuardResult =
  | { ok: true; player: PlayerProfile; trust: TrustState }
  | { ok: false; response: NextResponse };

/**
 * Resolve the signed-in player and check one capability.
 *
 *   const g = await guard("video-call");
 *   if (!g.ok) return g.response;
 *   // g.player / g.trust are safe to use
 */
export async function guard(cap: Capability): Promise<GuardResult> {
  const player = await currentPlayer();
  if (!player) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "not signed in", code: "needs-account" },
        { status: 401 },
      ),
    };
  }
  const trust = await loadTrustState(player);
  const denial = evaluate(trust, cap);
  if (denial) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: denial.message,
          code: denial.code,
          capability: denial.capability,
          remedyHref: denial.remedyHref,
        },
        { status: 403 },
      ),
    };
  }
  return { ok: true, player, trust };
}

/** Same check against an already-loaded player (saves a round trip). */
export async function guardPlayer(
  player: PlayerProfile,
  cap: Capability,
): Promise<GuardResult> {
  const trust = await loadTrustState(player);
  const denial = evaluate(trust, cap);
  if (denial) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: denial.message, code: denial.code, capability: denial.capability, remedyHref: denial.remedyHref },
        { status: 403 },
      ),
    };
  }
  return { ok: true, player, trust };
}

/** For server actions, which throw instead of returning a Response. */
export async function assertCan(player: PlayerProfile, cap: Capability): Promise<TrustState> {
  const trust = await loadTrustState(player);
  const denial = evaluate(trust, cap);
  if (denial) throw new Error(denial.message);
  return trust;
}
