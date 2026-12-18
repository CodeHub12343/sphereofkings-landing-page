import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/mongo";
import type { ContestAsset } from "@/lib/db/collections/contests";

export const runtime = "nodejs";

/**
 * Serve a supporting file that was stored in the database (the no-Blob
 * mode). Blob-stored assets are served by Blob directly and never reach
 * this handler.
 */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const db = await getDb();
  const asset = await db.collection<ContestAsset>("contestAssets")
    .findOne({ id }, { projection: { _id: 0 } });

  if (!asset) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (asset.url) return NextResponse.redirect(asset.url);
  if (!asset.data) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const buf = Buffer.from(asset.data, "base64");
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": asset.mime,
      "Content-Length": String(buf.length),
      "Content-Disposition": `inline; filename="${asset.filename.replace(/"/g, "")}"`,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
