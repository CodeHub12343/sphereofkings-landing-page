/**
 * Phase 4 acceptance checks — educational outreach and downloads.
 *
 * Run against a dev server:  node scripts/outreach-smoke.mjs
 * Override the origin with BASE=http://localhost:3001
 *
 * Every assertion here is one of the phase's stated acceptance
 * criteria. It asserts what the pages and files actually do, not what
 * the code intends.
 */
const BASE = process.env.BASE ?? "http://localhost:3000";
let pass = 0, fail = 0;

function ok(label, cond, detail = "") {
  if (cond) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
}
const strip = (h) => h.replace(/<!--[\s\S]*?-->/g, "");

async function main() {
  // ---------------------------------------------------------------
  console.log("\nDownloads resolve and are the files they claim to be");
  // ---------------------------------------------------------------
  const { resolveDownloads } = await import("../lib/downloads.ts");
  const items = await resolveDownloads();
  ok("manifest is not empty", items.length > 0, `${items.length} items`);

  for (const item of items) {
    if (!item.href) {
      ok(`${item.id}: awaited item carries an explanation`,
         !!item.awaiting && !item.present);
      // The reader is a school leader or a shopkeeper. File paths and
      // module names belong in internalNote, which is never rendered.
      ok(`${item.id}: its public note has no developer instructions`,
         !/\.tsx?\b|public\/downloads|href|repository/i.test(item.awaiting ?? ""));
      continue;
    }
    const res = await fetch(`${BASE}${item.href}`);
    ok(`${item.id}: served 200`, res.status === 200, `got ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    ok(`${item.id}: size on the page matches the bytes served`,
       item.bytes === buf.length, `manifest ${item.bytes}, served ${buf.length}`);
    ok(`${item.id}: states a size to the reader`, !!item.sizeLabel);

    // The manifest holds generated PDFs AND owner-supplied artwork, so
    // each file is checked against what it claims to be rather than
    // against one assumed type. An earlier version asserted "%PDF" on
    // every item and failed the day the JPEGs arrived.
    const ext = item.href.split(".").pop().toLowerCase();
    if (ext === "pdf") {
      ok(`${item.id}: is a real PDF`, buf.subarray(0, 4).toString() === "%PDF");
      ok(`${item.id}: the format says PDF`, /pdf/i.test(item.format), item.format);
      const text = buf.toString("latin1");
      ok(`${item.id}: page count matches the stated format`,
         (() => {
           const pages = (text.match(/\/Type\s*\/Page[^s]/g) || []).length;
           const claimed = /(\d+)\s*pages?/.exec(item.format);
           return claimed ? pages === Number(claimed[1]) : pages > 0;
         })());
    } else if (ext === "jpg" || ext === "jpeg") {
      ok(`${item.id}: is a real JPEG`,
         buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff);
      ok(`${item.id}: the format says JPG`, /jpe?g/i.test(item.format), item.format);
      // Big enough to print. A thumbnail offered as a print-quality
      // poster would be a quiet disappointment at the printer.
      const dims = jpegSize(buf);
      ok(`${item.id}: is large enough to print`,
         !!dims && dims.w >= 1000 && dims.h >= 1000,
         dims ? `${dims.w}x${dims.h}` : "could not read dimensions");
      ok(`${item.id}: the format does not claim pages`, !/page/i.test(item.format),
         item.format);
    } else {
      ok(`${item.id}: has a type this test understands`, false, ext);
    }
  }

  // ---------------------------------------------------------------
  console.log("\nThe flyer carries the rules in force, not the superseded ones");
  // ---------------------------------------------------------------
  const flyerSrc = await (await import("node:fs/promises"))
    .readFile("../docs/outreach/contest-flyer.html", "utf8")
    .catch(() => (import("node:fs/promises")).then(m =>
      m.readFile("docs/outreach/contest-flyer.html", "utf8")));
  const flyer = typeof flyerSrc === "string" ? flyerSrc : await flyerSrc;
  ok("flyer never says 'first 50'", !/first\s+50/i.test(flyer));
  ok("flyer states the random draw", /at random from every eligible entrant/i.test(flyer));
  ok("flyer states no purchase necessary", /no purchase (is )?necessary/i.test(flyer));
  ok("flyer points at the official rules", /contests\/rules/.test(flyer));

  // ---------------------------------------------------------------
  console.log("\n/schools — the student path");
  // ---------------------------------------------------------------
  const schoolsFull = strip(await (await fetch(`${BASE}/schools`)).text());
  // The student path is this page's own copy. The site-wide header and
  // footer appear on every page and are tested elsewhere; narrowing to
  // <main> keeps this assertion about what we wrote for educators.
  const mainMatch = /<main[\s\S]*?>([\s\S]*)<\/main>/.exec(schoolsFull);
  const schools = mainMatch ? mainMatch[1] : schoolsFull;
  ok("the page has a <main> landmark", !!mainMatch);
  ok("page renders", schools.includes("Student Innovation Challenge"));
  ok("states the parental-consent requirement",
     /under 18 needs a parent or guardian/i.test(schools));
  ok("says who is responsible for obtaining consent",
     /responsible for obtaining that consent/i.test(schools));
  ok("states what is collected", /name and an email address/i.test(schools));
  ok("states data is never sold", /never sold, rented/i.test(schools));
  ok("offers withdrawal and deletion", /withdrawn and deleted/i.test(schools));
  ok("students keep ownership of their ideas",
     /keeps ownership of their concept/i.test(schools));
  ok("publishes the judging criteria", /Originality/i.test(schools));

  // No commercial Kickstarter solicitation on the student path. Naming
  // the campaign as the thing that sets the closing date is a fact an
  // educator needs; asking them or a student for money is not.
  const solicitation = [
    /\bpledge\b/i, /\bback (us|the campaign|our)\b/i, /kickstarter\.com/i,
    /\breward tier/i, /\bpre-?order\b/i, /\bbuy now\b/i, /\bdonate\b/i,
  ];
  for (const re of solicitation) {
    ok(`no solicitation on /schools: ${re}`, !re.test(schools));
  }
  ok("links to the downloads", /sphere-of-kings-contest-flyer\.pdf/.test(schools));
  ok("shows a real size beside a download", /\d+\s*KB/i.test(schools));
  // Every item is published now that the owner supplied the artwork, so
  // there is nothing awaiting. The rule is conditional, not absolute:
  // IF something is awaited it must say so on the page, and if nothing
  // is, the page must not claim otherwise. Asserting the "not published
  // yet" wording outright made the suite fail the day the files landed.
  {
    const awaited = (await resolveDownloads()).filter((d) => !d.href);
    const saysAwaiting = /not published yet/i.test(schools);
    ok(awaited.length
         ? "the awaited item is shown honestly"
         : "nothing claims to be awaited when everything is published",
       awaited.length ? saysAwaiting : !saysAwaiting,
       `${awaited.length} awaited`);
  }
  ok("the posters are offered, not just the PDFs",
     /sphere-of-kings-contest-poster\.jpg/.test(schools)
     && /sphere-of-kings-schools-poster\.jpg/.test(schools));

  // ---------------------------------------------------------------
  console.log("\nNo automated path sends the outreach email");
  // ---------------------------------------------------------------
  const fs = await import("node:fs/promises");
  const actions = await fs.readFile("app/admin/emails/actions.ts", "utf8");
  ok("broadcast refuses the educational template",
     /NEVER_BROADCAST/.test(actions) &&
     /NEVER_BROADCAST[\s\S]{0,120}educational-outreach/.test(actions));
  ok("the refusal happens before any subscriber is loaded",
     actions.indexOf("NEVER_BROADCAST.includes") < actions.indexOf("listSubscribers"));

  const cron = await fs.readFile("app/api/cron/contests/route.ts", "utf8");
  ok("no cron path touches the outreach template",
     !/educational-outreach|EducationalOutreach/.test(cron));

  // Nothing anywhere may import the template except the admin surfaces
  // an operator drives by hand.
  const { execSync } = await import("node:child_process");
  const importers = execSync(
    'git grep -l "EducationalOutreach" -- "*.ts" "*.tsx" || true',
    { encoding: "utf8" },
  ).split("\n").filter(Boolean);
  const allowed = new Set([
    "components/emails/EducationalOutreach.tsx",
    "app/admin/emails/actions.ts",
    "components/admin/EmailPreview.tsx",
  ]);
  ok("only the admin email surfaces reference the template",
     importers.every((f) => allowed.has(f)), importers.join(", "));

  const emailsPage = await fs.readFile("app/admin/emails/page.tsx", "utf8");
  ok("the admin page says the 516-contact list is run by hand",
     /516-contact/.test(emailsPage) && /nothing in this application sends to it/i.test(emailsPage));

  // ---------------------------------------------------------------
  console.log("\nThe outreach email itself");
  // ---------------------------------------------------------------
  // Render it the way the provider would, so a template that throws is
  // caught here rather than the first time an operator sends it.
  const { renderToStaticMarkup } = await import("react-dom/server");
  const React = (await import("react")).default;
  const { createElement } = React;
  // tsconfig compiles JSX with the classic runtime, which expects a
  // React global. Next supplies one; a bare script must.
  globalThis.React = React;
  const Outreach = (await import("../components/emails/EducationalOutreach.tsx")).default;
  let html = "";
  try {
    html = renderToStaticMarkup(createElement(Outreach, { organisation: "Riverside STEM Academy" }));
  } catch (e) { html = ""; ok("template renders", false, String(e)); }
  if (html) ok("template renders", true);
  ok("it addresses the organisation", /Riverside STEM Academy/.test(html));
  ok("it states the parental-consent requirement",
     /under 18 needs a parent or guardian/i.test(html));
  ok("it states students keep ownership", /keeps ownership of their concept/i.test(html));
  ok("it offers an opt-out", /no thank you/i.test(html));
  for (const re of [/\bpledge\b/i, /kickstarter\.com/i, /\breward tier/i, /\bback (us|the campaign)\b/i]) {
    ok(`no solicitation in the email: ${re}`, !re.test(html));
  }
  ok("it points at /schools", /\/schools/.test(html));

  // ---------------------------------------------------------------
  console.log("\nThe contest video is listed, and not faked");
  // ---------------------------------------------------------------
  const videos = await fs.readFile("lib/videos.ts", "utf8");
  ok("a contest entry exists", /id: "contest-challenge"/.test(videos));
  const srcLine = /export const CONTEST_VIDEO_SRC: string \| undefined = (.+);/.exec(videos);
  ok("its src is explicit, not invented", !!srcLine);
  const configured = srcLine && srcLine[1].trim() !== "undefined";

  const gallery = strip(await (await fetch(`${BASE}/videos`)).text());
  ok("the gallery lists the contest video",
     gallery.includes("The Ultimate Spherical Game Board Challenge"));
  if (!configured) {
    ok("with no file, the gallery marks it coming soon",
       /coming soon/i.test(gallery));
  }

  const contests = strip(await (await fetch(`${BASE}/contests`)).text());
  ok("the /contests embed matches whether a file exists",
     configured
       ? /<video[\s\S]*?Watch the challenge|Watch the challenge[\s\S]*?<video/.test(contests)
       : !/Watch the challenge/.test(contests));
  ok("/contests points educators at /schools", /\/schools/.test(contests));

  // ---------------------------------------------------------------
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exitCode = 1;
}

main().catch((e) => { console.error("\nSMOKE ABORTED:", e); process.exitCode = 1; });

/** Width and height from a JPEG's SOF marker. Null if it cannot be read. */
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i += 1; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf
        && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2; continue;
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}
