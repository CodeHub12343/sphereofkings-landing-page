/* =================================================================== *
 * The platform's game catalog — one registry for every Sphere of Kings
 * title, digital or physical-first.
 *
 * Before this existed, "what can I play?" was answered by three
 * separate hard-coded lists (the play hub, the how-to-play page and the
 * ranked GameId union), which is why only two of the seven titles were
 * reachable online. Everything that lists, routes to, gates or ranks a
 * game now reads from here.
 *
 * 2026-12-03: the registry was written against the original
 * "seven-in-one" lineup. The Kickstarter reward catalog has since grown
 * six further standalone titles (Takeover, Risk It All, Strateosphere,
 * MindSphere Quest, Marble Conquest, Marble Maze) which the platform did
 * not know existed — they were sold on /shop and mentioned nowhere on
 * /play. They are registered here with `status: "planned"` so the
 * collection page tells the truth about the whole range instead of
 * silently showing five of thirteen.
 *
 * Deduplication rule: ONE entry per distinct game, not per reward tier.
 * Royal Checkers is eight reward SKUs (board, pieces, DIY pieces, and
 * the 3/5/10/20/50-packs) and one game. `rewardSlugs` records which
 * shop products are that game, so nothing double-counts.
 *
 * Pure data + pure helpers: safe to import on the client.
 * =================================================================== */

/** Ranked board games — matches the GameId union in the players collection. */
export type RankedGameId = "royal-checkers" | "imperial-kings";

export type CatalogGameId =
  | RankedGameId
  | "spherical-puzzle"
  | "expanded-challenges"
  | "diy-paintable"
  | "custom-sphere-upload"
  | "creators-edition"
  | "sok-takeover"
  | "sok-risk-it-all"
  | "sok-strateosphere"
  | "mindsphere-quest"
  | "sok-marble-conquest"
  | "sok-marble-maze";

export type PlayMode =
  /** Turn-based board game: AI, online match, tournament-ready. */
  | "board"
  /** Single-player timed solve with a leaderboard. */
  | "solo-solve"
  /** A creative studio rather than a win/lose game. */
  | "studio"
  /** Real-time dexterity rather than turns. */
  | "dexterity"
  /**
   * A physical component of the seven-in-one set with no digital
   * counterpart. Listed for completeness and linked to the shop —
   * never presented as playable. See content/rules/other-modes.md.
   */
  | "physical";

/**
 * Where a title stands on the digital platform. This is deliberately
 * three states rather than a boolean: "we have not built it yet" and
 * "the owner decided it stays physical" are different promises, and a
 * backer who bought the product deserves to be told which one applies.
 */
export type DigitalStatus =
  /** Runs in the browser today. */
  | "playable"
  /** Sold as a physical game; a digital version is intended, not built. */
  | "planned"
  /** Owner decision: it stays a physical product. other-modes.md. */
  | "physical-only";

export interface CatalogGame {
  id: CatalogGameId;
  /** Trademarked display name, exactly as the brand uses it. */
  name: string;
  /** One line for cards and menus. */
  tagline: string;
  blurb: string;
  mode: PlayMode;
  status: DigitalStatus;
  /** Where "Play" goes (or the shop, when it is not playable). */
  href: string;
  /** Rules / explainer anchor on the how-to-play page. */
  rulesHref: string;
  /**
   * Every reward product on /shop that IS this game. One game, many
   * SKUs — this is what keeps the collection from double-counting.
   * Empty when the game is not sold as its own product.
   */
  rewardSlugs: string[];
  /** True when the title is playable in the browser today. */
  digital: boolean;
  /** Ranked ladder + Glicko rating. */
  ranked: boolean;
  /** Can be run as a tournament format. */
  tournamentReady: boolean;
  /** Playable against the computer offline / solo. */
  solo: boolean;
  /** Playable head-to-head online. */
  online: boolean;
  /** Entitlement slug required to play, if any (see lib/store/catalog.ts). */
  requiresEntitlement?: string;
  /** Short accent colour used by the play hub cards. */
  accent: string;
}

