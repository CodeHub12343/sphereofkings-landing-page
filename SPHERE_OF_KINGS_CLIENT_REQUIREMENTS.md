# Sphere of Kings — Consolidated Client Requirements

**Date:** 16 December 2026
**Client:** James Scott Bowser, Creative Design Networks
**Sources used:** the supplied brief (contest blueprint, influencer portal blueprint, licensing portal
blueprint, educational outreach email, promotional video script, three flyer images); the repository
conversation log `chat (2).md` (ends 12 Nov 2026); `docs/james-updates/*`; the git history, which records
client decisions as dated commits; the application code.

> **Reading rule applied throughout.** A proposal written *to* James is a recommendation until he accepts
> it. A commit message or a code comment citing him by date is a confirmed decision. Where the brief and
> an earlier source disagree, the brief is treated as later — but every such case is listed in §3 so he
> can correct it.

---

## 1. Chronological decision register

| Date | Decision | Source | Still in force? |
|---|---|---|---|
| 2026-10-20 | Royal Sphere Giveaway rules v1.0 counsel-approved; one winner per 100 verified entrants; 50 qualifiers by published deterministic criteria. | `app/sweepstakes/page.tsx`, `lib/sweepstakes.ts` | **Under review** — the brief says the separate giveaway promotion must not be reintroduced. See Q1. |
| 2026-10-29 | Kickstarter-only mode: no direct sales on the site; Christmas panel removed. | code comment in `app/page.tsx`, commit `7679016` | Yes. |
| 2026-11-11 | Sarah's Foundation / sfuganda.com removed; full 10% to House of Rest Church. | `chat (2).md` 11 Nov, commit `9b2241f` | Yes. **Note:** the brief's reference to "Sarah's Foundation" as a separate platform is stale. |
| 2026-11-11 | Sponsorship collapsed to a single $5,000 Premier offer, 10 slots. | `chat (2).md` 11 Nov, commit `93de156` | **Superseded** 2026-12-03. |
| 2026-11-20 | All 30 Kickstarter reward tiers mirrored on `/shop`; new Game Boards logo site-wide. | commits `1a8cfdb`, `5218033` | Yes. |
| 2026-11-21 | Launch moved to 15 Dec 2026, delivery June 2027. | commit `03faccb` | **Superseded** 2026-12-04. |
| 2026-11-23 | SOK influencer portal: early sign-ups start now; products delivered **27 February 2027** to selected influencers. | `chat (2).md` line ~19431 | Date needs re-confirming against a 19 Jan 2027 launch. See Q6. |
| 2026-12-03 | Public sponsorship offer set to **$1,500 / year**, open enrollment; $5,000 Premier retired (existing reservations honoured). | commit `4d1455d`, `lib/sponsorship.ts` | Yes. |
| 2026-12-04 | **Kickstarter launch: 19 January 2027**, site-wide. | commit `674cd23` | Yes. |
| Brief (current) | Two simultaneous contests; 50 board winners **drawn randomly from the whole eligible pool**; 10 invention winners; contests close on the Kickstarter campaign's **end** date; winners selected **15 days after** it ends. | supplied brief | Yes — this is the governing instruction. |

---

## 2. Confirmed requirements

### A. Main site and spherical showcase
- A1. Every Sphere of Kings game board visible on the main website.
- A2. Spherical imagery only — no square board imagery anywhere.
- A3. The contest experience is visible **immediately on opening the site**, above the fold, and is
  reachable from the main navigation.

### B. Contest 1 — People's Choice board vote
- B1. Public gallery of all boards with description and media; cast one vote per verified participant.
- B2. Registration + email verification before a vote counts.
- B3. Public per-board vote counters and a contest-wide participation counter.
- B4. Vote records carry an exact timestamp.
- B5. Duplicate-vote prevention and basic fraud detection.
- B6. Admin management, contest closure, result locking.
- B7. **50 winners drawn at random from the entire eligible pool** after entries close — explicitly
  *not* the first 50 voters for the winning board.
- B8. Transparent winner selection with audit records.

### C. Contest 2 — Spherical Game Invention Challenge
- C1. Dedicated landing page and creator registration.
- C2. Submission captures: game name, category, player count, concept and originality description,
  rules and win conditions, pieces and accessories, 3D-printing feasibility.
