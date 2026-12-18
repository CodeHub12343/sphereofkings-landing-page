import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { currentPlayer } from "@/lib/auth/player-session";
import {
  DIFFICULTIES, buildPuzzle, dailyDesignIndex, dailyKey, dailySeed, isDifficulty,
} from "@/lib/games/spherical-puzzle/jigsaw";
import { playable, resolveDesign } from "@/lib/games/spherical-puzzle/availability";
import { DEFAULT_DESIGN_SLUG } from "@/lib/games/spherical-puzzle/designs";
import { hasSolvedDaily } from "@/lib/db/collections/sphere-solves";
import { hasMongo } from "@/lib/db/mongo";

export const runtime = "nodejs";

/**
 * Deal a new sphere.
 *
 * The SERVER picks the seed. A client-chosen seed would let a player
 * hunt for an easy tray order and submit it as a leaderboard run.
 *
 *   ?mode=daily     today's shared worldwide puzzle (scored once)
 *   ?mode=practice  a fresh seed, unscored on the daily board
 *   ?design=<slug>  practice only; the daily picks its own design
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const difficulty = url.searchParams.get("difficulty") ?? "standard";
  if (!isDifficulty(difficulty)) {
    return NextResponse.json({ error: "unknown difficulty" }, { status: 400 });
  }
  const mode = url.searchParams.get("mode") === "practice" ? "practice" : "daily";

  const available = await playable();
  if (available.length === 0) {
    return NextResponse.json(
      { error: "No puzzle artwork is installed on this environment." },
      { status: 503 },
    );
  }

  // The daily rotates through the PRODUCT artwork so everyone builds the
  // same picture on the same day; practice lets you choose.
  //
  // The code-drawn patterns are stand-ins until that artwork lands, not
  // product designs, so they stay out of the rotation. Including them
  // meant the daily could open on Night Sphere — a near-black star field
  // whose pieces are hard to tell apart — simply because of the date.
  // With no artwork installed the daily now shows the default sphere.
  const rotation = available.filter((d) => d.kind === "artwork");
  let design = rotation.length > 0
    ? rotation[dailyDesignIndex(new Date(), rotation.length)]
    : available.find((d) => d.slug === DEFAULT_DESIGN_SLUG) ?? available[0];
  if (mode === "practice") {
    const asked = url.searchParams.get("design");
    const chosen = asked ? await resolveDesign(asked) : null;
    if (chosen?.available) design = chosen;
    else design = available.find((d) => d.slug === DEFAULT_DESIGN_SLUG) ?? available[0];
  }

  const seed = mode === "daily" ? dailySeed() : `practice-${randomUUID()}`;
  const layout = buildPuzzle(seed, difficulty);

  let alreadyScored = false;
  if (mode === "daily" && hasMongo()) {
    const me = await currentPlayer();
    if (me) {
      alreadyScored = await hasSolvedDaily(me.id, dailyKey(), difficulty).catch(() => false);
    }
  }

  return NextResponse.json(
    {
      mode,
      seed,
      difficulty,
      spec: DIFFICULTIES[difficulty],
      rows: layout.rows,
      cols: layout.cols,
      pieces: layout.pieces,
      tray: layout.tray,
      design: {
        slug: design.slug,
        name: design.name,
        blurb: design.blurb,
        kind: design.kind,
        file: design.file ?? null,
        pattern: design.pattern ?? null,
      },
      dailyKey: mode === "daily" ? dailyKey() : null,
      alreadyScored,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
