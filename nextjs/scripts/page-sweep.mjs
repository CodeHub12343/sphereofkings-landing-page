/**
 * Phase 9 — a regression sweep over every public page.
 *
 *   npm run test:pages              (dev server must be running)
 *
 * Checks each page answers, carries a title and a description, and
 * does not render an error or leak a stack trace. Pages added in
 * Phases 1–8 are marked so a failure says which phase it belongs to.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3000";

const PAGES = [
  // Pre-existing
  ["/", "home"], ["/play", "pre"], ["/how-to-play", "pre"], ["/shop", "pre"],
  ["/videos", "pre"], ["/creators", "pre"], ["/influencers", "pre"],
  ["/sponsorship", "pre"], ["/company", "pre"], ["/our-story", "pre"],
  ["/mission", "pre"], ["/affiliate", "pre"], ["/donate", "pre"],
  ["/wholesale", "pre"], ["/sweepstakes", "pre"], ["/license", "pre"],
  ["/leaderboards", "pre"], ["/create", "pre"], ["/blog", "pre"],
  // Phase 1–4
  ["/contests", "p1"], ["/contests/vote", "p2"], ["/contests/invent", "p2"],
  ["/contests/rules", "p2"], ["/contests/winners", "p3"], ["/schools", "p4"],
  // Phase 5
  ["/influencers/boards", "p5"], ["/influencers/boards/apply", "p5"],
  ["/influencers/boards/leaderboard", "p8"],
  // Phase 7–8
  ["/licensing", "p7"], ["/licensing/directory", "p7"], ["/licensing/apply", "p7"],
  ["/licensing/formats/marble-maze", "p7"], ["/licensing/dashboard", "p8"],
];

let failures = 0;
const check = (label, pass, detail = "") => {
  if (!pass) { failures += 1; console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
};

/**
 * Signs that a page actually broke.
 *
 * `webpack-internal:` is NOT one of them: the dev server puts it in
 * every page's HMR payload, so checking for it failed all 33 pages and
 * said nothing. Only text a visitor would see counts.
 */
const BAD = [
  /Application error: a server-side exception/i,
  /Internal Server Error/i,
  /Cannot read propert(y|ies) of (undefined|null)/i,
  /<pre[^>]*>\s*(Error|TypeError|ReferenceError):/i,
];

console.log(`\nsweeping ${PAGES.length} pages`);
let ok = 0;
const slow = [];

for (const [path, phase] of PAGES) {
  const started = Date.now();
  let res, html;
  try {
    res = await fetch(`${BASE}${path}`, { redirect: "manual" });
    html = await res.text();
  } catch (e) {
    check(`${path} [${phase}] responds`, false, e.message);
    continue;
  }
  const took = Date.now() - started;
  if (took > 8000) slow.push(`${path} ${took}ms`);

  const good = res.status === 200 || res.status === 307 || res.status === 302;
  check(`${path} [${phase}] answers`, good, `status ${res.status}`);
  if (res.status !== 200) { ok += good ? 1 : 0; continue; }

  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "";
  check(`${path} [${phase}] has a title`, title.trim().length > 3, title);
  check(`${path} [${phase}] title names the site`,
        /Sphere of Kings/i.test(title), title);

  const desc = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? "";
  check(`${path} [${phase}] has a description`, desc.trim().length > 20,
        desc.slice(0, 50));

  for (const re of BAD) {
    check(`${path} [${phase}] renders no error`, !re.test(html), String(re));
  }

  check(`${path} [${phase}] has exactly one h1`,
        (html.match(/<h1[\s>]/g) ?? []).length === 1,
        String((html.match(/<h1[\s>]/g) ?? []).length));

  check(`${path} [${phase}] declares a language`, /<html[^>]+lang=/.test(html));
  ok += 1;
}

console.log(`\n${ok}/${PAGES.length} pages answered`);
if (slow.length) console.log(`slow (dev server, not production): ${slow.join(", ")}`);
console.log(`page sweep: ${failures ? `${failures} FAILED` : "all checks passed"}`);
process.exit(failures ? 1 : 0);
