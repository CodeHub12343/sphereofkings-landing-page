/* =================================================================== *
 * Game skins — taken from the Kickstarter reward artwork.
 *
 * Each palette below was read off that title's own product image in
 * nextjs/public/images/products/. The point is that a player who backed
 * a box recognises the digital version as the same game: the armies are
 * the colours on the box, the territories carry the emblems on the box,
 * the maze is the gold-and-electric-blue the box advertises.
 *
 * Pure data. Safe to import anywhere.
 * =================================================================== */

export interface Skin {
  /** Board / frame furniture. */
  frame: string;
  gold: string;
  surface: string;
  surfaceAlt: string;
  /** Player or faction colours, in play order. */
  sides: { id: string; name: string; colour: string; dark: string }[];
}

/** SOK STRATEOSPHERE™ — blue top, red bottom, gold lattice, green land. */
export const STRATEOSPHERE_SKIN: Skin = {
  frame: "#0b1020",
  gold: "#e3b23c",
  surface: "#3f7d2e",   // the green land band on the equator
  surfaceAlt: "#2b5a20",
  sides: [
    { id: "blue", name: "Blue", colour: "#1f4fd8", dark: "#13307f" },
    { id: "red", name: "Red", colour: "#d2211c", dark: "#7d1310" },
  ],
};

/** SOK TAKEOVER™ — neon city, gold rings, cream property tiles. */
export const TAKEOVER_SKIN: Skin = {
  frame: "#140b2e",
  gold: "#d4a537",
  surface: "#efe7d4",   // the cream property tiles
  surfaceAlt: "#f2cf3f", // the yellow special spaces
  sides: [
    { id: "crown", name: "Crown", colour: "#e3b23c", dark: "#8a6a1c" },
    { id: "knight", name: "Knight", colour: "#c9ced6", dark: "#6f757e" },
    { id: "rocket", name: "Rocket", colour: "#7a5cd0", dark: "#46338a" },
    { id: "football", name: "Football", colour: "#3fa7d6", dark: "#1f5f7c" },
    { id: "briefcase", name: "Briefcase", colour: "#55b06a", dark: "#2e6b3c" },
    { id: "car", name: "Car", colour: "#d2574a", dark: "#7d2c24" },
  ],
};

/** SOK MARBLE CONQUEST™ — six wedges, each a solid colour with gold borders. */
export const MARBLE_CONQUEST_SKIN: Skin = {
  frame: "#0a0a0d",
  gold: "#e0b53f",
  surface: "#15151a",
  surfaceAlt: "#1f1f27",
  sides: [
    { id: "red", name: "Lion", colour: "#d8252a", dark: "#7c1417" },
    { id: "blue", name: "Trident", colour: "#1f62d8", dark: "#123a80" },
    { id: "gold", name: "Crown", colour: "#e8ab1f", dark: "#8a6312" },
    { id: "purple", name: "Orchid", colour: "#9a2fc4", dark: "#5a1a73" },
    { id: "green", name: "Tree", colour: "#2fa839", dark: "#1a6321" },
    { id: "silver", name: "Eagle", colour: "#cfd3d8", dark: "#7a7e85" },
  ],
};

/** The emblem on each Marble Conquest wedge, as drawn on the box. */
export const MARBLE_CONQUEST_EMBLEM: Record<string, string> = {
  red: "🦁", blue: "🔱", gold: "👑", purple: "🌸", green: "🌳", silver: "🦅",
};

/** SOK: RISK IT ALL™ — army colours from the moulded figures on the box. */
export const RISK_SKIN: Skin = {
  frame: "#070c18",
  gold: "#e3b23c",
  surface: "#123a6b",   // ocean
  surfaceAlt: "#0d2a4e",
  sides: [
    { id: "red", name: "Red", colour: "#d2211c", dark: "#7d1310" },
    { id: "blue", name: "Blue", colour: "#2a6fd8", dark: "#194080" },
    { id: "green", name: "Green", colour: "#2fa839", dark: "#1a6321" },
    { id: "yellow", name: "Yellow", colour: "#e8ab1f", dark: "#8a6312" },
    { id: "purple", name: "Purple", colour: "#8b35c4", dark: "#521f73" },
    { id: "black", name: "Black", colour: "#4a4a52", dark: "#232329" },
  ],
};

/** The continent colours on the globe itself. */
export const RISK_CONTINENT_COLOUR: Record<string, string> = {
  "north-america": "#2f6fd0",
  "south-america": "#2fa839",
  europe: "#d2211c",
  africa: "#e8ab1f",
  "middle-east": "#e07a1f",
  asia: "#8b35c4",
  australia: "#d6307f",
  antarctica: "#e4e0d6",
};

/** SOK MARBEL MAZE™ — clear shell, gold walls, electric-blue glow. */
export const MAZE_SKIN: Skin = {
  frame: "#05070f",
  gold: "#e0b53f",
  surface: "#dfe3ea",   // the white maze walls
  surfaceAlt: "#1b63ff", // the electric-blue glow
  sides: [{ id: "marble", name: "Marble", colour: "#cfd3d8", dark: "#73777d" }],
};

/* ===================== the two sphere game boards =================== *
 *
 * SphereBoardView renders the playable 3D board for Royal Checkers and
 * Imperial Kings. Both used to share one ivory-and-onyx default, so
 * Royal Checkers rendered as a chess sphere — nothing like the red and
 * black ball on its own box. These are that box's colours.
 * ==================================================================== */

export interface BoardSphereSkin {
  /** The pale square. */
  light: string;
  /** The dark square. */
  dark: string;
  /** The gold band where column 14 meets column 1. */
  seam: string;
}

/** Royal Checkers™ — the red-and-black board on the box. */
export const ROYAL_CHECKERS_SPHERE: BoardSphereSkin = {
  light: "#c4222c",
  dark: "#15110d",
  seam: "#f0c040",
};

/** Imperial Kings™ — the black-and-ivory chess board on the box. */
export const IMPERIAL_KINGS_SPHERE: BoardSphereSkin = {
  light: "#efe7d4",
  dark: "#1b1611",
  seam: "#f0c040",
};
