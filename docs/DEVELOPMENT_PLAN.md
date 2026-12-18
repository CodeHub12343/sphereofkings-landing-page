# Sphere of Kings — Development Plan & Progress Report

| | |
|---|---|
| **Platform** | Sphere of Kings 7-in-1 website, shop, game app and partner portals (`sphereofkings.com`) |
| **Prepared for** | James Bowser, Founder — Creative Design Networks |
| **Prepared by** | Lead Developer |
| **Report date** | 13 November 2026 |
| **Basis** | (1) Line-by-line review of the project code, 13 Oct – 13 Nov 2026 (60 recorded change-sets); (2) all of James's WhatsApp instructions about Sphere of Kings, 20 May – 12 Nov 2026 |
| **Scope** | Sphere of Kings only. HonestNeed, Street Serves, Creative Design Networks' own site and other platforms are **not** covered here, except where they share something with this one. |

> **How to read this report.** You do not need to be technical. Section 0 explains every technical word used. Each section starts with a plain-English summary. Where a status says **"Requires verification"**, the code for it exists, but it can only be confirmed by a real-world test (a real card payment, a real email, a real phone). Nothing in this report is claimed as "working" just because a page or button exists.

---

## 0. Plain-English Glossary

| Term | What it means for you |
|---|---|
| **Codebase** | All the written instructions that make the website and game work. |
| **Frontend / Backend** | Frontend = what visitors see and tap. Backend = the behind-the-scenes part that saves data, takes payments and sends emails. |
| **Next.js / React / TypeScript** | The software tools the site is built with. Standard, widely used, easy to hire developers for. |
| **Database (MongoDB)** | The filing cabinet where accounts, orders, subscribers, sponsors and game results are stored. |
| **Hosting** | The company that keeps the site online 24/7. |
| **Stripe** | The company that takes card payments for us. Money goes from the customer's card to your bank through Stripe. |
| **Webhook** | An automatic message Stripe sends our site when a payment succeeds, so the order or sponsorship updates by itself. |
| **API / integration** | A connection between our site and another company's service (Stripe, email, etc.). |
| **Resend** | The service that actually sends our emails (confirmations, sponsor invites, broadcasts). |
| **Pusher** | A service that makes online games update instantly for both players, like a live phone line between them. |
| **Environment variables ("env vars")** | Private settings (keys and passwords) stored on the server, never in public. Many features stay *switched off* until these are filled in. |
| **Feature flag** | An on/off switch for a feature so it can be turned on without rebuilding the site. |
| **Mock / stub / placeholder** | A pretend version that looks real but doesn't do the real job yet. |
| **Static inspection** | Reading the code without running it. It tells us what was built, not whether it works under real use. |
| **Staging** | A private copy of the site used to test before changing the live one. |
| **EDI** | The computer-to-computer ordering system big retailers (Walmart, Target, etc.) use to send purchase orders. |
| **Technical debt** | Shortcuts taken to move fast that should be tidied up later. |
| **MVP** | Minimum Viable Product — the smallest version that is useful and sellable. |

---

## 1. Executive Summary

**What this platform is.** Sphere of Kings is the online home of your 360° spherical board game. Today it does five jobs: (1) promotes and collects subscribers for the **Kickstarter campaign**; (2) sells **sponsorships** to businesses; (3) recruits **affiliates, wholesale buyers and influencers**; (4) runs a **playable digital version** of the game (browser and phone); and (5) gives you an **admin back-office** to run all of it.

**Where we are.** The platform is far past a "landing page". In one month the project grew from a single-page countdown (13 Oct) to a 97-page application with 65 backend endpoints, 28 admin screens and 28 data collections. The code is the primary source of truth and it confirms:

| Area | Position |
|---|---|
| Kickstarter landing + countdown + subscriber counter + email sign-up | Built. Kickstarter-only mode applied on 29–30 Oct as instructed. |
| $5,000 Premier Sponsorship (10 slots), payment, sponsor portal, waitlist, Investment Partners inquiry | Built end-to-end in code. Needs a live-payment test. |
| Affiliate program (links, commissions, custom rates, payout requests, printable QR poster) | Built. Payouts are paid manually by you. Never tested with a real sale. |
| Wholesale quotes, wholesale checkout links, EDI-ready foundation | Quotes built. EDI is a demo/mock only — no real retailer connection. |
| Digital game: Royal Checkers & Imperial Kings (vs computer, vs players, flat + 3D sphere, rankings, puzzles, tournaments, chat, replays) | Built. Real-time play needs Pusher account to be live-verified. 2 of 7 modes are digital by design. |
| Creation Station (custom sphere designer), Creator Kingdom (influencers), Designer Licensing, Giveaway | Built to different depths. Licensing is **switched off** pending legal sign-off. Creation Station pricing/AI/validation are placeholders. |
| Admin back-office (orders, finance, subscribers, emails, sponsors, affiliates, wholesale, EDI, tournaments, blog, moderation, audit log) | Built. Multi-user with roles. |

**The five most important outstanding items** (detail in Sections 6 and 12):

1. **Go-live verification of everything that depends on outside accounts** (Stripe live mode, email domain, database, Kickstarter link, game real-time). Many features are built but silent until these private settings are filled in and tested.
2. **Security hardening before traffic arrives** — no login-attempt limits or spam throttling exist; code-quality checks are currently switched off (34 hidden errors).
3. **Business rules that conflict or are undefined** — launch date, licensing percentages, paid tournaments, $2.99 game access, sponsorship guarantees (Section 13).
4. **Stale "Christmas / December 1" wording** still inside emails, checkout and packing slips that contradicts Kickstarter-only mode.
5. **Features you asked for that don't exist yet**: website-visitor counter, $100 seller sample offer, reward delivery dates on the site, Google/Meta tracking, social-media auto-posting, live video streaming, $2.99 game access.

**Long-term direction.** Kickstarter first → open the store after the campaign → grow the digital game (more modes, paid features, tournaments) → licensing and custom-sphere manufacturing → scale the catalogue to 1,000+ then 10,000 products → connect to retailers through EDI. Each step is gated by a decision or funding noted below.

