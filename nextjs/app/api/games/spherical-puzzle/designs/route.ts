import { NextResponse } from "next/server";
import { resolveDesigns } from "@/lib/games/spherical-puzzle/availability";

export const runtime = "nodejs";

/** The design picker's data: what is playable and what awaits artwork. */
export async function GET() {
  const designs = await resolveDesigns();
  return NextResponse.json(
    {
      designs: designs.map((d) => ({
        slug: d.slug,
        name: d.name,
        blurb: d.blurb,
        kind: d.kind,
        file: d.file ?? null,
        pattern: d.pattern ?? null,
        available: !!d.available,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
