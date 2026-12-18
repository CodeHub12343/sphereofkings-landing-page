"use client";

import Link from "next/link";
import styled from "styled-components";
import { TOTAL_WINNER_COUNT } from "@/lib/contests/config";

/**
 * Slim contest announcement, directly beneath the site header and above
 * the hero.
 *
 * The full ContestBand sits under the hero, but on a phone the hero
 * fills the whole first screen — so without this ribbon a visitor would
 * have to scroll before learning the contests exist. The owner's
 * instruction is that the contests are visible the moment the site
 * opens, so this carries the headline and the link at every width.
 */
export default function ContestRibbon() {
  return (
    <Ribbon>
      <Inner href="/contests">
        <Flag>Now open</Flag>
        <Text>
          <strong>Two contests, {TOTAL_WINNER_COUNT} winning spots.</strong>{" "}
          <span>Vote for your favourite game board or invent a new one.</span>
        </Text>
        <More aria-hidden="true">→</More>
      </Inner>
    </Ribbon>
  );
}

const Ribbon = styled.div`
  position: relative;
  z-index: 5;
  /* The page already reserves the fixed header's height above the hero,
     so the ribbon needs no offset of its own. */
  background: linear-gradient(90deg, #1a1407 0%, #2a2009 50%, #1a1407 100%);
  border-bottom: 1px solid #3a2f16;
`;

const Inner = styled(Link)`
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: 1200px;
  margin: 0 auto;
  padding: 10px 20px;
  text-decoration: none;
  color: inherit;

  &:hover span:last-child { transform: translateX(3px); }
`;

const Flag = styled.span`
  flex: none;
  font-family: "Cinzel", Georgia, serif;
  font-size: 0.64rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #0a0a0a;
  background: linear-gradient(135deg, #b8901e 0%, #f0c040 50%, #b8901e 100%);
  border-radius: 999px;
  padding: 4px 10px;
  font-weight: 700;
`;

const Text = styled.span`
  flex: 1;
  color: #bfae92;
  font-size: 0.86rem;
  line-height: 1.4;

  strong { color: var(--gold-light, #f0c040); }

  /* On a narrow phone the second clause would wrap to three lines and
     push the hero down, so only the headline survives there. */
  span { @media (max-width: 560px) { display: none; } }
`;

const More = styled.span`
  flex: none;
  color: var(--gold-light, #f0c040);
  font-size: 1rem;
  transition: transform 0.2s;
`;
