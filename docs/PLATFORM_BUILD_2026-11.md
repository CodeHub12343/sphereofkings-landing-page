# Sphere of Kings — worldwide gaming platform build

**Status:** implemented on branch `shop-new-logo-cards-rebrand`, builds clean, typecheck adds no
new errors, engine and smoke tests pass.
**Date:** 25 November 2026
**Scope:** the seven features requested — all games playable online, identity verification,
player reporting with moderation, player-to-player video, legally structured tournaments,
in-platform purchases and upgrades, print-on-demand merchandise.

This document is the operator's companion to the code: what exists, what it needs to go live,
what is deliberately left to a human, and what still needs a decision from you or a lawyer.

---

## 1. What was already there

The starting point was much further along than the old roadmap
(`SPHERE_OF_KINGS_DIGITAL_PLATFORM_IMPLEMENTATION_ROADMAP.md`) claims. Before this build the app
already had player accounts with Glicko-2 ratings, two playable board games with AI and online
matches, puzzles, matchmaking, in-match chat, direct messages, notifications, a bracket
tournament engine, and a report queue.

So this was not a greenfield build. It was mostly **closing the gaps between features that looked
finished and features that actually worked end to end.** The most important of those gaps:

> **A moderation decision of "suspension" or "ban" restricted nothing.** The report was marked
> resolved, the word was stored, and the player kept playing. There was no sanction record, no
> enforcement at sign-in, and no way to stop an already-open session. Reports also never recorded
> *who* they were about, so a moderator could not have sanctioned anyone even if enforcement had
> existed.

That is fixed, and it drove the shape of the rest: one trust layer that every feature asks,
instead of each feature inventing its own rules.

---

## 2. The trust layer (the spine of everything else)

`lib/trust/policy.ts` is the single place that decides what an account may do. Every gate in the
product now asks it instead of re-deriving policy from profile fields.

Three inputs compose into one answer: **age and parental consent**, **identity verification**, and
**live sanctions**. The output is a capability check:

```ts
const g = await guard("video-call");
if (!g.ok) return g.response;   // 403 with a player-readable reason and a link to fix it
```

Capabilities: `sign-in`, `play-online`, `send-challenge`, `accept-challenge`, `chat`,
`direct-message`, `video-call`, `enter-tournament`, `enter-paid-tournament`, `receive-prize`,
`publish-public-profile`, `appear-on-leaderboard`, `publish-creation`.

Trust levels are ordered: `anonymous → registered → email → identity → trusted`. Video calling and
anything involving money require `identity` or better.

**Enforcement now actually bites.** A suspension or ban writes a `playerSanctions` row *and*
mirrors the strongest live state onto the player profile, so `currentPlayer()` refuses an
already-open session with zero extra database reads. Sign-in is blocked separately. Sanctions
self-expire; lifting one restores access on the next request.

Gates were retro-fitted to the routes that were missing them: challenges, invites, joins,
matchmaking, direct messages, blog comments, and **in-match chat — which was shipping with no
moderation and no mute gate at all.**

---

## 3. Feature by feature

### 3.1 All games playable online

`lib/games/catalog.ts` is now the one registry of all seven titles. Before, "what can I play?" was
answered by three unsynchronised hard-coded lists, which is why only two titles were reachable.

| Title | How it is playable now |
|---|---|
| Royal Checkers™ | Existing: AI, online match, ranked, tournaments |
| Imperial Kings™ | Existing: AI, online match, ranked, tournaments |
| **Spherical Puzzle™** | **New full digital engine** — see below |
| **Expanded Sphere Challenges™** | **New cross-game objective ladder** — see below |
| DIY Paintable Experience™ | Existing paint studio, now listed and linked |
| Custom Sphere Upload™ | Existing Creation Station, now listed and linked |
| Creator's Edition™ | Existing marketplace, now listed and linked |

New pages: `/play/games` (the whole collection), `/play/spherical-puzzle`, `/play/challenges`.
The play hub lists all seven.

