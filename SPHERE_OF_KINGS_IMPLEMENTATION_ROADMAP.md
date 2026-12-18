# Sphere of Kings — Implementation Roadmap

**Date:** 16 December 2026 · **Branch:** `shop-new-logo-cards-rebrand`
Companion documents: [Codebase Audit](SPHERE_OF_KINGS_CODEBASE_AUDIT.md) ·
[Client Requirements](SPHERE_OF_KINGS_CLIENT_REQUIREMENTS.md) ·
[Progress](SPHERE_OF_KINGS_IMPLEMENTATION_PROGRESS.md)

---

## 1. Why the suggested phasing was changed

The brief proposed ten phases. After inspecting the repository, four changes:

1. **A Phase 0 "commit and stabilise" step is added, and it blocks everything.** 154 uncommitted
   changes are sitting in the working tree. No new feature work starts on top of that.
2. **Contest front end and contest back end are merged into one phase.** The brief's Phase 1
   (visibility) and Phase 2 (the contests) would otherwise ship a prominent home-page band pointing at
   a page that cannot accept an entry. The platform already has the design system; the gap is domain
   logic, not layout.
3. **Contest administration moves earlier, into the same phase.** The close date, the lock and the
   audit record are not "admin polish" — they are the only things that make the public rules true. In
   this codebase an admin surface is a thin server-action page over the same collection, so building
   it with the feature costs little.
4. **The licensing studio is deferred behind a legal decision (Q7), not behind engineering.** The
   public-facing shell is cheap; the brand directory it exists to show cannot be populated until James
   answers whether real brands may be named publicly.

---

## 2. Architecture decisions

| Decision | Choice | Rationale |
|---|---|---|
| New domain modules | `lib/contests/` (shared), `lib/db/collections/contests.ts`, `contest-votes.ts`, `contest-entries.ts` | Keeps the two contests on one scheduling/eligibility spine while letting each have its own entry shape. |
| Eligibility | Delegate to `lib/trust/policy.ts` with a new `enter-contest` capability | One gate. Age, parental consent, sanctions and verification already compose there; re-deriving them would create a second, weaker rulebook. |
| Vote integrity | Reuse the `referralEvents` verification pattern: visitor hash + verified email + unique index on `(contestId, entrantKey)` | The sweepstakes engine already proves this shape works and is auditable. |
| Random selection | Reuse `lib/sweepstakes.ts`'s `crypto.randomBytes` rejection-sampling draw, generalised to draw *N* winners without replacement | Already written to be published verbatim in the rules; unbiased; no seeding. |
| Scheduling | A single `contestConfig` document holding `campaignEndsAt` and a derived `selectionAt = campaignEndsAt + 15d`; closure and selection fire from an admin action **and** a Vercel Cron route that is idempotent | Vercel is serverless; there is no worker. Idempotent + manual override means a missed cron never loses a contest. |
| File uploads | Direct-to-Blob for invention submissions; `BLOB_READ_WRITE_TOKEN` becomes **required** when the invention challenge flag is on | The existing data-URL fallback is unsuitable for sketches and STL files. |
| Flags | `contestVoting`, `contestInvention`, `influencerBoardProgram`, `brandLicensingStudio` | Matches the established pattern: ship dark, open on counsel sign-off. |
| Downloads | `public/downloads/` + a small manifest in `lib/downloads.ts` | Flyers and the challenge letter need stable, linkable URLs with titles and file sizes shown. |

### Proposed routes

| Route | Purpose |
|---|---|
| `/contests` | Hub: both contests, shared countdown, live participation counters. |
| `/contests/vote` | Board gallery + voting. |
| `/contests/vote/results` | Public per-board counters and totals. |
| `/contests/invent` | Invention challenge landing + entry form. |
| `/contests/rules` | Official rules, both contests, versioned. |
| `/contests/winners` | Published results and audit summary after selection. |
| `/schools` | Student Innovation Challenge + downloads + partnership info. |
| `/influencers/boards` | The two-video → one free board track (alongside Creator Kingdom). |
| `/licensing`, `/licensing/brands`, `/licensing/gallery`, `/licensing/apply`, `/licensing/faq` | Brand licensing studio (phased). |
| `/admin/contests`, `/admin/contests/[id]`, `/admin/contests/judging`, `/admin/licensing` | Administration. |
| `/api/contests/vote`, `/api/contests/entries`, `/api/contests/upload`, `/api/cron/contests` | JSON endpoints. |

### Proposed collections