export const GAMES: CatalogGame[] = [
  {
    id: "royal-checkers",
    name: "Royal Checkers™",
    tagline: "Classic strategy. A whole new perspective.",
    blurb:
      "Checkers reimagined on the surface of a sphere — no edges, no corners to hide in, and a seam that lets a piece cross the world.",
    mode: "board",
    status: "playable",
    href: "/play/royal-checkers",
    rulesHref: "/how-to-play#royal-checkers",
    rewardSlugs: [
      "royal-checkers-board",
      "royal-triple-pack",
      "kingdom-5-pack",
      "grandmaster-10-pack",
      "imperial-20-pack",
      "kingdom-legacy-retailer-50-pack",
    ],
    digital: true, ranked: true, tournamentReady: true, solo: true, online: true,
    accent: "#e0a94a",
  },
  {
    id: "imperial-kings",
    name: "Imperial Kings™",
    tagline: "Think like a strategist. Play like royalty.",
    blurb:
      "The kingdom-scale game: hold your throne, take theirs, and use the sphere's wrap-around geometry to arrive from a direction nobody is watching.",
    mode: "board",
    status: "playable",
    href: "/play/imperial-kings",
    rulesHref: "/how-to-play#imperial-kings",
    rewardSlugs: ["imperial-kings-board"],
    digital: true, ranked: true, tournamentReady: true, solo: true, online: true,
    accent: "#c9a227",
  },
  {
    id: "spherical-puzzle",
    name: "Spherical Puzzle™",
    tagline: "One sphere. Countless possibilities.",
    blurb:
      "The jigsaw on a globe: take a piece off the table and clip it onto the sphere until the picture is whole. 24 to 240 pieces, a new worldwide sphere every day, and a leaderboard that verifies every build.",
    mode: "solo-solve",
    status: "playable",
    href: "/play/spherical-puzzle",
    rulesHref: "/how-to-play#spherical-puzzle",
    rewardSlugs: ["one-sok-puzzle-board", "custom-puzzle-pieces"],
    // Competition for this title runs on the verified daily leaderboard
    // rather than a bracket — a bracket needs head-to-head matches.
    digital: true, ranked: false, tournamentReady: false, solo: true, online: false,
    accent: "#6fb3d9",
  },
  {
    id: "diy-paintable",
    name: "DIY Paintable Experience™",
    tagline: "Create it. Paint it. Make it yours.",
    blurb:
      "Paint a sphere cell by cell in the browser, preview it in 3D, then save the design to your account or order it printed.",
    mode: "studio",
    status: "playable",
    href: "/sphere/paint",
    rulesHref: "/how-to-play#diy-paintable",
    rewardSlugs: ["sok-canvas-sphere", "sok-canvas-bank-sphere", "diy-creator-edition"],
    digital: true, ranked: false, tournamentReady: false, solo: true, online: false,
    accent: "#e08a4a",
  },
  {
    id: "custom-sphere-upload",
    name: "Custom Sphere Upload™",
    tagline: "Your picture. Your puzzle. Your Sphere.",
    blurb:
      "Upload a photo, see it wrapped onto the sphere, and turn it into a puzzle you can play digitally or have made physically.",
    mode: "studio",
    status: "playable",
    href: "/sphere/creation-station",
    rulesHref: "/how-to-play#custom-sphere-upload",
    rewardSlugs: ["custom-sphere-puzzle-upload"],
    digital: true, ranked: false, tournamentReady: false, solo: true, online: false,
    accent: "#4ad9a0",
  },

  /* ----------------------------------------------------------------- *
   * Sold on /shop, no digital version built yet.
   *
   * Each blurb below is the brand's own reward-catalog copy, trimmed.
   * None of them has a signed rules document in content/rules/, which
   * is exactly why none of them has an engine: the mechanics are named
   * in marketing copy but the numbers (ranks, costs, combat odds, the
   * territory map) have never been written down. Building before that
   * means inventing the owner's game for them.
   * ----------------------------------------------------------------- */
  {
    id: "sok-takeover",
    name: "SOK TAKEOVER™",
    tagline: "Spiral down. Take the sphere.",
    blurb:
      "Start at the top and travel a continuous spiral down the sphere, acquiring territories, building Power Pods and upgrading them to Empire Towers until one player dominates the whole surface.",
    mode: "board",
    status: "planned",
    href: "/shop/sok-takeover-founders",
    rulesHref: "/how-to-play#sok-takeover",
    rewardSlugs: ["sok-takeover-founders"],
    digital: false, ranked: false, tournamentReady: false, solo: false, online: false,
    accent: "#d98a4a",
  },
  {
    id: "sok-risk-it-all",
    name: "SOK: RISK IT ALL™",
    tagline: "Six armies. One world. No edges.",
    blurb:
      "A 360° globe divided into territories for two to six players: soldiers, tanks and fortresses, custom battle dice, and mission, territory and event cards. Win by holding continents, completing missions, or taking the world.",
    mode: "board",
    status: "planned",
    href: "/shop/sok-risk-it-all",
    rulesHref: "/how-to-play#sok-risk-it-all",
    rewardSlugs: ["sok-risk-it-all"],
    digital: false, ranked: false, tournamentReady: false, solo: false, online: false,
    accent: "#c45a4a",
  },
  {
    id: "sok-strateosphere",
    name: "SOK STRATEOSPHERE™",
    tagline: "Every piece is a secret until it fights.",
    blurb:
      "Two-part pieces hide each unit's rank under a solid cover. Blue starts at the top of the sphere, red at the bottom, and an identity is revealed only when the piece is challenged.",
    mode: "board",
    status: "planned",
    href: "/shop/sok-strateosphere",
    rulesHref: "/how-to-play#sok-strateosphere",
    rewardSlugs: ["sok-strateosphere"],
    digital: false, ranked: false, tournamentReady: false, solo: false, online: false,
    accent: "#5a7ad9",
  },
  {
    id: "mindsphere-quest",
    name: "MindSphere Quest™",
    tagline: "Don't just remember the board. Remember the sphere.",
    blurb:
      "Memory matching in 360°: every space on the sphere hides a symbol under a stacked piece. Lift one, remember where it was, and find its partner anywhere around the globe.",
    mode: "board",
    // Built 2026-12-03 against content/rules/mindsphere-quest.md, which
    // is a DRAFT. §8 of that document: hot-seat and solo only, and not
    // ranked or tournament-eligible, until the rules are signed and §7's
    // no-leak clause is enforced server-side.
    status: "playable",
    href: "/play/mindsphere-quest",
    rulesHref: "/how-to-play#mindsphere-quest",
    rewardSlugs: ["mindsphere-quest"],
    digital: true, ranked: false, tournamentReady: false, solo: true, online: false,
    accent: "#9a6fd9",
  },
  {
    id: "sok-marble-conquest",
    name: "SOK MARBLE CONQUEST™",
    tagline: "Six equal kingdoms. Jump the borders.",
    blurb:
      "Six country-like territories in solid colours with gold borders, every player starting equal. Marbles jump across borders to capture opposing ground until one player holds all six.",
    mode: "board",
    status: "planned",
    // No shop product exists for this title yet — see the note in
    // docs/game-coverage.md. Linking to a slug that does not exist
    // would 404, so this points at the shop index.
    href: "/shop",
    rulesHref: "/how-to-play#sok-marble-conquest",
    rewardSlugs: [],
    digital: false, ranked: false, tournamentReady: false, solo: false, online: false,
    accent: "#4ab3a0",
  },
  {
    id: "sok-marble-maze",
    name: "SOK MARBEL MAZE™",
    tagline: "Start at the top. Finish at the bottom.",
    blurb:
      "A transparent sphere wrapped in one continuous maze, with a single START at the top and a single FINISH at the bottom. Tilt and rotate the sphere to guide the marble through.",
    // Not a turn-based game: a digital version is a tilt/physics run
    // against the clock, which shares nothing with the board engines.
    mode: "dexterity",
    status: "planned",
    href: "/shop/sok-marbel-maze",
    rulesHref: "/how-to-play#sok-marble-maze",
    rewardSlugs: ["sok-marbel-maze"],
    digital: false, ranked: false, tournamentReady: false, solo: false, online: false,
    accent: "#4a9ad9",
  },

  /* ----------------------------------------------------------------- *
   * Physical by owner decision, not by omission.
   * content/rules/other-modes.md, reaffirmed 2026-11-25.
   * ----------------------------------------------------------------- */
  {
    id: "expanded-challenges",
    name: "Expanded Sphere Challenges™",
    tagline: "The challenge continues.",
    blurb:
      "Additional physical puzzles and strategy prompts that extend the set. Part of the seven-in-one product, not the digital platform.",
    mode: "physical",
    status: "physical-only",
    href: "/shop",
    rulesHref: "/how-to-play#expanded-challenges",
    rewardSlugs: [],
    // content/rules/other-modes.md (owner-approved): not planned for the
    // digital platform — the rules were never finalised.
    digital: false, ranked: false, tournamentReady: false, solo: true, online: false,
    accent: "#b57ad9",
  },
  {
    id: "creators-edition",
    name: "Creator's Edition™",
    tagline: "Don't just play the game. Help shape it.",
    blurb:
      "A build-it-yourself physical set for inventing your own layouts and challenges. Its digital counterpart is the sphere painter and the custom-upload puzzle.",
    mode: "physical",
    status: "physical-only",
    href: "/shop/diy-creator-edition",
    rulesHref: "/how-to-play#creators-edition",
    rewardSlugs: [],
    // content/rules/other-modes.md (owner-approved): physical product;
    // the digital analogue is the painter + custom puzzle pipeline.
    digital: false, ranked: false, tournamentReady: false, solo: true, online: false,
    accent: "#d94a6f",
  },
];

