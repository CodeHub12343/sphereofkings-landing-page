# Sphere of Kings — Implementation Progress

Living checklist. Update it at the end of every working session.
Companion documents: [Audit](SPHERE_OF_KINGS_CODEBASE_AUDIT.md) ·
[Requirements](SPHERE_OF_KINGS_CLIENT_REQUIREMENTS.md) ·
[Roadmap](SPHERE_OF_KINGS_IMPLEMENTATION_ROADMAP.md)

**Status key:** ☐ not started · ◐ in progress · ☑ done and verified · ⛔ blocked

---

## Session log

### 2026-12-16 — Phase 0 preparation: audit and requirements
- ☑ Full repository audit against the working tree at `674cd23` + 154 uncommitted paths.
- ☑ Client requirements consolidated from the brief, `chat (2).md`, `docs/james-updates/` and git history.
- ☑ Decision register, superseded-instruction list and nine pending client decisions recorded.
- ☑ Phased roadmap with architecture, routes, collections and acceptance criteria.
- ☐ **No application code changed.** Nothing was implemented this session.

**Baseline recorded during Phase 2 (2026-12-16).** `npx tsc --noEmit` reports pre-existing errors in
28 files unrelated to this work (`next.config.ts` sets `ignoreBuildErrors`, so they do not block a
deploy); `npx next build` compiles successfully; `npm run test:rules` passes with two long-standing
open gaps about digital versions and the Marble Conquest shop entry. None of these came from this
work, and none were fixed by it.

---

### 2026-12-16 — Phase 2: both contests accept real entries
Data layer, trust capability, registration with email confirmation, the ballot, the invention entry
portal with uploads, the versioned official rules, and live counters that count only confirmed
entries. Verified with a new executable smoke test; one real integrity bug found and fixed in the
process (see Phase 2 below). Nothing committed — the owner asked for a single commit once every
phase is done.

### 2026-12-17 — Phase 3: the contests can be run, judged, drawn and audited
Admin console, judging dashboard, the generalised N-winner draw with a hashed pool snapshot, an
idempotent scheduler at close + 15 days, winner emails that cannot send twice, and a public winners
page carrying the audit record. 22 new executable checks drive the real cron route end to end.
Nothing committed.

### 2026-12-17 — Phases 4 to 8
Educational outreach with real PDFs, the influencer two-video programme, the sponsorship
three-board benefit and the 20-video campaign board, the licensing studio's public shell and
the brand side behind a share link. Each phase was verified before the next began and each is
written up below. Nothing committed.

### 2026-12-17 — Phase 9: the final QA, security and production-readiness pass
Rate limiting across all seven public write endpoints, a robots.txt and sitemap the site did
not have, four new executable sweeps (hardening, pages, accessibility, SEO), the responsive
pass at three widths, and a privacy review of entrant and student data. **Five real defects
found and fixed** — including a canonical URL that told crawlers to drop all 159 pages, and a
one-entry-per-person rule that silently stopped working past 1,000 entries. Three
accessibility gaps on pre-existing pages are left open on purpose and recorded. Full detail in
Phase 9 below. Nothing committed.

---

## Phase 0 — Stabilise ◐
> **Owner instruction, 2026-12-16: do not commit anything until every phase is implemented.**
> All work therefore accumulates in the working tree and is committed in one pass at the end.
- ☐ Commit — deferred to the end of all phases, at the owner's instruction
- ☑ Record a build / typecheck / test baseline here — see Phase 9's verification table; `next build` exits 0 with 159 static pages, every suite passes, and `tsc` is clean for all files touched in Phases 1–9
- ☐ Confirm the live `/shop` catalog and images are reseeded (`scripts/reseed-products.mjs`)
- ☐ Archive or remove the stale `site/` directory; fix the README's October 2026 launch date

## Phase 1 — Spherical showcase and contest visibility ☑ *P0 · implemented 2026-12-16*
- ☑ Image audit: no square-board artwork found. Filenames carry no flat/square asset, and the
  Royal Checkers and Imperial Kings cards were inspected directly — both are spherical.
- ☑ Every board on the ballot is derived from `lib/games/catalog.ts`, so the public list cannot
  drift from `/play` or `/shop`. All 13 titles render on `/contests`.
- ☑ `components/ContestBand.tsx` — full contest band, placed directly under the hero.
- ☑ `components/ContestRibbon.tsx` — slim ribbon above the hero. Added because on a 375 px phone
  the hero fills the whole first screen, so the band alone was below the fold.
- ☑ "Contests" added to the desktop nav and verified first in the mobile drawer.
- ☑ `/contests` hub (`app/contests/page.tsx`) with `ContestCountdown`, which renders
  "Closing date to be announced" rather than a guessed date or a row of zeroes.
- ☑ `lib/contests/config.ts` — one place for the schedule, winner counts and the ballot.

**Verified in the browser** against the dev server at 375 px and at desktop width:
ribbon sits directly under the header and is visible without scrolling; band renders and stacks
on mobile; nav entry present in both menus; `/contests` renders with the placeholder countdown;
no console errors.

**Phase 1 deliberately linked nowhere that did not exist yet.** Phase 2 built `/contests/vote`,
`/contests/invent` and `/contests/rules`, and the hub, the home-page band and the Shop menu now
link to all three. `/schools` is still Phase 4 and is still not linked.

### Flagged during Phase 1, not fixed (needs an owner decision)
- **The hero image still carries the retired "7 IN 1" logo.**
  `public/images/d846e954-7329-421e-9b42-85a07f82d117.jpg`, used by `components/Hero.tsx:390`,
  shows "SPHERE OF KINGS 7 IN 1 · 1 ROYAL CHECKERS". It is spherical, so it passes the
  square-board test, but it contradicts the Game Boards rebrand on the most visible image on the
  site. A new-logo equivalent exists at `public/images/products/new-royal-checkers-board.jpg`.
  Swapping the hero image is a design decision, so it is left for James.

### Resolved in Phase 2
The two modules written ahead of schedule during Phase 1 — `lib/db/collections/contests.ts` and
`lib/contests/draw.ts` — are no longer dead code. The collections module is now the Phase 2 data
layer. `lib/contests/draw.ts` is still Phase 3 work and is still imported by nothing; it is left in
place for Phase 3 rather than deleted.

