/* =================================================================== *
 * Game coverage conformance.
 *
 * The client's brief is "every game on the website, playable online".
 * The failure this suite exists to prevent is the one found on
 * 2026-12-03: six titles were sold on /shop and were not named anywhere
 * on the play surface, so the site quietly answered a different
 * question than the one a visitor asked.
 *
 * Run: npx tsx lib/games/coverage.test.mjs   (or npm run test:rules)
 * =================================================================== */
import assert from "node:assert/strict";
import {
  GAMES, GAMES_BY_STATUS, PLAYABLE_GAMES, PLAYABLE_GAME_TITLES, STUDIOS,
  rewardSlugOwners,
} from "./catalog.ts";
import { PRODUCTS } from "../products.ts";

let checks = 0;
const gaps = [];
const ok = (name, fn) => { fn(); checks++; console.log(`  ok  ${name}`); };
const gap = (name, why) => { gaps.push(`${name}: ${why}`); console.log(`  GAP ${name} — ${why}`); };

console.log("\nGame coverage — catalog vs the reward products\n");

/* --- one entry per game, never per SKU ---------------------------- */

ok("catalog ids are unique", () => {
  const ids = GAMES.map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length, "a game id is registered twice");
});

ok("no reward product is attributed to two games", () => {
  for (const [slug, owners] of rewardSlugOwners()) {
    assert.equal(owners.length, 1,
      `shop product "${slug}" is claimed by ${owners.join(" and ")} — one SKU, one game`);
  }
});

ok("every rewardSlug names a real shop product", () => {
  const known = new Set(PRODUCTS.map((p) => p.slug));
  for (const g of GAMES) {
    for (const slug of g.rewardSlugs) {
      assert.ok(known.has(slug), `${g.id} points at missing product "${slug}"`);
    }
  }
});

/* --- the catalog must cover what the shop sells -------------------- */

/**
 * Reward products that ARE a distinct game, by slug. Bundles, pieces-only
 * SKUs and app tiers are deliberately absent: they are the same game or
 * not a game, and counting them would inflate the range.
 */
const GAME_PRODUCTS = [
  "royal-checkers-board",
  "imperial-kings-board",
  "one-sok-puzzle-board",
  "custom-sphere-puzzle-upload",
  "sok-canvas-sphere",
  "sok-canvas-bank-sphere",
  "mindsphere-quest",
  "sok-takeover-founders",
  "sok-marbel-maze",
  "sok-risk-it-all",
  "sok-strateosphere",
  "diy-creator-edition",
];

ok("every game sold in the shop is in the catalog", () => {
  const claimed = new Set([...rewardSlugOwners().keys()]);
  const missing = GAME_PRODUCTS.filter((s) => !claimed.has(s));
  assert.deepEqual(missing, [],
    `sold on /shop and unknown to /play: ${missing.join(", ")}`);
});

ok("a creation studio is never counted as a playable game", () => {
  for (const g of STUDIOS) {
    assert.ok(!PLAYABLE_GAME_TITLES.includes(g),
      `${g.id} is a studio and is being counted as a game`);
  }
  assert.equal(
    PLAYABLE_GAME_TITLES.length + STUDIOS.length,
    PLAYABLE_GAMES.length,
    "every playable entry is either a game or a studio, never both and never neither",
  );
});

ok("every title appears in exactly one group on the collection page", () => {
  const seen = GAMES_BY_STATUS.flatMap((grp) => grp.games.map((g) => g.id));
  assert.equal(new Set(seen).size, seen.length, "a title is listed in two groups");
  assert.equal(seen.length, GAMES.length, "a title falls into no group");
});

ok("a playable game has somewhere to play", () => {
  for (const g of PLAYABLE_GAMES) {
    assert.ok(g.href.startsWith("/play") || g.href.startsWith("/sphere"),
      `${g.id} is marked playable but points at ${g.href}`);
  }
});

ok("a game that is not playable never links to /play", () => {
  for (const g of GAMES.filter((x) => !x.digital)) {
    assert.ok(!g.href.startsWith("/play"),
      `${g.id} is not playable but its link promises play`);
  }
});

ok("ranked and tournament-ready imply playable", () => {
  for (const g of GAMES) {
    if (g.ranked || g.tournamentReady || g.online) {
      assert.ok(g.digital, `${g.id} claims ranked/online play without being digital`);
    }
  }
});

/* --- open gaps: real, named, and not pretended away ---------------- */

const planned = GAMES.filter((g) => g.status === "planned");
if (planned.length > 0) {
  gap("digital versions outstanding",
    `${planned.length} titles are sold and not playable: ${planned.map((g) => g.id).join(", ")}. ` +
    `None has a rules document in content/rules/.`);
}

const marbleConquest = GAMES.find((g) => g.id === "sok-marble-conquest");
if (marbleConquest && marbleConquest.rewardSlugs.length === 0) {
  gap("SOK Marble Conquest is not in the shop",
    "it is in the reward catalog (#22, $229.99) but has no product in lib/products.ts");
}

console.log(`\n${checks} checks passed, ${gaps.length} open gaps\n`);
if (gaps.length) gaps.forEach((g) => console.log(`  open: ${g}`));