---

## 2. Platform Overview and Objectives

### 2.1 What it does
A single website that serves as: brand site and Kickstarter funnel, reward catalogue, sponsor sales page, partner/affiliate hub, play-in-browser game, and operations dashboard.

### 2.2 Who uses it

| User group | What they do | Where |
|---|---|---|
| Visitors / prospective backers | Watch video, view rewards, subscribe, click through to Kickstarter | Home, Rewards (`/shop`), Countdown |
| Players (13+; under-18 need parental consent) | Play, rank, chat, enter tournaments, make puzzles/designs | `/play`, `/matches`, `/puzzles`, `/tournaments`, `/me` |
| Business sponsors | Reserve a $5,000 slot, pay, track delivery | `/sponsorship`, `/sponsor` |
| Investment partners | Enquire about dividend-style partnerships | `/sponsorship/investment-partners` |
| Affiliates / sales people | Get a link & QR poster, track commission, request payout | `/affiliate` |
| Wholesale / retail buyers | Request quotes, check out via approved link | `/wholesale` |
| Influencers / creators | Apply, accept campaigns, submit posts, earn credits | `/influencers` |
| Designers | Apply to license a custom puzzle design | `/license` (currently closed) |
| Staff (owner, finance, support, fulfilment) | Run the business | `/admin` |

### 2.3 Business model (as defined by James)
- **Kickstarter pledges** are the only sales channel right now (instruction 29 Oct: *"all sales currently to go only through Kickstarter"*).
- **Sponsorship**: one flat $5,000 package, 10 slots (decision 11 Nov).
- **Affiliate / wholesale**: commission and volume discounts (5%–30% automatic, 40% by call, 17 Oct).
- **Licensing**: $5,000 submission + commission (20 Oct; later percentages discussed — see Section 13).
- **Digital game**: free to play today; $2.99 access, paid tournaments and pro features have been asked about but not decided.
- **Mission**: 10% of proceeds to House of Rest (11 Nov). Public `/mission` page is live in code.

### 2.4 James's business objectives for this platform
Launch the Kickstarter successfully; collect subscribers and sponsors; sign sales people and toy/hobby stores; grow to 1,000+ then 10,000 products after Kickstarter; build a competitive digital game; secure investment (Shark-Ready Blueprint, Buybox, Due Diligence package); keep the business protected; move quickly.

---

## 3. Technical Architecture and Existing Infrastructure

| Layer | What is used | Plain-English note |
|---|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript 5.6, styled-components, Three.js (`@react-three/fiber`) for the 3D sphere | Modern, mainstream stack. |
| Backend | Next.js server actions and 65 API routes (`nextjs/app/api/**`) | No separate server needed. |
| Database | MongoDB via official driver (`lib/db/mongo.ts`), 28 collections (`lib/db/collections/*`) | **Falls back to local files if `MONGODB_URI` is empty** — files are lost on serverless hosting. Production must have Mongo set. |
| Admin login | Email-style accounts with hashed passwords (scrypt), signed session cookie, roles: owner / finance / support / fulfilment (`lib/auth`, `middleware.ts`) | Good foundation. No lockout after repeated wrong passwords. |
| Other logins | Separate sessions for players, affiliates, sponsors (magic-link email for sponsors) | |
| Payments | Stripe (`stripe` + Payment Element). Webhook verifies Stripe's signature (`app/api/stripe/webhook/route.ts`) and handles sponsorship, order, failure and refund events | Sponsorship, orders, parental-consent micro-charge and licensing fee all use it. |
| Email | Resend REST API (`lib/email/send.ts`), 11 branded templates plus a shared shell | Silently does nothing if `RESEND_API_KEY` is missing. |
| Real-time games | Pusher (`lib/realtime/pusher.ts`); falls back to polling if absent. Optional QStash scheduler for tournament timing | |
| File storage | Vercel Blob (`lib/blob.ts`) for uploads | |
| Safety | Perspective API text moderation with built-in word filter fallback; report button; parental-consent gates (`lib/moderation.ts`, `lib/safety-gates.ts`) | Image moderation is a placeholder. |
| Languages | English + Spanish only, ~40 phrases each (`lib/i18n`) | Most of the site is English-only. |
| Analytics | Home-made event log + `/admin/analytics`; optional Vercel Analytics | **No Google Analytics, Meta Pixel or Google Ads tags exist.** |
| Hosting | Code is written for Vercel (comments and `@vercel/*` packages). **No deployment config is in the project** — the live host and accounts must be confirmed. | Requires verification. |
| Static original | Earlier plain HTML version in `/site` and a 5.6 MB single-file copy | Superseded; keep as archive. |

### 3.1 Required private settings (names only — no values are recorded here)
`MONGODB_URI`, `SESSION_SECRET`, `ADMIN_USER/PASSWORD`, `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_KICKSTARTER_URL`, `SPONSORSHIP_NOTIFY_EMAIL`, `PUSHER_*` (4) + `NEXT_PUBLIC_PUSHER_*` (2), `QSTASH_*` (2), `BLOB_READ_WRITE_TOKEN`, `PERSPECTIVE_API_KEY`, `VISITOR_HASH_SALT`, `EDI_PROVIDER`, `EDI_WEBHOOK_SECRET`. Only about a third are documented in `.env.example`, so the example file should be completed.

### 3.2 Security, performance and scalability position

**Strengths:** password hashing is the correct kind; Stripe signature checked; sessions are signed; admin routes are gated by middleware; 89 places write to an audit log; safe defaults for minors; the prefetch bug that logged admins out was fixed on 21 Oct.