## Phase 2 — The two contest experiences ☑ *P1 · implemented 2026-12-16*
- ☑ `lib/contests/` + `contests`, `contestEntrants`, `contestVotes`, `contestSubmissions` collections
- ☑ `enter-contest` capability in `lib/trust/policy.ts`
- ☑ Entrant registration + email verification
- ☑ Board gallery, one verified vote per entrant, duplicate prevention at the index level
- ☑ Live per-board and contest-wide counters
- ☑ Invention entry form (all brief fields) + uploads + IP declaration
- ☑ `/contests/rules` from versioned Markdown — random-draw mechanic, never "first 50"

### What shipped
| File | Purpose |
| --- | --- |
| `lib/db/collections/contests.ts` | Five collections and their indexes. Unique on `(contestId, entrantKey)` and `(contestId, entrantId)` — one entrant and one vote per contest, enforced by the database. `tally()` joins entrants so only confirmed, unflagged, undisqualified entries are counted. `poolFingerprint()` hashes the sorted eligible pool for the Phase 3 draw record. |
| `lib/contests/service.ts` | `bootstrapContests`, `entryGate` (kill switch → contest status → entry window), `requestFingerprint` (visitor cookie, hashed visitor and IP, bot heuristics), `voteStats`, `inventionStats`, `participationTotals`. |
| `lib/contests/register.ts` | Entrant registration. A signed-in player enters as that player and skips re-confirmation; everyone else gets one confirmation email. |
| `lib/contests/declaration.ts` | The IP declaration text, stored verbatim on every invention entry. |
| `lib/trust/policy.ts` | New `enter-contest` capability: email level, consent-gated for minors, blocked under suspension and ban. Prize receipt stays on the existing adult-only `receive-prize`. |
| `lib/feature-flags.ts` | `contestEntries` — production is closed until counsel signs the rules; dev defaults open. |
| `app/api/contests/vote` · `entries` · `upload` · `upload/[id]` | Vote, invention entry, file upload (Vercel Blob when a token is set, database otherwise), and file serving. |
| `app/contests/vote` · `invent` · `rules` · `verify/[token]` | The ballot, the entry portal, the rules document, the confirmation landing page. |
| `nextjs/content/contests/official-rules.md` | The rules document, versioned in the repo, rendered at `/contests/rules`. Inside the app root so Vercel traces it into the bundle. |
| `scripts/contest-status.mjs` | Open or close a contest before the Phase 3 admin exists. |
| `scripts/contest-smoke.mjs` | The acceptance criteria as an executable test — `npm run test:contests`. |

### Verified, 2026-12-16
`npm run test:contests` against the running dev server: **24 checks, all passed**, including —
- a second vote from the same entrant is refused by the API *and* a forced duplicate insert is
  refused by MongoDB (`E11000` on `contestId_1_entrantId_1`);
- the ballot's public counter equals a direct aggregation over the collection;
- every submitted invention field, the uploaded file and the declaration text are stored, and the
  uploaded file is served back;
- a short answer is refused with the offending field named;
- the ballot HTML never contains "first 50".

Also run: `npx tsc --noEmit` — no errors in any contest file (the repository's pre-existing errors
elsewhere are unchanged); `npx next build` — compiled successfully, all nine contest routes built;
`npm run test:rules` — the trust conformance suite passes with the new capability (27 checks, 0 open).
Browser-checked at 375 px: the ballot, the entry portal (validation, upload, success state), the
rules page and the confirmation page all render and work on a phone.

### Fixed during verification
An unconfirmed entrant was being stored with `emailVerifiedAt: null`, and the eligibility tests used
`$exists: true` — which is true for a null. Unconfirmed entrants were therefore counted in the public
totals and would have entered the prize pool. The insert now omits undefined keys and every
eligibility test uses `$type: "string"`. The smoke test asserts both halves of this.

### State left behind
Both contests are in the database with status **`draft`**, so the pages render but refuse entries —
correct until the rules are approved. No entrants, votes, submissions or assets remain; the smoke
test removes everything it creates. Open them with `node scripts/contest-status.mjs open`.

### Not in Phase 2, by design
Winner drawing, judging and the admin surface are Phase 3. `lib/contests/draw.ts` is written but
imported by nothing. `NEXT_PUBLIC_CONTEST_CAMPAIGN_ENDS_AT` is unset, so every closing date reads
"to be announced" — nothing guesses it (**Q3**). The rules are version `0.1-draft` and say so on the
page (**Q9**); shipping charges and geography are marked pending legal review (**Q4**).

## Phase 3 — Contest administration and winner selection ☑ *P1 · implemented 2026-12-17*
- ☑ `/admin/contests` — shared close date, open/close, disqualify, export
- ☑ Judging dashboard with the six published criteria
- ☑ Sealing with a hashed pool snapshot
- ☑ Generalised N-winner unbiased draw + `contestDraws` audit row
- ☑ Close + 15 days scheduling: idempotent cron route + manual admin trigger
- ☑ Winner notifications and `/contests/winners`

### What shipped
| File | Purpose |
| --- | --- |
| `lib/contests/random.ts` | The draw's randomness, alone and testable: `randomIndex` (rejection sampling, so no modulo bias) and `drawWithoutReplacement`. |
| `lib/contests/draw.ts` | `sealContest` (freeze the pool, hash it), `drawContestWinners` (the 50 boards), `selectInventionWinners` (the 10 scored entries), and `runSelection`, which returns the existing draw instead of making a second one. |
| `lib/contests/criteria.ts` | One definition of the six judging criteria, imported by the entrant-facing page **and** the judging form, so the published promise and the scoring form cannot drift apart. |
| `lib/contests/notify.ts` | Winner emails. The draw row's `notifiedAt` is claimed atomically before the first send, so a retried cron or a double-clicked button sends nothing. |
| `components/emails/ContestWinnerEmail.tsx` | The winner email. States the pool size and fingerprint, so a winner can check them against the public winners page. Promises no delivery date. |
| `app/admin/contests/` | The console: shared closing date (selection derived as +15 days, not typed), open/close, disqualify with a mandatory reason, CSV exports of the pool and of every entry, the draw behind a confirm step, and the full audit record once drawn. |
| `app/admin/contests/judging/` | The judging dashboard: rank order exactly as winners are chosen, per-judge scoring capped at each published weight, ineligible entries shown as ineligible with the reason. |
| `app/api/cron/contests/route.ts` | The scheduler. Closes entries when due, selects winners at close + 15 days, emails them once. Bearer-authenticated with a constant-time compare; refuses everything when `CRON_SECRET` is unset. |
| `nextjs/vercel.json` | The daily cron entry. The repository had no deployment config before this. |
| `app/contests/winners/page.tsx` | The public result, with the audit record: pool size, pool fingerprint, method, rules version, and any shortfall. Winners appear as a first name and a masked address. |
| `scripts/contest-selection-smoke.mjs` | The Phase 3 acceptance criteria as an executable test. |

