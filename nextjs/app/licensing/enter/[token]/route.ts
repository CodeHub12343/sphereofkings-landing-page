import { NextRequest, NextResponse } from "next/server";
import {
  BRAND_SESSION_COOKIE, BRAND_SESSION_TTL_SECONDS, createSessionToken,
} from "@/lib/auth/token";
import { recordAuditEvent } from "@/lib/db/collections/audit";
import { getBrandByShareToken, touchLastSeen } from "@/lib/db/collections/brand-licensing";

/**
 * Turn a showcase link into a brand session.
 *
 * The share token already decides who may see a brand's concepts; this
 * exchanges it for a cookie so the rights holder can come back, react
 * to concepts and write to us without the link in their address bar.
 *
 * The token is NOT consumed. An administrator revokes access by
 * turning the share off or reissuing it, which is the same control
 * they already understand — and it kills existing sessions too,
 * because every page re-checks the share is still live.
 */
export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token } = await ctx.params;
  const url = req.nextUrl.clone();

  const brand = await getBrandByShareToken(token).catch(() => null);
  if (!brand) {
    // A wrong token, a revoked one and a disabled share look the same.
    url.pathname = "/licensing";
    url.search = "?error=link";
    return NextResponse.redirect(url, 302);
  }

  const session = await createSessionToken({
    kind: "brand", id: brand.id, ttlSeconds: BRAND_SESSION_TTL_SECONDS,
  });

  await touchLastSeen(brand.id).catch(() => {});
  await recordAuditEvent({
    actor: { kind: "system" },
    action: "licensing.brand.signin",
    target: { collection: "licensingBrands", id: brand.id },
    summary: `${brand.name} opened their private dashboard.`,
  }).catch(() => {});

  url.pathname = "/licensing/dashboard";
  url.search = "";
  const res = NextResponse.redirect(url, 302);
  res.cookies.set(BRAND_SESSION_COOKIE, session, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: BRAND_SESSION_TTL_SECONDS,
  });
  return res;
}
