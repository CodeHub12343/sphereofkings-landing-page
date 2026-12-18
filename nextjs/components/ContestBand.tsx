"use client";

import Link from "next/link";
import styled from "styled-components";
import { Wrap } from "./shared";
import {
  CONTESTS, TOTAL_WINNER_COUNT, BOARD_WINNER_COUNT, INVENTION_WINNER_COUNT,
  contestClosesAt, formatContestDate,
} from "@/lib/contests/config";

/**
 * The Ultimate Spherical Game Board Challenge — home-page band.
 *
 * Owner instruction: the contests must be visible the moment a visitor
 * opens the site, so this sits directly under the hero, above every
 * other band.
 *
 * Deliberately states the RANDOM draw, never the superseded "first 50
 * voters" mechanic, and shows "to be announced" rather than a guessed
 * closing date while the campaign end is unconfirmed.
 */
export default function ContestBand() {
  const closes = contestClosesAt();
  return (
    <Band id="contests">
      <Wrap>
        <Eye>Two contests · {TOTAL_WINNER_COUNT} winning spots</Eye>
        <H>The Ultimate Spherical Game Board Challenge</H>
        <Lede>
          Vote for the board that deserves the crown, or invent an entirely new
          one. {BOARD_WINNER_COUNT} free game boards and {INVENTION_WINNER_COUNT}{" "}
          invention winners. Entry is free — no purchase necessary.
        </Lede>

        <Row>
          {CONTESTS.map((c) => (
            <Tile key={c.id}>
              <TileLabel>{c.label}</TileLabel>
              <TileH>{c.title}</TileH>
              <TileP>{c.blurb}</TileP>
              <PrimaryCta href={c.href}>
                {c.kind === "vote" ? "Cast your vote" : "Submit your invention"}
              </PrimaryCta>
            </Tile>
          ))}
        </Row>

        <FootRow>
          <Foot>
            Entries close when our Kickstarter campaign ends ·{" "}
            <strong>{formatContestDate(closes)}</strong>. Winners are drawn 15 days later.
          </Foot>
          <GhostCta href="/contests">See both contests &amp; official rules</GhostCta>
        </FootRow>
      </Wrap>
    </Band>
  );
}

const Band = styled.section`
  padding: clamp(36px, 6vw, 64px) 0;
  background:
    radial-gradient(900px 300px at 50% 0%, rgba(201, 162, 39, 0.10), transparent 70%),
    linear-gradient(180deg, #0a0a0a 0%, #100d08 100%);
  border-top: 1px solid #3a2f16;
  border-bottom: 1px solid #3a2f16;
`;

const Eye = styled.div`
  font-family: "Cinzel", Georgia, serif;
  color: var(--gold, #c9a227);
  font-size: 0.72rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  text-align: center;
`;

const H = styled.h2`
  font-family: "Cinzel", Georgia, serif;
  background: linear-gradient(90deg, #c9a227 0%, #f0c040 33%, #c9a227 66%, #f0c040 100%);
  background-size: 200% auto;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: shimmer 4s linear infinite;
  font-size: clamp(1.6rem, 3.6vw, 2.6rem);
  font-weight: 900;
  line-height: 1.15;
  margin: 10px 0 0;
  text-align: center;
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;

const Lede = styled.p`
  color: #bfae92;
  font-size: clamp(0.95rem, 1.6vw, 1.05rem);
  line-height: 1.6;
  margin: 12px auto 0;
  max-width: 760px;
  text-align: center;
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 18px;
  margin-top: 28px;

  @media (max-width: 820px) {
    grid-template-columns: 1fr;
  }
`;

const Tile = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: flex-start;
  background: #111009;
  border: 1px solid #2a2218;
  border-radius: 12px;
  padding: 22px;
  transition: border-color 0.2s, box-shadow 0.2s;

  &:hover {
    border-color: #4a3c1e;
    box-shadow: 0 4px 24px rgba(201, 162, 39, 0.08);
  }
`;

const TileLabel = styled.span`
  font-family: "Cinzel", Georgia, serif;
  font-size: 0.68rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--gold, #c9a227);
  border: 1px solid #3a2f16;
  border-radius: 999px;
  padding: 4px 12px;
`;

const TileH = styled.h3`
  font-family: "Cinzel", Georgia, serif;
  color: #f5f0e8;
  font-size: clamp(1.05rem, 2vw, 1.25rem);
  margin: 2px 0 0;
  font-weight: 700;
`;

const TileP = styled.p`
  color: #a89880;
  font-size: 0.94rem;
  line-height: 1.6;
  margin: 0;
  flex: 1;
`;

const PrimaryCta = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: "Cinzel", Georgia, serif;
  font-weight: 700;
  font-size: 0.82rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  background: linear-gradient(135deg, #b8901e 0%, #f0c040 50%, #b8901e 100%);
  background-size: 200% auto;
  color: #0a0a0a !important;
  padding: 11px 22px;
  border-radius: 999px;
  text-decoration: none;
  margin-top: 4px;
  transition: background-position 0.3s, box-shadow 0.3s;

  &:hover {
    background-position: right center;
    box-shadow: 0 0 24px rgba(240, 192, 64, 0.3);
  }
  &::after { content: "→"; transition: transform 0.2s; }
  &:hover::after { transform: translateX(2px); }
`;

const GhostCta = styled(Link)`
  display: inline-flex;
  align-items: center;
  font-family: "Cinzel", Georgia, serif;
  font-weight: 700;
  font-size: 0.78rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--gold-light, #f0c040);
  border: 1px solid var(--gold, #c9a227);
  padding: 9px 18px;
  border-radius: 999px;
  text-decoration: none;
  white-space: nowrap;

  &:hover { background: rgba(201, 162, 39, 0.08); }
`;

const FootRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-top: 22px;
`;

const Foot = styled.p`
  color: #8a7c66;
  font-size: 0.86rem;
  line-height: 1.5;
  margin: 0;
  strong { color: #bfae92; }
`;