### Verified, 2026-12-17
`npm run test:contests` — **both suites pass**: 24 Phase 2 checks and **22 Phase 3 checks**, the
latter driving the real cron route against a synthetic 120-entrant pool:
- an unauthenticated call, and a wrong secret, are refused; the right secret is accepted;
- the cron closes a contest whose date has passed, then draws **exactly 50 distinct winners**;
- the pool was the eligible pool, not the collection — an unconfirmed entrant and a disqualified
  entrant were both present and neither was drawn;
- **the published pool fingerprint reproduces from the pool itself** (SHA-256 recomputed by the test);
- the winners are spread across the pool rather than clustered at the earliest entries;
- **running the cron twice selects once**, and the second run did not change the winners;
- the notification is claimed exactly once, so no winner is emailed twice;
- a contest still taking entries is **not** drawn, and is not closed early either;
- closing and selecting each wrote an audit row, every row names who did it, and the selection
  row carries the 64-character pool hash.

`npm run test:rules` — 7 new draw checks and 5 new criteria checks pass alongside the existing
suites. The draw checks are statistical: over 400 draws of 50 from 1,000, the earliest tenth of the
pool wins about a tenth of the places, which is the measurable form of "the superseded first-50 rule
is not in force".

`npx tsc --noEmit` — no errors in any contest or cron file. `npx next build` — compiled
successfully; `/admin/contests`, `/admin/contests/judging`, `/api/cron/contests` and
`/contests/winners` all built. `/contests/winners` was checked in a browser in both states: empty,
and with a seeded drawn contest showing the shortfall note, the pool hash and masked winner names.

### Not browser-verified
**The two `/admin/contests` screens were not loaded in a browser.** `/admin` requires an operator
sign-in, and using the owner's own admin credentials — or creating an admin account — was not
something to do unasked. They compile, type-check and build, and every server action behind them is
exercised by the smoke test through the cron route, but the rendered screens have not been seen.

### Safety rails added during this phase
- **Drawing and emailing are separate switches.** `FEATURE_CONTEST_WINNER_EMAILS` is off outside
  production, so the whole draw can be rehearsed — by cron, by the admin button, by the test —
  without a single email reaching an entrant. The draw is still marked notified, so the once-only
  guarantee is exercised either way, and both the admin screen and the cron response say plainly
  that nothing was sent.
- **The draw is refused on an open contest**, refused a second time, and confirmed behind a second
  click that names the pool size and winner count before it runs.
- **Disqualification requires a reason**, which goes into the audit row, and is refused once winners
  are selected, where it would change nothing.

### State left behind
Both contests are still `draft` with no closing date — nothing guesses the campaign end (**Q3**).
No entrants, votes, submissions, draws or contest audit rows remain. A `CRON_SECRET` was generated
into `.env.local` for local development; production needs its own, set in Vercel, or the scheduler
refuses every request and nothing closes, draws or notifies on its own.

## Phase 4 — Educational outreach and promotional resources ☑ *P2 · implemented 2026-12-17*

A school leader can now read the programme, download a letter and a print-ready flyer,
and share both. Nothing in the application can email the 516-contact list, by schedule
or otherwise.

### What shipped

| File | What it does |
|---|---|
| `docs/outreach/student-innovation-challenge-letter.html` | The letter's source. Reviewable in a diff, so anyone can change a sentence and rebuild. |
| `docs/outreach/contest-flyer.html` | The flyer's source: one A4 sheet for a shop window or a classroom wall. |
| `docs/outreach/build-downloads.mjs` | Renders both to PDF with Playwright, straight into `public/downloads/`. `npm run build:downloads`. |
| `nextjs/public/downloads/*.pdf` | The built files: the letter (3 pp) and the flyer (1 p). |
| `nextjs/lib/downloads.ts` | The manifest. Sizes are read from disk with `fs.stat` at request time, never written by hand. An item with no file is marked awaited and is not linked. `internalNote` carries developer detail and is never rendered. |
| `nextjs/app/schools/page.tsx` + `DownloadList.tsx` | `/schools`: the programme, the consent and privacy copy, the six judging criteria, the downloads, the dates. |
| `nextjs/components/emails/EducationalOutreach.tsx` | The outreach letter as an email. Prepared, never auto-sent. |
| `nextjs/scripts/outreach-smoke.mjs` | The acceptance criteria as a runnable test. `npm run test:outreach`. |

Changed: `app/admin/emails/actions.ts` (template registered; `NEVER_BROADCAST` refuses it
before a single subscriber is loaded), `components/admin/EmailPreview.tsx`,
`app/admin/emails/page.tsx` (states the 516-contact policy), `lib/videos.ts` (a `contest`
chapter and the `contest-challenge` entry), `components/videos/VideoGallery.tsx` (its
filter), `app/contests/page.tsx` (+ `ContestVideo.tsx`, and a section pointing educators
at `/schools`), `components/Header.tsx` (For schools), `components/feature/primitives.tsx`
(a `warn` tone for the consent notice).

### Verified, 2026-12-17

`npm run test:outreach` — **57 checks, all passed**, against a running dev server:

- every download returns 200, begins `%PDF`, has the page count its format claims, and its
  **byte length equals the size the page states** — the manifest cannot drift from the file;
- the flyer never says "first 50", states the random draw, states no purchase necessary and
  points at the official rules;
- `/schools` states the consent requirement, who must obtain it, what is collected, that data
  is never sold, that an entry can be withdrawn, and that students keep ownership;
- **no commercial solicitation in the page's own copy** — `pledge`, `back us`, `kickstarter.com`,
  reward tiers, pre-order, buy now, donate all absent from `<main>`;
- the broadcast action refuses the educational template, and the refusal happens *before*
  `listSubscribers` is called; no cron path references it; only the three admin email surfaces
  import it at all (checked with `git grep`);
- the email renders without throwing, addresses the organisation, carries the consent and
  ownership statements and an opt-out, solicits nothing;
- the contest video is listed in the gallery as "Coming soon", and the `/contests` embed is
  absent — matching the fact that no file is configured.

Also: `npx next build` compiled, 138 static pages, `/schools` built. `tsc --noEmit` reports
no errors in any Phase 4 file. `npm run test:rules` unchanged — same two pre-existing open
gaps, no new failures. Browser-checked at 375 px and desktop: no horizontal overflow
(`document.scrollWidth === 375`), cards stack, real sizes shown beside each download, no
console errors.