- C3. Sketch / supporting file uploads.
- C4. Originality and IP declaration.
- C5. Published judging criteria and scoring (brief's weighting: originality 25, printability 25,
  gameplay 20, commercial potential 15, spherical integration 10, assembly 5).
- C6. Admin review and judging dashboard; **10 winners**; notification.

### D. Contest administration
- D1. Both contests managed independently but sharing **one configurable closing date**, aligned to the
  Kickstarter campaign's end date.
- D2. Winner selection scheduled for **campaign end + 15 days**.
- D3. Complete selection and judging records; eligibility, disqualification and result management.
- D4. Configurable countdowns and public participation statistics.

### E. Influencer / creator portal (two-video deal)
- E1. Application: name, email, primary platform, profile URL, follower count, **selected game board**,
  agreement to publish two qualifying videos and to disclose the gifted-product partnership.
- E2. Admin approval; creator dashboard; promotional asset library; referral tracking; messaging.
- E3. Video 1 (introduce the contests / campaign) → approval → boosting.
- E4. Product fulfilment after a successful campaign → Video 2 (unbox / play / honest review) → boosting.
- E5. No minimum follower requirement, subject to approval. One board per approved influencer.
- E6. This is **separate** from the company's own 20-video campaign.

### F. Educational outreach
- F1. Student Innovation Challenge information page.
- F2. Downloadable challenge letter; downloadable contest flyer; downloadable promotional image.
- F3. Educational partnership information and outreach email subject + body prepared.
- F4. Campaign begins **when the contests are live**. The 516-contact CSV is a resource; **no automatic sending**.
- F5. Parental consent and student privacy safeguards; educational participation kept clearly separate
  from commercial Kickstarter solicitation.

### G. Promotional video and marketing
- G1. Contest promotional video on the contest page, using James's supplied clips.
- G2. The 20 official videos organised as one coordinated campaign with a publishing plan.
- G3. Mobile-friendly playback; consistent branding; reusable assets.

### H. Sponsorship
- H1. Keep every existing benefit of the $1,500 Official Annual Sponsorship.
- H2. Add **three game boards of the sponsor's choice**.

### I. Brand Licensing & Innovation Studio (`/licensing`)
- I1. Licensing homepage, searchable brand directory, brand categories, per-brand showcase pages.
- I2. Ten concept slots per brand as the initial structure; target ~100 brands, scaling.
- I3. Concept gallery (360° viewing where assets allow), public voting / interest collection.
- I4. Licensing inquiry form; brand representative application; private brand dashboard (phased).
- I5. Admin licensing pipeline with concept authorization and licensing status.
- I6. IP disclaimers; concepts clearly distinguished from officially licensed products.

---

## 3. Superseded, replaced or stale instructions

