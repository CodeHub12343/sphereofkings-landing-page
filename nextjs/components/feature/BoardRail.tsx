"use client";

/* =================================================================== *
 * The thirteen game boards, as a gallery.
 *
 * This replaces a stack of thirteen identical text cards — about
 * 1,300px of near-identical rectangles on a phone, with no photograph
 * of a product whose entire appeal is that it is a sphere.
 *
 * It was briefly a horizontal snap-rail. That was compact but hid most
 * of the boards off-screen, which is the wrong trade on a page whose
 * whole purpose is choosing one of them. It is now a vertical mosaic:
 * everything stays on screen and the page scrolls only downward.
 *
 * Artwork comes from lib/games/imagery.ts, which derives it from the
 * catalog's rewardSlugs rather than a second hand-written list.
 * =================================================================== */

import { gamesWithImages } from "../../lib/games/imagery";
import {
  MMosaic, MCount, MTile, MShot, MShotEmpty, MTileBody, MTileLink,
} from "./mobile";

export function BoardRail({
  /** Show every title, or only the ones with a playable build. */
  only,
  /** Where each tile links. Defaults to the game's own page. */
  hrefFor,
  /** Link wording inside a tile. */
  linkLabel = "Play it",
}: {
  only?: "all" | "playable";
  hrefFor?: (id: string) => string;
  linkLabel?: string;
}) {
  const rows = gamesWithImages().filter(
    ({ game }) => only !== "playable" || game.digital,
  );

  return (
    <>
      <MCount>{rows.length} boards</MCount>
      <MMosaic>
        {rows.map(({ game, image }) => (
          <MTile key={game.id} $accent={game.accent}>
            {image ? (
              <MShot>
                {/* Plain <img>: these are small, already-optimised
                    product shots, and next/image's sizing guesses are
                    unhelpful inside a grid that changes shape. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image}
                  alt={`${game.name} — spherical game board`}
                  loading="lazy"
                  decoding="async"
                />
              </MShot>
            ) : (
              <MShotEmpty $accent={game.accent}>Artwork coming</MShotEmpty>
            )}
            <MTileBody>
              <h3>{game.name}</h3>
              <p>{game.tagline}</p>
              <MTileLink href={hrefFor ? hrefFor(game.id) : game.href}>
                {linkLabel} →
              </MTileLink>
            </MTileBody>
          </MTile>
        ))}
      </MMosaic>
    </>
  );
}