### The contest video is deliberately unpublished

The file James referenced sits outside the repository, and **the promotional script supplied
with it states the superseded "first 50 voters" mechanic**. Publishing a video that promises
something the official rules do not is a consumer-protection problem. The plumbing is
complete and inert: set `CONTEST_VIDEO_SRC` in `lib/videos.ts` and the entry becomes playable
in the gallery and embeds itself on `/contests`, with nothing else to change. Until then the
gallery shows it as "Coming soon" with no play affordance, and `/contests` renders no empty
frame. Same for the owner-supplied flyer artwork: a manifest row marked awaited, not a dead
link. **This is Q2.**

### State left behind

Two PDFs in `public/downloads/`, both built from sources in the repository. No email was
sent by any path during verification. The dev server was stopped after the build.

## Phase 5 — Influencer two-video board programme ☑ *P2 · implemented 2026-12-17*

A creator can apply, pick a board, accept the disclosure agreement, submit their first
video, and — only once the board has been recorded as sent — their second. Creator
Kingdom runs on beside it, untouched (**Q5**).

### What shipped

| File | What it does |
|---|---|
| `lib/creator-kingdom/board-programme.ts` | The state machine, pure and testable: eleven stages, the legal moves between them, which video may be submitted now, and the seven dashboard steps derived from the stage. |
| `lib/db/collections/board-partnerships.ts` | `boardPartnerships` and `boardPartnerReferrals`. Its own collections — nothing here reads or writes `creators`, `creatorCredits` or `creatorAssignments`. |
| `app/influencers/boards/page.tsx` | The landing page: the deal, the six steps, the boards, what is asked in return. |
| `app/influencers/boards/apply/` | Application: platform, profile URL, optional follower count, board selection, versioned agreement. |
| `app/influencers/boards/dashboard/` | The seven-step dashboard, video submission, fulfilment, referral link, asset library. |
| `app/admin/partners/` | Approval, video review, boosting, fulfilment, suspension, notes. Every move writes an audit row. |
| `app/api/partners/apply|video|ref/route.ts` | The three endpoints. |
| `components/PartnerRefTracker.tsx` | Counts a visit from a partner link, once per browser. |
| `lib/creator-kingdom/board-programme.test.mjs` · `scripts/partner-smoke.mjs` | The rules, and the same rules against MongoDB. |

Changed: `components/Header.tsx` (a **Create** group holding both tracks),
`components/admin/AdminHeader.tsx` (Partners), `app/influencers/page.tsx` (a note pointing
at the new track and saying balances are untouched), `app/contests/page.tsx` (mounts the
referral tracker), `package.json` (`test:partners`; `test:rules` now also runs the board
programme suite).

### Verified, 2026-12-17

`npm run test:rules` → **board programme: 54 checks passed**, and
`npm run test:partners` → **47 checks, all passed** against the real database:

- **the gate**: video 2 was forced at every stage before fulfilment — applied, approved,
  video1_submitted, video1_approved, video1_boosting — and refused at all five, with nothing
  written; only after fulfilment was recorded was it accepted;
- the transition table has exactly one source for `video2_submitted`, and it is `fulfilled`;
  a rejected second video returns the partner to `fulfilled`, never earlier;
- **Creator Kingdom is untouched**: creator balances, tiers and post counts compared before and
  after driving two partnerships through their life cycle — byte-identical; no credit-ledger
  row, no assignment;
- **the giveaway is untouched**: `referralEvents` count unchanged, because partner clicks go to
  their own collection;
- one application per person, refused by a unique index, not by a check that could race;
- two reviewers cannot both apply the same move (the expected stage is part of the query);
- an illegal move never reaches the database;
- a video can be claimed once across the whole programme;
- the agreement is stored with its version and the date accepted;
- every move is in the partnership's own history with who made it;
- **no page promises a delivery date** — asserted against the three partner-facing files.

Also: `npx next build` compiled, 142 pages, all six new routes built. `tsc --noEmit` clean for
every Phase 5 file. Signed-out `/influencers/boards/apply` and `/dashboard` redirect to sign-in;
both API routes answer 401. Browser-checked at 375 px: no horizontal overflow, no console
errors, both tracks reachable from the nav. `/influencers` still renders its credits, tiers
table and leaderboard.

### Decisions taken, and why

**Q5 — both tracks run.** The board programme is a separate collection with separate
referral counting, so an existing creator cannot lose a balance to it and the two can be
reconciled later without a migration.

**Q6 — no date is published.** The old 27 February 2027 figure appears nowhere. Fulfilment
is stated as "after a successful campaign and manufacturing", and the landing page says
plainly that if the campaign does not fund there is no board.

### Not browser-verified

`/admin/partners`, and the signed-in application and dashboard, were never loaded in a
browser: both need a session I will not create unasked. Every server action behind them is
exercised by the smoke test through the collection module, and the routes build and
type-check, but the rendered screens have not been seen.

### State left behind

No partnerships, referral rows or partner audit entries remain — the smoke test removes
what it creates and the run ended with 0 left. The agreement is version `1.0-draft` and is
not counsel-reviewed.

## Phase 6 — Sponsorship and the 20-video campaign ☑ *P2 · implemented 2026-12-17*

The $1,500 Official Annual Sponsorship now includes three game boards of the sponsor's
choice, added to the package without removing anything. The twenty promotional videos are
organised as one campaign with a publishing order.

### What shipped

| File | What it does |
|---|---|
| `lib/sponsorship.ts` | `SPONSOR_BOARD_COUNT = 3`, and the benefit written into the summary, the highlights (first, so the four-item home band carries it), the "What You Receive" list, the annual deliverables and the terms. |
| `lib/db/collections/sponsorships.ts` | `boardChoices` and `boardFulfilment` on the record, plus `setSponsorBoardChoices`, `setSponsorBoardFulfilment` and `listBoardFulfilmentQueue`. Board id **and** the name as it read at the time are both stored, so a later catalog rename cannot change what a sponsor is owed. |
| `components/sponsor/SponsorBoards.tsx` + `app/sponsor/actions.ts` | The sponsor picks their three in the portal. Ids are re-checked against the catalog server-side; the selection locks once fulfilment records a dispatch. |
| `components/admin/SponsorBoardsAdmin.tsx` + `app/admin/sponsorships/actions.ts` | Fulfilment sees what to pack and records it as sent. Refused before the sponsor has chosen, and refused twice. |
| `components/emails/SponsorshipConfirmationEmail.tsx` | A paid sponsor is told to pick their boards, with the conditional stated. |
| `lib/video-campaign.ts` | The twenty slots: order, purpose, campaign window, audience, the single call to action, and what must exist before each can be shot. |
| `app/admin/videos/` | The campaign board, measured against the gallery. |
| `lib/sponsorship-boards.test.mjs` | Both halves as a runnable test. |

