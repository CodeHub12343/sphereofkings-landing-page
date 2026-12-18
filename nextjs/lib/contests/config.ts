/* =================================================================== *
 * Sphere of Kings — The Ultimate Spherical Game Board Challenge.
 *
 * Two contests run side by side off ONE schedule:
 *   1. The People's Choice board vote  — 50 winners.
 *   2. The Spherical Game Invention Challenge — 10 winners.
 *
 * Owner instructions encoded here (see SPHERE_OF_KINGS_CLIENT_REQUIREMENTS.md):
 *   • Both contests close on the day the Kickstarter CAMPAIGN ENDS.
 *   • Winners are selected 15 days after that date.
 *   • The 50 board winners are drawn AT RANDOM from the entire eligible
 *     pool after entries close. The earlier "first 50 voters for the
 *     winning board" mechanic is superseded and must not be used
 *     anywhere in copy, rules or code.
 *
 * The campaign END date is not known yet — only the 19 January 2027
 * start. It is therefore configurable and defaults to null. Nothing in
 * the product guesses it: the countdown hides itself and the close date
 * reads "to be announced" until an operator sets CONTEST_CAMPAIGN_ENDS_AT.
 *
 * Pure data + pure helpers. Safe to import from client components.
 * =================================================================== */

import { GAMES, type CatalogGame } from "@/lib/games/catalog";
import { gameImage } from "@/lib/games/imagery";

/** Kickstarter campaign start — already fixed site-wide (commit 674cd23). */
export const CAMPAIGN_STARTS_AT = "2027-01-19T12:00:00-05:00";

/**
 * Kickstarter campaign end. Set CONTEST_CAMPAIGN_ENDS_AT (ISO 8601) once
 * the campaign length is confirmed; both contests close at that instant.
 * NEXT_PUBLIC_ variant so client components can render the countdown.
 */
export const CAMPAIGN_ENDS_AT: string | null =
  process.env.NEXT_PUBLIC_CONTEST_CAMPAIGN_ENDS_AT ||
  process.env.CONTEST_CAMPAIGN_ENDS_AT ||
  null;

/** Owner instruction: winner selection happens 15 days after the campaign ends. */
export const SELECTION_DELAY_DAYS = 15;

/** How many winners each contest produces. */
export const BOARD_WINNER_COUNT = 50;
export const INVENTION_WINNER_COUNT = 10;
export const TOTAL_WINNER_COUNT = BOARD_WINNER_COUNT + INVENTION_WINNER_COUNT;

/**
 * How long a winner has to respond before their place may be redrawn.
 * Stated in section 9 of the official rules; the winner email repeats
 * it, so both read from here.
 */
export const CLAIM_WINDOW_DAYS = 14;

/** Official rules version. Bump whenever counsel signs a new document. */
export const CONTEST_RULES_VERSION = "0.1-draft";

/**
 * The close date, as an ISO string, or null while the campaign end is
 * unconfirmed. Callers MUST handle null rather than substituting a guess.
 */
export function contestClosesAt(): string | null {
  return CAMPAIGN_ENDS_AT;
}

/** Close date + 15 days, or null while the close date is unknown. */
export function winnerSelectionAt(): string | null {
  if (!CAMPAIGN_ENDS_AT) return null;
  const end = new Date(CAMPAIGN_ENDS_AT);
  if (Number.isNaN(end.getTime())) return null;
  end.setUTCDate(end.getUTCDate() + SELECTION_DELAY_DAYS);
  return end.toISOString();
}

/** Human-readable date, or the honest placeholder. */
export function formatContestDate(iso: string | null): string {
  if (!iso) return "to be announced";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "to be announced";
  return d.toLocaleDateString("en-US", {
    year: "numeric", month: "long", day: "numeric", timeZone: "UTC",
  });
}

export type ContestKind = "vote" | "invention";

export interface ContestMeta {
  kind: ContestKind;
  /** Stable id used as the contestId on entries, votes and draws. */
  id: string;
  label: string;
  title: string;
  blurb: string;
  href: string;
  winnerCount: number;
}

export const CONTESTS: ContestMeta[] = [
  {
    kind: "vote",
    id: "peoples-choice-2027",
    label: "Contest #1",
    title: "Vote for your favourite game board",
    blurb:
      "Explore every Sphere of Kings game board and cast one vote for the one that deserves to be crowned People's Choice Champion. After entries close, 50 winners are drawn at random from everyone who voted — each receives a free game board.",
    href: "/contests/vote",
    winnerCount: BOARD_WINNER_COUNT,
  },
  {
    kind: "invention",
    id: "invention-challenge-2027",
    label: "Contest #2",
    title: "Invent the next Sphere of Kings",
    blurb:
      "Browse the shortlisted spherical game board concepts and vote for the one you would most like to see built \u2014 or send in an idea of your own. Ten winning inventions will be designed, developed and turned into physical 3D-printed prototypes at no development cost to the inventor.",
    href: "/contests/invent",
    winnerCount: INVENTION_WINNER_COUNT,
  },
];

export function contestById(id: string): ContestMeta | undefined {
  return CONTESTS.find((c) => c.id === id);
}

export const VOTE_CONTEST_ID = "peoples-choice-2027";
export const INVENTION_CONTEST_ID = "invention-challenge-2027";

/**
 * The ballot. Derived from the one game registry rather than a second
 * hand-maintained list, so a board can never appear on /shop or /play
 * and be missing from the vote.
 *
 * Every Sphere of Kings title is a spherical board — the catalog holds
 * no flat/square product — so the whole registry is eligible.
 */
export interface BallotEntry {
  boardId: string;
  name: string;
  tagline: string;
  blurb: string;
  accent: string;
  /** Where a voter can read more about this board. */
  learnMoreHref: string;
  playable: boolean;
  /**
   * The board's own product photograph, taken from the reward catalog
   * so the ballot shows the same artwork as the shop. Undefined for the
   * few titles with no reward SKU of their own.
   */
  image?: string;
}

export function ballot(): BallotEntry[] {
  return GAMES.map((g: CatalogGame) => {
    return {
      boardId: g.id,
      name: g.name,
      tagline: g.tagline,
      blurb: g.blurb,
      accent: g.accent,
      learnMoreHref: g.href,
      playable: g.status === "playable",
      // Derived centrally. This used to read rewardSlugs[0] inline,
      // which left three titles with no picture at all (Creator's
      // Edition and Marble Conquest have no SKU of their own) and gave
      // DIY Paintable the Creator's Edition photograph, so the ballot
      // appeared to list the same board twice.
      image: gameImage(g) ?? undefined,
    };
  });
}

export function isBallotBoard(boardId: string): boolean {
  return GAMES.some((g) => g.id === boardId);
}