| Instruction | Status | Why |
|---|---|---|
| "The **first 50** eligible voters for the winning board get a free board" (promotional video script, contest blueprint, flyer image #1) | **SUPERSEDED** | The brief states explicitly that the first-50 proposal must not be used; 50 winners are drawn randomly from the whole eligible pool after entries close. **Consequence: the supplied video script and the supplied flyer both state the superseded rule.** See Q2. |
| Contest timeline "opens 15 Dec 2026 / closes 15 Jan 2027 / winners announced 19 Jan 2027" (contest blueprint) | **SUPERSEDED** | Contests now close on the campaign's end date, with winners 15 days later. 19 Jan 2027 is the campaign *start*. |
| Kickstarter launch 19 Oct 2026, then 15 Dec 2026 | SUPERSEDED | Now 19 Jan 2027 (commit `674cd23`). |
| $5,000 Premier Sponsorship, 10 slots | SUPERSEDED | Now $1,500/yr open enrollment (commit `4d1455d`). |
| Influencer program = promote the Kickstarter campaign | **PARTIALLY SUPERSEDED** | The newer instruction is contest-focused. The two videos should lead on the contests; the campaign remains the destination. |
| Creator Kingdom credits-for-assignments program (live at `/influencers`) | **CONFLICT, not yet resolved** | The requested deal is two videos → one board. See Q5. |
| Royal Sphere Giveaway (`/sweepstakes`, live, counsel-approved) | **CONFLICT, not yet resolved** | The brief says the separate giveaway promotion must not be reintroduced. It is currently *live*. See Q1. |
| Sarah's Foundation references | REMOVED 2026-11-11 | Do not reintroduce. |

---

## 4. Out of scope for this website

Recorded separately so they are not built inside Sphere of Kings:
Pledge Advance / PledgeFunding, SENTINEL, HonestNeed, ride-sharing and taxi platforms, Meeting Global
Needs, Church at the Stadiums, Partying at the Stadiums, Talk to Talks, Creative Design Networks' own
site. The cross-platform sitemap request and the **Kickstarter reward pricing change** both belong to
other workflows — Kickstarter reward prices cannot be changed from this codebase and require James to
edit the campaign on Kickstarter itself.

---

## 5. Pending client decisions (blocking or near-blocking)

| # | Question | Why it blocks | Default assumption if no answer |
|---|---|---|---|
| **Q1** | The Royal Sphere Giveaway at `/sweepstakes` is live with counsel-approved rules. Retire it, pause it, or run it alongside the two contests? | It occupies the home band and the nav slot the contests need; running three prize promotions at once is confusing and legally heavier. | **Pause entries** (`FEATURE_SWEEPSTAKES_ENTRIES=0`), keep the rules page reachable, give the home band and nav slot to the contests. Reversible. |
| **Q2** | The supplied promotional video and flyer state the **first-50** rule, which is superseded. Re-record / re-render, or publish with an on-page correction? | Publishing a superseded prize mechanic next to official rules that say otherwise is a consumer-protection risk. | Publish the video **without** the first-50 segment or with the official rules stated adjacent, and hold the flyer until it is corrected. |
| **Q3** | What is the Kickstarter campaign's **end date**? | Everything in Contest Administration keys off it: close date, +15-day selection, countdown. | Make it a single configurable value, default `null`, with the public countdown hidden until it is set. Nothing is guessed. |
| **Q4** | Do the 50 board winners pay shipping & handling, and if so how much and to which countries? | A prize that requires payment changes the sweepstakes-law analysis and needs a checkout flow. | Build the prize-claim flow with S&H configurable and default **$0 / not charged**, pending counsel. |
| **Q5** | Creator Kingdom (credits) vs. the two-video board deal: replace, or run both? | Decides whether `/influencers` is rewritten or extended. | Run the two-video deal as a **new, clearly-labelled track** at `/influencers` with Creator Kingdom credits preserved underneath, so no existing creator loses a balance. |
| **Q6** | Influencer product delivery was stated as **27 Feb 2027**. With a 19 Jan 2027 launch and fulfilment after a successful campaign, is that still right? | It is a public promise on the portal. | State "after a successful campaign and manufacturing" with no fixed date until confirmed. |
| **Q7** | For `/licensing`: may real third-party brands (Disney, Nike, NFL…) be named and depicted publicly? | Naming and depicting trademarks/likenesses without permission is the single biggest legal exposure in the brief — a disclaimer does not cure it. | **Public portal shows original, generic concepts only.** Named-brand showcases live behind a private, link-gated presentation, per the brief's own legal recommendation. |
| **Q8** | Who judges the invention challenge, and does the inventor keep ownership? | Judging dashboard roles and the entry agreement depend on it. | Inventor retains IP; Sphere of Kings receives permission to evaluate; any commercialisation needs a separate licence. (This is the brief's own recommendation.) |
| **Q9** | Minimum entry age, geographic eligibility, and whether under-18 students may enter directly or only through a school with parental consent. | Official rules cannot be published without it; the trust layer already enforces 13+ and parental consent. | 13+ with recorded parental consent for 13–17; US-only at launch, mirroring the existing counsel-approved sweepstakes scope. |

---

## 6. Legal and compliance items requiring professional review

1. Official contest rules for **both** contests — eligibility, geography, entry period, odds, tie-breaks,
   S&H disclosure, prize ARV, dispute resolution, winners list. Two prize promotions running together
   need one consistent rules document each.
2. Invention-challenge entry agreement: originality warranty, evaluation licence, ownership retention,
   what "we develop it free" does and does not commit Sphere of Kings to.
3. Student participation: parental consent, COPPA/FERPA-adjacent handling of school submissions,
   separation from commercial solicitation.
4. Influencer agreement: FTC gifted-product disclosure, advertising-use permission for boosting,
   honest-review protection.
5. Licensing portal: trademark, copyright and right-of-publicity exposure (see Q7), and the
   "concept only / not for sale" status labelling.
6. Shipping, manufacturing and fulfilment promises must stay conditional until the campaign funds.