### Verified, 2026-12-17

`npm run test:rules` → **sponsorship + campaign: 49 checks passed**:

- the benefit appears in all six places the package is described, and is the **first**
  highlight so the four-item home band shows it;
- **nothing was lost**: all 18 pre-existing benefit items are asserted verbatim, along with
  all six section headings and the pre-existing highlights — this is the check that matters,
  because the instruction was "in addition to all existing benefits";
- the boards are stated as conditional on a successful campaign, the terms say what happens
  if it does not fund, and no delivery date is promised anywhere;
- the campaign has exactly 20 slots numbered 1–20 with no gaps, every slot states purpose,
  audience, call to action and what it needs, the run is ordered through the four campaign
  windows, and it ends by asking for a pledge;
- **a slot counts as published only when a video with its id actually has a file** — the
  contest slot shows as "listed, no file", and its `needs` records that the superseded
  "first 50" rule must be corrected before it can run.

Also: `npx next build` compiled, 143 pages, `/admin/videos` built. `tsc --noEmit` clean for
every Phase 6 file. Browser-checked: `/sponsorship` shows the new highlight first with every
other benefit intact and no console errors; the home band carries it; `/admin/videos`
redirects to sign-in.

### Who this affects today

**Nobody retroactively** — the `sponsorships` collection is empty (0 rows, 0 paid), so no
existing sponsor is affected by the package change. Had there been paid sponsors, the
benefit would now show on their dashboards too, since it attaches to the tier rather than
to a purchase date; worth knowing before the first sale.

### Not browser-verified

The sponsor portal's board selector and the admin fulfilment panel were never loaded: one
needs a paid sponsorship and a sponsor magic-link session, the other an admin session. Both
build and type-check, and the rules behind them are tested, but the rendered screens have
not been seen. Nor could they be meaningfully exercised with zero sponsorships in the
database.

## Phase 7 — Brand Licensing & Innovation Studio ☑ *P3 · implemented 2026-12-17*

Built on **Q7's documented safe default**, which the owner has not overturned: the public
portal shows **our own work only** — the ten spherical formats and a taxonomy of industries
described by kind. No third-party brand, trademark, character or likeness appears publicly.
A named brand exists only on its own showcase page, behind an unguessable link an
administrator issues. This is the arrangement the supplied blueprint itself recommends,
noting that a disclaimer does not substitute for permission.

### What shipped

| File | What it does |
|---|---|
| `lib/licensing/studio.ts` | The public data and the rules, pure so they can be tested: the ten formats, twelve industries, five concept statuses, the seven-stage pipeline, `statusAllowedAt()` and `isPurchasable()`. |
| `lib/db/collections/brand-licensing.ts` | Brands, interest and inquiries. Distinct from `licensing.ts`, which is the **inbound** designer marketplace. The only lookup the public side can use takes a share token and requires the share to be enabled. |
| `app/licensing/` | Homepage, the ten format pages, the searchable directory, the brand representative application. |
| `app/licensing/showcase/[token]/` | The private brand showcase — the one page where a rights holder is named. `robots: index false`, unlisted, 404 on a wrong or revoked token. |
| `app/licensing/IpNotice.tsx` | One notice component, so it cannot say different things on different pages. |
| `app/api/licensing/interest|inquiry` | Interest de-duplicated by a unique index; inquiries stored privately. |
| `app/admin/licensing/` | The seven-stage pipeline, per-concept status, share-link control, inquiries, interest tallies. |
| `lib/licensing/studio.test.mjs` · `scripts/licensing-smoke.mjs` | The rules and the database behaviour. |

### Verified, 2026-12-17

**`npm run test:rules` → licensing studio: 85 checks passed.** The ones that matter:

- **no public page names a rights holder** — all 24 names the blueprint listed as targets
  (Disney, Nike, the NFL and the rest) are absent from the data *and* from the source of
  every public licensing file;
- **nothing is purchasable at any status**, including "production approved", and no
  licensing page contains a price, a cart, a checkout or a pre-order;
- **"officially licensed" is refused at all five stages before the agreement is signed**,
  and the set of allowed claims only ever grows along the pipeline;
- the IP notice renders on every public page *and* on the private showcase, says the
  concepts are our own, disclaims endorsement, leaves rights with their owners, and does
  not pretend a disclaimer is permission;
- interest is not called approval, and there is no way to express interest in a named brand
  — the target type has two kinds, both drawn from our own data.

**`npm run test:licensing` → all checks passed** (43 checks, live MongoDB):

- a brand's showcase starts **off**; the token does not work until someone turns it on;
  a guessed, short or empty token returns nothing; reissuing kills the link already sent;
- `setConceptStatus(…, "officially-licensed")` at stage 1 **throws and writes nothing**;
  after walking to `agreement-signed` it is allowed;
- **moving a brand backwards withdraws the claim** — a concept that said "officially
  licensed" is pulled back to "concept only" automatically;
- a move from the wrong expected stage is refused (no racy read-then-write);
- interest counts once per visitor per target and an invented target writes nothing;
- cleanup left every collection at its starting count.

Also: `npx next build` compiled, **157 pages**, all seven licensing routes built.
`tsc --noEmit` clean for every Phase 7 file. Live checks against the running app: all four
public pages return 200 with the notice present and no sale UI; a bad showcase token 404s;
the interest endpoint accepts a real target and 404s an invented one; a malformed inquiry is
refused with 400. Scanning the **rendered visible text** of all four public pages for the 24
brand names found none. At 375 px `scrollWidth === 375` on every page, no console errors.

### A deliberate difference from the blueprint

The supplied blueprint named specific licensing targets in its category table — "Disney,
Marvel, Pixar", "Nike, Adidas, Puma", "NFL, NBA, MLB, NHL". Those are **not** reproduced.
Publicly listing a company as a licensing target is the exposure Q7 is about, and a company
should hear from us before it reads about itself on our website. The categories describe the
*kind* of licensor instead. If James wants the named list published, that is his call to
make with counsel — the data file is where it would go.

### Not browser-verified

`/admin/licensing` was never loaded: it needs an operator session. It builds, type-checks,
and every rule behind it is driven directly by the smoke test. The private showcase was
verified only through its 404 path, since issuing a live token needs that admin session.

