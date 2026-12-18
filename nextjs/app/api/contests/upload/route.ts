import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { entryGate, requestFingerprint } from "@/lib/contests/service";
import { INVENTION_CONTEST_ID } from "@/lib/contests/config";
import { putBlob } from "@/lib/blob";
import { getDb } from "@/lib/db/mongo";
import type { ContestAsset } from "@/lib/db/collections/contests";
import { RATE_LIMITED_MESSAGE, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

/* =================================================================== *
 * Supporting-file upload for an invention entry: sketches, photos,
 * diagrams and 3D files.
 *
 * Storage has two modes, and the asset records which one it used:
 *   • Vercel Blob when BLOB_READ_WRITE_TOKEN is set (the deployment
 *     path — the file never touches the database).
 *   • A `contestAssets` document otherwise, under a tighter cap, served
 *     back by GET /api/contests/upload/[id].
 *
 * The second mode exists so the feature works on a machine with no
 * Blob token rather than silently discarding an inventor's sketch. It
 * is capped hard, because a database is the wrong place for large files.
 * =================================================================== */

/** 8 MB on Blob, 2 MB when we have to keep it in Mongo. */
const MAX_BYTES_BLOB = 8 * 1024 * 1024;
const MAX_BYTES_DB = 2 * 1024 * 1024;

const ALLOWED: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
  // 3D files arrive as octet-stream from most browsers; the extension
  // in the filename is what identifies them.
  "application/octet-stream": "bin",
  "model/stl": "stl",
};

const ALLOWED_EXT = new Set([
  "png", "jpg", "jpeg", "webp", "gif", "pdf", "stl", "step", "stp", "obj", "3mf",
]);

export async function POST(req: Request) {
  const gate = await entryGate(INVENTION_CONTEST_ID);
  if (!gate.open) {
    return NextResponse.json({ error: gate.reason }, { status: 503 });
  }

  const fp = await requestFingerprint();

  const limit = await rateLimit("contest-upload", fp);
  if (!limit.ok) {
    return NextResponse.json({ error: RATE_LIMITED_MESSAGE }, {
      status: 429, headers: { "Retry-After": String(limit.retryAfter) },
    });
  }
  if (fp.botLike) {
    return NextResponse.json({ error: "Upload refused." }, { status: 403 });
  }

  let body: { dataUrl?: string; filename?: string };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Malformed request." }, { status: 400 }); }

  if (!body.dataUrl) {
    return NextResponse.json({ error: "No file received." }, { status: 400 });
  }

  const m = /^data:([^;,]+);base64,(.*)$/s.exec(body.dataUrl);
  if (!m) {
    return NextResponse.json({ error: "That file could not be read." }, { status: 400 });
  }
  const mime = m[1].toLowerCase();
  const filename = (body.filename ?? "upload").replace(/[^\w.\- ]+/g, "").slice(0, 120) || "upload";
  const ext = filename.includes(".")
    ? filename.split(".").pop()!.toLowerCase()
    : (ALLOWED[mime] ?? "");

  if (!(mime in ALLOWED) || !ALLOWED_EXT.has(ext)) {
    return NextResponse.json({
      error: "Supported files: PNG, JPG, WEBP, GIF, PDF, STL, STEP, OBJ or 3MF.",
    }, { status: 415 });
  }

  const buf = Buffer.from(m[2], "base64");
  if (buf.length === 0) {
    return NextResponse.json({ error: "That file is empty." }, { status: 400 });
  }

  const id = randomUUID();
  const hasBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const cap = hasBlob ? MAX_BYTES_BLOB : MAX_BYTES_DB;
  if (buf.length > cap) {
    return NextResponse.json({
      error: `That file is ${(buf.length / 1024 / 1024).toFixed(1)} MB. The limit is ${cap / 1024 / 1024} MB.`,
    }, { status: 413 });
  }

  const now = new Date().toISOString();
  let asset: ContestAsset;

  const blobUrl = hasBlob
    ? await putBlob(`contests/${INVENTION_CONTEST_ID}/${id}.${ext}`, buf, mime)
    : null;

  if (blobUrl) {
    asset = {
      id, contestId: INVENTION_CONTEST_ID, filename, mime, bytes: buf.length,
      url: blobUrl, storage: "blob", visitorHash: fp.visitorHash, createdAt: now,
    };
  } else {
    asset = {
      id, contestId: INVENTION_CONTEST_ID, filename, mime, bytes: buf.length,
      data: buf.toString("base64"), storage: "database",
      visitorHash: fp.visitorHash, createdAt: now,
    };
  }

  const db = await getDb();
  await db.collection<ContestAsset>("contestAssets").createIndex({ id: 1 }, { unique: true })
    .catch(() => {});
  await db.collection<ContestAsset>("contestAssets").insertOne({ ...asset });

  return NextResponse.json({
    ok: true,
    id,
    filename,
    bytes: buf.length,
    // The entry form stores this; /api/contests/entries only accepts
    // URLs under our own storage.
    url: asset.url ?? `/api/contests/upload/${id}`,
  });
}
