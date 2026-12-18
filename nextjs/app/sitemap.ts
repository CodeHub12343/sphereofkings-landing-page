import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site-url";
import { CONCEPT_FORMATS } from "@/lib/licensing/studio";

/**
 * sitemap.xml. The site had none.
 *
 * WHY THE LIST IS WRITTEN OUT
 *
 * Walking the app directory would be shorter and wrong: it would sweep
 * in the account pages, the sign-in forms, the checkout, the private
 * dashboards and the token routes, and a sitemap is a request to index
 * every URL in it. Each entry below is a page a stranger should be able
 * to find. Anything not listed is either private, a step inside a flow,
 * or content whose own route generates its entries.
 *
 * `priority` is a hint, not a ranking: the contest pages lead because
 * the campaign is what the site is for until 19 January 2027.
 */

type Entry = { path: string; priority: number; frequency: MetadataRoute.Sitemap[number]["changeFrequency"] };

const PAGES: Entry[] = [
  { path: "/",                 priority: 1.0,  frequency: "weekly" },

  // The two contests — the campaign's front door.
  { path: "/contests",         priority: 0.95, frequency: "daily" },
  { path: "/contests/vote",    priority: 0.9,  frequency: "daily" },
  { path: "/contests/invent",  priority: 0.9,  frequency: "daily" },
  { path: "/contests/rules",   priority: 0.7,  frequency: "monthly" },
  { path: "/contests/winners", priority: 0.6,  frequency: "weekly" },

  // The product itself.
  { path: "/shop",             priority: 0.9,  frequency: "weekly" },
  { path: "/play",             priority: 0.8,  frequency: "weekly" },
  { path: "/how-to-play",      priority: 0.7,  frequency: "monthly" },
  { path: "/play/royal-checkers",   priority: 0.6, frequency: "monthly" },
  { path: "/play/imperial-kings",   priority: 0.6, frequency: "monthly" },
  { path: "/play/spherical-puzzle", priority: 0.6, frequency: "monthly" },
  { path: "/play/mindsphere-quest", priority: 0.6, frequency: "monthly" },
  { path: "/puzzles",          priority: 0.6,  frequency: "monthly" },
  { path: "/merch",            priority: 0.6,  frequency: "weekly" },

  // Ways to take part.
  { path: "/schools",            priority: 0.8, frequency: "monthly" },
  { path: "/influencers",        priority: 0.7, frequency: "monthly" },
  { path: "/influencers/boards", priority: 0.75, frequency: "weekly" },
  { path: "/influencers/boards/leaderboard", priority: 0.5, frequency: "daily" },
  { path: "/creators",         priority: 0.6,  frequency: "monthly" },
  { path: "/sponsorship",      priority: 0.7,  frequency: "monthly" },
  { path: "/wholesale",        priority: 0.5,  frequency: "monthly" },
  { path: "/affiliate",        priority: 0.5,  frequency: "monthly" },
  { path: "/license",          priority: 0.5,  frequency: "monthly" },
  { path: "/sweepstakes",      priority: 0.5,  frequency: "weekly" },
  { path: "/donate",           priority: 0.4,  frequency: "monthly" },

  // The licensing studio — public pages only. The brand dashboard and
  // every private showcase are left out on purpose.
  { path: "/licensing",           priority: 0.7, frequency: "monthly" },
  { path: "/licensing/directory", priority: 0.6, frequency: "weekly" },
  { path: "/licensing/apply",     priority: 0.6, frequency: "monthly" },

  // Who we are.
  { path: "/company",          priority: 0.5,  frequency: "monthly" },
  { path: "/our-story",        priority: 0.5,  frequency: "monthly" },
  { path: "/mission",          priority: 0.5,  frequency: "monthly" },
  { path: "/videos",           priority: 0.6,  frequency: "weekly" },
  { path: "/blog",             priority: 0.6,  frequency: "weekly" },
  { path: "/champions",        priority: 0.4,  frequency: "weekly" },
  { path: "/leaderboards",     priority: 0.4,  frequency: "daily" },
  { path: "/tournaments",      priority: 0.5,  frequency: "weekly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteOrigin();
  const now = new Date();

  const pages = PAGES.map(({ path, priority, frequency }) => ({
    url: `${origin}${path}`,
    lastModified: now,
    changeFrequency: frequency,
    priority,
  }));

  // The ten concept formats. Generated from the same list the pages are
  // built from, so a format added later appears here without an edit.
  const formats = CONCEPT_FORMATS.map(({ id }) => ({
    url: `${origin}/licensing/formats/${id}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: 0.45,
  }));

  return [...pages, ...formats];
}
