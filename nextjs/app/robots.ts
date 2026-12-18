import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site-url";

/**
 * robots.txt. The site had none, so nothing was declared off-limits and
 * no sitemap was advertised.
 *
 * The Disallow list is not decoration. A brand's private showcase is
 * reached by an unguessable share token; the page itself is already
 * `noindex`, but a token pasted into a chat or an email can end up in a
 * crawler's queue, and a crawler that respects robots.txt will not
 * fetch it at all. /admin and the account areas are listed for the
 * same reason. None of this is a security control — the token check and
 * the session check are — it is one more layer that costs nothing.
 */
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/api/",
          "/licensing/dashboard",
          "/licensing/showcase",
          "/licensing/enter",
          "/influencers/boards/dashboard",
          "/sponsor/signin",
          "/consent/",
          "/me",
          "/contests/verify",
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
