import { NextResponse } from "next/server";
import {
  createInquiry, ensureBrandLicensingIndexes,
} from "@/lib/db/collections/brand-licensing";
import { CATEGORIES } from "@/lib/licensing/studio";
import { moderateText } from "@/lib/creation-station/moderation";
import { requestFingerprint } from "@/lib/contests/service";
import { RATE_LIMITED_MESSAGE, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const INTERESTS = [
  "Licensing partnership",
  "An exclusive product collection",
  "Promotional merchandise",
  "A custom prototype",
  "Distribution",
  "Something else",
];

/**
 * A licensing inquiry from someone who represents a brand.
 *
 * Stored privately for an administrator to read. Nothing a person
 * types here is published: the public side of this portal has no place
 * to put a brand name, which is the point.
 */
export async function POST(req: Request) {
  const limit = await rateLimit("licensing-inquiry", await requestFingerprint());
  if (!limit.ok) {
    return NextResponse.json({ error: RATE_LIMITED_MESSAGE }, {
      status: 429, headers: { "Retry-After": String(limit.retryAfter) },
    });
  }

  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; }
  catch { return NextResponse.json({ error: "Malformed request." }, { status: 400 }); }

  const str = (k: string) => typeof body[k] === "string" ? (body[k] as string).trim() : "";

  const fullName = str("fullName");
  const brandName = str("brandName");
  const email = str("email");
  const role = str("role");
  const interest = str("interest");
  const vision = str("vision");
  const categoryId = str("categoryId");

  if (fullName.length < 2) {
    return NextResponse.json({ error: "Tell us your name." }, { status: 400 });
  }
  if (brandName.length < 2) {
    return NextResponse.json({ error: "Which brand or company?" }, { status: 400 });
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: "That email address does not look right." }, { status: 400 });
  }
  if (role.length < 2) {
    return NextResponse.json({ error: "What is your role there?" }, { status: 400 });
  }
  if (!INTERESTS.includes(interest)) {
    return NextResponse.json({ error: "Choose what you are interested in." }, { status: 400 });
  }
  if (vision.length < 20) {
    return NextResponse.json(
      { error: "Tell us a little more — a sentence or two about what you have in mind." },
      { status: 400 },
    );
  }
  if (vision.length > 4000) {
    return NextResponse.json({ error: "That is longer than we can take." }, { status: 400 });
  }
  if (categoryId && !CATEGORIES.some((c) => c.id === categoryId)) {
    return NextResponse.json({ error: "Unknown category." }, { status: 400 });
  }

  // The same filter the Creation Station uses. It is synchronous and
  // returns flags, not a verdict. An inquiry naming a protected brand
  // is EXPECTED here — that is who we want to hear from — so a flag is
  // recorded as a note for the reader, never a reason to refuse. Only
  // genuinely unsafe content is turned away.
  const moderation = moderateText(brandName, vision);
  if (moderation.state === "blocked") {
    return NextResponse.json(
      { error: "We cannot accept this message. " + moderation.notes.join(" ") },
      { status: 400 },
    );
  }
  const flagged = moderation.state === "flagged";

  await ensureBrandLicensingIndexes();
  const row = await createInquiry({
    fullName, brandName, email, role, interest, vision,
    ...(categoryId ? { categoryId } : {}),
    ...(flagged
      ? { adminNotes: `Filter notes on submission: ${moderation.notes.join(" ")}` }
      : {}),
  });

  return NextResponse.json({ ok: true, id: row.id });
}
