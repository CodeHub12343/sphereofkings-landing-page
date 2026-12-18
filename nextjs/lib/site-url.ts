/**
 * The site's own origin, with no trailing slash.
 *
 * Deliberately dependency-free: `app/robots.ts` and `app/sitemap.ts`
 * run at build time, so anything they import is pulled into the build.
 * A copy of this expression exists in about ten server modules
 * (lib/auth/email-confirm.ts, lib/merch/fulfilment.ts, lib/trust/*,
 * several admin actions); they are left alone here rather than
 * refactored during a QA pass, but this is the module they should all
 * use. The fallback matches theirs exactly, so no behaviour differs.
 */
export function siteOrigin(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sphereofkings.com")
    .replace(/\/$/, "");
}