**Gaps found:**
- **No rate limiting** on public forms, sign-in or API routes (only some admin email actions). Open to spam, password guessing and email-abuse.
- **No automated tests.** There are about a dozen "smoke test" scripts in `nextjs/scripts` run by hand, but no automatic test suite.
- **Build safety is off.** `next.config.ts` ignores type and lint errors. A type check I ran shows **34 errors** (for example `components/shop/ProductCard.tsx`, `lib/cart.tsx`, `components/game/ImperialKingsBoard.tsx`). Some are cosmetic; some may hide real bugs.
- **No security headers** (Content-Security-Policy, etc.) and no documented backup or monitoring.
- **Scale:** fine for launch; 10,000 products and a 3-million-contact email list would need bulk import, search, pagination and a bulk-email service (Section 11).

---

## 4. Completed Development and Existing Functionality

Legend: ✅ Completed (code complete, workflow appears functional) · 🟡 Partially completed · 🔍 Requires verification · 🧪 Mock / placeholder

### 4.1 Marketing, Kickstarter funnel and brand

| Feature | Status | Evidence (under `nextjs/`) | Notes |
|---|---|---|---|
| Home page: hero, collection, features, story, showcase, video, countdown, contact | ✅ | `app/page.tsx`, `components/*` | |
| Countdown with days to 19 Nov 2026 | ✅ 🔍 | `components/Countdown.tsx`, `app/layout.tsx` | Date is hard-coded in 3+ places; see Decision D1. |
| Subscriber counter (real count, fake fallback removed 14 Oct) | ✅ | `components/SubscriberCounter.tsx`, `app/api/subscribers/count` | |
| Kickstarter button + "Back on Kickstarter" on every reward | ✅ 🔍 | `components/Hero.tsx`, `components/shop/ProductCard.tsx` | Falls back to `/#signup` if `NEXT_PUBLIC_KICKSTARTER_URL` is unset — confirm it is set on the live site. |
| Kickstarter-only mode (cart/checkout redirect, Christmas copy removed from pages) | ✅ | commit 30 Oct; `app/cart`, `app/checkout/page.tsx` | Residual old wording: see 5.3. |
| Reward catalogue (`/shop`, 18-item Kickstarter lineup, add-ons, colour picker, image uploader) | ✅ | `lib/products.ts`, `components/shop/*` | Admin can edit price/cap per item. |
| 20% site-wide discount shown as struck-through retail | ✅ | `lib/products.ts` | Added 22 Oct. Confirm it still matches Kickstarter pledge prices. |
| Email sign-up with double opt-in and unsubscribe | ✅ 🔍 | `app/subscribe/*`, `lib/store/subscribers-store.ts` | Needs live email test. |
| Contact form, footer, privacy/terms links | ✅ 🔍 | `components/Contact.tsx`, `components/Footer.tsx` | Confirm privacy/terms pages are final text. |
| Blog, video page, moderated comments | ✅ | `app/blog`, `app/videos`, `app/api/blog/*/comments` | |
| Mission page (10% to House of Rest) | ✅ | `app/mission`, `components/mission/MissionPage.tsx` | Sarah's Foundation / sfuganda removed; no leftovers in code. |
| Parent-company page (Creative Design Networks) | ✅ 🔍 | `app/company/page.tsx`, `components/CompanyBand.tsx` | Page states a **City of Modesto Business License**. James must confirm wording/details before public use. |
| Donate section (any amount) | ✅ 🔍 | `components/DonateSection.tsx`, `components/donate/DonationCard.tsx` | |
| Giveaway / sweepstakes with free entry (AMOE), draw engine | ✅ | `lib/sweepstakes.ts`, `app/sweepstakes`, `app/admin/sweepstakes` | Winner picked with secure random; rules published. |
| Languages EN/ES | 🟡 | `lib/i18n/*` | Only a few phrases translated. |

### 4.2 Sponsorship (revenue)

| Feature | Status | Evidence |
|---|---|---|
| Public page with single $5,000 Premier package, 10 slots, live availability | ✅ | `lib/sponsorship.ts`, `app/sponsorship/page.tsx` |
| Reservation → pending → Stripe payment → thank-you | ✅ 🔍 | `app/sponsorship/actions.ts`, `/pay/[ref]`, webhook |
| Over-sell protection (re-checks slots before reserving) | ✅ | `reserveSponsorshipAction` |
| Waitlist + "notify me" email | ✅ | `lib/db/collections/sponsorship-waitlist.ts` |
| Sponsor portal (magic-link sign-in, progress tracking) | ✅ 🔍 | `app/sponsor/*`, `lib/auth/sponsor-session.ts` |
| Admin sponsorship manager and sponsor editor | ✅ | `app/admin/sponsorships/*` |
| Sponsorship pitch / invite / broadcast email templates and bulk subscriber import | ✅ 🔍 | `app/admin/emails`, `components/emails/Sponsorship*` |
| Investment Partners inquiry portal (requested 4 Nov) | ✅ | `app/sponsorship/investment-partners` |

### 4.3 Sales channels

| Feature | Status | Evidence |
|---|---|---|
| Affiliate sign-up, approval, dashboard, referral links (`/r/CODE`), QR poster | ✅ 🔍 | `app/affiliate/*`, `app/r/[code]`, `components/affiliate/PosterPrint.tsx` |
| Commission tiers 5–30% **plus owner-set custom rate per person** (requested 22 Oct) | ✅ | `lib/affiliate-tiers.ts`, `app/admin/affiliates` |
| First-touch / last-touch attribution split, 30-day-style window, refund handling | ✅ 🔍 | `lib/db/collections/attributed-orders.ts` |
| Payout requests, admin approval, payout statement email | ✅ | `app/affiliate/payout`, `lib/db/collections/withdrawal-requests.ts` — **actual money is sent by hand (bank/PayPal)** |
| Wholesale: application → quote → approved price → one-click checkout link (7-day hold) | ✅ 🔍 | `app/wholesale`, `lib/store/quotes-store.ts`, `lib/wholesale-checkout.ts` |
| Automatic 5–30% wholesale bands | 🔍 | Described on the page, but I did **not** find band-calculation code; the working path is admin-approved quotes. |
| EDI (retailer purchase-order) foundation: partners, inbound webhook, 850/855/856/810 dashboard | 🧪 | `lib/edi/provider.ts` (mock default), `app/api/edi/webhook` — **no real EDI provider connected.** |
| Creator Kingdom (influencer application, assignments by follower size, post URL checks, credits, rewards, shipments) | ✅ 🔍 | `app/influencers`, `lib/creator-kingdom/*` — post verification is by link format only, not by checking the real platform. |