const BY_ID = new Map(GAMES.map((g) => [g.id, g]));

export function getGame(id: string): CatalogGame | null {
  return BY_ID.get(id as CatalogGameId) ?? null;
}

export function isCatalogGameId(v: unknown): v is CatalogGameId {
  return typeof v === "string" && BY_ID.has(v as CatalogGameId);
}

export function isRankedGameId(v: unknown): v is RankedGameId {
  return v === "royal-checkers" || v === "imperial-kings";
}

export const RANKED_GAMES = GAMES.filter((g) => g.ranked);
export const PLAYABLE_GAMES = GAMES.filter((g) => g.digital);
export const ONLINE_GAMES = GAMES.filter((g) => g.online);
export const TOURNAMENT_GAMES = GAMES.filter((g) => g.tournamentReady);

/** Sold as a physical game, digital version intended but not built. */
export const PLANNED_GAMES = GAMES.filter((g) => g.status === "planned");
/** Physical by an owner decision rather than by omission. */
export const PHYSICAL_ONLY_GAMES = GAMES.filter((g) => g.status === "physical-only");

/**
 * A game you can win or lose, as opposed to a tool you make things
 * with. The sphere painter and the photo-upload studio are good
 * products and they are not games: counting them as "playable" is how
 * the collection came to claim five playable titles when it had three.
 */
