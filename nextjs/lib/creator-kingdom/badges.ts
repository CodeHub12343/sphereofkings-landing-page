/* =================================================================== *
 * Creator badges and the leaderboard — Phase 8.
 *
 * For the two-video board programme ONLY. This file does not read,
 * write or know about Creator Kingdom credits, balances, tiers or
 * assignments; a badge is earned by doing the programme, and carries
 * no money and no credit.
 *
 * Two rules shape everything here:
 *
 *   1. A badge is earned by something that HAPPENED — a stage the
 *      partnership actually reached, recorded by a reviewer. Nothing
 *      is awarded for signing up, for follower count, or for promises.
 *   2. The public leaderboard never shows a follower count, an email
 *      or a real name. It shows a handle and what was done, because a
 *      board of "who has the biggest audience" would be a different
 *      and uglier thing from "who did the work".
 *
 * Pure. Safe to import anywhere.
 * =================================================================== */

import { STAGE_ORDER, type PartnerStage } from "./board-programme";

export type BadgeId =
  | "accepted"
  | "first-video"
  | "boosted"
  | "board-shipped"
  | "second-video"
  | "completed";

export interface Badge {
  id: BadgeId;
  label: string;
  /** What the creator actually did to get it. */
  earnedFor: string;
  /** The stage at or past which it is earned. */
  from: PartnerStage;
  accent: string;
}

export const BADGES: Badge[] = [
  { id: "accepted", label: "Creator Partner", from: "approved",
    earnedFor: "Applied and was approved onto the programme.", accent: "#bfae92" },
  { id: "first-video", label: "First Video", from: "video1_approved",
    earnedFor: "Published a first video, and we checked it.", accent: "#4c7ce0" },
  { id: "boosted", label: "Boosted", from: "video1_boosting",
    earnedFor: "Had a video put behind advertising.", accent: "#8e6fd8" },
  { id: "board-shipped", label: "Board Received", from: "fulfilled",
    earnedFor: "Their board was dispatched.", accent: "#e0a94a" },
  { id: "second-video", label: "Second Video", from: "video2_approved",
    earnedFor: "Published the second video about the real board.", accent: "#4fb07d" },
  { id: "completed", label: "Full Partner", from: "complete",
    earnedFor: "Finished the whole programme — both videos, both boosted.", accent: "#f0c040" },
];

function rank(stage: PartnerStage): number {
  const i = STAGE_ORDER.indexOf(stage);
  return i; // -1 for terminal stages: rejected, withdrawn, suspended
}

/**
 * The badges a partnership has actually earned.
 *
 * A terminal stage (rejected, withdrawn, suspended) earns nothing
 * going forward, but does NOT strip what was already done — someone
 * who published a first video published it, whatever happened later.
 * `historyStages` carries the stages they passed through.
 */
export function badgesFor(
  stage: PartnerStage, historyStages: PartnerStage[] = [],
): Badge[] {
  const reached = new Set<PartnerStage>([stage, ...historyStages]);
  const best = Math.max(
    rank(stage),
    ...[...reached].map(rank),
    -1,
  );
  return BADGES.filter((b) => {
    const need = rank(b.from);
    if (need === -1) return false;
    return best >= need;
  });
}

/* ---------------------------- leaderboard -------------------------- */

export interface LeaderboardEntry {
  /** A handle, never a real name or an email. */
  handle: string;
  platform: string;
  stage: PartnerStage;
  badges: BadgeId[];
  videosApproved: number;
  /** For ordering only; never displayed. */
  score: number;
}

/**
 * How far someone got, as a number.
 *
 * Deliberately NOT audience size, views or clicks: those measure the
 * creator's existing reach, not their contribution, and ranking on
 * them would make the board useless to a creator with 200 followers —
 * the people this programme exists to reach.
 */
export function scoreOf(stage: PartnerStage, videosApproved: number): number {
  return Math.max(0, rank(stage)) * 10 + videosApproved;
}

export function buildLeaderboard(
  rows: {
    handle: string; platform: string; stage: PartnerStage;
    historyStages?: PartnerStage[]; videosApproved: number;
  }[],
  limit = 25,
): LeaderboardEntry[] {
  return rows
    .map((r) => ({
      handle: r.handle,
      platform: r.platform,
      stage: r.stage,
      badges: badgesFor(r.stage, r.historyStages ?? []).map((b) => b.id),
      videosApproved: r.videosApproved,
      score: scoreOf(r.stage, r.videosApproved),
    }))
    // Nobody appears on a public board for merely applying, and nobody
    // appears without a handle — a blank row would otherwise be listed
    // with a platform and a stage attached to no one.
    .filter((e) => e.badges.length > 0 && e.handle.trim().length > 0)
    .sort((a, b) =>
      b.score - a.score || a.handle.localeCompare(b.handle))
    .slice(0, limit);
}

/**
 * The handle to show.
 *
 * Derived from the public profile URL they gave us, which is already
 * public by their own choice. Never their name, never their email. If
 * we cannot find a handle, they do not go on the board.
 */
export function handleFrom(profileUrl: string): string | null {
  try {
    const u = new URL(profileUrl);
    const seg = u.pathname.split("/").filter(Boolean).pop();
    if (!seg) return null;
    const h = seg.replace(/^@/, "").trim();
    if (!h || h.length > 40) return null;
    // A path that is plainly not a handle.
    if (/^(video|watch|p|posts?|reel|status)$/i.test(h)) return null;
    return `@${h}`;
  } catch {
    return null;
  }
}

export const LEADERBOARD_NOTE =
  "Ranked by how far each creator got in the programme, not by audience size. A creator " +
  "with two hundred followers and two published videos ranks above one with two million " +
  "and none.";