### State left behind

`licensingBrands`, `licensingInterest` and `licensingInquiries` are all empty. The one
interest row the live endpoint check created was removed.

## Phase 8 — Advanced portal features ☑ *P4 · implemented 2026-12-17*

Six strands: the private brand dashboard, concept approval, royalty and territory records,
expanded analytics, creator badges and a leaderboard, and AI-assisted drafting behind a
human. One idea runs through all of them — **a click must never create the appearance of
something nobody agreed to.**

### What shipped

| File | What it does |
|---|---|
| `lib/licensing/brand-portal.ts` | The brand's side, pure. Four decisions, `decisionGrantsLicence()` (always false, by name), commercial-term types with no defaults, asset rules, the dashboard headline. |
| `lib/licensing/session.ts` + `app/licensing/enter/[token]/` | A showcase link becomes a brand session. The session dies the moment the share is switched off or reissued — one switch controls access, not two. |
| `app/licensing/dashboard/` | The rights holder's own view: react to each concept, read the terms as recorded, write to us. |
| `lib/licensing/concept-draft.ts` | AI-assisted drafting. Deterministic and local, composed only from our own format notes and what an admin typed. |
| `lib/creator-kingdom/badges.ts` + `app/influencers/boards/leaderboard/` | Six earned badges and a public board ranked by **progress, not audience**. |
| `licensingAnalytics()` + the admin panel | Every figure counted from the database. |
| `lib/format-date.ts` | Deterministic dates and counts — see the bug below. |

### The rule that mattered most

**A brand approving a design has not granted a licence.** Two judgements live on every
concept and never touch: our `status` (admin-only, gated by pipeline stage) and their
`decision`. Proven three ways —

- `setConceptDecision` contains no `status:` assignment at all (asserted by regex);
- the dashboard's own actions file cannot even *name* `setConceptStatus`, `setBrandStage`,
  `setTerms`, `setShareEnabled`, `rotateShareToken` or `approveAiDraft`;
- **end to end in the browser**: signed in as a brand through a real share link, pressed
  "You like this", and the database then read `decision=approved, status=concept-only`,
  with the pipeline stage unmoved.

No dashboard headline ever contains the word "licensed", at any combination of decisions.

### AI drafting: three gates

1. A draft lives in `aiDraft`, never in the concept's text — and the brand dashboard, the
   page that feeds it and the private showcase all contain **no reference to `aiDraft`**.
2. It becomes the concept's note only when a person presses "I have read it — keep", which
   records their name and the time.
3. **A new draft withdraws the earlier approval**, because what was approved is not what is
   now on the record.

It calls no model: a remote one would need a key, a budget and a review of what is sent
about a rights holder, none of which has been agreed. `composeDraft` is the seam — a model
call goes there, behind the same gate. It is deterministic by choice, not an unfinished stub.

### Terms are a record, never a suggestion

No rate, territory or term is defaulted, suggested or calculated anywhere; a test asserts no
percentage is hard-coded in the module and no rate literal in the admin action. A terms
sheet with no signing date is labelled "notes of a conversation", on both sides.

### The leaderboard shows what people did

Ranked by how far a creator got, never by audience — `scoreOf` contains no reference to
followers, and the note says plainly that two hundred followers and two videos beats two
million and none. Nobody is listed for applying. The query's **projection is the privacy
control**: name, email, follower count, board choice and player id are never fetched, so
they cannot leak through that path even by accident. Only five fields come back.

### Verified, 2026-12-17

- **`npm run test:rules` → brand portal: 101 checks passed**, every other suite unchanged.
- **`npm run test:brand-portal` → all checks passed** (44 checks, live MongoDB), including
  the decision/status separation, the draft lifecycle, and **no partnership, creator or
  credit row touched** by any of it.
- `npx next build` compiled, 157 pages, all four new routes built. `tsc --noEmit` clean for
  every Phase 8 file.
- Browser, end to end: a real share link exchanged for a brand session; the dashboard
  renders both judgements side by side with the "nothing here is a licence" banner; the
  signed-out dashboard names no brand; a bad enter token redirects away; leaderboard and
  dashboard both `scrollWidth === 375` on a phone.

### A real bug found and fixed

The dashboard threw a **React hydration error**: `toLocaleString()` rendered
`17/12/2026, 11:00:01` on the server and `12/17/2026, 11:00:01 AM` in the browser, and React
discarded and re-rendered the tree. Fixed with `lib/format-date.ts`, which pins both locale
and timezone and labels record timestamps UTC — the right thing anyway for a record two
parties may later disagree about. Applied to the six files written in Phases 2, 3, 5, 7
and 8; verified cured in the live DOM (`17 Dec 2026, 10:00 UTC`).

**Sixteen other client components have the same latent bug** and predate this work:
`CommentsSection`, `CreatorDashboard`, `AdminOrderDetail`, `EdiDashboard`, `ProductsAdmin`,
`TradingPartnersAdmin`, `PayoutMethodForm`, `WithdrawalPanel`, `MatchBoard`,
`NotificationBell`, `OrderConfirmation`, `ProductDetail`, `CreationStation`,
`SubscriberCounter`, `WholesaleCheckoutStart`, `AdminCommandCenter`. They are reported, not
rewritten — `lib/format-date.ts` is the fix when someone wants it done.

### Not browser-verified

`/admin/licensing` still needs an operator session, so the drafting, terms and reply
controls were never clicked; every action behind them is driven by the smoke test.

### State left behind

All licensing collections empty; the brand seeded for the browser check was removed.

## Phase 9 — QA, security and production readiness ☑ *final pass 2026-12-17*

The brief asks for regression, vote integrity, upload and access control, draw
reproducibility, responsive passes at 375/768/1280, accessibility, metadata, rate limiting
on the public contest endpoints, and a privacy review of entrant and student data. Each is
below with what was actually run. Where this pass found something, it says what was changed
and what was deliberately left.

### What shipped

