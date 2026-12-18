/* =================================================================== *
 * Artwork for a catalog game.
 *
 * The catalog (lib/games/catalog.ts) knows WHICH shop products are a
 * given game — `rewardSlugs` — and lib/products.ts knows what each
 * product looks like. Neither knows "the picture of Royal Checkers",
 * because a game is not a product: Royal Checkers is eight SKUs.
 *
 * So the picture is DERIVED here rather than kept as a second
 * hand-written list. A hand-written list is the thing that goes stale
 * the next time the shop is re-photographed — which has already
 * happened once, when the new-logo artwork landed and a dozen pages
 * kept showing boards with the retired "7 IN 1" mark.
 *
 * Pure data + pure helpers: safe to import on the client.
 * =================================================================== */

import { GAMES, type CatalogGame, type CatalogGameId } from "./catalog";
import { PRODUCTS } from "../products";

/**
 * A few games are not sold as their own SKU, or their first reward slug
 * is a multi-pack whose photograph shows five boxes rather than the
 * board. Those are named here — the ONLY hand-maintained part, and it
 * is an override list, not a mapping: everything absent from it is
 * derived.
 */
const OVERRIDE: Partial<Record<CatalogGameId, string>> = {
  // The seven-in-one set is the game's own photograph.
  "expanded-challenges": "/images/products/new-complete-7in1-game.jpg",
  // rewardSlugs: [] — not sold as its own SKU, but photographed.
  "creators-edition": "/images/products/new-sok-canvas-sphere.jpg",
  "sok-marble-conquest": "/images/products/new-sok-marble-conquest.jpg",
  // Its first reward slug is the canvas sphere, which is the Creator's
  // Edition photograph. Without this the two titles would share one
  // picture and the ballot would look like it had a duplicate entry.
  "diy-paintable": "/images/products/new-diy-creator-edition.jpg",
};

/** Products keyed by slug, built once. */
const BY_SLUG = new Map(PRODUCTS.map((p) => [p.slug, p]));

/**
 * The image for a game, or null when nothing in the data resolves.
 * Null is a real answer: a caller must render a graceful tile rather
 * than a broken <img>, because a planned title may have no photograph
 * yet.
 */
export function gameImage(game: CatalogGame): string | null {
  const override = OVERRIDE[game.id];
  if (override) return override;
  for (const slug of game.rewardSlugs) {
    const product = BY_SLUG.get(slug);
    if (product?.image) return product.image;
  }
  return null;
}

/** Every game with its artwork resolved, in catalog order. */
export function gamesWithImages(): { game: CatalogGame; image: string | null }[] {
  return GAMES.map((game) => ({ game, image: gameImage(game) }));
}
