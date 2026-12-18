// Sponsorship program configuration — single source of truth for the
// public /sponsorship page, server actions, Stripe webhook, and admin.
//
// James (owner) set a single, accessible Official Annual Sponsorship
// (open enrollment) in place of the earlier $5,000 Premier offer — a
// smaller entry point so more businesses can take part and revenue
// starts coming in ahead of the Jan 19, 2027 Kickstarter launch. Price
// set to $1,500 / year on 2026-12-03 (was $500). Bigger / equity-style
// commitments are handled separately through the Investment Partners
// track.
//
// The legacy "silver" / "gold" ids remain in the type union so any DB
// rows, Stripe metadata, or admin tooling that already recorded those
// tiers continues to parse without a migration. Each sponsorship row
// stores its own priceMinor at creation time, so sponsorships reserved
// under the old $5,000 price keep that amount — only new reservations
// use the $1,500 price below.

export type SponsorshipTierId = "silver" | "gold";

export type SponsorshipTier = {
  id: SponsorshipTierId;
  name: string;
  priceDisplay: string;
  priceMinor: number;
  totalSlots: number;
  tagline: string;
  summary: string;
  highlights: string[];
  benefits: Array<{ heading: string; items: string[] }>;
  // When true the tier is an open, membership-style program: the public
  // panel shows "Now enrolling" instead of a scarcity slot count and
  // never flips to the sold-out / waitlist state. totalSlots is then just
  // a soft safety cap for the availability query, not a marketing claim.
  openEnrollment?: boolean;
};

export const KICKSTARTER_LAUNCH_DATE = "January 19, 2027";

/**
 * Game boards included with the Official Annual Sponsorship.
 *
 * Added 2026-12-17 on the owner's instruction: three boards of the
 * sponsor's choice, IN ADDITION to everything the package already
 * carried. No existing benefit was removed to make room for it.
 *
 * The sponsor picks them in the sponsor portal after payment; the
 * choice is stored on the sponsorship row so fulfilment knows what to
 * ship. Like every other physical item on this site, the boards follow
 * a successful campaign and manufacturing — no date is promised.
 */
export const SPONSOR_BOARD_COUNT = 3;

// The one live tier. The internal id stays "silver" to keep legacy rows
// compatible. Everything the shopper sees is the $1,500 Official Annual
// Sponsorship branding, price and benefits.
const ANNUAL: SponsorshipTier = {
  id: "silver",
  name: "Official Annual Sponsorship",
  priceDisplay: "$1,500",
  priceMinor: 150_000,
  // Open membership program — large soft cap, not a scarcity claim.
  totalSlots: 10_000,
  openEnrollment: true,
  tagline: "$1,500 / year · 12-month promotional partnership",
  summary:
    "Become an official Sphere of Kings Game Boards sponsor for one flat $1,500 a year — about $4.11 a day. A 12-month promotional partnership: three game boards of your choice, your logo and business on our website and sponsor directory, year-round social media and video promotion, and recognition through our January 19, 2027 Kickstarter campaign.",
  highlights: [
    "Three Sphere of Kings game boards of your choice",
    "Official sponsor recognition for a full 12 months",
    "Your logo, business description and clickable link on our website",
    "Listing in the official Sphere of Kings sponsor directory",
    "Promotional videos featuring your business across our social channels",
    "Sponsor shoutouts on Facebook, Instagram, TikTok, YouTube and LinkedIn",
    "Recognition through our January 19, 2027 Kickstarter campaign",
    "Founding Sponsor recognition when you join before the Kickstarter launch",
  ],
  benefits: [
    {
      heading: "What You Receive for $1,500 / Year",
      items: [
        "Three Sphere of Kings game boards of your choice, yours to keep — select them in your sponsor portal after payment. Boards are manufactured and shipped after a successful Kickstarter campaign.",
        "Official Sponsor recognition as a supporter of Sphere of Kings Game Boards.",
        "Your business logo displayed on our official website and designated promotional materials.",
        "A dedicated business description introducing your products and services to our audience.",
        "A direct, clickable link to your website or online store.",
        "Promotional video content featuring your business across our active social media platforms.",
        "Sponsor shoutouts across Facebook, Instagram, TikTok, YouTube, LinkedIn and other active channels.",
        "Inclusion in our online sponsor directory, where visitors can discover and support participating businesses.",
        "Opportunities to showcase your products, services, special offers and discounts.",
        "A digital sponsorship certificate and an official sponsor badge for your own website and social media.",
        "Year-round brand exposure across the full 12-month sponsorship term.",
      ],
    },
    {
      heading: "Proposed Annual Deliverables (Minimum Commitments)",
      items: [
        "Game boards of your choice — 3.",
        "Website logo placement — 365 days.",
        "Business description and website link — 365 days.",
        "Promotional videos — 4 per year.",
        "Social media shoutouts — 12 per year.",
        "Product or service spotlights — 4 per year.",
        "Kickstarter recognition — 1 (Jan 19, 2027 campaign).",
        "Digital sponsorship certificate — 1.",
        "Official sponsor badge — 1.",
        "Promotional performance reports — 4 per year.",
        "Some promotions may feature multiple sponsors together to keep the program manageable as it grows.",
      ],
    },
    {
      heading: "Recognition Through Our Kickstarter Campaign",
      items: [
        "Recognition during our January 19, 2027 Kickstarter campaign through permitted campaign content and promotional materials.",
        "Opportunities to be recognized as we introduce additional Sphere of Kings Game Boards.",
        "Founding Sponsor recognition for sponsors who join before the Kickstarter launch — special recognition as founding supporters.",
        "Kickstarter recognition is subject to Kickstarter's platform policies.",
      ],
    },
    {
      heading: "Who Can Become a Sponsor",
      items: [
        "Small and large businesses, local and national companies.",
        "Independent entrepreneurs, online retailers and manufacturers.",
        "Restaurants and service providers.",
        "Content creators and influencers.",
        "Nonprofit organizations and individuals who believe in innovation.",
      ],
    },
    {
      heading: "What Your Sponsorship Supports",
      items: [
        "Innovative game board development, 3D printing and manufacturing.",
        "Research, prototyping and new product development.",
        "Kickstarter marketing and advertising.",
        "Business growth, expansion and future employment opportunities.",
        "Our broader mission of building a network of businesses that support one another's success.",
      ],
    },
    {
      heading: "Sponsorship Terms",
      items: [
        "Annual sponsorship: $1,500 USD · duration 12 months · approximately $4.11 per day.",
        "The three included game boards are selected by the sponsor and shipped after a successful Kickstarter campaign and manufacturing. No delivery date is promised, and if the campaign does not fund the boards are not produced.",
        "Sponsorship is a promotional partnership, not an equity investment.",
        "Advertising reach, sales and campaign results are not guaranteed.",
        "Proposed deliverable quantities above are minimum commitments for the program; specific scheduling and content approvals are confirmed after payment.",
      ],
    },
  ],
};