### 4.4 Digital game platform

| Feature | Status | Evidence |
|---|---|---|
| Royal Checkers & Imperial Kings rules engines (owner-signed rules) | ✅ | `lib/games/*/engine.ts`, `content/rules/*` |
| Computer opponent, Easy→Expert slider (1–100), runs in background so phones don't freeze | ✅ | `lib/games/*/ai.ts`, `ai-worker.ts` |
| Flat board and playable **3D sphere** | ✅ 🔍 | `components/game/SphereBoardView.tsx` |
| Accounts, profiles, Glicko-2 ratings, achievements, leaderboards (regional), champions page | ✅ | `lib/games/glicko2.ts`, `app/leaderboards`, `app/champions` |
| Online play: quick match, invite links, rematch, timers, chat, resign, watch links, replays | ✅ 🔍 | `app/api/matches/*`, `lib/realtime/match-engine.ts` — needs Pusher to be instant; otherwise slower polling. |
| Puzzles & daily puzzle (10 official) | ✅ | `lib/games/puzzles/official.ts`, `app/puzzles` |
| Tournaments (free entry, brackets, champions) | ✅ | `lib/tournaments/*`, `app/tournaments` — non-cash prizes by design |
| Phone-app feel (bottom nav, install to home screen, landscape mode) | ✅ 🔍 | `components/app/*`, `app/manifest.ts` |
| Child safety: age 13+, parental consent via $0.50 refunded card charge, messaging/leaderboard gates, reports, moderation queue | ✅ 🔍 | `lib/safety-gates.ts`, `app/consent/*`, `app/admin/reports`, ADR-0005/0006 |
| Sphere painter, 3D preview, custom-sphere orders ($149 placeholder) | 🟡 | `app/sphere/*`, `app/api/custom-spheres` |

### 4.5 Creation Station, licensing

| Feature | Status | Evidence |
|---|---|---|
| Creation Station: design, version history, marketplace, votes, orders, STL export | 🟡 🧪 | `app/sphere/creation-station`, `app/api/creation-station/*` |
| ↳ AI suggestions, AI chat, feasibility check | 🧪 | marked `stub: true` in `ai-suggest`, `ai-chat`, `validate` routes |
| ↳ Pricing | 🧪 | `lib/creation-station/pricing.ts` says "placeholders" |
| ↳ STL 3D-print file | 🧪 | `lib/creation-station/stl-export.ts` — "geometry stub", not the real mechanical model |
| Designer Licensing (apply, admin review, $5,000 fee request) | 🟡 | `app/license`, `lib/db/collections/licensing.ts` — **switched off**; agreement/NDA templates referenced as `/content/legal` **do not exist** |

### 4.6 Admin back-office (28 screens, role-based, audit-logged)
Overview, Orders & fulfilment (packing slips, carriers), Products (price approval, 1,000-unit cap), Finance (Stripe sync, expenses, monthly close, CSV export), Subscribers (import, resend, broadcast), Emails (templates, previews, test sends), Sponsorships, Affiliates & withdrawals, Wholesale, EDI, Tournaments, Blog, Creator command centre, Creation Station queue, Custom spheres, Licence applications, Reports/moderation, Sweepstakes, Analytics, A/B experiments, Audit log.

### 4.7 Investor documentation (non-code workstream)
`docs/investor-submission-v2/` holds the Master Blueprint, Shark-Ready Buybox, Due Diligence Questionnaire and 40+ registers. The Master Blueprint HTML in the working copy contains the 11 Nov "20% reinvest into Jellop marketing" addition; **these edited files and the new Due Diligence files are not yet saved to the project history, and the PDFs need regenerating and checking.**

---

## 5. Current Development Status

### 5.1 Overall position
**Feature-complete for a Kickstarter-period website; not yet production-proven.** The codebase has no recorded live test results, so every payment, email and real-time function is "built, awaiting verification".

### 5.2 Work in progress / awaiting verification

| Item | State |
|---|---|
| Investor documents (Blueprint, Buybox, DD questionnaire) | Edited but uncommitted; PDFs modified; final review pending |
| Kickstarter link & launch date | Date under review with Jellop (James, 11 Nov) |
| Live Stripe payment (sponsorship) | Code complete; no evidence of a live test |
| Affiliate first sale | Code complete; James asked on 22 Oct "has the affiliate program been tested?" — **no test evidence found** |
| Online multiplayer under real conditions | Needs Pusher + two real devices |

### 5.3 Known technical issues
1. **34 hidden type errors** (build checks disabled).
2. **Stale wording** contradicting Kickstarter-only mode: "Christmas Early Bird / Deliveries start December 1, 2026" in `components/emails/LaunchAnnouncement.tsx` (still sendable from admin), `components/checkout/CheckoutStepper.tsx`, `components/admin/PackingSlip.tsx`; `components/ChristmasPanel.tsx` still exists unused.
3. **Duplicate property bug** in `components/affiliate/AffiliateAuthedShell.tsx` (lines 180–181).
4. **Demo/sample data files** remain in `lib/sample-*.ts` (clearly labelled, but should be removed before an audit by investors).
5. **File-store fallback** — if Mongo is not set on the live host, data silently goes to temporary files and is lost.
6. **Sponsor promise risk**: the public page commits to "1,000,000 combined promotional views" with Jellop and PostcardMania. The code cannot measure or guarantee this; the written agreement and measurement method must exist before the first sponsor pays.
7. **Delivery-date mismatch**: the site has no mention of **21 June 2027** reward delivery (James, 5 Nov).

### 5.4 Outstanding integrations
Real EDI provider; social-media posting; Google/Meta tracking; image moderation (AWS Rekognition/Hive); manufacturing/print-farm partner; email list-warm-up & bulk-send service; accounting software.

