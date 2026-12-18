/* =================================================================== *
 * The twenty-video promotional campaign.
 *
 * The owner's own twenty videos, organised as one campaign supporting
 * the two contests and the Kickstarter launch. This is the PLAN: each
 * slot says what the video is for, who it talks to, what it asks the
 * viewer to do, and where in the run it belongs.
 *
 * It is not a claim that twenty videos exist. A slot is "published"
 * only when an entry with its `videoId` is in lib/videos.ts WITH a
 * src — the campaign board reads that, so it cannot report a video as
 * live when nothing plays.
 *
 * Separate from the influencer two-video arrangement (Phase 5), which
 * is creators' own work, not ours.
 *
 * Pure data. Safe to import anywhere.
 * =================================================================== */

import { VIDEOS, type VideoChapter } from "@/lib/videos";

/** What a video is for. Drives grouping on the campaign board. */
export type CampaignPurpose =
  | "launch"        // introduce the brand and the campaign
  | "contest"       // drive contest entries
  | "product"       // show a specific board
  | "how-to"        // teach the game
  | "proof"         // people playing, reactions, behind the scenes
  | "call-to-back"; // the Kickstarter itself

/** Roughly when a slot runs, relative to the 19 Jan 2027 launch. */
export type CampaignWindow = "pre-launch" | "launch-week" | "during" | "closing";

export interface CampaignSlot {
  /** Position in the run, 1–20. */
  order: number;
  /** Working title. Replace with the real one when the video exists. */
  title: string;
  purpose: CampaignPurpose;
  window: CampaignWindow;
  chapter: VideoChapter;
  /** Who this one is talking to. */
  audience: string;
  /** The single thing the viewer should do. */
  callToAction: string;
  /** What has to exist before it can be shot. */
  needs: string;
  /**
   * The id in lib/videos.ts once the video exists. Until then the slot
   * is a plan and the board says so.
   */
  videoId?: string;
}

export const CAMPAIGN_SIZE = 20;