// Legacy tier kept only so lookups against old data don't throw.
// Never shown publicly, never sold, never reserved.
const RETIRED_GOLD: SponsorshipTier = {
  id: "gold",
  name: "Gold Premier Business Sponsor (retired)",
  priceDisplay: "$10,000",
  priceMinor: 1_000_000,
  totalSlots: 0,
  tagline: "Retired — see the $1,500 Official Annual Sponsorship",
  summary:
    "This tier has been retired. The current public offer is the $1,500 Official Annual Sponsorship.",
  highlights: [],
  benefits: [],
};

export const SPONSORSHIP_TIERS: Record<SponsorshipTierId, SponsorshipTier> = {
  silver: ANNUAL,
  gold: RETIRED_GOLD,
};

// Per-tier numeric commitments. Used by the sponsor dashboard to show
// "shoutouts delivered X of Y" progress rings against each kind of
// deliverable. Kept for back-compat with existing dashboards; the new
// Premier sponsorship is tracked primarily against its 1M-view
// commitment rather than individual deliverable counts.
export type SponsorshipCommitments = {
  shoutouts: number;
  videos: number;
  boostedPosts: number;
  appreciationPosts: number;
  spotlights: number;
  dedicatedVideos: number;
};

export const COMMITMENTS: Record<SponsorshipTierId, SponsorshipCommitments> = {
  silver: {
    shoutouts: 0,
    videos: 0,
    boostedPosts: 0,
    appreciationPosts: 0,
    spotlights: 0,
    dedicatedVideos: 0,
  },
  gold: {
    shoutouts: 0,
    videos: 0,
    boostedPosts: 0,
    appreciationPosts: 0,
    spotlights: 0,
    dedicatedVideos: 0,
  },
};

export const CAMPAIGN_DAYS = 120;

// Headline promotional-view commitment carried by the Premier offer.
export const PROMOTIONAL_VIEW_COMMITMENT = 1_000_000;

export function tier(id: SponsorshipTierId): SponsorshipTier {
  return SPONSORSHIP_TIERS[id];
}

// Public-facing list — only the live Annual tier. Legacy Gold is
// deliberately excluded.
export function allTiers(): SponsorshipTier[] {
  return [ANNUAL];
}

export function isTierId(x: unknown): x is SponsorshipTierId {
  return x === "silver" || x === "gold";
}