**Spherical Puzzle engine** (`lib/games/spherical-puzzle/jigsaw.ts`) — the digital twin of the
physical product: a jigsaw whose pieces clip onto a spherical frame to build a picture. The sphere
is divided into a latitude × longitude grid, exactly as the real sphere is moulded, and each piece
owns one patch of the surface. You take a piece off the table and press it into its socket.

> **Rebuilt 25 Nov 2026.** The first version of this was a ring-rotation puzzle — a Rubik's-style
> mechanic on a flat grid with procedurally generated colours. That was simply the wrong game: the
> product is a jigsaw, and the owner-approved copy on `/how-to-play` says so. The ring engine was
> deleted rather than kept as an extra mode.

Rendered in 3D with react-three-fiber: a draggable globe on its stand, empty sockets recessed into
a dark frame, placed pieces sitting proud of it with a seam between each one. Each piece is its own
partial-sphere mesh with its UVs remapped into its window of the equirectangular design, which is
what makes the picture line up across the whole sphere.

Four sizes mirroring the physical SKUs (24 / 60 / 120 / 240 pieces), a shared worldwide daily
sphere, practice mode with a design picker, three-star ratings against par time and a hint
allowance, and a hint that **turns the sphere** to bring the target socket to the front — a hint
that lights a socket on the far side is no help.

**Builds are verified, not trusted.** The server issues the seed, derives the same layout and tray
order, and replays the placement log: every piece accounted for exactly once, each in a socket it
fits, times in order and inside the elapsed total, at a pace a person could manage. One scored run
per player per day per size, enforced by a unique index.

The engine has its own assertion suite: `npm run test:engines` — geometry (the pieces tile the
sphere and the image exactly once, with no gaps or overlap), deterministic tray order, and eight
tamper cases (unfinished, misplaced, duplicated, bot-speed, out-of-order, out-of-range).

**Artwork still needed.** The five product designs — Earth, Galaxy, Lion, Moon, Ocean — each need
one flat equirectangular file (2:1, the same reference map that ships in the box) dropped into
`nextjs/public/textures/puzzle/`. The server checks for them at request time, so a file appears in
the picker on the next page load with no code change. Until then the picker lists them as awaiting
artwork and the game ships with two clearly-labelled Sphere of Kings patterns drawn in code, so it
is playable today without pretending to be a product design.

**Expanded Sphere Challenges** (`lib/games/challenges/`) — challenges are *data*, not code: each
declares the event it listens for and the conditions that must hold. The UI renders the exact
requirement, the server evaluates it without a sandbox, and adding a challenge is a content change.
Eleven challenges across four tiers feed a five-rank ladder, credited automatically from puzzle
solves, online match results and AI games.

### 3.2 Identity verification (Persona)

`lib/verification/persona.ts` + `lib/verification/service.ts` + `/me/verify`.

- Hosted inquiry with a **one-time link**, so a leaked URL is inert.
- Webhook signature verified (HMAC over `timestamp.body`) with a 5-minute replay window, before
  the body is parsed. An unsigned payload never touches a trust row.
- **We store four derived facts only**: over-18, country, name-matched, and the date. Document
  images and numbers stay with the provider. This is stated to the player on the page.
- Idempotent outcome application, so Stripe-style webhook retries cannot double-notify.
- **Age cross-check**: an account that claimed to be adult but verified as a minor is held for
  human review rather than silently approved.
- Admin review queue at `/admin/trust`, plus a reconcile endpoint for webhooks lost during an
  outage.
- **Mock mode**: with no credentials the whole flow runs locally through `/me/verify/simulate`,
  which returns 404 the moment real credentials exist. Nothing in the UI ever claims to have
  verified someone it has not.

### 3.3 Reporting and moderation

`lib/trust/reports.ts`, `lib/trust/sanctions.ts`, `/admin/reports`, `/admin/trust/*`, `/me/appeal`.

What a report now does that it did not before:

1. **Resolves who it is about**, from the subject — player, profile, match, conversation, message,
   video call or creation. Without this a moderator cannot sanction anyone.
2. **Snapshots the evidence** at filing time (the last 20 chat lines, the profile text, the call
   timings). Evidence that can be edited afterwards is not evidence.
