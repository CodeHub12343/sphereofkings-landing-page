/* =================================================================== *
 * The pictures you can build on the sphere.
 *
 * The five product designs are the ones Sphere of Kings actually sells
 * — Earth, Galaxy, Lion, Moon, Ocean. Each needs ONE file: a flat
 * equirectangular image (2:1, the same flat map shown beside the globe
 * on the product photography) dropped at the path below. The moment the
 * file exists the design becomes playable; until then the picker shows
 * it as awaiting artwork rather than substituting something else.
 *
 *     nextjs/public/textures/puzzle/earth.jpg      2048 x 1024 or larger
 *     nextjs/public/textures/puzzle/galaxy.jpg
 *     nextjs/public/textures/puzzle/lion.jpg
 *     nextjs/public/textures/puzzle/moon.jpg
 *     nextjs/public/textures/puzzle/ocean.jpg
 *
 * The two built-in patterns are drawn in code. They exist so the game
 * is playable before that artwork arrives, and they are labelled as
 * Sphere of Kings patterns — they do not pretend to be any of the
 * product designs.
 *
 * Pure data; safe to import on the client.
 * =================================================================== */

export type DesignKind =
  /** A real product design, backed by an artwork file. */
  | "artwork"
  /** Drawn in code. Playable now, clearly branded as a pattern. */
  | "pattern"
  /** One of the player's own saved spheres from the Creation Station. */
  | "player";

export interface PuzzleDesign {
  slug: string;
  name: string;
  blurb: string;
  kind: DesignKind;
  /** Public path to the equirectangular artwork, for kind "artwork". */
  file?: string;
  /** Which code generator draws it, for kind "pattern". */
  pattern?: "world" | "starfield";
  /** Filled in by the server: does the artwork file actually exist? */
  available?: boolean;
}

export const TEXTURE_DIR = "/textures/puzzle";

/** The designs sold on the physical sphere. */
export const PRODUCT_DESIGNS: PuzzleDesign[] = [
  {
    slug: "earth",
    name: "Earth",
    blurb: "The world map wrapped onto the sphere — the signature design.",
    kind: "artwork",
    file: `${TEXTURE_DIR}/earth.jpg`,
  },
  {
    slug: "galaxy",
    name: "Galaxy",
    blurb: "Deep space, nebulae and star fields across the whole surface.",
    kind: "artwork",
    file: `${TEXTURE_DIR}/galaxy.jpg`,
  },
  {
    slug: "lion",
    name: "Lion",
    blurb: "The lion portrait, wrapped edge to edge.",
    kind: "artwork",
    file: `${TEXTURE_DIR}/lion.jpg`,
  },
  {
    slug: "moon",
    name: "Moon",
    blurb: "The lunar surface, craters and seas.",
    kind: "artwork",
    file: `${TEXTURE_DIR}/moon.jpg`,
  },
  {
    slug: "ocean",
    name: "Ocean",
    blurb: "The blue planet — currents, depth and coastline.",
    kind: "artwork",
    file: `${TEXTURE_DIR}/ocean.jpg`,
  },
];

/** Drawn in code so the game is playable before the artwork lands. */
export const PATTERN_DESIGNS: PuzzleDesign[] = [
  {
    slug: "sok-world",
    name: "Kings' World",
    blurb: "A generated planet — oceans, coastlines and ice caps. A stand-in until the product artwork lands, not a product design.",
    kind: "pattern",
    pattern: "world",
    available: true,
  },
  {
    slug: "sok-starfield",
    name: "Night Sphere",
    blurb: "A Sphere of Kings star pattern. Drawn in code, not a product design.",
    kind: "pattern",
    pattern: "starfield",
    available: true,
  },
];

export const ALL_DESIGNS: PuzzleDesign[] = [...PRODUCT_DESIGNS, ...PATTERN_DESIGNS];

export function getDesign(slug: string): PuzzleDesign | null {
  return ALL_DESIGNS.find((d) => d.slug === slug) ?? null;
}

/** The design a puzzle falls back to when nothing else is available. */
export const DEFAULT_DESIGN_SLUG = "sok-world";

export function playableDesigns(designs: PuzzleDesign[]): PuzzleDesign[] {
  return designs.filter((d) => d.available !== false);
}