| File | What it does |
|---|---|
| `nextjs/lib/rate-limit.ts` | The limiter the roadmap asked for. Two buckets per caller — visitor cookie and IP — in a MongoDB collection with a TTL index, because an in-memory counter is meaningless across serverless instances. Fails **open**: if the database is unreachable the request proceeds, since vote integrity rests on the unique indexes, not on this. |
| `nextjs/app/robots.ts` | There was no robots.txt at all. Declares the sitemap and disallows `/admin`, `/api/`, the brand dashboard, the private showcase and enter routes, the creator dashboard, the consent and verify token paths. |
| `nextjs/app/sitemap.ts` | There was no sitemap either. 47 URLs, written out rather than walked, so the account pages, sign-in forms, checkout and private dashboards cannot be swept in. The ten concept formats are generated from `CONCEPT_FORMATS`. |
| `nextjs/lib/site-url.ts` | One dependency-free definition of the site origin, for the two build-time metadata routes. |
| `nextjs/scripts/hardening-smoke.mjs` | 26 live checks: the limiter refuses at its documented allowance with a `Retry-After`, admin routes refuse an unauthenticated caller, private surfaces name no brand, the upload route refuses an executable, a double extension, an empty file, an oversized file, a bare URL and a request with no file — each with its own status — while accepting a real sketch, public endpoints return no address or internal id, and bad input never leaks a stack trace. |
| `nextjs/scripts/page-sweep.mjs` | 33 pages: answers, titled, described, one `h1`, no rendered error. |
| `nextjs/scripts/a11y-sweep.mjs` | 27 pages: one `h1`, every image with `alt`, every control named, every button named, no heading level skipped, no vague link text, a declared language. |
| `nextjs/scripts/seo-sweep.mjs` | Titles, descriptions that are *about their page*, canonical correctness, robots.txt and sitemap agreement, and that private pages are `noindex` and absent from both. |

Added to `package.json`: `test:hardening`, `test:pages`, `test:a11y`, `test:seo`.

### Rate limiting — the roadmap item

All seven public write endpoints are covered: `contests/vote`, `contests/entries`,
`contests/upload`, `licensing/interest`, `licensing/inquiry`, `partners/apply`,
`partners/video`. The two partner routes key on the **account id**, not a cookie, because
both already require a signed-in player and an account cannot be rotated away.

The limiter runs **before** validation. Otherwise a script could hammer an endpoint for
free by posting rubbish; a check in the suite asserts both halves — invalid input still
gets a real validation error until the allowance runs out.

It is not a bot defence and does not claim to be. It stops one machine filling the contest;
a distributed effort needs a CAPTCHA or a WAF, neither of which has been agreed.

### Five defects found and fixed

1. **The one-entry-per-person rule stopped working past 1,000 entries.** The invention route
   loaded the first 1,000 submissions and scanned them in memory for the entrant. The
   1,001st entrant could have submitted twice. Replaced with `submissionByEntrant`, an
   indexed `findOne`, and the `(contestId, entrantId)` index is now **unique**, so the rule
   is the database's and not the route's. The unique index is built tolerantly: if a
   deployment already holds a duplicate pair the index cannot be created, and refusing to
   start the app over it would be worse than the duplicate.
2. **Every page on the site declared the homepage as its canonical URL.** Adding
   `metadataBase` to the root layout, I also set `alternates.canonical: "/"` there — and
   metadata is inherited, so all 159 pages told crawlers to drop them in favour of `/`.
   Worse than having no canonical. Removed, and replaced with a self-referencing canonical
   on each of the twelve pages of this work.
3. **Three styled-components props leaked to the DOM.** `AppSkeleton`'s `Block` took `w`,
   `h`, `mt` without the `$` prefix, so styled-components forwarded them to the `<div>`;
   React logged three warnings for every skeleton block on every page that rendered one.
   Renamed to transient props. A scan confirms it was the only offender in the codebase.
4. **`npm run test:licensing` never terminated.** `process.exitCode` left the process alive
   because the Mongo driver keeps a handle open after `close()`; a CI run would have hung on
   a suite that had already passed. Changed to `process.exit(...)`; it now ends in 26s.
5. **One admin server action had no guard of its own.** `recordSponsorBoardsSentAction`
   relied on `middleware.ts` alone; it now calls `requireAdminSession()` itself.

### Accessibility — what was wrong and what changed

| Fix | Why |
|---|---|
| Footer column headings `h4` → **`h2`** | The footer renders on every page, so its level has to be right on all of them. `h4` skipped a level site-wide; `h3` still skipped on pages whose body has no `h2` (the leaderboard, the ballot, `/blog`). `h2` is safe either way — moving *up* a level is never a skip. |
| `/shop` and `/company` given an `h1` | Both opened at `h2`, so neither had a document title in its outline. `as="h1"` on the existing `styled.h2` — tag only, no visual change. |
| Shop product titles `h3` → `h2` | They are the shop's top-level sections and sat directly under its `h1`. |
| `/company` licence badge `h3` → `p` | It labels a badge inside a card, not a section, and as an `h3` after the `h1` it skipped a level. Its margin is set explicitly, so a `<p>` renders identically. |
| The rules page's Markdown headings demoted one level | `FeaturePage` renders the `h1` and the Markdown file opens with its own, so the page had **two** `h1`s. Demoted locally, leaving the Markdown file correct on its own and the shared renderer untouched. |
| The invention file input given a name | The section title is a heading, not a label, so a screen reader reached the upload control with no name at all. |
| The four sweepstakes AMOE fields given `htmlFor`/`id` | `FLabel` is a sibling of the control, not a wrapper, so the association was visual only and four fields announced as unnamed. |

**Three gaps are left open on purpose**, recorded in `KNOWN_OPEN` in the sweep rather than
silently tolerated: `/our-story`, `/sweepstakes` and `/license` each mark a card figure as
`h3` directly under the page `h1`. The project sets no global heading styles, so these raw
tags take the browser's own sizes and promoting them would visibly enlarge them on pages
whose design is not part of this work. Closing one means giving the card a heading of the
right level and styling it to the intended size — a design decision, not a rename.

### Verified — every figure below was executed

| Suite | Result |
|---|---|
| `test:contests` | contest smoke **all passed**; selection smoke **all passed** |
| `test:outreach` | **57 passed, 0 failed** |
| `test:partners` | **all passed** |
| `test:licensing` | **all passed** (26s, after the exit fix) |
| `test:brand-portal` | **all passed** (44 checks) |
| `test:hardening` | **all passed** (26 checks) — and **twice in a row**, see below |
| `test:pages` | **33/33 pages**, all checks passed |
| `test:a11y` | **all checks passed**, 3 open (listed above) |
| `test:seo` | **all checks passed** |
| `test:rules` | **no failures**; 40 + 59 + 27 + 30 + 29 + 38 + 44 + 31 + 33 + 9 + 7 + 5 + 54 + 49 + 85 + 101 checks. The open gaps are the long-standing ones and none is new. |
| `npx next build` | **exit code 0**, compiled, **159 static pages**, `/robots.txt` and `/sitemap.xml` both built as static routes, 266 routes in all |
| `tsc --noEmit` | clean for every file touched in Phases 1–9 |