---

## 6. Outstanding Tasks and Required Improvements

Priority: **C** Critical · **H** High · **M** Medium · **L** Low. Source: **J** = James asked · **D** = developer recommendation.

### 6.1 Launch-critical
| # | Task | Why | Pri | Src |
|---|---|---|---|---|
| T1 | Complete and test live configuration: Mongo, Stripe live keys + webhook, Resend + sender domain (SPF/DKIM), site URL, Kickstarter URL | Without these, payments, emails and data do not work or silently vanish | C | D |
| T2 | End-to-end tests with real money and real devices: sponsorship, affiliate sale, wholesale quote, signup email, consent charge, multiplayer | Nothing has been proven live | C | J (22 Oct) |
| T3 | Add rate limiting + sign-in lockout + security headers | Protects the site, your email reputation and the admin | C | J ("protect everything") |
| T4 | Turn build checks back on and fix the 34 errors | Prevents hidden bugs reaching customers | H | D |
| T5 | Remove stale Christmas / 1 Dec text; add 21 Jun 2027 delivery dates and digital-reward date | Consistency with Kickstarter and legal clarity | H | J (29 Oct, 5 Nov) |
| T6 | Confirm launch date everywhere (hard-coded in `layout.tsx`, `lib/sponsorship.ts`, countdown) and move it to one setting | Avoids showing two dates | H | J (11 Nov) |
| T7 | Backups, uptime monitoring, error alerts | Recover from mistakes; know when the site is down | H | D |
| T8 | Written sponsor agreement + measurement method for the 1M-view promise | Legal exposure | C | D |

### 6.2 Requested by James, not yet built
| # | Task | Why | Pri | Source |
|---|---|---|---|---|
| T9 | Show **number of website visitors** next to subscriber count | Social proof; asked 29 Sep | H | J |
| T10 | One-time **$100 sample offer** for sellers/affiliates | Lets sales people show product | M | J (18 Oct) |
| T11 | Google Ads / Meta Pixel / GA tags with consent banner | Marketing tracking; README TODO | H | J (20 Oct) |
| T12 | Monthly accounting pack (sales, fees, refunds, payouts) for the accountant | Finance screen exists; needs a clear monthly statement export | M | J (16 Oct) |
| T13 | Per-reward "backed" counters with 1,000 cap on public pages | Admin cap exists; public display after store reopens | M | J (16 Oct) |
| T14 | Fulfilment partner access (3D printer "Benjamin") | Partner needs a login to see and ship assigned orders | M | J (16 Oct) |
| T15 | Rules/how-to text for the remaining game modes | Needs James's directions | M | J (16 Oct) |
| T16 | Social **auto-posting** of site posts/videos and share buttons for all posts | Marketing automation | M | J (25 Sep) |
| T17 | **Live streaming + recording + saving + sharing** of games | "For $10k" scope request (30 Oct); replays/spectate exist, live video does not | M | J |
| T18 | Paid features: **$2.99 game access**, pro/exclusive features list | Revenue idea; needs decision | M | J (29 Oct) |
| T19 | Paid tournaments, **non-refundable** fees | Conflicts with legal ADR-0003; see D4 | L (blocked) | J (30 Oct) |
| T20 | Licensing portal completion: agreements, e-signature, fee, royalty reporting | Currently off; percentages unsettled | M (blocked) | J (20 Oct–3 Nov) |
| T21 | Catalogue growth to 1,000+ then 10,000 products | Needs bulk import, search, filters, pagination | M | J (11 Nov) |

### 6.3 Developer recommendations (not yet requested)
| # | Task | Why | Pri |
|---|---|---|---|
| T22 | Replace Creation Station placeholders (pricing, AI, STL) with real logic once the print partner's costs are known | Customers could be quoted wrong prices | M |
| T23 | Automatic tests for payments, sign-in and game rules | Safe changes as the team grows | M |
| T24 | Complete `.env.example` and write an operations handbook | Anyone can redeploy; continuity | M |
| T25 | Accessibility + mobile pass on admin tables and checkout | Usability | L |
| T26 | Remove sample data and the old static `/site` copy from active use | Cleanliness for investor review | L |
| T27 | Expand translations beyond EN/ES | International audience | L |

---

## 7. Client Requirements and Requested Features

Every Sphere of Kings instruction found in the conversations, mapped to the code. Dates are when James said it.