3. **Rate-limits and de-duplicates** — 12 reports per reporter per day, one per subject per day —
   so reporting cannot be used as a weapon.
4. **Prioritises**: child-safety reports and live video reports are `urgent` and jump the queue.
   Three distinct complainants auto-escalate an account.
5. **Ends a video call immediately** when the call itself is reported.

Moderation outcomes: seven sanction kinds (`warning`, `chat-mute`, `video-ban`, `match-ban`,
`tournament-ban`, `suspension`, `ban`), each with a duration, a strike weight and an escalation
ladder the admin UI pre-selects so two moderators reach the same outcome. Every sanction emails the
player the **exact reason the moderator typed**, with a link to appeal.

Appeals are a first-class surface. A banned account can still reach `/me/appeal`, because a right
of reply that a ban removes is not a right. Overturning an appeal lifts the sanction in the same
step — an "upheld in your favour" that left the restriction in place would be the worst possible
outcome. Every appeal gets an answer by email either way.

Players can also block each other (`/api/players/block`). Blocks are symmetric in effect, silent,
and refusals are deliberately vague so nobody can probe another account's state by sending
challenges at it.

### 3.4 Video chat

`lib/video/*`, `components/video/*`, `/api/video/*`.

Peer-to-peer WebRTC between the two players in a live match, signalled over the match's private
Pusher channel. **Media never touches our servers** — only SDP and ICE candidates pass through, with
a size cap so the channel cannot be used as a side chat.

The policy, enforced in one module:

- Adults only. Never available to an under-18 account, consent or no consent.
- **Both** sides must hold a live identity verification.
- Both must be parties to the same *active* match.
- Neither may have blocked the other.
- **Both must consent, per call.** The camera is only requested after the player accepts, so the
  light never comes on speculatively.
- Every call is logged — who, when, how long, how it ended — with no media recorded.
- A report during a call ends it instantly and files an urgent report.
- The call dies with the match, on unmount, and if the tab is hidden for a minute. Nobody's webcam
  stays on in a forgotten background tab.

Failure modes are named rather than left spinning: blocked permissions, no camera, strict NAT with
no relay configured, and a peer who cannot take calls each get a specific sentence.

TURN is configurable three ways; the recommended production setup is coturn REST auth, which mints
credentials per call so a leak expires in minutes. With no relay the UI says so instead of
pretending calls will work for everyone.

### 3.5 Legally structured tournaments

`lib/tournaments/legal.ts` (the whole compliance model in one readable file), `lib/tournaments/prizes.ts`,
`/tournaments/[slug]/rules`.

Three ideas carry it:

**Skill, not chance.** A paid-entry prize event turns on chance is a lottery in most jurisdictions.
Seeding is by rating, byes go to the higher seed, ties are broken by playing again — never a toss
or a draw. The event asserts `skillBasedOnly` at creation and the rules say it in plain words.

**Eligibility is checked before money moves.** Age, parental consent, sanctions, identity
verification, region, country, US state, and rating band — evaluated at registration, with the
decision snapshotted onto the entry for dispute resolution. A paid event we cannot place
geographically is a refusal, not a guess.

**Prizes are accounted for.** Pool, split table, payout ledger, withholding, and the US $600
1099-MISC threshold. Prize generation is automatic; **payment is deliberately manual** — automatic
payouts are how you pay a cheater before the investigation closes.

Also implemented: entry fees via Stripe (seat confirmed by webhook, never by a client callback),
full refund on withdrawal before the bracket is drawn *as the rules promise*, automatic refund of
every entry when an event is cancelled, an optional free alternative method of entry with identical
prize entitlement, and a **rules document generated from the event's own configuration** so the
published text can never drift from what the software enforces. The version string the entrant
accepted is stored on their entry.

### 3.6 In-platform purchases and upgrades

`lib/store/catalog.ts`, `lib/store/entitlements.ts`, `/store`, `/me/library`.

Entirely separate from `lib/products.ts`, which is the physical Kickstarter reward catalogue and
still links out to the campaign — this build does not disturb that decision.

