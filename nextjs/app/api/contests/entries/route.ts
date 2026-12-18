import { NextResponse } from "next/server";
import { entryGate, requestFingerprint } from "@/lib/contests/service";
import { registerEntrant } from "@/lib/contests/register";
import { INVENTION_CONTEST_ID } from "@/lib/contests/config";
import {
  insertSubmission, submissionByEntrant,
} from "@/lib/db/collections/contests";
import { moderateText } from "@/lib/creation-station/moderation";
import { IP_DECLARATION_TEXT } from "@/lib/contests/declaration";
import { RATE_LIMITED_MESSAGE, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const FIELDS = [
  ["gameName", "Name of your game", 2, 120],
  ["category", "Game category", 2, 60],
  ["players", "Number of players", 1, 60],
  ["concept", "Your game concept", 40, 4000],
  ["rules", "How it is played and won", 40, 4000],
  ["pieces", "Game pieces and accessories", 10, 2000],
  ["printing", "How it could be 3D printed", 20, 2000],
] as const;

/**
 * Submit an entry to the Spherical Game Invention Challenge.
 *
 * Every field the brief specifies is required and persisted. Free-text
 * fields pass through the same moderation filter the Creation Station
 * uses, so an entry that trips it is flagged for review rather than
 * published or silently dropped.
 */
export async function POST(req: Request) {
  const gate = await entryGate(INVENTION_CONTEST_ID);
  if (!gate.open) {
    return NextResponse.json({ error: gate.reason }, { status: 503 });
  }

  const limit = await rateLimit("contest-entry", await requestFingerprint());
  if (!limit.ok) {
    return NextResponse.json({ error: RATE_LIMITED_MESSAGE }, {
      status: 429, headers: { "Retry-After": String(limit.retryAfter) },
    });
  }

  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; }
  catch { return NextResponse.json({ error: "Malformed request." }, { status: 400 }); }

  const str = (k: string) => typeof body[k] === "string" ? (body[k] as string).trim() : "";

  if (!str("email")) {
    return NextResponse.json({ error: "Enter your email address." }, { status: 400 });
  }
  if (body.age13Plus !== true) {
    return NextResponse.json({ error: "You must be 13 or older to enter." }, { status: 400 });
  }
  if (body.agreeRules !== true) {
    return NextResponse.json({ error: "Please agree to the official rules." }, { status: 400 });
  }
  if (body.ipDeclaration !== true) {
    return NextResponse.json(
      { error: "Please confirm this is your original concept." }, { status: 400 });
  }

  for (const [key, label, min, max] of FIELDS) {
    const v = str(key);
    if (v.length < min) {
      return NextResponse.json(
        { error: `${label}: please write at least ${min} characters.`, field: key },
        { status: 400 },
      );
    }
    if (v.length > max) {
      return NextResponse.json(
        { error: `${label}: please keep this under ${max} characters.`, field: key },
        { status: 400 },
      );
    }
  }

  // Uploaded asset URLs, as returned by /api/contests/upload. Only our
  // own storage is accepted, so an entry cannot smuggle in a link to
  // somewhere else and have it rendered in the admin review screen.
  const assetUrls = Array.isArray(body.assetUrls)
    ? (body.assetUrls as unknown[])
        .filter((u): u is string => typeof u === "string")
        .filter((u) => u.startsWith("/api/contests/upload/") ||
                       u.startsWith("https://") && u.includes(".public.blob.vercel-storage.com/"))
        .slice(0, 10)
    : [];

  const reg = await registerEntrant({
    contest: gate.contest,
    email: str("email"),
    displayName: str("fullName"),
    country: str("country"),
  });
  if (!reg.ok) return NextResponse.json({ error: reg.error }, { status: reg.status });

  // One entry per person: an entrant who already submitted cannot file
  // a second invention.
  const mine = await submissionByEntrant(INVENTION_CONTEST_ID, reg.entrant.id);
  if (mine) {
    return NextResponse.json({
      ok: true, alreadySubmitted: true,
      needsConfirmation: !reg.entrant.emailVerifiedAt,
      message: "You have already submitted an invention. One entry per person.",
    });
  }

  const moderation = moderateText(
    str("gameName"), str("concept"), str("rules"), str("pieces"), str("printing"),
  );
  if (moderation.state === "blocked") {
    return NextResponse.json(
      { error: "This entry contains content we cannot accept. " + moderation.notes.join(" ") },
      { status: 400 },
    );
  }

  const submission = await insertSubmission({
    contestId: INVENTION_CONTEST_ID,
    entrantId: reg.entrant.id,
    gameName: str("gameName"),
    category: str("category"),
    players: str("players"),
    concept: str("concept"),
    rules: str("rules"),
    pieces: str("pieces"),
    printing: str("printing"),
    assetUrls,
    ipDeclaration: true,
    ipDeclarationText: IP_DECLARATION_TEXT,
    adminNotes: moderation.state === "flagged"
      ? `Flagged by moderation (${moderation.flags.join(", ")}): ${moderation.notes.join(" ")}`
      : undefined,
  });

  return NextResponse.json({
    ok: true,
    alreadySubmitted: false,
    submissionId: submission.id,
    needsConfirmation: !reg.entrant.emailVerifiedAt,
    emailSent: reg.emailSent,
    message: reg.entrant.emailVerifiedAt
      ? "Your invention has been entered. Thank you."
      : "Your invention is recorded. Check your inbox and click the confirmation link to make it count.",
  });
}
