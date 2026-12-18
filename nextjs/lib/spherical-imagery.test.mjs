/* =================================================================== *
 * The brief's imagery rule, as a test.
 *
 *   "Only spherical game board imagery should be displayed.
 *    Do not display square game boards."
 *   "Avoid square board game product imagery."
 *
 * This exists because the rule was broken on the landing page and the
 * earlier sweep did not catch it: the offending board was DRAWN IN CSS
 * — an 8x6 grid of alternating light and dark cells — so a check that
 * scanned image files saw nothing wrong. A drawn board is just as
 * visible to a visitor as a photographed one.
 *
 * Run: npx tsx lib/spherical-imagery.test.mjs
 * =================================================================== */

import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";

let pass = 0, fail = 0;
function ok(label, cond, detail = "") {
  if (cond) { pass++; console.log(`  ok  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}

console.log("\nNo component draws a square game board");

/** Every .tsx under components/ and app/, read once. */
function walk(dir, acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "node_modules") walk(p, acc); }
    else if (e.name.endsWith(".tsx") || e.name.endsWith(".ts")) acc.push(p);
  }
  return acc;
}

const files = [...walk("components"), ...walk("app")];
ok("there are source files to check", files.length > 50, `${files.length} files`);

/*
 * A checkerboard drawn in CSS: a grid of 8 (or 10) equal columns whose
 * cells alternate on (row + col) % 2. Both halves must be present in
 * the same file for it to be a board rather than, say, a calendar.
 */
const SQUARE_GRID = /grid-template-columns:\s*repeat\(\s*(8|10|12)\s*,/;
const ALTERNATING = /\(\s*col\s*\+\s*row\s*\)\s*%\s*2|\(\s*row\s*\+\s*col\s*\)\s*%\s*2/;

const offenders = [];
for (const f of files) {
  const src = readFileSync(f, "utf8");
  if (SQUARE_GRID.test(src) && ALTERNATING.test(src)) offenders.push(f);
}
ok("no component builds an alternating square board in CSS",
   offenders.length === 0, offenders.join(", "));

/*
 * The home-page game band must show a photograph of a sphere. It is
 * the most-seen component on the site and the one that regressed.
 */
const band = "components/PlayGamesBand.tsx";
ok("the home-page game band exists", existsSync(band));
if (existsSync(band)) {
  const src = readFileSync(band, "utf8");
  ok("the game band renders an image rather than a drawn board",
     /<Shot\b|<img\b/.test(src));
  ok("its artwork comes from the catalog, not a hand-kept path",
     /gameImage|imagery/.test(src));
  ok("it no longer contains a checkerboard generator",
     !/MiniSquare|MiniBoard/.test(src));
}

/*
 * Catalog artwork must all resolve to files that exist. A missing file
 * renders as a broken image, which looks worse than no image at all.
 */
const { gamesWithImages } = await import("./games/imagery.ts");
const rows = gamesWithImages();
ok("every catalog game resolves to artwork",
   rows.every((r) => !!r.image), rows.filter((r) => !r.image).map((r) => r.game.id).join(", "));
ok("every resolved image is a file on disk",
   rows.every((r) => !r.image || existsSync(path.join("public", r.image))),
   rows.filter((r) => r.image && !existsSync(path.join("public", r.image)))
       .map((r) => r.image).join(", "));

/*
 * Two games sharing one photograph reads as a duplicate listing — it
 * happened on the ballot, where three titles had no SKU of their own.
 */
const seen = new Map();
for (const { image } of rows) if (image) seen.set(image, (seen.get(image) ?? 0) + 1);
const dupes = [...seen].filter(([, n]) => n > 1);
ok("no two games share the same photograph",
   dupes.length === 0, dupes.map(([i, n]) => `${i} x${n}`).join(", "));

/*
 * The home page must show EVERY board, not a selection.
 *
 * "Display all spherical game boards on the homepage" is an explicit
 * owner instruction, and before AllBoardsBand the page named five of
 * the thirteen: the four reward tiers plus the two playable titles.
 * These checks are about the source, so they hold whether or not a
 * server is running.
 */
console.log("\nThe home page shows the whole collection");

const home = readFileSync("app/page.tsx", "utf8");
ok("the home page renders the all-boards band",
   /<AllBoardsBand\s*\/>/.test(home));

const allPath = "components/AllBoardsBand.tsx";
ok("that band exists", existsSync(allPath));
const allSrc = readFileSync(allPath, "utf8");

// Derived from the catalog, never a second hand-kept list: a list
// copied by hand is exactly how the page fell out of step before.
ok("the band takes its boards from the catalog",
   /gamesWithImages\s*\(\s*\)/.test(allSrc)
   && /from "@\/lib\/games\/imagery"/.test(allSrc));
ok("the band hard-codes no board names",
   !rows.some(({ game }) => allSrc.includes(game.name)),
   rows.filter(({ game }) => allSrc.includes(game.name)).map((r) => r.game.name).join(", "));

// Nothing filters the list down.
ok("the band filters no board out of the grid",
   !/gamesWithImages\(\)\s*\.(filter|slice)/.test(allSrc));

ok("the band draws no square board in CSS",
   !(SQUARE_GRID.test(allSrc) || ALTERNATING.test(allSrc)));

console.log(`\nspherical imagery: ${pass} checks passed${fail ? `, ${fail} FAILED` : ""}`);
process.exit(fail ? 1 : 0);
