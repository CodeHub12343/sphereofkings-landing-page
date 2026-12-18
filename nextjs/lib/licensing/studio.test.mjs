/**
 * Phase 7 rules — the Licensing & Innovation Studio.
 *
 * The question this file exists to answer: can anything in this portal
 * name a third party publicly, claim a licence that does not exist, or
 * offer something for sale? It should not be possible, and not merely
 * absent by habit.
 */
import { readFileSync, readdirSync, statSync, existsSync } from "fs";
import { join } from "path";
import {
  CATEGORIES, CONCEPT_FORMATS, CONCEPTS_PER_BRAND, CONCEPT_STATUS, CONCEPT_STATUSES,
  IP_NOTICE, IP_NOTICE_TITLE, INTEREST_DISCLAIMER, PIPELINE, PIPELINE_STAGES,
  category, conceptFormat, isLicensed, isPurchasable, searchCategories,
  stageNumber, statusAllowedAt, validInterestTarget,
} from "./studio.ts";

let pass = 0, fail = 0;
const ok = (label, cond, detail = "") => {
  if (cond) { pass++; console.log(`  ok  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
};

/* ------------------------- the ten formats ------------------------- */
console.log("\nthe formats are ours");

ok("there are ten", CONCEPT_FORMATS.length === 10 && CONCEPTS_PER_BRAND === 10,
   String(CONCEPT_FORMATS.length));
ok("numbered 1..10 with no gaps",
   CONCEPT_FORMATS.map((f) => f.number).sort((a, b) => a - b).every((n, i) => n === i + 1));
ok("ids are unique", new Set(CONCEPT_FORMATS.map((f) => f.id)).size === 10);
ok("each says what it is, how branding works and who it suits",
   CONCEPT_FORMATS.every((f) => f.summary.length > 40 && !!f.howBrandingWorks && !!f.suits));
ok("lookup works and misses cleanly",
   conceptFormat("marble-maze")?.name === "Marble Maze Edition"
   && conceptFormat("nope") === undefined);

/* --------------------- no third-party marks ------------------------ */
console.log("\nnothing public names a rights holder");

// The names the supplied blueprint listed as licensing targets. None
// of them may appear in anything the public can read.
const NAMED = [
  "Disney", "Marvel", "Pixar", "Warner Bros", "Nintendo", "Minecraft", "Roblox",
  "Epic Games", "Ferrari", "Lamborghini", "Tesla", "Coca-Cola", "Pepsi",
  "McDonald", "Nike", "Adidas", "Puma", "Apple", "Microsoft", "Google",
  "NFL", "NBA", "MLB", "NHL",
];

const publicText = JSON.stringify({ CATEGORIES, CONCEPT_FORMATS, CONCEPT_STATUS, IP_NOTICE });
for (const brand of NAMED) {
  ok(`the data names no ${brand}`, !new RegExp(`\\b${brand}`, "i").test(publicText));
}

// And the pages themselves, as source.
function filesUnder(dir) {
  const out = [];
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out.push(...filesUnder(p));
    else if (/\.tsx?$/.test(e)) out.push(p);
  }
  return out;
}
const publicPages = filesUnder("app/licensing")
  // The private showcase is the one page where a brand name appears,
  // and it comes from the database, not from source.
  .filter((p) => !p.includes("showcase"));

let leak = null;
for (const p of publicPages) {
  const src = readFileSync(p, "utf8");
  for (const brand of NAMED) {
    if (new RegExp(`\\b${brand}`, "i").test(src)) { leak = `${p} → ${brand}`; break; }
  }
  if (leak) break;
}
ok(`no public licensing page names a rights holder (${publicPages.length} files)`,
   leak === null, leak ?? "");

/* ------------------------- the categories -------------------------- */
console.log("\nindustries, described by kind");

ok("there are twelve", CATEGORIES.length === 12, String(CATEGORIES.length));
ok("ids are unique", new Set(CATEGORIES.map((c) => c.id)).size === CATEGORIES.length);
ok("each has a blurb", CATEGORIES.every((c) => c.blurb.length > 20));
ok("lookup works", category("sport")?.name === "Sport" && category("x") === undefined);
ok("search finds by name", searchCategories("sport").some((c) => c.id === "sport"));
ok("search finds by blurb", searchCategories("museum").some((c) => c.id === "education"));
ok("search is case-insensitive",
   searchCategories("MUSIC").length === searchCategories("music").length);
ok("empty search returns everything", searchCategories("  ").length === CATEGORIES.length);
ok("a search for nothing returns nothing", searchCategories("zzzqqq").length === 0);

/* --------------------------- statuses ------------------------------ */
console.log("\nevery concept says where it stands");

ok("there are five", CONCEPT_STATUSES.length === 5);
ok("each has a label and a plain meaning",
   CONCEPT_STATUSES.every((s) => !!CONCEPT_STATUS[s].label
                               && CONCEPT_STATUS[s].meaning.length > 30));
ok("only the three later ones count as licensed",
   !isLicensed("concept-only") && !isLicensed("licensing-pending")
   && isLicensed("under-development") && isLicensed("officially-licensed")
   && isLicensed("production-approved"));

// The rule the whole portal rests on.
ok("NOTHING is purchasable, at any status",
   CONCEPT_STATUSES.every((s) => isPurchasable(s) === false));
ok("no status record claims it is for sale",
   CONCEPT_STATUSES.every((s) => CONCEPT_STATUS[s].forSale === false));

/* ---------------------- status vs. pipeline ------------------------ */
console.log("\na licence cannot be claimed before it exists");

ok("there are seven pipeline stages", PIPELINE.length === 7 && PIPELINE_STAGES.length === 7);
ok("numbered 1..7", PIPELINE.map((p) => p.n).every((n, i) => n === i + 1));

ok("a concept may always be concept-only",
   PIPELINE_STAGES.every((s) => statusAllowedAt(s, "concept-only")));

// Before contact: nothing but concept-only.
for (const stage of ["identified", "concepts-created"]) {
  ok(`at “${stage}” only concept-only is allowed`,
     CONCEPT_STATUSES.filter((s) => statusAllowedAt(stage, s)).length === 1);
}

ok("“officially licensed” is refused before the agreement is signed",
   ["identified", "concepts-created", "contacted", "meeting-scheduled", "negotiation"]
     .every((s) => !statusAllowedAt(s, "officially-licensed")));
ok("“officially licensed” is allowed once it is signed",
   statusAllowedAt("agreement-signed", "officially-licensed")
   && statusAllowedAt("production-approved", "officially-licensed"));
ok("“production approved” needs the final stage",
   !statusAllowedAt("agreement-signed", "production-approved")
   && statusAllowedAt("production-approved", "production-approved"));
ok("“under development” needs a negotiation under way",
   !statusAllowedAt("meeting-scheduled", "under-development")
   && statusAllowedAt("negotiation", "under-development"));
ok("“licensing pending” needs the rights holder to have been contacted",
   !statusAllowedAt("concepts-created", "licensing-pending")
   && statusAllowedAt("contacted", "licensing-pending"));
ok("what is allowed only ever grows along the pipeline",
   PIPELINE_STAGES.every((s, i) => {
     if (i === 0) return true;
     const prev = CONCEPT_STATUSES.filter((x) => statusAllowedAt(PIPELINE_STAGES[i - 1], x));
     const here = CONCEPT_STATUSES.filter((x) => statusAllowedAt(s, x));
     return prev.every((x) => here.includes(x));
   }));
ok("stage numbers are ordered",
   stageNumber("identified") < stageNumber("agreement-signed"));

/* --------------------------- interest ------------------------------ */
console.log("\ninterest is not approval");

ok("a real format is a valid target",
   validInterestTarget({ kind: "format", id: "marble-maze" }));
ok("a real category is a valid target",
   validInterestTarget({ kind: "category", id: "sport" }));
ok("an invented target is refused",
   !validInterestTarget({ kind: "format", id: "disney-edition" })
   && !validInterestTarget({ kind: "category", id: "nope" }));
ok("a format id cannot be passed as a category",
   !validInterestTarget({ kind: "category", id: "marble-maze" }));
ok("the disclaimer says it approves nothing",
   /not a vote that approves/i.test(INTEREST_DISCLAIMER)
   && /does not commit any rights holder/i.test(INTEREST_DISCLAIMER));
ok("there is no way to express interest in a named brand",
   // The target type has exactly two kinds, both drawn from our own data.
   !validInterestTarget({ kind: "brand", id: "anything" }));

/* -------------------------- the notice ----------------------------- */
console.log("\nthe IP notice");

ok("it has a title and three paragraphs",
   !!IP_NOTICE_TITLE && IP_NOTICE.length === 3);
const notice = IP_NOTICE.join(" ");
ok("it says the concepts are our own work", /our own original design work/i.test(notice));
ok("it disclaims endorsement and affiliation",
   /endorsed by, affiliated with, sponsored by/i.test(notice));
ok("it says rights stay with their owners", /remain with their owners/i.test(notice));
ok("it says nothing is for sale", /Nothing here is offered for sale/i.test(notice));
ok("it does not pretend a disclaimer is permission",
   /depend on permissions, an executed licensing agreement/i.test(notice));

// Every public page must render it.
const missing = publicPages
  .filter((p) => /page\.tsx$/.test(p))
  .filter((p) => !/IpNotice/.test(readFileSync(p, "utf8")));
ok("every public licensing page renders the notice",
   missing.length === 0, missing.join(", "));
ok("the private showcase renders it too",
   /IpNotice/.test(readFileSync("app/licensing/showcase/[token]/page.tsx", "utf8")));

/* ------------------------ nothing is sold -------------------------- */
console.log("\nnothing in the portal is for sale");

const SALES = [
  /\badd to (cart|basket)\b/i, /\bbuy now\b/i, /\bcheckout\b/i,
  /\bprice\b/i, /\$\d/, /\bpurchase\b/i, /\border now\b/i, /\bpre-?order\b/i,
];
let sale = null;
for (const p of [...publicPages, "app/licensing/showcase/[token]/page.tsx"]) {
  const src = readFileSync(p, "utf8");
  for (const re of SALES) {
    if (re.test(src)) { sale = `${p} → ${re}`; break; }
  }
  if (sale) break;
}
ok("no licensing page offers anything for sale", sale === null, sale ?? "");

/* --------------------- the private arrangement --------------------- */
console.log("\nbrands are private by construction");

const coll = readFileSync("lib/db/collections/brand-licensing.ts", "utf8");
ok("the only token lookup requires the share to be enabled",
   /shareToken: t, shareEnabled: true/.test(coll));
ok("a short or empty token is refused before the database is touched",
   /if \(!t \|\| t\.length < 20\) return null/.test(coll));
ok("a new brand's showcase starts switched off",
   /shareEnabled: false/.test(coll));
ok("the showcase token is random, not derived from the name",
   /randomBytes\(bytes\)/.test(coll));
ok("the status rule is enforced in the database layer, not only the UI",
   /if \(!statusAllowedAt\(brand\.stage, status\)\)/.test(coll));
ok("moving a brand backwards pulls its concepts back too",
   /statusAllowedAt\(to, c\.status\) \? c :/.test(coll));
ok("interest is de-duplicated by a unique index",
   /createIndex\(\{ kind: 1, targetId: 1, visitorHash: 1 \}, \{ unique: true \}\)/.test(coll));

const showcase = readFileSync("app/licensing/showcase/[token]/page.tsx", "utf8");
ok("the showcase is excluded from search engines",
   /robots: \{ index: false, follow: false/.test(showcase));
ok("a wrong token and a revoked one are indistinguishable",
   /if \(!brand\) notFound\(\)/.test(showcase));
ok("the showcase says plainly that it is unlisted",
   /private and unlisted/i.test(showcase));

const dir = readFileSync("app/licensing/directory/DirectoryClient.tsx", "utf8");
ok("the public directory lists no brands",
   !/brands/i.test(dir.replace(/\/\*[\s\S]*?\*\//g, "")));

const api = readFileSync("app/api/licensing/interest/route.ts", "utf8");
ok("the interest endpoint never returns a total",
   !/tallies|total|count:/i.test(api.replace(/\/\*[\s\S]*?\*\//g, "")));

const inquiry = readFileSync("app/api/licensing/inquiry/route.ts", "utf8");
ok("an inquiry naming a protected brand is kept, not refused",
   /never a reason to refuse/i.test(inquiry));
ok("genuinely unsafe content is still turned away",
   /moderation\.state === "blocked"/.test(inquiry));


/* ===================================================================== *
 * Public brand showcases
 *
 * Publishing names a rights holder publicly, so the rules that keep it
 * deliberate are asserted here as source facts, not left to review.
 * ===================================================================== */
console.log("\nPublishing a brand is deliberate and private by default");

// `coll` is already read above; reuse it rather than reading twice.

// The public projection must name the two public concept fields. A
// bare `concepts: 1` fetches each concept's internal note, and Next
// serialises awaited server data into the HTML, so it reached the page.
ok("the public projection names only the public concept fields",
   /"concepts\.formatId":\s*1/.test(coll) && /"concepts\.status":\s*1/.test(coll));
ok("the public projection does not fetch whole concept subdocuments",
   !/PUBLIC_PROJECTION[\s\S]{0,240}?\bconcepts:\s*1/.test(coll));
for (const field of ["contactEmail", "contactName", "notes", "shareToken", "terms"]) {
  ok(`the public projection does not fetch ${field}`,
     !new RegExp(`PUBLIC_PROJECTION[\\s\\S]{0,300}?\\b${field}:\\s*1`).test(coll));
}

// Bulk import must not be able to publish.
const bulk = coll.slice(coll.indexOf("export async function createBrandsBulk"));
ok("a bulk import cannot set publicEnabled",
   !/publicEnabled/.test(bulk.slice(0, 1600)));
ok("createBrand cannot set publicEnabled",
   !/publicEnabled/.test(
     coll.slice(coll.indexOf("export async function createBrand("),
                coll.indexOf("export async function listBrands"))));

// Paged reads must have a unique tiebreaker, or skip/limit overlaps.
ok("the paged brand sorts carry a unique tiebreaker",
   /\.sort\(\{\s*updatedAt:\s*-1,\s*id:\s*1\s*\}\)/.test(coll)
   && /\.sort\(\{\s*publishedAt:\s*-1,\s*id:\s*1\s*\}\)/.test(coll));

// Every public licensing page carries the IP notice.
const noticePages = [
  "app/licensing/page.tsx",
  "app/licensing/brands/page.tsx",
  "app/licensing/brands/[slug]/page.tsx",
  "app/licensing/gallery/page.tsx",
  "app/licensing/faq/page.tsx",
  "app/licensing/directory/page.tsx",
];
for (const f of noticePages) {
  ok(`${f} exists`, existsSync(f));
  if (!existsSync(f)) continue;
  const src = readFileSync(f, "utf8");
  ok(`${f} renders the IP notice`, /<IpNotice\b/.test(src));
  ok(`${f} offers nothing for sale`,
     !/add to cart|buy now|add to basket/i.test(src));
}

// The blueprint's three addresses must resolve to a page.
for (const [url, file] of [
  ["/licensing/brands", "app/licensing/brands/page.tsx"],
  ["/licensing/gallery", "app/licensing/gallery/page.tsx"],
  ["/licensing/faq", "app/licensing/faq/page.tsx"],
]) {
  ok(`${url} has a page`, existsSync(file));
}

console.log(`\nlicensing studio: ${pass} checks passed${fail ? `, ${fail} FAILED` : ""}`);
if (fail) process.exitCode = 1;
