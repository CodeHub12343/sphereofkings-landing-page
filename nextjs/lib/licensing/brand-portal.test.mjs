/**
 * Phase 8 rules — the brand portal, drafting, badges and the board.
 *
 * The questions this file exists to answer:
 *   - can a brand's click on a dashboard create the appearance of a
 *     licence nobody signed?
 *   - can a machine-assembled draft reach a rights holder without a
 *     person reading it?
 *   - does the public leaderboard leak anything private?
 */
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import {
  BRAND_DECISION, BRAND_DECISIONS, TERMS_DISCLAIMER, ASSET_MAX_BYTES,
  assetAccepted, dashboardHeadline, decisionGrantsLicence, decisionTally,
  emptyTerms, hasTerms, termsAreExecuted,
} from "./brand-portal.ts";
import {
  DRAFT_DISCLAIMER, composeDraft, isAwaitingHuman, readyForBrand,
} from "./concept-draft.ts";
import {
  BADGES, LEADERBOARD_NOTE, badgesFor, buildLeaderboard, handleFrom, scoreOf,
} from "../creator-kingdom/badges.ts";
import { CONCEPT_STATUSES } from "./studio.ts";

/** Comments wrap across lines; compare the prose, not the layout. */
const prose = (src) => src.replace(/^\s*(\*|\/\/)\s?/gm, " ").replace(/\s+/g, " ");

let pass = 0, fail = 0;
const ok = (label, cond, detail = "") => {
  if (cond) { pass++; console.log(`  ok  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`); }
};

/* ============ a brand's opinion is not a licence ============ */
console.log("\na brand's opinion is not a licence");

ok("there are four decisions", BRAND_DECISIONS.length === 4);
ok("NO decision grants a licence — approval included",
   BRAND_DECISIONS.every((d) => decisionGrantsLicence(d) === false));
ok("the approval text says so in words",
   /design opinion, not a licence/i.test(BRAND_DECISION.approved.meaning));
ok("it also says nothing is made or sold until signed",
   /nothing is made or sold until an agreement is signed/i.test(
     BRAND_DECISION.approved.meaning));
ok("a decision is not one of our licensing statuses",
   BRAND_DECISIONS.every((d) => !CONCEPT_STATUSES.includes(d)));

// The collection function is where the promise is actually kept.
const coll = readFileSync("lib/db/collections/brand-licensing.ts", "utf8");
const fn = coll.slice(coll.indexOf("export async function setConceptDecision"),
                      coll.indexOf("export async function setTerms"));
ok("setConceptDecision never assigns a status", !/\bstatus:/.test(fn));
ok("it says so where a reader will see it",
   /status is carried through untouched/i.test(prose(fn)));
ok("it refuses a concept that was never drawn",
   /We have not drawn that one for you yet/.test(fn));

// And the dashboard actions cannot reach the admin-only functions.
const dashActions = readFileSync("app/licensing/dashboard/actions.ts", "utf8");
for (const forbidden of ["setConceptStatus", "setBrandStage", "setTerms",
                          "setShareEnabled", "rotateShareToken", "approveAiDraft"]) {
  ok(`the brand cannot call ${forbidden}`, !new RegExp(`\\b${forbidden}\\b`).test(dashActions));
}

/* ------------------------- the headline ------------------------ */
console.log("\nthe dashboard never congratulates anyone on a licence");

ok("nothing drawn reads honestly",
   /not drawn anything for you yet/i.test(dashboardHeadline([], 10)));
ok("drawn but unreviewed reads honestly",
   /None reviewed by you yet/i.test(
     dashboardHeadline([{ formatId: "a", decision: "undecided" }], 10)));
const tally = decisionTally([
  { formatId: "a", decision: "approved" },
  { formatId: "b", decision: "approved" },
  { formatId: "c", decision: "changes-requested" },
  { formatId: "d", decision: "undecided" },
]);
ok("the tally counts correctly",
   tally.approved === 2 && tally["changes-requested"] === 1 && tally.undecided === 1);
