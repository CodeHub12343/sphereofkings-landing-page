"use client";

/* =================================================================== *
 * Every spherical game board, on the home page.
 *
 * The brief: "Display all spherical game boards on the homepage."
 * The home page previously named five of the thirteen — the Kingdom
 * Collection's four reward tiers plus the two playable titles — so a
 * visitor who never scrolled to /shop or /contests never saw eight of
 * them at all.
 *
 * The list is the catalog itself, never a copy of it: adding a board
 * to lib/games/catalog.ts puts it here, and nothing can drift out of
 * step. Artwork comes from lib/games/imagery.ts, which derives each
 * photograph from the catalog's own reward slugs.
 *
 * Only spherical product photography is used. No board is drawn in
 * CSS: a drawn board is necessarily a flat grid, which is the one
 * thing the brief rules out.
 * =================================================================== */

import Link from "next/link";
import styled from "styled-components";
import { Wrap } from "./shared";
import { gamesWithImages } from "@/lib/games/imagery";

export default function AllBoardsBand() {
  const rows = gamesWithImages();
  const playable = rows.filter(({ game }) => game.digital).length;

  return (
    <Section id="all-boards">
      <Wrap>
        <Head>
          <Eyebrow>The complete collection</Eyebrow>
          <Title>
            Every board in the Sphere.
            <Gold> All {rows.length} of them.</Gold>
          </Title>
          <Sub>
            Strategy, puzzles, mazes, memory and paint-it-yourself — each one
            built on a sphere, not a square. {playable} are playable in your
            browser right now; the rest arrive through the Kickstarter campaign.
          </Sub>
        </Head>

        <Grid>
          {rows.map(({ game, image }) => (
            <Card key={game.id} href={game.href} $accent={game.accent}>
              {image ? (
                <Shot>
                  {/* A plain <img>: these are already-optimised product
                      shots, and next/image's sizing guesses are unhelpful
                      inside a grid that changes shape at three widths. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image}
                    alt={`${game.name} — spherical game board`}
                    loading="lazy"
                    decoding="async"
                  />
                </Shot>
              ) : (
                <ShotEmpty aria-hidden="true">Artwork coming</ShotEmpty>
              )}
              <Body>
                <Name>{game.name}</Name>
                <Tag>{game.tagline}</Tag>
                <Foot>
                  {game.digital ? "Play it now" : "On Kickstarter"} →
                </Foot>
              </Body>
            </Card>
          ))}
        </Grid>

        <Actions>
          <Primary href="/contests/vote">Vote for your favourite →</Primary>
          <Ghost href="/shop">See the reward tiers</Ghost>
        </Actions>
      </Wrap>
    </Section>
  );
}

/* ------------------------------ styles ------------------------------ */

const Section = styled.section`
  padding: 56px 0 60px;
  background:
    radial-gradient(circle at 50% 0%, rgba(201, 162, 39, 0.07), transparent 62%),
    var(--bg3, #111009);
  border-top: 1px solid var(--border, #2a2218);
  border-bottom: 1px solid var(--border, #2a2218);

  @media (min-width: 768px) { padding: 80px 0 88px; }
`;

const Head = styled.div`
  text-align: center;
  max-width: 720px;
  margin: 0 auto 26px;

  @media (min-width: 768px) { margin-bottom: 36px; }
`;

const Eyebrow = styled.p`
  color: var(--gold, #c9a227);
  font-size: 0.68rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  margin: 0 0 10px;
`;

const Title = styled.h2`
  font-family: "Cinzel", Georgia, serif;
  font-size: clamp(1.5rem, 6vw, 2.5rem);
  line-height: 1.15;
  color: var(--text, #f5f0e8);
  margin: 0 0 12px;
`;

const Gold = styled.span`
  color: var(--gold-light, #f0c040);
  display: block;
`;

const Sub = styled.p`
  color: var(--text-muted, #a89880);
  font-size: 0.92rem;
  line-height: 1.65;
  margin: 0;

  @media (min-width: 768px) { font-size: 1rem; }
`;

/*
 * Two across on a phone, not one. Thirteen full-width cards is roughly
 * four screens of identical rectangles; two across keeps the whole
 * collection scannable, and the grid never scrolls sideways.
 */
const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;

  /*
   * Explicit column counts rather than auto-fill. auto-fill with a
   * 230px minimum resolves to only two columns at 768px, because three
   * tracks plus their gaps exceed the content width — correct, but far
   * too sparse for thirteen items on a tablet.
   */
  @media (min-width: 560px) {
    gap: 14px;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  @media (min-width: 900px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  @media (min-width: 1180px) {
    gap: 16px;
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
`;

const Card = styled(Link)<{ $accent?: string }>`
  display: flex;
  flex-direction: column;
  overflow: hidden;
  text-decoration: none;
  background: #0b0a07;
  border: 1px solid var(--border, #2a2218);
  border-radius: 14px;
  transition: border-color 0.15s, transform 0.15s;

  &:hover {
    border-color: ${(p) => p.$accent ?? "var(--gold, #c9a227)"};
    transform: translateY(-2px);
  }
  &:focus-visible {
    outline: 2px solid var(--gold, #c9a227);
    outline-offset: 2px;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
    &:hover { transform: none; }
  }
`;

const Shot = styled.div`
  img {
    width: 100%;
    aspect-ratio: 1 / 1;
    object-fit: cover;
    display: block;
    background: #0a0a0a;
  }
`;

const ShotEmpty = styled.div`
  aspect-ratio: 1 / 1;
  display: grid;
  place-items: center;
  background:
    radial-gradient(circle at 50% 45%, rgba(201, 162, 39, 0.12), transparent 62%),
    #0a0a0a;
  color: #8a7c66;
  font-family: "Cinzel", Georgia, serif;
  font-size: 0.64rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  text-align: center;
  padding: 0 10px;
`;

const Body = styled.div`
  padding: 10px 11px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;

  @media (min-width: 560px) { padding: 13px 14px 15px; gap: 6px; }
`;

const Name = styled.strong`
  font-family: "Cinzel", Georgia, serif;
  font-size: 0.82rem;
  line-height: 1.22;
  color: var(--text, #f5f0e8);
  overflow-wrap: anywhere;

  @media (min-width: 560px) { font-size: 0.95rem; }
`;

const Tag = styled.span`
  color: var(--text-muted, #a89880);
  font-size: 0.74rem;
  line-height: 1.4;
  flex: 1;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;

  @media (min-width: 560px) { font-size: 0.82rem; }
`;

const Foot = styled.span`
  color: var(--gold-light, #f0c040);
  font-size: 0.7rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  margin-top: 2px;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
  margin-top: 26px;

  @media (min-width: 768px) { margin-top: 36px; }
`;

const Primary = styled(Link)`
  display: inline-block;
  padding: 12px 22px;
  border-radius: 999px;
  background: linear-gradient(135deg, #c9a227, #f0c040);
  color: #140f05;
  font-weight: 700;
  font-size: 0.86rem;
  text-decoration: none;
  &:hover { filter: brightness(1.08); }
`;

const Ghost = styled(Link)`
  display: inline-block;
  padding: 12px 22px;
  border-radius: 999px;
  border: 1px solid var(--border, #2a2218);
  color: var(--text, #f5f0e8);
  font-size: 0.86rem;
  text-decoration: none;
  &:hover { border-color: var(--gold, #c9a227); }
`;