```
contests          { id, kind: "vote"|"invention", title, status: "draft"|"open"|"closed"|"selected",
                    opensAt, closesAt, selectionAt, rulesVersion, winnerCount, createdAt, updatedAt }
contestEntrants   { id, contestId, playerId?, email, emailVerifiedAt, visitorHash, country,
                    ageBracket, consentRef?, disqualified, disqualifiedReason?, createdAt }
                    unique: (contestId, entrantKey)
contestVotes      { id, contestId, entrantId, boardId, createdAt, ip hash, userAgentHash }
                    unique: (contestId, entrantId)
contestSubmissions{ id, contestId, entrantId, gameName, category, players, concept, rules,
                    pieces, printing, assetIds[], ipDeclaration, status, scores[], totalScore,
                    createdAt, updatedAt }
contestDraws      { id, contestId, sealedAt, poolSize, poolHash, winners[], method, rulesVersion }
licensingBrands   { id, slug, name, category, status, isPublic, assets[], createdAt }
licensingConcepts { id, brandId, index, title, description, media[], licensingStatus, votes }
licensingInquiries{ id, brandId?, name, company, email, role, interests[], message, stage, createdAt }
```

`contestDraws.poolHash` is a SHA-256 of the sorted eligible-entrant list at seal time, so the draw
can be audited against the exact pool that existed when it ran.

---

## 3. Phases

### Phase 0 — Stabilise (blocking, ~0.5 day)
**Tasks:** commit the 154 outstanding changes in reviewed groups; run `npm run typecheck`,
`npm run test:rules`, `npm run build` and record the baseline; confirm `/shop` catalog + images are
reseeded on the deployment; archive or delete the stale `site/` directory and fix the README's
October 2026 date.
**Deliverable:** a clean tree and a known-good baseline.
**Acceptance:** `git status` clean; build green; baseline recorded in the Progress document.

### Phase 1 — Spherical showcase and contest visibility (P0, ~2–3 days)
**Depends on:** Phase 0.
**Tasks:** audit every board image and illustration for square-board artwork and replace or remove it;
confirm all boards from `lib/games/catalog.ts` and `/shop` appear in the public collection; build the
home-page contest band (replacing the Giveaway band, pending **Q1**) above the fold; add **Contests**
to the main navigation and the mobile drawer; build `/contests` as a static hub with the shared
countdown wired to the configurable campaign-end value (hidden while unset, per **Q3**).
**Deliverable:** a visitor landing on the site sees the two contests without scrolling and can reach
a hub that explains them.
**Acceptance:** contest band renders above the fold at 375 px and at desktop widths; nav entry present
in both menus; no square-board imagery remains; countdown absent — not zeroed — while the end date is unset.

### Phase 2 — The two contest experiences (P1, ~6–9 days)
**Depends on:** Phase 1; **Q3**, **Q9** for rules copy.
**Tasks:** `lib/contests/` + the four collections; `enter-contest` capability in the trust policy;
entrant registration with email verification; board gallery and one-vote-per-entrant voting with
duplicate prevention (unique index + visitor hash + verified email); live per-board and contest-wide
counters; the invention entry form with all brief-specified fields, direct-to-Blob uploads and the IP
declaration; `/contests/rules` rendered from a versioned Markdown file under `content/`.
**Deliverable:** both contests accept real, verified, de-duplicated entries.
**Acceptance:** a second vote from the same entrant is rejected at the database level, not only in UI;
counters match a direct collection count; an invention submission persists every field plus its
uploaded files; rules page states the random-draw mechanic, never "first 50"; forms have working
validation, loading, error, empty and success states; the whole flow works on a phone.

### Phase 3 — Contest administration and winner selection (P1, ~4–6 days)
**Depends on:** Phase 2.
**Tasks:** `/admin/contests` — set the shared close date, open/close, disqualify, export; the judging
dashboard with the six published criteria and per-judge scoring; contest sealing that snapshots and
hashes the pool; the generalised N-winner draw (50 for the vote contest) writing a `contestDraws`
audit row; selection scheduled for close + 15 days via an idempotent cron route plus a manual admin
trigger; winner notification emails; `/contests/winners`.
**Deliverable:** an operational contest system that can be closed, judged, drawn and audited.
**Acceptance:** the draw is reproducible as an audit (same pool hash, documented method), produces
exactly 50 distinct winners from the full eligible pool, and is refused if the contest is not closed;
running the cron twice selects once; every state change writes an audit-log row.

### Phase 4 — Educational outreach and promotional resources (P2, ~3–4 days)
**Depends on:** Phase 2 (the campaign begins when the contests are live); **Q2** for the flyer/video.
**Tasks:** `/schools`; `public/downloads/` with the Student Innovation Challenge letter, the contest
flyer and the promotional image, plus a download manifest showing titles and file sizes; the outreach
email subject + body as a reviewed template in the admin Emails surface — **prepared, not auto-sent**;
contest promotional video published to the video gallery and embedded on `/contests`; parental-consent
and privacy copy on the student path.
**Deliverable:** a school leader can read the programme, download the letter and flyer, and share it.
**Acceptance:** every download resolves and is the correct file; no email is sent by any automated
path; the 516-contact list is treated as a manual, operator-triggered campaign only; student copy
states the consent requirement; no commercial Kickstarter solicitation on the student path.