Nine digital items across memberships, puzzle packs, challenge tiers, board skins, creation tools
and tournament passes, delivered as **entitlements** on the account.

- Baskets are **priced on the server**. The client never sends a price.
- **Upgrades are prorated.** Buying a higher tier credits the unused value of the one you hold.
  Charging twice for overlapping time is the thing people rightly hate about tier upgrades.
- Entitlements are granted by the **Stripe webhook**, not a client callback: close the tab
  mid-payment and you still get everything; fake a success response and you get nothing.
- A grant is additive and never destructive, so refunding an upgrade cannot leave an account with
  nothing.
- Consumable passes decrement atomically, so two concurrent requests cannot both spend the last one.
- A refund revokes what the order granted.
- Memberships are **fixed-length passes, not silent auto-renewing subscriptions**, and the
  storefront says so.

### 3.7 Print-on-demand merchandise

`lib/pod/provider.ts`, `lib/merch/*`, `/merch`, `/admin/merch`.

A provider adapter in the same shape as the Stripe one: a real Printful implementation and a mock
that runs the whole lifecycle locally, so fulfilment, tracking emails and the admin console are
exercisable with no account and no money.

Six products with full variant matrices. **A variant with no provider id is shown as unavailable
rather than sold**, so nothing can take money for something that cannot be made. The admin page
lists every unmapped variant so going live is a visible checklist rather than a surprise.

- Live shipping quotes from the provider, with a free-shipping threshold. Flat-rate guessing is how
  a merch line quietly loses money.
- The printer is told to make nothing until payment clears.
- A paid order the printer refused sits in a **visible retry queue with its error text**, emails
  operations after the second failure, and gives up after five attempts rather than retrying
  forever. A paid order that never reached the printer is the worst outcome here.
- Shipment webhook is **verified** — a forged "shipped" event would email a customer tracking for a
  parcel that does not exist. Tracking email sends exactly once.
- A full refund cancels the print run if it has not shipped.
- Guests can buy; signed-in buyers get the order on their profile and a notification.

---

## 4. Going live: environment variables

Everything below is optional in the sense that the app **builds and runs without it** — each
integration degrades to a mock or an honest "not configured on this environment" message. Nothing
silently pretends to work.

```bash
# --- Identity verification (Persona) ---
PERSONA_API_KEY=            # server-side API key
PERSONA_TEMPLATE_ID=        # itmpl_...  the inquiry template
PERSONA_WEBHOOK_SECRET=     # wbhsec_... webhook signature secret
PERSONA_ENVIRONMENT_ID=     # optional: pins sandbox vs production
# Webhook URL to register: POST https://site/api/verification/persona/webhook

# --- Video calling ---
PUSHER_APP_ID=              # already used by matches; required for video signalling
PUSHER_KEY=
PUSHER_SECRET=
PUSHER_CLUSTER=
NEXT_PUBLIC_PUSHER_KEY=
NEXT_PUBLIC_PUSHER_CLUSTER=
TURN_URLS=                  # comma-separated, e.g. turn:turn.example.com:3478
TURN_SECRET=                # coturn use-auth-secret — RECOMMENDED
# or TURN_USERNAME / TURN_CREDENTIAL for static credentials
STUN_URLS=                  # optional override of the public STUN defaults

# --- Print on demand (Printful) ---
PRINTFUL_API_KEY=
PRINTFUL_STORE_ID=
POD_WEBHOOK_SECRET=         # shared secret for inbound status webhooks
POD_DRY_RUN=1               # submit as drafts instead of confirming — use for a soft launch
# Webhook URL to register: POST https://site/api/pod/webhook?secret=<POD_WEBHOOK_SECRET>

# --- Operations ---
MODERATION_NOTIFY_EMAIL=    # urgent reports and appeals land here
FULFILMENT_NOTIFY_EMAIL=    # merch orders the printer rejected

# Already in use, now also required by the new money paths:
# STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
# MONGODB_URI, SESSION_SECRET, RESEND_API_KEY, NEXT_PUBLIC_SITE_URL
```