**Responsive, measured in the layout engine** — not inferred from CSS. The fourteen pages of
this work at **375, 768 and 1280 px**: `documentElement.scrollWidth` never exceeded the
viewport on any page at any width.

**Upload validation was proven, not assumed.** The contests were opened briefly so the route
could actually be exercised, then set back to `draft`. An executable is refused 415, a
`sketch.png.exe` 415 (the extension is read from the end of the name, so an image MIME cannot
smuggle one past), an empty file 400, a 9 MB file 413 with the limit named, a bare URL in place
of a file 400 — and a real 64-byte PNG is accepted 200.

**Three test defects were fixed rather than worked around.** The hardening suite's client
concatenated every `Set-Cookie`, so the header filled with duplicate `sok_vid` pairs, the
server stopped recognising the visitor, and the limiter looked broken when it was not — the
jar is now a map. The upload checks posted multipart to a route that takes JSON with a base64
data URL, so all four rejections "passed" for the wrong reason — the route answered "Malformed
request." before reading a byte — and only the accept case failing gave it away. And the suite
passed only once an hour, because a hit is remembered for
the whole window and a second run started with the bucket part-filled; it now clears its own
fixture, and two consecutive runs pass. The accessibility sweep had the mirror problem: it
reported five correctly labelled checkboxes as nameless because a regex cannot see
`<label><input></label>`. A DOM check in the browser settled it and the **rule was widened,
not the forms changed**.

### Privacy review — entrant and student data

- No public contest page or API returns an entrant's address, name or internal id. The
  winners page shows a first name and a masked address — enough to recognise yourself, not
  enough to identify a stranger.
- The creator leaderboard's privacy control is its **projection**: name, email, follower
  count and board choice are never fetched, so they cannot leak through that path by
  accident.
- `/schools` states who must obtain consent, what is collected, that data is never sold,
  that an entry can be withdrawn, and that students keep ownership. A check asserts the
  page's own copy solicits nothing — `pledge`, `back us`, `kickstarter.com`, reward tiers,
  pre-order, buy now and donate are all absent from `<main>`.
- The private showcase is `noindex`, 404s on a wrong or revoked token, and is now disallowed
  in robots.txt as well. None of that is the security control — the token and session checks
  are — but a token pasted into an email can reach a crawler's queue.

### Secrets

Scanned every tracked file (excluding `.env.example`) and every untracked new file for
`sk_live`, `sk_test`, a credentialled `mongodb+srv://`, private-key headers, Resend keys and
`CRON_SECRET=`. **None found.** `.env.local` is gitignored; only `.env.example` is tracked.

### Not verified, and why

- **Six admin screens were never loaded in a browser**: `/admin/contests`,
  `/admin/contests/judging`, `/admin/partners`, `/admin/licensing`, `/admin/videos`, and the
  sponsor board selector with its fulfilment panel. Each needs a session I will not create
  unasked. Every action behind them is driven by a smoke test, and all build and typecheck —
  but the rendered screens have not been seen. **This is the largest remaining gap and
  closing it needs an operator sign-in.**
- **Eleven other admin `actions.ts` files have no in-file session guard** and rely on
  `middleware.ts` alone: `affiliates`, `affiliates/requests`, `edi`, `edi/partners`,
  `emails`, `finance`, `fulfillment`, `products`, `subscribers`, `wholesale` (and `signin`,
  exempt by design). Pre-existing. Live tests confirm every one is refused unauthenticated
  today; a defence in depth is still worth adding.
- **No contrast audit and no screen-reader pass.** The sweep checks structure, which is what
  a script can check honestly. Contrast and announcement order need a human with a real
  reader.
- **`NEXT_PUBLIC_SITE_URL` is duplicated in about ten server modules.** `lib/site-url.ts` is
  the module they should all use; they were left alone rather than refactored during a QA
  pass.
- **Load, soak and concurrency testing were not performed.** The limiter's correctness was
  proved; its behaviour under real traffic was not.

### Before production

- `CRON_SECRET` in the deployment, or the scheduler is refused on every request.
- `NEXT_PUBLIC_SITE_URL` set, or robots.txt and the sitemap advertise
  `https://sphereofkings.com` by fallback rather than by configuration.
- `FEATURE_CONTEST_WINNER_EMAILS` stays off until a draw has been rehearsed.
- Both contests remain `draft` with **no closing date** — nothing guesses the campaign end
  (**Q3**).

### State left behind

Every collection this work touches is empty: entrants, votes, submissions, draws, brands,
interest, inquiries, partnerships, referrals, sponsorships and the limiter's own buckets.
The six interest rows and the brand created for the browser checks were removed. No test
entrant, winner or partnership remains.


---

## Open client decisions

See [Client Requirements §5](SPHERE_OF_KINGS_CLIENT_REQUIREMENTS.md#5-pending-client-decisions-blocking-or-near-blocking).
Short form:

| # | Question | Blocks |
|---|---|---|
| Q1 | Retire, pause or keep the Royal Sphere Giveaway? | Phase 1 |
| Q2 | Supplied video and flyer state the superseded first-50 rule — correct or publish with a note? | Phase 4 |
| Q3 | Kickstarter campaign **end** date? | Phases 1, 2, 3 |
| Q4 | Do the 50 winners pay shipping & handling? | Phase 3 |
| Q5 | Creator Kingdom credits vs. the two-video board deal — replace or run both? | Phase 5 — **built as both, separable**; confirm or collapse |
| Q6 | Is 27 Feb 2027 still the influencer delivery date? | Phase 5 — **no date published**; supply one to show it |
| Q7 | May real third-party brands be named publicly on `/licensing`? | Phase 7 |
| Q8 | Invention judging panel and IP ownership terms? | Phase 3 |
| Q9 | Minimum age, geography, student entry route? | Phase 2 rules copy |

## Outstanding dependencies not in our control

- Official contest rules for both contests — counsel.
- Invention-challenge entry agreement — counsel.
- Influencer agreement and FTC disclosure language — counsel.
- Licensing IP review — counsel.
- The owner-supplied flyer artwork and the contest promotional clip as **files in the
  repository**. Phase 4 built its own letter and flyer from sources in `docs/outreach/`, so
  neither blocks the campaign; the supplied versions state the superseded first-50 rule and
  need correcting before publication (**Q2**).
- The 516-contact educational CSV. It is not in the repository, and by design nothing in the
  application would send to it if it were.
- `BLOB_READ_WRITE_TOKEN` on the deployment before invention uploads open.