const head = dashboardHeadline([
  { formatId: "a", decision: "approved" },
  { formatId: "b", decision: "rejected" },
], 10);
ok("the headline reports design progress only", /you like/.test(head) && !/licen/i.test(head));
ok("no headline ever uses the word licensed",
   [[], [{ formatId: "a", decision: "approved" }],
    [{ formatId: "a", decision: "approved" }, { formatId: "b", decision: "rejected" }]]
     .every((c) => !/licen[cs]ed/i.test(dashboardHeadline(c, 10))));

const dash = readFileSync("app/licensing/dashboard/BrandDashboard.tsx", "utf8");
ok("the dashboard states plainly that nothing on it is a licence",
   /Nothing on this page is a licence/.test(dash));
ok("and that nothing is made or sold without an agreement",
   /until an agreement is signed/.test(dash));

/* ==================== terms are a record ==================== */
console.log("\nterms are a record, not a claim");

const empty = emptyTerms("someone");
ok("empty terms have no royalties and no territories",
   empty.royalties.length === 0 && empty.territories.length === 0);
ok("empty terms are not 'terms'", hasTerms(empty) === false);
ok("undefined terms are not 'terms'", hasTerms(undefined) === false);
ok("terms with a royalty count",
   hasTerms({ ...empty, royalties: [{ rate: "8%", basis: "net" }] }) === true);
ok("nothing is executed without a signing date",
   termsAreExecuted(empty) === false
   && termsAreExecuted({ ...empty, agreementSignedISO: new Date().toISOString() }) === true);
ok("the disclaimer says they are not the agreement",
   /not the agreement itself/i.test(TERMS_DISCLAIMER));
ok("and that nothing takes effect until signed",
   /nothing here takes effect until a licensing agreement is signed/i.test(TERMS_DISCLAIMER));