**Stripe webhook events to enable:** `payment_intent.succeeded`,
`payment_intent.payment_failed`, `charge.refunded`. All three now carry tournament entries, digital
store orders and merch alongside the existing shop and sponsorship flows, routed by
`metadata.kind`.

---

## 5. Go-live checklist

1. **Create the indexes.** `POST /api/admin/ensure-indexes` with an admin session. Index creation
   also happens lazily at each call site, but a lazy path only runs once someone uses that feature —
   which is how a uniqueness constraint ends up missing on the day it matters. Idempotent; safe to
   repeat after every deploy that adds a collection.
2. **Persona**: create the inquiry template, set the three env vars, register the webhook, then run
   one real verification end to end and confirm `/admin/trust` shows it.
3. **TURN**: stand up coturn (or a managed relay) and set `TURN_URLS` + `TURN_SECRET`. Without a
   relay roughly 8–15% of peer pairs cannot connect, and the UI will tell them so.
4. **Print provider**: connect the store, then **map every variant's `providerVariantId` in
   `lib/merch/catalog.ts`**. `/admin/merch` lists what is still unmapped. Keep `POD_DRY_RUN=1`
   until you have placed and inspected one real sample of each product.
5. **Merch artwork**: the print files referenced in the catalogue
   (`/merch-art/*.png`) and the product photography (`/images/merch/*.jpg`) still need to be
   produced and committed — the catalogue references them but the files are not in the repository.
6. **Moderation rota**: set `MODERATION_NOTIFY_EMAIL` and decide who reads it. The queue
   prioritises child-safety and live-video reports as urgent; someone has to be there to act on
   them.
7. **Legal review before the first paid tournament** — see the next section. Run free events until
   that review is done; everything else works identically.

---

## 6. What needs a decision that is not mine to make

These are flagged rather than guessed at, because guessing wrong is expensive.

1. **Paid-tournament jurisdictions.** `lib/tournaments/legal.ts` ships a deliberately
   conservative default: 25 excluded countries and 12 excluded US states. That list is a starting
   posture, not a legal conclusion. Narrowing it is a decision for counsel in each market.
2. **Prize tax handling.** The US $600 1099-MISC threshold is implemented as a *withhold*: a prize
   that crosses it is held until tax documentation is collected. The collection mechanism itself
   (W-9/W-8BEN) is not built — that needs a decision about who handles the paperwork and where it
   is stored.
3. **Who is the merchant of record** for digital goods and merch in each market, and therefore who
   remits VAT/sales tax. Merch currently assumes the print provider remits for the jurisdictions it
   is registered in, and adds no second tax line. Confirm this with the provider's documentation
   before launch in the EU or UK.
4. **Video-call retention.** We log who called whom, when, and for how long, with no media. Decide
   the retention period for those records and whether the consent IP addresses should be kept at all
   — they are currently stored to evidence consent.
5. **Verification vendor cost per check.** Persona bills per inquiry. Requiring verification for
   video calling means paying for every player who wants to use it; that is a product-economics
   decision, and the gate is one constant in `lib/trust/policy.ts` if you want to move it.
6. **Membership pricing** in `lib/store/catalog.ts` is a sensible placeholder, not a researched
   price. The same for merch retail prices, which are set independently of the printer's cost so a
   supplier price change never silently changes what a customer pays — but they do need checking
   against actual provider costs before launch.

---

## 7. What is deliberately manual

Not everything should be automatic, and these were chosen:

- **Prize payment.** The ledger is built automatically; releasing money is a human action in the
  admin console, with the method and reference recorded.
- **Appeal decisions.** Read by a person. The queue exists; no auto-resolution.
- **Merch cancellation at the printer.** Available as an admin action, separate from the refund
  decision, because the two are not always the same call.
- **Verification edge cases.** Anything the provider cannot decide, plus every age mismatch, lands
  in a human review queue rather than defaulting either way.

---

## 8. Files added or substantially changed

