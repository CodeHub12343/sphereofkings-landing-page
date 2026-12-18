import { NextResponse } from "next/server";
import { requestFingerprint } from "@/lib/contests/service";
import {
  ensureBrandLicensingIndexes, recordInterest, publicConceptExists,
} from "@/lib/db/collections/brand-licensing";
import {
  validInterestTarget, splitBrandConcept, type InterestTarget,
} from "@/lib/licensing/studio";
import { RATE_LIMITED_MESSAGE, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * Register interest in a format or an industry.
 *
 * One per visitor per target, de-duplicated by a unique index rather
 * than by a check that could race. The response says whether it
 * counted, so the button can tell "thank you" from "already noted",
 * but it never reports a total — nobody should be able to read the
 * tallies by poking this endpoint.
 */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; }
  catch { return NextResponse.json({ error: "Malformed request." }, { status: 400 }); }

  const kind =
    body.kind === "format" || body.kind === "category" || body.kind === "brand-concept"
      ? body.kind
      : null;
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!kind || !id) {
    return NextResponse.json({ error: "Nothing to register." }, { status: 400 });
  }

  const target = { kind, id } as InterestTarget;
  if (!validInterestTarget(target)) {
    return NextResponse.json({ error: "We do not have that one." }, { status: 404 });
  }

  /*
   * A brand-concept vote must name a brand that is actually published.
   * Checked before the rate limiter, and answered with the same 404 an
   * unknown format gets: a vote endpoint must not become a way to find
   * out that an unpublished brand exists.
   */
  if (target.kind === "brand-concept") {
    const parts = splitBrandConcept(target.id);
    if (!parts || !(await publicConceptExists(parts.brandId, parts.formatId))) {
      return NextResponse.json({ error: "We do not have that one." }, { status: 404 });
    }
  }

  const fp = await requestFingerprint();

  const limit = await rateLimit("licensing-interest", fp);
  if (!limit.ok) {
    return NextResponse.json({ error: RATE_LIMITED_MESSAGE }, {
      status: 429, headers: { "Retry-After": String(limit.retryAfter) },
    });
  }

  if (fp.botLike) {
    // Answer normally rather than explaining the heuristic.
    return NextResponse.json({ ok: true, counted: false });
  }

  await ensureBrandLicensingIndexes();
  const counted = await recordInterest(target, fp.visitorHash);
  return NextResponse.json({ ok: true, counted });
}