// No invented commercial terms anywhere.
const portal = readFileSync("lib/licensing/brand-portal.ts", "utf8");
ok("no percentage rate is hard-coded in the module",
   !/\b\d+(\.\d+)?\s*%/.test(portal.replace(/\/\*[\s\S]*?\*\//g, "")));
const adminActions = readFileSync("app/admin/licensing/actions.ts", "utf8");
ok("the admin action invents no default rate",
   !/rate: ["'`]\d/.test(adminActions));
ok("it says why",
   /inventing a commercial agreement nobody made/i.test(prose(adminActions)));
ok("an unsigned record is labelled as a conversation",
   /not marked signed/i.test(adminActions));

/* ======================= uploads ======================= */
console.log("\nbrand assets");

ok("a PNG within the limit is accepted",
   assetAccepted("image/png", 1024) === null);
ok("an executable is refused", !!assetAccepted("application/x-msdownload", 10));
ok("an empty file is refused", /empty/i.test(assetAccepted("image/png", 0)));
ok("an oversized file is refused",
   /larger than/i.test(assetAccepted("image/png", ASSET_MAX_BYTES + 1)));
ok("the limit is stated in the message",
   assetAccepted("image/png", ASSET_MAX_BYTES + 1).includes("25"));

/* ============ a draft needs a person ============ */
console.log("\na draft reaches nobody until a person reads it");

const d = composeDraft({
  formatId: "marble-maze", brandName: "A Rights Holder", categoryId: "sport",
  angle: "their 1974 season",
});
ok("a draft is composed", !("error" in d) && d.text.length > 80);
ok("it names only what the administrator typed", d.text.includes("A Rights Holder"));
ok("it uses the format's own words", /maze that wraps/i.test(d.text));
ok("it carries the angle", /1974 season/.test(d.text));
ok("it lists its sources so they can be checked",
   d.sources.some((s) => s.startsWith("format:"))
   && d.sources.some((s) => s.startsWith("industry:")));
ok("it says nothing is shown until a person has read it",
   /until a person here has read this through/i.test(d.text));
ok("an unknown format is refused",
   "error" in composeDraft({ formatId: "nope", brandName: "X" }));
ok("an unnamed rights holder is refused",
   "error" in composeDraft({ formatId: "marble-maze", brandName: " " }));
ok("an unknown industry is refused",
   "error" in composeDraft({ formatId: "marble-maze", brandName: "X", categoryId: "zzz" }));

// The draft asserts no permission and quotes no third party.
ok("a draft never claims a licence",
   !/licensed|authorised|official(ly)? partner/i.test(d.text));
ok("the disclaimer tells the reader to check it",
   /Read it, change what is wrong/i.test(DRAFT_DISCLAIMER));

ok("a fresh draft is awaiting a human",
   isAwaitingHuman({ aiDraft: { draft: "x" } }) === true);
ok("a kept draft is not",
   isAwaitingHuman({ aiDraft: { draft: "x" }, aiApprovedISO: "2026-01-01" }) === false);
ok("a concept with no draft is not awaiting anything",
   isAwaitingHuman({}) === false);
ok("an unread draft is NOT ready for the rights holder",
   readyForBrand({ aiDraft: { draft: "x" } }) === false);
ok("a read one is", readyForBrand({ aiDraft: { draft: "x" }, aiApprovedISO: "x" }) === true);

const draftFn = coll.slice(coll.indexOf("export async function attachAiDraft"),
                           coll.indexOf("export async function approveAiDraft"));
ok("writing a new draft clears any previous approval",
   /aiApprovedISO: undefined/.test(draftFn));
ok("it says why",
   /what was approved is not what is now on the record/i.test(prose(draftFn)));
const approveFn = coll.slice(coll.indexOf("export async function approveAiDraft"),
                             coll.indexOf("export async function discardAiDraft"));
ok("approving requires a draft to exist",
   /There is no draft to approve/.test(approveFn));
ok("approving records who did it", /aiApprovedBy: by/.test(approveFn));

// The draft must not be rendered to the brand.
ok("the brand dashboard never reads aiDraft", !/aiDraft/.test(dash));
const dashPage = readFileSync("app/licensing/dashboard/page.tsx", "utf8");
ok("nor does the page that feeds it", !/aiDraft/.test(dashPage));
const showcase = readFileSync("app/licensing/showcase/[token]/page.tsx", "utf8");
ok("nor the private showcase", !/aiDraft/.test(showcase));

/* ============ badges are earned, not given ============ */
console.log("\nbadges are earned by something that happened");

ok("there are six", BADGES.length === 6);
ok("each says what was done to earn it",
   BADGES.every((b) => b.earnedFor.length > 20));
ok("nobody is badged for merely applying",
   !BADGES.some((b) => b.from === "applied"));
ok("an applicant has no badges", badgesFor("applied").length === 0);
ok("approval earns exactly one", badgesFor("approved").length === 1);
ok("a finished partner has all six", badgesFor("complete").length === 6);
ok("badges accumulate along the programme",
   badgesFor("fulfilled").length > badgesFor("video1_approved").length);
ok("a withdrawal does not erase what was done",
   badgesFor("withdrawn", ["approved", "video1_approved"]).length === 2);
ok("a terminal stage with no history earns nothing",
   badgesFor("rejected").length === 0);

ok("the score rewards progress, not audience",
   scoreOf("complete", 2) > scoreOf("applied", 0));
const board = readFileSync("lib/creator-kingdom/badges.ts", "utf8");
ok("followers are never part of the score",
   !/follower/i.test(board.split("export function scoreOf")[1].split("}")[0]));
ok("the note says small creators can win",
   /two hundred followers/i.test(LEADERBOARD_NOTE));

/* ------------------------ the public board ----------------- */
console.log("\nthe public board leaks nothing");

const entries = buildLeaderboard([
  { handle: "@small", platform: "TikTok", stage: "complete", videosApproved: 2 },
  { handle: "@big", platform: "YouTube", stage: "applied", videosApproved: 0 },
  { handle: "@mid", platform: "Instagram", stage: "video1_approved", videosApproved: 1 },
]);
ok("an applicant does not appear", !entries.some((e) => e.handle === "@big"));
ok("the furthest is first", entries[0].handle === "@small");
ok("each entry carries its badges", entries[0].badges.length === 6);
ok("no entry carries a follower count",
   entries.every((e) => !("followers" in e)));
ok("no entry carries a name or an email",
   entries.every((e) => !("email" in e) && !("displayName" in e) && !("name" in e)));
ok("no entry carries a board choice",
   entries.every((e) => !("boardId" in e) && !("boardName" in e)));
ok("ties break on handle, so the order is stable",
   JSON.stringify(buildLeaderboard([
     { handle: "@b", platform: "X", stage: "approved", videosApproved: 0 },
     { handle: "@a", platform: "X", stage: "approved", videosApproved: 0 },
   ]).map((e) => e.handle)) === '["@a","@b"]');

ok("a handle comes from the public URL",
   handleFrom("https://tiktok.com/@someone") === "@someone");
ok("a trailing slash is handled",
   handleFrom("https://instagram.com/someone/") === "@someone");
ok("a post URL yields no handle",
   handleFrom("https://youtube.com/watch") === null);
ok("rubbish yields no handle", handleFrom("not a url") === null);
ok("an empty profile yields no handle", handleFrom("") === null);
ok("someone with no derivable handle is not listed",
   buildLeaderboard([{ handle: "", platform: "X", stage: "complete", videosApproved: 2 }])
     .every((e) => e.handle !== ""));

const rowsFn = coll.length && readFileSync("lib/db/collections/board-partnerships.ts", "utf8")
  .split("export async function leaderboardRows")[1];
ok("the query fetches no name, email or follower count",
   !/displayName|emailLower|\bfollowers\b/.test(rowsFn.split("toArray()")[0]));
ok("it fetches only the public profile URL and the stage",
   /profileUrl: 1/.test(rowsFn) && /stage: 1/.test(rowsFn));
ok("the projection is named as the privacy control",
   /projection is the privacy control/i.test(
     prose(readFileSync("lib/db/collections/board-partnerships.ts", "utf8"))));

const table = readFileSync("app/influencers/boards/leaderboard/LeaderboardTable.tsx", "utf8");
ok("the table renders no follower count", !/follower/i.test(table));
const lbPage = readFileSync("app/influencers/boards/leaderboard/page.tsx", "utf8");
ok("the page says it shows handles only", /Handles only/.test(lbPage));

/* ------------------ Creator Kingdom untouched ---------------- */
console.log("\nCreator Kingdom is not touched");

for (const f of ["lib/creator-kingdom/badges.ts",
                 "app/licensing/dashboard/actions.ts",
                 "app/influencers/boards/leaderboard/page.tsx"]) {
  const src = readFileSync(f, "utf8");
  ok(`${f.split("/").pop()} touches no credit ledger`,
     !/creatorCredits|creatorAssignments|creditLedger/.test(src));
}
ok("badges carry no money", !/\b(payout|balance|credit|reward)\b/i.test(
  board.replace(/\/\*[\s\S]*?\*\//g, "")));

/* ----------------------- analytics ------------------------- */
console.log("\nanalytics are counted, not estimated");

const analyticsFn = coll.slice(coll.indexOf("export async function licensingAnalytics"));
ok("every figure is counted from the database",
   /Nothing is estimated, projected or filled in/i.test(prose(coll)));
ok("there is no estimate, projection or forecast in it",
   !/estimate\(|project\(|forecast/i.test(analyticsFn));
ok("it counts drafts nobody has read",
   /if \(c\.aiDraft && !c\.aiApprovedISO\) aiDrafts \+= 1/.test(analyticsFn));

/* ------------- nothing new is purchasable or public ---------- */
console.log("\nnothing new is purchasable, nothing new is public");

function filesUnder(dir) {
  const out = [];
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out.push(...filesUnder(p));
    else if (/\.tsx?$/.test(e)) out.push(p);
  }
  return out;
}
const SALES = [/\badd to (cart|basket)\b/i, /\bbuy now\b/i, /\bcheckout\b/i, /\$\d/];
let sale = null;
for (const p of [...filesUnder("app/licensing"),
                 ...filesUnder("app/influencers/boards/leaderboard")]) {
  const src = readFileSync(p, "utf8");
  for (const re of SALES) if (re.test(src)) { sale = `${p} → ${re}`; break; }
  if (sale) break;
}
ok("nothing in the portal or the board is for sale", sale === null, sale ?? "");

ok("the dashboard is excluded from search engines",
   /robots: \{ index: false, follow: false/.test(dashPage));

const session = readFileSync("lib/licensing/session.ts", "utf8");
ok("a brand session dies when the share is switched off",
   /if \(!brand \|\| !brand\.shareEnabled\) return null/.test(session));
ok("it says so where a reader will see it",
   /locks out sessions already minted/i.test(prose(session)));

console.log(`\nbrand portal: ${pass} checks passed${fail ? `, ${fail} FAILED` : ""}`);
if (fail) process.exitCode = 1;
