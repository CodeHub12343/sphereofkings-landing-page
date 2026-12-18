/**
 * Phase 9 — metadata and crawler directives.
 *
 *   npm run test:seo               (dev server must be running)
 *
 * The point is not a score. It is that every page this work added is
 * findable and described, that the private ones are NOT, and that the
 * sitemap and robots file agree with both.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3000";

let failures = 0;
const check = (label, pass, detail = "") => {
  if (!pass) { failures += 1; console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
};

const get = async (p) => (await fetch(`${BASE}${p}`, { redirect: "manual" }));
const meta = (html, name) =>
  new RegExp(`<meta name="${name}" content="([^"]*)"`, "i").exec(html)?.[1]
  ?? new RegExp(`<meta property="${name}" content="([^"]*)"`, "i").exec(html)?.[1]
  ?? null;

/* Pages that SHOULD be indexed, with the words their description must
   contain — so a copy change that empties a description is caught. */
const PUBLIC = [
  ["/contests", /contest|vote|invent/i],
  ["/contests/vote", /vote|board/i],
  ["/contests/invent", /invent|concept|idea/i],
  ["/contests/rules", /rule/i],
  ["/contests/winners", /winner|draw|select/i],
  ["/schools", /student|school|teacher|educat/i],
  ["/influencers/boards", /creator|video|board/i],
  ["/influencers/boards/leaderboard", /creator|leaderboard|partner/i],
  ["/licensing", /licens|brand|concept/i],
  ["/licensing/directory", /brand|categor|director|industr/i],
  ["/licensing/apply", /brand|appl|licens/i],
  ["/licensing/formats/marble-maze", /maze|concept|format|sphere/i],
];

console.log("\npublic pages are described and indexable");
for (const [path, wants] of PUBLIC) {
  const res = await get(path);
  if (res.status !== 200) { check(`${path} answers`, false, `status ${res.status}`); continue; }
  const html = await res.text();

  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "";
  check(`${path} has a distinct title`, title.trim().length > 10, title);

  const desc = meta(html, "description") ?? "";
  check(`${path} has a description`, desc.length >= 40, `${desc.length} chars`);
  check(`${path} description is about this page`, wants.test(desc), desc.slice(0, 60));

  const robots = meta(html, "robots") ?? "";
  check(`${path} is indexable`, !/noindex/i.test(robots), robots);

  check(`${path} declares a canonical URL`, /rel="canonical"/.test(html));
  if (/rel="canonical"/.test(html)) {
    // A canonical pointing at a DIFFERENT page is worse than none: it
    // asks crawlers to drop this one. A blanket `canonical: "/"` in the
    // root layout did exactly that to every page on the site.
    const href = /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1] ?? "";
    const where = href.replace(/^https?:\/\/[^/]+/, "") || "/";
    check(`${path} canonical points at itself`, where === path, href);
  }
  check(`${path} has an og:title`, !!meta(html, "og:title"));
}

/* Pages that must NEVER be indexed. A brand's private showcase is the
   whole point of the share-token design; indexing it would undo it. */
console.log("\nprivate pages are not indexable");
const PRIVATE = ["/licensing/dashboard"];
for (const path of PRIVATE) {
  const res = await get(path);
  if (res.status !== 200) continue;
  const html = await res.text();
  const robots = meta(html, "robots") ?? "";
  check(`${path} is noindex`, /noindex/i.test(robots), robots || "(no robots meta)");
}

/* The showcase route itself: a wrong token must 404, and the route's
   metadata must be noindex. Checked in the route file, since a 404
   cannot show us its metadata. */
console.log("\nthe private showcase route refuses a guess");
const guessed = await get("/licensing/showcase/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
check("a guessed showcase token 404s", guessed.status === 404, String(guessed.status));

/* robots.txt and the sitemap agree with the above. */
console.log("\nrobots.txt and the sitemap");
const robotsTxt = await (await get("/robots.txt")).text();
check("robots.txt is served", robotsTxt.length > 10);
check("robots.txt names a sitemap", /sitemap:/i.test(robotsTxt), robotsTxt.slice(0, 80));
for (const p of ["/admin", "/licensing/dashboard", "/licensing/showcase"]) {
  check(`robots.txt disallows ${p}`,
        new RegExp(`Disallow:\\s*${p.replace(/\//g, "\\/")}`, "i").test(robotsTxt),
        "not disallowed");
}

const sitemap = await (await get("/sitemap.xml")).text();
check("sitemap.xml is served", /<urlset/i.test(sitemap));
for (const [path] of PUBLIC) {
  check(`sitemap lists ${path}`, sitemap.includes(`${path}<`) || sitemap.includes(`${path}</loc>`),
        "missing");
}
for (const p of ["/licensing/dashboard", "/licensing/showcase", "/admin"]) {
  check(`sitemap omits ${p}`, !sitemap.includes(`${p}<`), "listed but should not be");
}

console.log(`\nseo: ${failures ? `${failures} FAILED` : "all checks passed"}`);
process.exit(failures ? 1 : 0);
