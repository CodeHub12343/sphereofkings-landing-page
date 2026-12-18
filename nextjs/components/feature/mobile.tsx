"use client";

/* =================================================================== *
 * Mobile-first layout primitives for the feature pages.
 *
 * WHY THIS FILE EXISTS
 *
 * The feature pages were built with FCard + FGrid. FGrid is
 * `auto-fill minmax(260px, 1fr)`, which on a 375px phone resolves to
 * exactly ONE column — so every section, whatever it contained,
 * rendered as the same full-width rounded rectangle, stacked. Thirteen
 * game boards became thirteen identical text tiles with no photograph
 * of a product whose entire appeal is that it is a sphere.
 *
 * Add to that FSectionTitle at 1.1rem against 0.94rem body text, and a
 * phone got a long grey list with almost no typographic hierarchy.
 *
 * These primitives give the pages a second gear on small screens:
 * horizontal rails instead of endless stacking, real artwork, display
 * numerals, and section headings that actually announce themselves.
 * They are mobile-first — each one also has a sensible desktop form, so
 * a page uses ONE component at every width rather than branching.
 * =================================================================== */

import styled, { css } from "styled-components";

/* ------------------------------------------------------------------ *
 * Type
 * ------------------------------------------------------------------ */

/**
 * The page's big section heading. Where FSectionTitle whispers at
 * 1.1rem, this scales with the viewport and carries a gold rule, so a
 * thumb scrolling past knows a new idea started.
 */
export const MTitle = styled.h2<{ $align?: "left" | "center" }>`
  font-family: "Cinzel", Georgia, serif;
  color: var(--text, #f5f0e8);
  font-size: clamp(1.45rem, 7vw, 2rem);
  line-height: 1.12;
  font-weight: 700;
  letter-spacing: 0.01em;
  margin: 0 0 14px;
  text-align: ${(p) => p.$align ?? "left"};

  /* The rule sits under the words, not across the column, so a short
     heading does not trail a long empty line. */
  &::after {
    content: "";
    display: block;
    width: 54px;
    height: 2px;
    margin: 14px ${(p) => (p.$align === "center" ? "auto" : "0")} 0;
    background: linear-gradient(90deg, #c9a227, rgba(201, 162, 39, 0));
  }
`;

/** Small gold label above a MTitle. */
export const MKicker = styled.div<{ $align?: "left" | "center" }>`
  font-family: "Cinzel", Georgia, serif;
  color: var(--gold, #c9a227);
  font-size: 0.68rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  margin: 0 0 10px;
  text-align: ${(p) => p.$align ?? "left"};
`;

/** Readable lede under a heading. Slightly larger than body on phones. */
export const MLede = styled.p`
  color: var(--text-muted, #a89880);
  font-size: clamp(0.95rem, 3.9vw, 1.02rem);
  line-height: 1.62;
  margin: 0 0 20px;
  max-width: 62ch;
`;

/* ------------------------------------------------------------------ *
 * Rhythm
 * ------------------------------------------------------------------ */

/** Vertical space between major blocks, tuned for a thumb. */
export const MSection = styled.section<{ $tight?: boolean }>`
  margin: ${(p) => (p.$tight ? "28px 0 0" : "46px 0 0")};

  @media (min-width: 760px) {
    margin: ${(p) => (p.$tight ? "34px 0 0" : "60px 0 0")};
  }
`;

/* ------------------------------------------------------------------ *
 * Mosaic — variety without horizontal scrolling
 * ------------------------------------------------------------------ */

/**
 * A two-up grid whose first tile spans the full width.
 *
 * This replaces an earlier horizontal snap-rail. A rail was compact,
 * but it hid most of its contents off-screen: a reader cannot see that
 * thirteen boards exist, cannot compare two of them, and on a page
 * where the whole task is "choose one" that is the wrong trade. Sideways
 * scrolling is also easy to miss entirely and awkward to reach with a
 * keyboard or a screen reader.
 *
 * The mosaic keeps the variety the rail was there to provide — the lead
 * tile is large and the rest pair off, so the eye gets a change of
 * rhythm rather than one more column of identical boxes — while every
 * item stays on screen and the page scrolls only downward.
 */
