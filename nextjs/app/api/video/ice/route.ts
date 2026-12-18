import { NextResponse } from "next/server";
import { guard } from "@/lib/trust/guard";
import { iceConfig } from "@/lib/video/ice";
import { relayAdvisory } from "@/lib/video/policy";

import { flag } from "@/lib/feature-flags";

export const runtime = "nodejs";

/**
 * Mint ICE servers for the signed-in player. Credentials are short-lived
 * and tied to the player id, so a relay session is traceable. Guarded on
 * the video capability so an unverified or sanctioned account cannot
 * even obtain TURN credentials.
 */
export async function GET() {
  // ADR gate: no A/V endpoint answers until the child-safety policy
  // covers calling. See docs/IMPLEMENTATION_PLAN.md Phase 5.
  if (!flag("videoCalls")) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const g = await guard("video-call");
  if (!g.ok) return g.response;
  const config = iceConfig(g.player.id);
  // Told, not left spinning. An advisory is not a gate: a pair that can
  // connect directly still should.
  return NextResponse.json(
    { ...config, advisory: relayAdvisory(config.hasRelay) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