**Trust and safety**
`lib/db/collections/trust.ts` · `lib/trust/policy.ts` · `lib/trust/guard.ts` ·
`lib/trust/sanctions.ts` · `lib/trust/reports.ts` · `lib/verification/persona.ts` ·
`lib/verification/service.ts` · `app/me/verify/*` · `app/me/appeal/*` ·
`app/admin/trust/*` · `app/admin/reports/*` · `app/api/verification/*` ·
`app/api/reports/route.ts` · `app/api/appeals/route.ts` · `app/api/players/block/route.ts`

**Video**
`lib/video/ice.ts` · `lib/video/sessions.ts` · `lib/video/ip.ts` ·
`components/video/VideoCall.tsx` · `components/video/useVideoCall.ts` · `app/api/video/*` ·
`app/api/realtime/auth/route.ts`

**Games**
`lib/games/catalog.ts` · `lib/games/spherical-puzzle/jigsaw.ts` (+ test) · `…/designs.ts` · `…/textures.ts` ·
`…/availability.ts` · `app/play/spherical-puzzle/JigsawBoard.tsx` ·
`lib/games/challenges/catalog.ts` · `lib/games/challenges/service.ts` ·
`lib/db/collections/sphere-solves.ts` · `app/play/spherical-puzzle/*` ·
`app/play/challenges/*` · `app/play/games/*` · `app/api/games/spherical-puzzle/*`

**Tournaments**
`lib/tournaments/legal.ts` · `lib/tournaments/prizes.ts` ·
`lib/db/collections/tournaments.ts` · `app/tournaments/[slug]/rules/*` ·
`app/tournaments/[slug]/RegisterButton.tsx` · `app/api/tournaments/[slug]/register/route.ts` ·
`app/api/tournaments/[slug]/pay/route.ts` · `app/admin/tournaments/*`

**Store and merch**
`lib/store/catalog.ts` · `lib/store/entitlements.ts` · `lib/db/collections/entitlements.ts` ·
`lib/pod/provider.ts` · `lib/merch/catalog.ts` · `lib/merch/fulfilment.ts` ·
`lib/db/collections/merch-orders.ts` · `lib/payments/platform-webhooks.ts` ·
`app/store/*` · `app/me/library/*` · `app/merch/*` · `app/admin/merch/*` ·
`app/api/store/*` · `app/api/merch/*` · `app/api/pod/webhook/route.ts`

**Enforcement retro-fitted into existing routes**
`app/(player)/account-actions.ts` · `lib/auth/player-session.ts` ·
`app/api/matches/route.ts` · `app/api/matches/invite/route.ts` ·
`app/api/matches/[id]/join/route.ts` · `app/api/matches/[id]/chat/route.ts` ·
`app/api/matches/[id]/move/route.ts` · `app/api/matches/[id]/resign/route.ts` ·
`app/api/matchmaking/route.ts` · `app/api/messages/route.ts` ·
`app/api/blog/[slug]/comments/route.ts` · `app/api/stripe/webhook/route.ts`

---

## 9. Verification performed

- `npm run build` — clean production build, every new route present.
- `npx tsc --noEmit` — **no new type errors**; five pre-existing ones fixed in passing
  (the audit-log actor type).
- `npm run test:engines` — Spherical Puzzle jigsaw assertions pass: sphere/image tiling, tray
  determinism, and eight tamper cases.
- Spherical Puzzle was also exercised end to end against a running server: a genuine 24-piece build
  verified at three stars, while an unfinished build, a misplaced piece and a bot-speed submission
  were each refused.
- Existing smoke suites all pass: `game-smoke`, `match-engine-smoke`, `bracket-smoke`,
  `moderation-smoke`, `glicko-smoke`, `ik-smoke`, `sphere-smoke`
  (run them with `npx tsx scripts/<name>.mjs` — plain `node` cannot load the `.ts` imports on
  Node 20).

**Not verified:** no live provider was exercised. Persona, TURN relay, Printful and the Stripe
webhook paths have been written against their documented contracts and run in mock mode, but have
not been tested against the real services. Each needs one real end-to-end run during the go-live
steps above before you can call it proven.
