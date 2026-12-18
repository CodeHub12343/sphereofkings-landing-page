/**
 * Phase 9 — accessibility checks that can be made from the markup.
 *
 *   npm run test:a11y              (dev server must be running)
 *
 * Not a substitute for a screen-reader pass or a contrast audit: it
 * catches the structural faults that are cheap to regress — a page with
 * no title in its outline, a control with no name, an image with no
 * alt, a heading level skipped.
 *
 * It reads the HTML with regular expressions rather than a DOM, because
 * the project has no HTML parser and one is not worth adding for a test.
 * Two patterns name a control, and both are honoured: an id with a
 * matching `label for=`, and the control nested inside `<label>…</label>`
 * with no `for` at all. The second is what the contest forms use, and an
 * earlier version of this file could not see it — it reported five
 * correctly labelled checkboxes as nameless. A DOM check in the browser
 * settled it, and the rule below was widened rather than the forms
 * changed.
 */

/** Every tag of the given name, with its attribute text. */
function tags(html, name) {
  return [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, "gi"))]
    .map((m) => m[1]);
}
const hasAttr = (attrs, name) =>
  new RegExp(`\\b${name}\\s*=`, "i").test(attrs);
const attrValue = (attrs, name) =>
  new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "i").exec(attrs)?.[1] ?? null;
const BASE = process.env.BASE_URL ?? "http://localhost:3000";

const PAGES = [
  "/", "/play", "/how-to-play", "/shop", "/videos", "/creators",
  "/influencers", "/sponsorship", "/company", "/our-story", "/mission",
  "/wholesale", "/sweepstakes", "/license", "/blog",
  "/contests", "/contests/vote", "/contests/invent", "/contests/rules",
  "/contests/winners", "/schools",
  "/influencers/boards", "/influencers/boards/leaderboard",
  "/licensing", "/licensing/directory", "/licensing/apply",
  "/licensing/formats/marble-maze",
];

/**
 * Faults that predate this work and are left alone on purpose.
 *
 * All three are card figures marked up as <h3> sitting directly under a
 * page's <h1>, before that page's first <h2>. The project sets no global
 * heading styles, so these raw tags take the browser's own sizes and
 * promoting them to <h2> would visibly enlarge them on pages whose
 * design is not part of this work. They are recorded here, as "open",
 * rather than silently tolerated or quietly restyled.
 *
 * Fixing one means giving the card a heading of the right level and
 * styling it to the intended size — a design decision, not a rename.
 */
const KNOWN_OPEN = new Map([
  ["/our-story",   ["skips no heading level"]],
  ["/sweepstakes", ["skips no heading level"]],
  ["/license",     ["skips no heading level"]],
]);

let failures = 0;
let open = 0;
const fail = (label, detail = "") => {
  const path = label.split(" ")[0];
  const rule = label.slice(path.length + 1);
  if (KNOWN_OPEN.get(path)?.includes(rule)) {
    open += 1;
    console.log(`  open  ${label}${detail ? `  — ${detail}` : ""}`);
    return;
  }
  failures += 1;
  console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`);
};

console.log(`\nchecking ${PAGES.length} pages`);

for (const path of PAGES) {
  let html;
  try {
    const res = await fetch(`${BASE}${path}`);
    if (res.status !== 200) { fail(`${path} answers`, `status ${res.status}`); continue; }
    html = await res.text();
  } catch (e) { fail(`${path} answers`, e.message); continue; }

  // One document title, so the outline has a single root.
  const h1count = (html.match(/<h1[\s>]/gi) ?? []).length;
  if (h1count !== 1) fail(`${path} has exactly one h1`, `found ${h1count}`);

  // Every image describable, or explicitly decorative (alt="").
  const noAlt = tags(html, "img").filter((a) => !hasAttr(a, "alt"));
  if (noAlt.length) {
    fail(`${path} images all carry alt`,
         noAlt.map((a) => (attrValue(a, "src") ?? "?").slice(0, 40)).join(", "));
  }

  // Every control has a name a screen reader can announce.
  const labelFor = new Set(
    tags(html, "label").map((a) => attrValue(a, "for")).filter(Boolean));

  // The inside of every <label>…</label>, so a control nested in one is
  // recognised as named even without an id.
  const labelInners = [...html.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/gi)]
    .map((m) => m[1]);
  const insideALabel = (tagAttrs) =>
    labelInners.some((inner) => inner.includes(tagAttrs));
  const controls = [
    ...tags(html, "input").map((a) => ({ a, tag: "input" })),
    ...tags(html, "textarea").map((a) => ({ a, tag: "textarea" })),
    ...tags(html, "select").map((a) => ({ a, tag: "select" })),
  ];
  const unlabelled = controls.filter(({ a }) => {
    const type = (attrValue(a, "type") ?? "text").toLowerCase();
    if (["hidden", "submit", "button", "image", "reset"].includes(type)) return false;
    const id = attrValue(a, "id");
    return !(id && labelFor.has(id))
        && !hasAttr(a, "aria-label") && !hasAttr(a, "aria-labelledby")
        && !insideALabel(a);
  });
  if (unlabelled.length) {
    fail(`${path} controls all have a name`,
         unlabelled.map(({ a, tag }) =>
           `${tag}[type=${attrValue(a, "type") ?? "text"}]`).join(", "));
  }

  // A button with no text, no aria-label and no title announces nothing.
  const nameless = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)]
    .filter(([, attrs, inner]) =>
      !inner.replace(/<[^>]*>/g, "").trim()
      && !hasAttr(attrs, "aria-label") && !hasAttr(attrs, "title"));
  if (nameless.length) {
    fail(`${path} buttons all have a name`, `${nameless.length} nameless`);
  }

  // No heading level skipped going down.
  const levels = [...html.matchAll(/<h([1-6])[\s>]/gi)].map((m) => +m[1]);
  let prev = 0;
  const skips = [];
  for (const l of levels) {
    if (prev && l > prev + 1) skips.push(`h${prev}->h${l}`);
    prev = l;
  }
  if (skips.length) fail(`${path} skips no heading level`, skips.join(", "));

  // Link text that means nothing out of context.
  const vague = [...html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)]
    .filter(([, inner]) =>
      /^(click here|here|read more|more|link|this)$/i
        .test(inner.replace(/<[^>]*>/g, "").trim()));
  if (vague.length) fail(`${path} link text stands alone`, `${vague.length} vague`);

  // The document states its language.
  if (!/<html[^>]+\blang\s*=/i.test(html)) fail(`${path} declares a language`);
}

console.log(
  `\naccessibility: ${failures ? `${failures} FAILED` : "all checks passed"}` +
  `${open ? `, ${open} open (pre-existing, listed in KNOWN_OPEN)` : ""}`);
process.exit(failures ? 1 : 0);