| ID | James's instruction | Status | Evidence / comment |
|---|---|---|---|
| R1 | Landing page to collect subscribers; countdown shows days and 19 Nov (13 Oct) | ✅ | Built; date to be reconfirmed (D1) |
| R2 | Subscriber counter on landing page and hero (14, 18 Oct) | ✅ | |
| R3 | Show **how many have viewed** the website (29 Sep) | 🟡 Not started publicly | Page views are logged internally only |
| R4 | Contact-us button; make text readable (14 Oct) | ✅ | |
| R5 | Use new **7-in-1** images everywhere, new logo (29 Sep, 12 Oct) | 🔍 | Cannot judge images by reading code; James to eyeball |
| R6 | Early-bird / Christmas special (16 Oct) → **removed**, Kickstarter-only (29 Oct) | ✅ | Residual text, T5 |
| R7 | Keep sponsorships on the site; no purchases until told (30 Oct) | ✅ | |
| R8 | Sponsorship: $3k/$10k (28 Oct) → **single $5,000 × 10** (11 Nov) | ✅ 🔍 | Live payment untested |
| R9 | Notify-me email if they don't buy sponsorship (28 Oct) | ✅ | Waitlist |
| R10 | Investment Partners portal (4 Nov) | ✅ | |
| R11 | 10% of proceeds to a charity; **House of Rest** not Sarah's Foundation; remove sfuganda.com (30 Oct, 11 Nov) | ✅ | Mission page; no leftovers |
| R12 | Affiliate sales portal with wholesale prices; sales links (16–17 Oct) | ✅ 🔍 | Untested with real sale |
| R13 | Wholesale scale 5–30%, 40% by call (17 Oct) | 🟡 🔍 | Quote system yes; automatic bands not found |
| R14 | Manual commission override per person (22 Oct) | ✅ | |
| R15 | Shop 8.5×11 printout with QR for toy stores (20 Oct) | ✅ 🔍 | Print-test needed |
| R16 | **$100 sample offer**, one per seller (18 Oct) | ❌ Not started | |
| R17 | Affiliate how-to video (22 Oct) | ❌ Not started in code | Content task |
| R18 | Counter of sales per product; cap 1,000 each (16 Oct) | 🟡 | Cap in admin; no public counter |
| R19 | Donation button, any amount (16 Oct) | ✅ | |
| R20 | Game directions for each mode (16–18 Oct) | 🟡 | Two digital modes written; others need James's text |
| R21 | Customers pick colours (2 board + handles), live preview, upload images, state print limits (25 Sep, 20 Oct) | 🟡 | Colour picker + sphere painter built; image rules/moderation off |
| R22 | Accounting info for monthly income on the site (16 Oct) | 🟡 | `/admin/finance` + CSV; needs statement pack |
| R23 | Fulfilment by 3D-printer partner (16 Oct) | 🟡 | Orders/fulfilment exist; no partner login |
| R24 | Digital game on the site; MVP with tournaments (24 Sep, 17 Oct) | ✅ 🔍 | 2 of 7 modes |
| R25 | Charge **$2.99** for game access (29 Oct) | ❌ | Decision D5 |
| R26 | Tournament fees non-refundable (30 Oct) | ❌ blocked | Conflicts with ADR-0003 |
| R27 | Live streaming/recording/saving/sharing (30 Oct) | 🟡 | Replays/spectating only |
| R28 | Video automation + share any post anywhere (25 Sep) | 🟡 | Sharing partly; auto-post not started |
| R29 | Customer-uploaded sphere → licence, $5,000, NDA, 10→15% (20 Oct) | 🟡 blocked | Flag off; templates missing |
| R30 | Prototype → licence, 50% net lifetime (29 Oct); 50/50 (1 Nov); **40% partner / 60% us** (3 Nov) | ❌ unclear | Decision D3 |
| R31 | Kickstarter rewards listed on site, delivery 21 Jun 2027 except digital & $5 (5 Nov) | 🟡 | Dates not on site |
| R32 | Early sign-ups: products to selected influencers by 27 Feb (5 Nov) | 🔍 | Creator Kingdom exists; date logic not found |
| R33 | Email all sign-ups about sales; pre-backer email approval (16, 20 Oct) | ✅ 🔍 | Broadcast tool built |
| R34 | Bulk email: 3 M Kickstarter backers, 1 B contacts (17 Oct) | ⚠️ See D7 | Compliance and capacity |
| R35 | Google Ads / marketing options (20 Oct) | ❌ | Tags absent |
| R36 | 1,000+ then 10,000 new products (11 Nov) | ❌ | Needs tooling |
| R37 | Stripe sale notification (20 Oct) | 🔍 | Stripe's own alert; confirm setting |
| R38 | Which Stripe account to use (16 Oct) | ❓ | Never answered in the record |
| R39 | Protect everything; constant security updates, see latest status anytime (26 Sep, 22 Oct) | 🟡 | Audit log, roles exist; gaps in 3.2 |
| R40 | Shark-Ready Blueprint/Buybox/DD updated with 20 k request & 20% reinvestment (11 Nov) | 🟡 | Edited, PDFs to regenerate |
| R41 | Submit to investors via NVCA list and questionnaires (11–12 Nov) | Outside code | Needs a named person (James asked "do we have a team member?") |
| R42 | Update sponsorship page urgently (11 Nov) | ✅ | Done 11 Nov |

---

## 8. Upcoming Features and Development Roadmap

| Phase | Development Area | Tasks and Features | Priority | Current Status | Dependencies | Expected Deliverables | Estimated Duration (proposed) |
|---|---|---|---|---|---|---|---|
| **0 — Immediate** | Go-live readiness | T1, T2, T3, T5, T6, T7 | Critical | Not started | James: Stripe/hosting/email account access; D1, D2 | A verified, protected live site with a test report | ~1 week |
| **0** | Legal safety | T8 sponsor agreement; confirm /company licence wording | Critical | Not started | Lawyer/James | Signed template and approved wording | Depends on legal |
| **1 — Kickstarter period** | Funnel & proof | T9 visitor counter, T11 tracking tags + consent, reward dates on site | High | Not started | D1, T1 | Live counters, pixel firing | ~1 week |
| **1** | Sales team | Affiliate test sale, T10 $100 sample, how-to video, printout test | High | Partial | T1, D8 | First verified affiliate payout cycle | ~1 week |
| **1** | Code quality | T4 fix 34 errors; T23 core automated tests | High | Not started | None | Clean build, test suite | ~1–2 weeks |
| **1** | Investor assets | Finalise and regenerate Blueprint/Buybox/DD PDFs | High | In progress | James's final inputs | Final PDFs, saved to project history | ~2–3 days |
| **2 — Store opening (after campaign)** | Commerce | Re-enable cart/checkout (code already present), T13 counters/cap, shipping/tax rules, T14 fulfilment partner login, T12 accounting pack | High | Dormant | James's "go" word; Kickstarter end | Open store; monthly statements | ~2 weeks |
| **2** | Catalogue scale | T21 bulk import, search, filters, image pipeline | Medium | Not started | Product data from James | Catalogue to 1,000 → 10,000 | 3–4 weeks for 1,000; ongoing for 10,000 |
| **3 — Digital game growth** | Reliability | Load-test real-time play; Pusher production; mobile QA | High | Partial | Pusher account | Verified multiplayer | ~1–2 weeks |
| **3** | Content | T15 rules for other modes; new puzzles; game modes beyond 2 | Medium | Partial | James's rule texts | More playable modes | per mode, scoped later |
| **3** | Monetisation | T18 $2.99 access / pro features; T19 paid tournaments only after legal | Medium / blocked | Not started | D4, D5; legal; Stripe approval | Paid tier or free-only decision | ~2 weeks once decided |
| **4 — Licensing & Creation Station** | Production tools | T20 licensing portal; T22 real pricing/AI/STL | Medium | Partial / blocked | D3; counsel; print-partner costs | Open licensing marketplace; accurate quotes | 4–6 weeks (after decisions) |
| **5 — Automation & expansion** | Marketing automation | T16 social auto-post, video automation | Medium | Not started | Platform API approvals | Post once, publish everywhere | 3–4 weeks |
| **5** | Live video | T17 live streaming/recording | Low–Medium | Not started | Video vendor choice | Stream + saved replays | 4–6 weeks |
| **5** | Retail | Connect real EDI provider | Low–Medium | Mock only | First retail contract; provider fees | Live purchase-order flow | 3–4 weeks after contract |
| **6 — Long-term** | Platform | More languages, native apps, cross-platform sign-in with other CDN sites, AI features | Low | Not started | Funding | See Section 11 | Scoped later |

