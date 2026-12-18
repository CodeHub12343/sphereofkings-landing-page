# Sphere of Kings — Codebase Audit

**Date of audit:** 16 December 2026
**Branch inspected:** `shop-new-logo-cards-rebrand`
**Last commit inspected:** `674cd23` — "Launch date: move Kickstarter campaign to January 19, 2027 site-wide" (2026-12-04)
**Method:** direct inspection of the repository working tree. Nothing in this document is inferred from
an earlier planning document; where an earlier document conflicts with the code, the code wins.

> **Scope note.** This audit covers the application. It does **not** claim to have reviewed:
> the external ChatGPT share links referenced in the client conversation (not accessible from here),
> the supplied `.mp4` promotional clip under `C:\Users\HP\Music\`, the 516-contact educational CSV
> (not present in the repository), or the live production deployment. Those are listed as
> *unavailable evidence* in [§10](#10-unavailable-evidence).

---

## 1. Repository overview

Two applications live in one repository.

| Path | What it is | Status |
|---|---|---|
| `site/` | The original **static** pre-launch landing page (vanilla HTML/CSS/JS, Formspree form, Cloudinary video). | Legacy. Superseded by `nextjs/`. Still committed; README still describes it as *the* site and still names an **October 19, 2026** launch date. |
| `nextjs/` | The real product: a Next.js 15 App Router application — commerce, marketing, a full digital gaming platform, creator/affiliate/sponsor portals, and an admin console. | **This is the live application.** |
| `content/` | Owner-facing source of truth in Markdown: game rules, ADRs, child-safety policy, pending decisions. | Active. |
| `docs/` | Operator, investor and planning documentation. | Active, partly stale. |
| `video/`, `SOK_*`, `Sphere_of_Kings_Kickstarter_Rewards/` | Large binary asset drops (reward images, campaign videos, Jellop packages). | Working material, mostly untracked. |

**Architectural shape:** a single Next.js monolith. Server Components + server actions do the writing;
API route handlers exist where a non-form client (the game client, webhooks, uploads) needs JSON.
MongoDB Atlas is the only database. There is no separate backend service, no queue and no worker.

---

## 2. Technology stack (as actually found)

| Layer | Technology | Evidence |
|---|---|---|
| Framework | Next.js `^15.1`, React 19, App Router | `nextjs/package.json` |
| Language | TypeScript 5.6 | `tsconfig.json`; `npm run typecheck` exists |
| Styling | `styled-components` 6.1.13 + SSR registry | `lib/StyledRegistry.tsx`, `lib/GlobalStyle.tsx` |
| Database | MongoDB (`mongodb@6.21`), ~31 collection modules | `lib/db/collections/*` |
| Payments | Stripe 17 + Payment Element, webhook at `/api/stripe/webhook` | `lib/stripe/*` |
| Email | Resend via raw `fetch`; React table-based templates | `lib/email/send.ts`, `components/emails/*` |
| Realtime | Pusher (channels) + WebRTC signalling for video calls | `lib/realtime/*`, `lib/video/*` |
| 3D | `three` 0.186 + `@react-three/fiber` + `drei` | board rendering, sphere preview |
| File storage | Vercel Blob, **optional** — falls back to inline data URLs | `lib/blob.ts` |
| Identity | Persona (webhook + reconcile + simulate routes) | `lib/verification/*` |
| Auth | scrypt password hashing + HMAC-signed stateless cookies; separate kinds for admin / affiliate / sponsor / player | `lib/auth/*` |
| Hosting | Vercel (serverless + edge middleware) | `middleware.ts`, Blob/Stripe config |
| Tests | Node/tsx conformance + smoke scripts, Playwright installed | `npm run test:rules`, `scripts/*.mjs` |

---

## 3. Existing functionality

### 3.1 Marketing site
Home (`app/page.tsx`) composes: Hero → **GiveawayBand** → PlayGamesBand → CreateAndEarnBand →
KingdomCollection → Features → Story → CompanyBand → Showcase → Video → BecomeKingdom →
**SponsorshipBand** → Tiers → Countdown → Donate → Contact → Footer.
Supporting pages: `/our-story`, `/company`, `/mission`, `/how-to-play`, `/videos`, `/blog`, `/donate`.

### 3.2 Commerce
`/shop` mirrors **all 30 Kickstarter reward tiers** as products (`lib/products.ts`, persisted to Mongo
via `lib/db/collections/products.ts`). Kickstarter-only mode: cards route to the campaign rather than
to checkout. Cart, checkout, Stripe Payment Element, order confirmation, fulfillment and an admin
order pipeline all exist. Wholesale + EDI (850/855/856/810) exist. Print-on-demand merch exists.

### 3.3 Digital gaming platform
Player accounts with Glicko-2 ratings; Royal Checkers and Imperial Kings playable in 2D and on a
rotatable 3D sphere; AI opponents; online matches, invites, matchmaking, in-match chat, spectating,
replays; a spherical-puzzle engine with timed runs and leaderboards; tournaments with brackets;
messaging, notifications, achievements, public profiles, Champions page.
`lib/games/catalog.ts` is the single registry of **13 titles** with honest `playable | planned |
physical-only` status.

### 3.4 Trust & safety
`lib/trust/policy.ts` is one capability gate for the whole product (`sign-in`, `play-online`, `chat`,
`video-call`, `enter-paid-tournament`, `receive-prize`, `publish-creation`, …), composing age +
parental consent + identity verification + live sanctions. Sanctions are enforced at session level.
Reporting, appeals, moderation queues and an audit log exist.

### 3.5 Creation Station
Design-your-own-sphere studio with AI chat/suggestions, 3D preview, live quoting, drafts, production
orders, a creator marketplace with **publishing, voting and royalties**, and a paint-your-own flow.
Uploads go through `/api/creation-station/upload` with text moderation and Blob storage.

### 3.6 Partner programs
| Program | Route | What it actually is |
|---|---|---|
| Creator Kingdom | `/influencers`, `/influencers/apply`, `/influencers/dashboard`, `/creators` | A **credits** program: apply → accept assignments scaled to follower tier → submit post links → admin verifies → earn 500 Creator Credits → redeem credits for products from a reward catalog. |
| Affiliate | `/affiliate/*`, `/r/[code]` | Referral attribution, tiers, payouts, QR poster. |
| Sponsorship | `/sponsorship`, `/sponsor/*`, `/admin/sponsorships` | One public offer: **$1,500/yr Official Annual Sponsorship** (`lib/sponsorship.ts`), plus an Investment Partners page. Payable on site; magic-link sponsor dashboard. |
| Designer licensing | `/license`, `/license/apply`, `/admin/license-applications` | A **designer** licensing marketplace: a person licenses *their own* sphere design to Sphere of Kings for a $5,000 submission fee and 10→15% commission. Flag-gated OFF pending counsel. |
| Royal Sphere Giveaway | `/sweepstakes`, `/admin/sweepstakes` | Referral sweepstakes with counsel-approved rules v1.0 (2026-10-20), free AMOE, deterministic 50-qualifier selection and a `crypto.randomBytes` draw of one winner per 100 entrants. |

### 3.7 Admin console
34 surfaces, including Orders, Fulfillment, Products, Finance, Analytics, Subscribers (with a
consented broadcast behind a confirm-by-count guard), Emails, Affiliates, Creators, Sponsorships,
Tournaments, Trust (appeals/sanctions/calls), Reports, Sweepstakes, Licensing applications, EDI,
Wholesale, Experiments, Audit.

---

## 4. Feature-status matrix — the new client brief vs. what exists

Legend: **✅ exists** · **◐ partial / different shape** · **❌ missing** · **⚠ conflicts with existing feature**

| # | Requested | Status | Evidence / gap |
|---|---|---|---|
| A1 | All game boards visible on main site | ✅ | `/shop` = 30 reward tiers; `lib/games/catalog.ts` = 13 titles; `KingdomCollection` on home. |
| A2 | Only spherical imagery, no square boards | ◐ | All product art under `public/images/products/` is sphere art; no square-board asset found. **Needs a visual pass to confirm**, including the Showcase and How-to-Play diagrams. |
| A3 | Contest visible immediately on open + in nav | ❌ | Home band and nav currently point at the **Giveaway**, not a contest. |
| B | Game-board **voting contest** (register, 1 verified vote, per-board counters, totals, timestamps, fraud prevention, closure, audit) | ❌ | No contest/vote domain. Closest reusable: `creation-designs.marketplaceVotes` (a simple counter, no eligibility/dedupe), and the sweepstakes verification + draw engine. |
| C | **Invention challenge** (submission form, file uploads, IP declaration, judging, winners) | ❌ | No submission domain. Reusable: `creation-station/upload`, `creation-assets`, text moderation, admin review patterns. |
| D | Contest administration (shared configurable close date, +15-day selection, random 50, 10 invention winners, audit records) | ◐ | The *mechanics* exist in `lib/sweepstakes.ts` (deterministic qualification + unbiased draw + round sealing). The scheduling, the shared date and the two-contest shape do not. |
| E | Influencer portal: **2 videos → 1 free board of their choice** | ⚠ ◐ | `/influencers` exists but is a **different deal** (credits-for-assignments). Board *selection* at application time, the two-video sequence, boosting state and fulfilment-gated second video are all absent. Reusable: creator records, social accounts, post verification, shipments, admin approval. |
| F | Educational outreach (challenge letter download, flyer download, info page, email body/subject, 516 leads) | ❌ | No downloads directory, no education page. Reusable: Resend + templates + consented subscriber broadcast. The CSV is not in the repo. |
| G | Promotional video system (contest video, 20-video campaign) | ◐ | `/videos` gallery exists (`lib/videos.ts`, Cloudinary-hosted). No campaign organisation, no contest video wired, supplied clips are local files only. |
| H | Sponsorship: add **three sponsor-selected game boards** | ◐ | `lib/sponsorship.ts` holds the benefit list — a content change, plus a fulfilment question. |
| I | **Brand** Licensing & Innovation Studio at `/licensing` (brand directory, 10 concepts/brand, voting, inquiries, brand dashboard, admin pipeline) | ❌ ⚠ | `/license` is the **opposite direction** (inbound designer licensing). A separate `/licensing` domain is needed; the two must not be conflated in navigation. |

---

## 5. Reusable components (build on these, do not duplicate)

1. **`lib/sweepstakes.ts`** — published, auditable qualification + unbiased random draw. The 50-winner
   random selection the client asked for is this engine with a different input set.
2. **`lib/db/collections/referrals.ts`** — verified-entry model, visitor hashing, anti-self-referral,
   AMOE events. This is the fraud-prevention layer a voting contest needs.
3. **`lib/trust/policy.ts`** — one gate for eligibility (age, parental consent, verification, sanctions).
   Contest entry, student participation and prize receipt should all ask it rather than re-deriving rules.
4. **`components/feature/FeaturePage` + `primitives`** — the standard page shell every portal page uses.
5. **Creator stack** (`lib/db/collections/creators.ts`, `creator-assignments.ts`, `creator-credits.ts`,
   `lib/creator-kingdom/post-verification.ts`) — application → approval → post submission → verification
   → fulfilment is already modelled.
6. **Upload stack** (`/api/creation-station/upload`, `creation-assets`, `lib/blob.ts`, moderation).
7. **Email stack** (`lib/email/send.ts` + `components/emails/shell.tsx`) and the consented broadcast guard.
8. **Admin shell** (`app/admin/layout.tsx`, `AdminHeader`) and the pervasive append-only audit log.
9. **`lib/feature-flags.ts`** — the established way to ship a surface dark pending legal sign-off.

---

## 6. Technical problems and risks found

| # | Finding | Severity | Detail |
|---|---|---|---|
| 1 | **154 uncommitted changes in the working tree** | **High** | `git status` shows 55 modified + 99 untracked paths, including the whole 25-Nov platform build documentation and content rules. A machine failure loses it. Nothing in this roadmap should start before this is committed. |
| 2 | TypeScript and ESLint errors do not block the build | Medium | `next.config.ts` ignores both. `npm run typecheck` is a manual gate only. |
| 3 | Two competing "licensing" concepts | Medium | `/license` (designer→SOK) vs. the requested `/licensing` (brand→SOK). Shipping both without clear naming will confuse visitors and the admin team. |
| 4 | Two competing "influencer" deals | Medium | Credits-for-assignments (live) vs. two-videos-for-one-board (requested). One must be retired, or they must be presented as distinct tracks. |
| 5 | The legacy `site/` directory still ships an October 19, 2026 launch date | Low | Stale and contradicts the site. Candidate for deletion or an explicit "archived" note. |
| 6 | Blob storage is optional; uploads silently fall back to inline data URLs | Medium | Acceptable for small avatars, **not** acceptable for contest submission sketches/STL files. `BLOB_READ_WRITE_TOKEN` must be required before the invention challenge opens. |
| 7 | No background scheduler | Medium | Contest closure and "+15 days" winner selection need either a Vercel Cron entry or an admin-triggered action. Today every state change is request-driven. |
| 8 | No analytics/observability beyond `console.error` and a local analytics route | Low | Participation counters will be the first public-facing numbers; they need to be right. |
| 9 | Product catalog lives in Mongo, seeded from `lib/products.ts` | Low (operational) | A catalog or image change is **not** live until `scripts/reseed-products.mjs` runs against the deployment. |

---

## 7. Implementation constraints

- **Serverless, no persistent process.** Anything periodic must be a cron-invoked route or an admin action.
- **Mongo is schemaless but index-managed** via `ensure*Indexes()` helpers called from pages/routes.
  New collections must follow that pattern.
- **styled-components only.** No Tailwind, no CSS modules. New UI must use the feature primitives.
- **Vercel body limits** apply to the data-URL upload pattern; large design files need a direct-to-Blob upload.
- **Everything money-adjacent is gated** on identity verification through the trust layer. A contest that
  ships a prize inherits that gate (`receive-prize`).

---

## 8. Incomplete / dark features

| Feature | State |
|---|---|
| Paid tournaments | Built, flag OFF pending ADR-0003 legal review. |
| Video calling | Built, flag OFF pending a child-safety A/V policy. |
| Designer licensing marketplace | Built, flag OFF pending counsel sign-off on the agreement + NDA. |
| Custom-image spheres | Flag OFF pending an image-moderation integration. |
| Public activity feed | Flag OFF. |
| AI video rendering / narration | Flag OFF, deferred on demand data. |
| Six standalone game titles (Takeover, Risk It All, Strateosphere, MindSphere Quest, Marble Conquest, Marble Maze) | Sold on `/shop`, `status: "planned"` on `/play`. Honest, but not playable. |

---

## 9. SEO, accessibility, performance, responsiveness

- Metadata is set per route via the App Router `metadata` export; most new feature pages have it.
- A manual a11y pass exists (`scripts/a11y-audit.mjs`); no automated gate in CI.
- The shop and game screens have had explicit mobile work (two cards per row; sideways-phone game layout).
  Newer feature pages inherit `FeaturePage` and are fluid, but have not been tested at phone widths.
- No Meta Pixel / GA, per the legacy README TODO; `lib/analytics.ts` + `/api/analytics` are first-party.

---

## 10. Unavailable evidence

These were referenced in the brief and could **not** be reviewed:

1. `Pasted text.txt` / `Pasted text (2).txt` — not present in the repository. Their content appears to
   have been supplied inline in the brief instead; the repository's own conversation log is
   `chat (2).md`, which ends **12 November 2026** and therefore predates every contest instruction.
2. The ChatGPT share links in the conversation log — external, not fetched.
3. `C:\Users\HP\Music\WhatsApp Video 2026-12-12 at 5.01.01 PM.mp4` — outside the project folder, not inspected.
4. The 516-contact educational leads CSV — not in the repository.
5. The three flyer images supplied with the brief — provided as prompt images, not as files in the
   repository; they are not yet available to the application as downloadable assets.
6. The live production deployment at sphereofkings.com — not inspected; all statements here are about
   the code on this branch.
