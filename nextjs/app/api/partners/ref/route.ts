import { NextResponse } from "next/server";
import { requestFingerprint } from "@/lib/contests/service";
import {
  ensureBoardPartnershipIndexes, recordReferralClick,
} from "@/lib/db/collections/board-partnerships";

export const runtime = "nodejs";

/**
 * Count a visit that came from a partner's link.
 *
 * Counted once per browser, by a unique index rather than by a check
 * that could race. These counts live in their own collection: they must
 * never reach `referralEvents`, which the live giveaway draws from.
 *
 * The response is deliberately uninformative — a visitor cannot learn a
 * partner's totals by calling it.
 */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; }
  catch { return NextResponse.json({ ok: true }); }

  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!/^[A-Z0-9]{5,12}$/.test(code)) return NextResponse.json({ ok: true });

  const fp = await requestFingerprint();
  if (fp.botLike) return NextResponse.json({ ok: true });

  await ensureBoardPartnershipIndexes();
  await recordReferralClick(code, fp.visitorHash).catch(() => false);
  return NextResponse.json({ ok: true });
}