*All durations are **proposed engineering estimates**, not commitments or deadlines. They assume one lead developer, decisions made on time, and third-party accounts available.*

---

## 9. Launch and Deployment Requirements

### 9.1 Before the Kickstarter goes live (must-do)
1. All items in 3.1 set on the live host and **Mongo confirmed** (not file fallback).
2. Stripe: live keys, webhook URL registered, a real $-test and refund, email receipt check.
3. Email: sending domain verified (SPF, DKIM, DMARC), a test to Gmail/Outlook/Yahoo inboxes (James asked 8 Nov how to know it reaches inboxes).
4. Kickstarter link set; launch date agreed; rewards copy matches Kickstarter page (James, 18 Oct).
5. Rate limiting, lockout, security headers (T3).
6. Admin: replace seed owner password, create individual staff logins, remove unused accounts.
7. Legal pages final: Terms, Privacy, sponsorship agreement, sweepstakes rules (counsel-approved 20 Oct per code note).
8. Backups switched on; uptime alert set.

### 9.2 Testing plan
| Type | What |
|---|---|
| Functional | Sign-up → confirm email; sponsor reserve → pay → portal; affiliate sale → commission → payout; wholesale quote; parental consent; tournament registration |
| Integration | Stripe webhook, Resend delivery, Pusher moves on two phones, Blob uploads |
| Security | Brute-force and spam tests, permission checks between roles, cookie settings |
| Performance | 500–1,000 simultaneous visitors on landing page; mobile speed; 3D sphere on mid-range phones |
| Devices | iPhone/Android/tablet, Safari/Chrome (James had a white-screen issue on another platform, so test low-memory phones) |

### 9.3 External approvals / prerequisites
Stripe approval for any prize-based contests; counsel for licensing, paid tournaments, sweepstakes and sponsor guarantees; Kickstarter and Jellop date; reseller/tax registrations as applicable.

---

## 10. Funding, Infrastructure, and Third-Party Requirements

**No budgets are invented here.** "Known" means stated by James or fixed in code. All service prices must be confirmed by whoever holds each account.

| Item | Purpose | Essential? | Cost status |
|---|---|---|---|
| Hosting (Vercel assumed) | Keeps site online | Essential | **Unverified** — account and plan to be confirmed |
| MongoDB Atlas | Database | Essential | Unverified (free tier may not suffice) |
| Stripe | Card payments | Essential | Per-transaction fees, standard published rates; confirm account (R38) |
| Resend (or similar) | Email | Essential | Unverified; volume matters |
| Pusher | Live games | Essential for smooth multiplayer | Unverified |
| QStash (Upstash) | Timed tournament starts | Optional | Unverified |
| Vercel Blob | Image/video uploads | Essential for uploads | Unverified |
| Perspective API | Chat moderation | Recommended (free-text fallback exists) | Unverified |
| Image-moderation vendor (Rekognition/Hive) | Needed before custom-image spheres | Optional now | Unverified |
| Domain `sphereofkings.com` | Site address | Essential | Confirm renewal date |
| Bulk-email service | Large campaigns | Recommended if >50k sends | Unverified |
| EDI provider (Orderful, SPS Commerce, TrueCommerce, etc.) | Retail purchase orders | Optional until a retailer requires it | Unverified; typically subscription + per-document |
| Social posting tools | Auto-post | Optional | Unverified |
| Jellop (Kickstarter ads) | Campaign marketing | James's decision | **Known:** James plans a $20,000 marketing raise (11 Nov), with 20% of earnings reinvested; no contract terms seen |
| PostcardMania | Retail mailing | James's decision | Terms not seen |
| 3D-print partner | Fulfilment/custom spheres | Required for custom products | Unverified |
| Legal counsel | Agreements, sweepstakes, licensing | Essential | Hourly rate mentioned by James; not recorded here |
| Development capacity | Work in Section 8 | — | James stated development is to be funded by investment and Kickstarter proceeds; **no amount or date is confirmed in this report** |

---

## 11. Long-Term Development and Expansion Strategy

- **New functionality:** more digital modes (Spherical Puzzle, painting, custom-image puzzles), seasonal tournaments, player-made designs sold in a marketplace, team/club play, a "kingdom" store of exclusive digital items.
- **Automation & AI:** AI opponents already exist; roadmap flags exist for AI match narration and video recaps (switched off until replay demand is proven). Automatic social posting and AI-generated how-to video can reduce your workload. AI-assisted image-to-puzzle conversion for the $10 custom puzzle reward (31 Oct).
- **Scalability:** bulk-product tools and search for 10,000 products; background job queue; image/CDN optimisation; split game servers if concurrent play grows.
- **Retail growth:** live EDI for big-box retailers; wholesale portal with reorder.
- **Across Creative Design Networks:** one sign-in and one set of sponsor/affiliate tools shared with other platforms; common admin; common email. Sphere of Kings can be the showcase for CDN's full-stack development services (the `/company` page already introduces the parent company).
- **Mission:** automatic reporting of the 10% to House of Rest on the public page.
- **Growth support:** referral and sweepstakes engines already exist and can be re-used per campaign.