export const PLAYABLE_GAME_TITLES = PLAYABLE_GAMES.filter((g) => g.mode !== "studio");
export const STUDIOS = GAMES.filter((g) => g.mode === "studio");

/**
 * The collection, grouped the way a visitor needs to read it: what they
 * can play, what they can make, what is coming, and what is a physical
 * product.
 */
export const GAMES_BY_STATUS: { status: string; label: string; note: string; games: CatalogGame[] }[] = [
  {
    status: "playable",
    label: "Games you can play now",
    note: "A game with an opponent or a clock, running in your browser, anywhere in the world, free to start.",
    games: PLAYABLE_GAME_TITLES,
  },
  {
    status: "studio",
    label: "Creation studios",
    note: "Tools, not games — there is nothing here to win. You design a sphere, see it in 3D and save or order it.",
    games: STUDIOS,
  },
  {
    status: "planned",
    label: "Coming to digital play",
    note: "Sold as a physical set today. The digital version is on the roadmap and is not playable yet.",
    games: PLANNED_GAMES,
  },
  {
    status: "physical-only",
    label: "Physical product",
    note: "Part of the set, and not planned for the digital platform.",
    games: PHYSICAL_ONLY_GAMES,
  },
];

/**
 * Every shop slug the catalog claims, so a conformance check can prove
 * no product is attributed to two different games.
 */
export function rewardSlugOwners(): Map<string, CatalogGameId[]> {
  const owners = new Map<string, CatalogGameId[]>();
  for (const g of GAMES) {
    for (const slug of g.rewardSlugs) {
      owners.set(slug, [...(owners.get(slug) ?? []), g.id]);
    }
  }
  return owners;
}

/** Display name for any id, including legacy ids no longer in the catalog. */
export function gameName(id: string): string {
  return getGame(id)?.name ?? id.replace(/-/g, " ");
}