export const MMosaic = styled.div<{ $cols?: string; $lead?: boolean }>`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;

  /* The lead tile takes the full width, giving the group a headline
     item instead of an even wall of thumbnails. */
  ${(p) =>
    p.$lead === false
      ? ""
      : css`
          > *:first-child {
            grid-column: 1 / -1;
          }
        `}

  @media (min-width: 560px) {
    gap: 14px;
    grid-template-columns: ${(p) => p.$cols ?? "repeat(auto-fill, minmax(240px, 1fr))"};

    /* Past phone width every tile is the same size: the lead tile is a
       device for a narrow screen, not a permanent hierarchy. */
    > *:first-child { grid-column: auto; }
  }
`;

/** Quiet caption above a mosaic, e.g. "13 boards". */
export const MCount = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;
  color: #6f6450;
  font-size: 0.7rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  margin: 0 0 12px;

  &::after {
    content: "";
    flex: 1;
    height: 1px;
    background: linear-gradient(90deg, #2a2218, rgba(42, 34, 24, 0));
  }
`;

/* ------------------------------------------------------------------ *
 * Image-led card
 * ------------------------------------------------------------------ */

/**
 * A product tile that leads with the photograph. The accent colour
 * comes from the catalog, so each board is visually its own thing
 * rather than one of thirteen identical rectangles.
 */
export const MTile = styled.article<{ $accent?: string }>`
  position: relative;
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #13110c 0%, #0d0b08 100%);
  border: 1px solid var(--border, #2a2218);
  border-radius: 16px;
  overflow: hidden;
  transition: border-color 0.2s, transform 0.2s;

  /* A hairline of the game's own colour along the top edge. */
  &::before {
    content: "";
    position: absolute;
    inset: 0 0 auto;
    height: 3px;
    background: ${(p) => p.$accent ?? "#c9a227"};
    opacity: 0.85;
    z-index: 2;
  }

  @media (hover: hover) {
    &:hover { border-color: #4a3c1e; transform: translateY(-2px); }
  }
`;

/** Square-ish artwork well. Fixed ratio keeps a rail from jumping. */
export const MShot = styled.div`
  position: relative;
  aspect-ratio: 4 / 3;

  /* Full-width lead tile: a 4:3 well would be nearly square and push
     everything else below the fold. */
  ${MMosaic} > *:first-child & { aspect-ratio: 16 / 9; }

  @media (min-width: 560px) {
    ${MMosaic} > *:first-child & { aspect-ratio: 4 / 3; }
  }
  background: #0a0a0a;
  overflow: hidden;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  /* Darken the foot of the photograph so overlaid text stays legible
     whatever the picture happens to be. */
  &::after {
    content: "";
    position: absolute;
    inset: auto 0 0;
    height: 52%;
    background: linear-gradient(180deg, rgba(10,10,10,0), rgba(10,10,10,0.92));
  }
`;

/** Placeholder for a title with no photograph yet. Never a broken img. */
export const MShotEmpty = styled.div<{ $accent?: string }>`
  position: relative;
  aspect-ratio: 4 / 3;
  display: grid;
  place-items: center;
  background:
    radial-gradient(circle at 50% 45%, ${(p) => p.$accent ?? "#c9a227"}22, transparent 62%),
    #0a0a0a;
  color: ${(p) => p.$accent ?? "#c9a227"};
  font-family: "Cinzel", Georgia, serif;
  font-size: 0.68rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
`;

export const MTileBody = styled.div`
  /* Sized for a half-width tile on a phone; the media query below
     restores comfortable spacing once there is room. */
  padding: 11px 12px 13px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1;

  h3 {
    font-family: "Cinzel", Georgia, serif;
    font-size: 0.86rem;
    line-height: 1.22;
    font-weight: 700;
    color: var(--text, #f5f0e8);
    margin: 0;
    overflow-wrap: anywhere;
  }

  p {
    color: var(--text-muted, #a89880);
    font-size: 0.78rem;
    line-height: 1.45;
    margin: 0;

    /* Paired tiles must match in height or the grid goes ragged. */
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  /* The lead tile has the full width, so it can speak up. */
  ${MMosaic} > *:first-child & {
    padding: 14px 16px 16px;
    gap: 7px;
    h3 { font-size: 1.15rem; }
    p { font-size: 0.9rem; line-height: 1.55; -webkit-line-clamp: unset; }
  }

  @media (min-width: 560px) {
    padding: 14px 16px 16px;
    gap: 7px;
    h3 { font-size: 1rem; }
    p { font-size: 0.88rem; line-height: 1.55; -webkit-line-clamp: unset; }
  }
`;

/* ------------------------------------------------------------------ *
 * Numbers
 * ------------------------------------------------------------------ */

/**
 * Compact stat tiles in one row. Three "0 confirmed votes" cards
 * stacked vertically filled a whole phone screen to say almost
 * nothing; side by side they read at a glance and cost 110px.
 */
export const MStatRow = styled.div<{ $cols?: number }>`
  display: grid;
  grid-template-columns: repeat(${(p) => p.$cols ?? 3}, 1fr);
  gap: 8px;
  border: 1px solid var(--border, #2a2218);
  border-radius: 14px;
  background: linear-gradient(180deg, #13110c, #0b0a07);
  padding: 16px 10px;

  @media (min-width: 760px) { gap: 18px; padding: 22px 18px; }
`;

export const MStat = styled.div`
  text-align: center;
  min-width: 0;

  /* Hairline dividers instead of three separate boxes. */
  & + & { border-left: 1px solid #221c14; }
`;

export const MStatNum = styled.div<{ $accent?: string }>`
  font-family: "Cinzel", Georgia, serif;
  font-size: clamp(1.6rem, 8vw, 2.4rem);
  font-weight: 900;
  line-height: 1;
  color: ${(p) => p.$accent ?? "var(--gold-light, #f0c040)"};
  font-variant-numeric: tabular-nums;
`;

export const MStatLabel = styled.div`
  color: #8a7c66;
  font-size: 0.66rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  line-height: 1.35;
  margin-top: 7px;
  /* Long labels wrap rather than forcing the row wider than the phone. */
  overflow-wrap: anywhere;
`;

/* ------------------------------------------------------------------ *
 * Steps
 * ------------------------------------------------------------------ */

/** A numbered sequence joined by a single vertical thread. */
export const MSteps = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  position: relative;

  /* The thread runs behind the numerals, stopping at the last one. */
  &::before {
    content: "";
    position: absolute;
    left: 17px;
    top: 10px;
    bottom: 26px;
    width: 1px;
    background: linear-gradient(180deg, #c9a22766, #2a2218);
  }
`;

export const MStep = styled.li`
  position: relative;
  padding: 0 0 22px 50px;
  counter-increment: m-step;

  &::before {
    content: counter(m-step);
    position: absolute;
    left: 0;
    top: -2px;
    width: 35px;
    height: 35px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: #13110c;
    border: 1px solid #4a3c1e;
    color: var(--gold-light, #f0c040);
    font-family: "Cinzel", Georgia, serif;
    font-size: 0.9rem;
    font-weight: 700;
  }

  h3 {
    font-family: "Cinzel", Georgia, serif;
    font-size: 0.98rem;
    color: var(--text, #f5f0e8);
    margin: 6px 0 6px;
    font-weight: 700;
  }

  p {
    color: var(--text-muted, #a89880);
    font-size: 0.9rem;
    line-height: 1.6;
    margin: 0;
  }
`;

/** Wrapper that resets the counter MStep increments. */
export const MStepsWrap = styled.div`
  counter-reset: m-step;
`;

/* ------------------------------------------------------------------ *
 * Emphasis
 * ------------------------------------------------------------------ */

/**
 * A full-bleed feature panel. Used sparingly, it breaks the column of
 * cards and gives a long page a change of texture.
 */
export const MPanel = styled.div<{ $accent?: string }>`
  position: relative;
  border-radius: 18px;
  padding: 26px 20px;
  background:
    radial-gradient(130% 100% at 0% 0%, ${(p) => p.$accent ?? "#c9a227"}1f, transparent 58%),
    linear-gradient(180deg, #14120c, #0b0a07);
  border: 1px solid #2f2618;

  @media (min-width: 760px) { padding: 32px 30px; }
`;

/** Oversized pull-quote style line, for one key sentence per page. */
export const MPull = styled.p`
  font-family: "Cinzel", Georgia, serif;
  color: var(--text, #f5f0e8);
  font-size: clamp(1.1rem, 5vw, 1.45rem);
  line-height: 1.35;
  margin: 0 0 12px;
  font-weight: 700;
`;

/* ------------------------------------------------------------------ *
 * Facts
 * ------------------------------------------------------------------ */

/** Key/value rows — denser and more scannable than a stack of cards. */
export const MFacts = styled.dl`
  margin: 0;
  padding: 0;
  border-top: 1px solid #221c14;

  div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 16px;
    padding: 13px 2px;
    border-bottom: 1px solid #221c14;
  }

  dt {
    color: var(--text-muted, #a89880);
    font-size: 0.88rem;
    line-height: 1.45;
  }

  dd {
    margin: 0;
    text-align: right;
    flex-shrink: 0;
    font-family: "Cinzel", Georgia, serif;
    color: var(--gold-light, #f0c040);
    font-size: 0.95rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
`;

/* ------------------------------------------------------------------ *
 * Shared bits
 * ------------------------------------------------------------------ */

const actionBase = css`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-family: "Cinzel", Georgia, serif;
  font-size: 0.82rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-decoration: none;
  border-radius: 10px;
`;

/** Full-width primary action — a phone-sized tap target. */
export const MAction = styled.a`
  ${actionBase};
  justify-content: center;
  width: 100%;
  padding: 15px 20px;
  min-height: 50px;
  background: linear-gradient(135deg, #f0c040, #c9a227);
  color: #130f05;
  border: none;

  @media (min-width: 760px) { width: auto; }
`;

/** Secondary action with the same footprint. */
export const MActionGhost = styled.a`
  ${actionBase};
  justify-content: center;
  width: 100%;
  padding: 15px 20px;
  min-height: 50px;
  background: transparent;
  color: var(--gold-light, #f0c040);
  border: 1px solid #4a3c1e;

  @media (min-width: 760px) { width: auto; }
`;

/** Quiet inline link used inside tiles. */
export const MTileLink = styled.a`
  ${actionBase};
  font-size: 0.78rem;
  color: var(--gold-light, #f0c040);
  margin-top: auto;
  padding-top: 4px;
`;

/** Stacks actions on a phone, rows them up on a wider screen. */
export const MActions = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 18px;

  @media (min-width: 760px) { flex-direction: row; flex-wrap: wrap; }
`;

/* ------------------------------------------------------------------ *
 * Weighted criteria
 * ------------------------------------------------------------------ */

/**
 * The judging criteria, as the weighted thing they are.
 *
 * Six cards each reading "Originality and creativity 25%" told a
 * reader nothing about proportion — which is the entire point of a
 * weighting. A bar does it at a glance and costs a third of the
 * height.
 */
export const MWeights = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 14px;
`;

export const MWeight = styled.li`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px 12px;
  align-items: baseline;

  h3 {
    font-family: "Cinzel", Georgia, serif;
    font-size: 0.9rem;
    font-weight: 700;
    color: var(--text, #f5f0e8);
    margin: 0;
    line-height: 1.25;
  }

  p {
    grid-column: 1 / -1;
    color: var(--text-muted, #a89880);
    font-size: 0.84rem;
    line-height: 1.5;
    margin: 0;
  }
`;

export const MWeightPct = styled.span`
  font-family: "Cinzel", Georgia, serif;
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--gold-light, #f0c040);
  font-variant-numeric: tabular-nums;
`;

/** The proportion bar itself. Width is set inline from the weight. */
export const MWeightBar = styled.div`
  grid-column: 1 / -1;
  height: 5px;
  border-radius: 3px;
  background: #1c1710;
  overflow: hidden;
  margin-top: 3px;

  span {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: linear-gradient(90deg, #c9a227, #f0c040);
  }
`;