### Phase 5 — Influencer two-video board programme (P2, ~5–7 days)
**Depends on:** Phase 0; **Q5**, **Q6**.
**Tasks:** `/influencers/boards` explaining the deal; application capturing platform, profile URL,
follower count, **board selection** and the disclosure agreement; admin approval; creator dashboard
showing the seven-step state machine (approved → board selected → video 1 approved → boosting →
awaiting fulfilment → video 2 → boosting); video-link submission and review reusing
`lib/creator-kingdom/post-verification.ts`; asset library; referral tracking; fulfilment tracking.
**Deliverable:** a working creator partnership portal that does not disturb Creator Kingdom credits.
**Acceptance:** video 2 cannot be submitted before fulfilment is recorded; existing creators keep
their balances and tiers; the gifted-product disclosure is a recorded, versioned acceptance;
no page promises a delivery date that has not been confirmed.

### Phase 6 — Sponsorship and the 20-video campaign (P2, ~1–2 days)
**Tasks:** add "three game boards of your choice" to the $1,500 Official Annual Sponsorship benefit
list in `lib/sponsorship.ts`, the sponsorship page, the band and the sponsor email templates; record
the board selection against the sponsorship record so fulfilment knows what to ship; organise the 20
videos as a campaign in `lib/videos.ts` with a publishing order and chapters.
**Deliverable:** updated sponsorship offer and an organised video campaign.
**Acceptance:** the three-board benefit appears everywhere the package is described, with no other
benefit lost; sponsor board choices are captured and visible to fulfilment.

### Phase 7 — Brand Licensing & Innovation Studio, public shell (P3, ~6–8 days)
**Depends on:** **Q7**. Does not start until it is answered.
**Tasks:** `/licensing` homepage with the IP notice; category taxonomy; brand directory with search;
brand showcase page with up to ten concept slots; concept gallery; interest/voting collection;
licensing inquiry form; brand representative application; `/admin/licensing` with the seven-stage
pipeline and per-concept licensing status.
**Deliverable:** a public licensing showcase populated per the Q7 answer, plus admin pipeline.
**Acceptance:** every concept carries an explicit status; nothing is purchasable; the IP notice is on
every public licensing page; if Q7 was answered "generic only", no third-party mark appears publicly.

### Phase 8 — Advanced portal features (P4)
Private brand dashboards, concept approval workflows, royalty and territory records, expanded
analytics, creator leaderboards and badges, AI-assisted concept drafting with human approval.

### Phase 9 — QA, security and production readiness (runs per phase, plus a final pass)
Regression over the existing platform; vote-integrity and duplicate-prevention tests; upload
validation and access control; draw reproducibility; responsive passes at 375/768/1280;
accessibility; metadata; rate limiting on public contest endpoints; a privacy review of entrant and
student data.

---

## 4. Dependency map

```
Phase 0 ──┬── Phase 1 ── Phase 2 ── Phase 3 ── Phase 4
          │                          └── Phase 9 (per-phase QA)
          ├── Phase 5 (parallel, needs Q5/Q6)
          ├── Phase 6 (parallel, independent)
          └── Phase 7 (gated on Q7) ── Phase 8
```

Phases 5 and 6 touch different files from 1–3 and can run in parallel if a second pair of hands exists.

---

## 5. Priorities

| Priority | Contents |
|---|---|
| **P0** | Phase 0, Phase 1 — the client's most emphatic instruction is that the contests are visible the moment the site opens. |
| **P1** | Phases 2 and 3 — the contests must actually work and must be auditable before they are promoted. |
| **P2** | Phases 4, 5, 6 — outreach, influencers, sponsorship. |
| **P3** | Phase 7 — licensing studio public shell. |
| **P4** | Phase 8 — advanced portals and automation. |

## 6. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Campaign end date unknown (Q3) | Contest close, countdown and +15-day selection are all undefined | One configurable value; public countdown hidden until set; nothing guessed |
| Supplied video/flyer state the superseded first-50 rule (Q2) | Contradicts the official rules in public | Hold or correct the assets; official rules are authoritative on-site |
| Three prize promotions live at once (Q1) | Visitor confusion, heavier legal surface | Pause the giveaway while the contests run |
| Naming real brands on `/licensing` (Q7) | Trademark / right-of-publicity exposure | Public portal generic-only unless counsel clears otherwise |
| Shipping charged to prize winners (Q4) | Changes the promotional-law analysis | Default to no charge; build it configurable |
| Uncommitted work (154 paths) | Total loss of the November platform build | Phase 0 |
| Student data | Privacy exposure | Consent gate, minimal fields, no commercial solicitation on the student path |