---

## 12. Development Priorities and Proposed Timeline

Recommended order (strictly proposed; start date depends on James's confirmations):

1. **Week 1 (before launch):** T1, T2, T3, T5, T6, T7, T8. Nothing else should start until the site is verified live.
2. **Weeks 2–3 (Kickstarter running):** T9, T11, affiliate test and samples (T10), T4 + core tests, investor PDFs final.
3. **After campaign ends:** store opening, accounting pack, fulfilment access, catalogue tooling.
4. **Following quarter:** game growth, monetisation (once decided), licensing, real Creation Station pricing.
5. **Later:** automation, live video, EDI, native apps, more languages.

**Milestones:** M1 "Live and verified" → M2 "Campaign instrumented" → M3 "Store open" → M4 "Game 2.0" → M5 "Licensing & custom production" → M6 "Automation & retail".

---

## 13. Outstanding Decisions and Client Input Required

| ID | Question for James |
|---|---|
| **D1** | **Launch date:** is it still 19 November 2026, or will Jellop move it? (You said on 11 Nov you may change it "1 last time".) |
| **D2** | **Reward delivery dates:** confirm 21 June 2027 for physical rewards; what date for digital rewards (you asked me to propose); is 27 Feb for influencer shipments final? |
| **D3** | **Licensing money:** four different deals were stated — $5,000 fee with 10%→15% commission (20 Oct); 50% of net for life (29 Oct); 50/50 (1 Nov); 40% to partner / 60% to us (3 Nov). Which is the rule, and does the $5,000 fee stay? Who writes the agreement? |
| **D4** | **Paid tournaments:** non-refundable entry fees (30 Oct) conflict with the accepted rule that tournaments are free until legal review and Stripe approval are done (ADR-0003). Keep free for launch, or start the legal review now? |
| **D5** | **$2.99 game access:** one-time or monthly? Does it replace free play, or unlock extras? Is it the "digital reward" backers get on Kickstarter? |
| **D6** | **Sponsor guarantee:** who measures the 1,000,000 views, which metric counts, and what refund or extension applies if missed? May we show the sponsor commitment only after the signed agreement? |
| **D7** | **Email lists:** the 3 million Kickstarter backer list and 1 billion contact database. Mass-emailing purchased or scraped lists breaks anti-spam law and email-provider rules and can get our domain and Stripe/Resend accounts blocked. Is the list permission-based? Do you want me to build a compliant, gradual sending plan instead? |
| **D8** | **Wholesale:** exact band table (order size → % off) and what $100 sample includes (which items, shipping). |
| **D9** | **Store reopening:** what is your "go" signal and which products/prices at that time? |
| **D10** | **Stripe account:** which Stripe account is connected to Sphere of Kings, and who owns it? (Your 16 Oct question was never answered in the record.) |
| **D11** | **Hosting and accounts:** who owns the hosting, database, email and domain accounts, and can they be shared with me (securely) for the Week-1 checks? |
| **D12** | **Company wording:** confirm the Business License and company-structure statements on `/company` are accurate and public. |
| **D13** | **Live streaming:** is it video of people, or live broadcasting of matches? What budget/vendor? |
| **D14** | **Social auto-posting:** which platforms and accounts, and do you approve us using a third-party posting service? |
| **D15** | **Remaining game rules:** please send directions for the other five modes so I can publish them. |
| **D16** | **Investor outreach:** who will submit the questionnaires to the NVCA firms? I can prepare packs, but sending needs a named person. |
| **D17** | **Priority order:** of T9–T21, which three matter most to you in the next month? |

---

## 14. Conclusion and Recommended Next Steps

**Position.** Sphere of Kings has a broad, well-structured platform that already covers the Kickstarter funnel, sponsor sales, affiliate and wholesale tools, a playable game and a full back-office. What it lacks is **proof under real conditions**, a **security tightening**, and **decisions** on several business rules.

**Five most important next priorities**
1. Configure and verify live accounts (database, payments, email, real-time) and run the full test script.
2. Add rate limiting, login lockout and security headers; turn code-quality checks back on.
3. Settle D1–D7 so the website, Kickstarter page and legal documents all say the same thing.
4. Clean the stale Christmas/December wording; add delivery dates; add visitor counter and tracking tags.
5. Test the affiliate and wholesale flows with one real sale each, then roll out to your sales people.

**Next milestone:** M1 "Live and verified" — a signed-off test report showing every critical flow working on the live site.

**Resources needed from James:** account access, answers to Section 13, rules and product data, and a named person for investor submissions.

**Direction.** After the campaign, open the store, grow the game, license designs, and scale to thousands of products — each stage unlocked by the decisions above.

---

## Appendix A — Method and Limitations

- Reviewed: 97 pages, 65 API routes, 28 admin screens, 28 data collections, 49 UI component groups, engines, scripts, ADRs, rules, policy and investor documents. Ran a read-only type check (no code changed).
- **Not done:** no live site, production database, payment account or email account was accessed; nothing was run against real services; images and visual design were not judged; the WhatsApp export includes many images/documents I could not see.
- The chat covers several platforms; only Sphere of Kings instructions were used. Instructions meant for HonestNeed, Street Serves and others (for example ad-watching, pay-it-forward, postcards) were excluded.
- Personal and financial details in the chat are intentionally not repeated; statements about investor funding by third parties are **unconfirmed** and are not used as planning assumptions.
- Dates and durations are proposals. Costs are unverified unless marked "Known".

## Appendix B — Quick Inventory

- **Pages:** 97 · **API endpoints:** 65 · **Admin screens:** 28 · **Data collections:** 28 · **Email templates:** 11 + shell · **Rule engines:** 2 games, 10 official puzzles · **Smoke scripts:** about 12 · **Automated tests:** none
- **Project history:** 60 recorded changes between 13 Oct and 13 Nov 2026