export const CAMPAIGN_SLOTS: CampaignSlot[] = [
  { order: 1, title: "What if a board game had no edges?", purpose: "launch",
    window: "pre-launch", chapter: "trailer",
    audience: "Anyone who has never seen a spherical board",
    callToAction: "Visit the site",
    needs: "Existing trailer footage" },

  { order: 2, title: "The Ultimate Spherical Game Board Challenge", purpose: "contest",
    window: "pre-launch", chapter: "contest",
    audience: "Everyone — the headline contest announcement",
    callToAction: "Vote for a board",
    needs: "Official rules published; must state the random draw, never 'first 50'",
    videoId: "contest-challenge" },

  { order: 3, title: "Royal Checkers on a sphere", purpose: "product",
    window: "pre-launch", chapter: "gameplay",
    audience: "Checkers players and families",
    callToAction: "See the board",
    needs: "Royal Checkers board in hand" },

  { order: 4, title: "Imperial Kings: chess with nowhere to hide", purpose: "product",
    window: "pre-launch", chapter: "gameplay",
    audience: "Chess players",
    callToAction: "See the board",
    needs: "Imperial Kings board in hand" },

  { order: 5, title: "How to play on a sphere", purpose: "how-to",
    window: "pre-launch", chapter: "instructions",
    audience: "People who think a sphere must be confusing",
    callToAction: "Read the rules",
    needs: "A board and a clear overhead rig" },

  { order: 6, title: "Invent a game, we will build it", purpose: "contest",
    window: "pre-launch", chapter: "contest",
    audience: "Makers, students, designers",
    callToAction: "Enter the invention challenge",
    needs: "Invention challenge open" },

  { order: 7, title: "From sketch to printed prototype", purpose: "proof",
    window: "pre-launch", chapter: "behind-the-scenes",
    audience: "Makers and 3D-printing enthusiasts",
    callToAction: "Enter the invention challenge",
    needs: "Footage of a real print run" },

  { order: 8, title: "Paint your own board", purpose: "product",
    window: "pre-launch", chapter: "gameplay",
    audience: "Families, craft and hobby audiences",
    callToAction: "See the paintable boards",
    needs: "A paintable board and a time-lapse rig" },

  { order: 9, title: "The puzzles", purpose: "product",
    window: "pre-launch", chapter: "gameplay",
    audience: "Puzzle buyers and gift shoppers",
    callToAction: "See the puzzles",
    needs: "Puzzle boards in hand" },

  { order: 10, title: "Why we made it round", purpose: "launch",
    window: "pre-launch", chapter: "behind-the-scenes",
    audience: "People deciding whether to care",
    callToAction: "Follow the campaign",
    needs: "An interview with the founder" },

  { order: 11, title: "The campaign is live", purpose: "call-to-back",
    window: "launch-week", chapter: "trailer",
    audience: "Everyone following already",
    callToAction: "Back the campaign",
    needs: "The live campaign URL" },

  { order: 12, title: "What your pledge builds", purpose: "call-to-back",
    window: "launch-week", chapter: "behind-the-scenes",
    audience: "People weighing up a pledge",
    callToAction: "Back the campaign",
    needs: "Manufacturing and tooling footage" },

  { order: 13, title: "Last chance to vote", purpose: "contest",
    window: "during", chapter: "contest",
    audience: "Visitors who have not voted",
    callToAction: "Vote for a board",
    needs: "A confirmed closing date" },

  { order: 14, title: "Families playing", purpose: "proof",
    window: "during", chapter: "gameplay",
    audience: "Gift buyers and parents",
    callToAction: "Back the campaign",
    needs: "Filmed play sessions with releases signed" },

  { order: 15, title: "A game you cannot play flat", purpose: "how-to",
    window: "during", chapter: "instructions",
    audience: "Strategy players",
    callToAction: "Back the campaign",
    needs: "A strong demonstration game" },

  { order: 16, title: "Creators try it", purpose: "proof",
    window: "during", chapter: "behind-the-scenes",
    audience: "Each creator's own audience",
    callToAction: "Back the campaign",
    needs: "Partner videos published and permission to reuse them" },

  { order: 17, title: "The invention entries so far", purpose: "contest",
    window: "during", chapter: "contest",
    audience: "Makers who have not entered",
    callToAction: "Enter the invention challenge",
    needs: "Entrants' written permission to show their work" },

  { order: 18, title: "For classrooms", purpose: "proof",
    window: "during", chapter: "behind-the-scenes",
    audience: "Teachers and youth programmes",
    callToAction: "Read the Student Innovation Challenge",
    needs: "No identifiable students without consent" },

  { order: 19, title: "48 hours left", purpose: "call-to-back",
    window: "closing", chapter: "trailer",
    audience: "Everyone who hesitated",
    callToAction: "Back the campaign",
    needs: "A confirmed campaign end date" },

  { order: 20, title: "Thank you, and what happens next", purpose: "call-to-back",
    window: "closing", chapter: "behind-the-scenes",
    audience: "Backers and entrants",
    callToAction: "Watch for the winner announcement",
    needs: "The campaign result" },
];

export const PURPOSE_LABEL: Record<CampaignPurpose, string> = {
  launch: "Introduce",
  contest: "Drive entries",
  product: "Show a board",
  "how-to": "Teach it",
  proof: "Show it working",
  "call-to-back": "Ask for a pledge",
};

export const WINDOW_LABEL: Record<CampaignWindow, string> = {
  "pre-launch": "Before launch",
  "launch-week": "Launch week",
  during: "During the campaign",
  closing: "Closing days",
};

export interface SlotStatus extends CampaignSlot {
  /** True only when a video with this id exists AND has a src. */
  published: boolean;
  /** True when an entry exists but has no file yet. */
  listedNotPlayable: boolean;
}

/**
 * The campaign measured against what is actually in the gallery.
 * A slot counts as published only when something plays.
 */
export function campaignStatus(): SlotStatus[] {
  return CAMPAIGN_SLOTS.map((slot) => {
    const entry = slot.videoId ? VIDEOS.find((v) => v.id === slot.videoId) : undefined;
    return {
      ...slot,
      published: !!entry?.src,
      listedNotPlayable: !!entry && !entry.src,
    };
  });
}

export function campaignProgress(): { published: number; planned: number; total: number } {
  const rows = campaignStatus();
  const published = rows.filter((r) => r.published).length;
  return { published, planned: rows.length - published, total: rows.length };
}
