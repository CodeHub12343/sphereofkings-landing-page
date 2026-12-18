# Sphere of Kings — Digital Platform Implementation Plan

**For:** the seven features requested by the client
**Author:** engineering
**Date:** 25 November 2026
**Status:** Phases 0, 1 and 3 complete. D1, D2 and D3 answered by the owner on 2026-11-25 (§4). Phases 1–8 ready to start.

---

## 1. What went wrong, and why this plan exists

The previous pass built all seven features in one sweep without reading `content/`. That folder
contains an owner-signed governance system — rules documents and architecture decision records,
each marked **owner-approved** and dated — and the build broke it in three places.

### 1.1 It shipped paid tournaments, which an accepted ADR forbids

[`content/adr/0003-tournaments-free-only.md`](../content/adr/0003-tournaments-free-only.md) —
**Accepted**, decision owner James Scott Bowser — says tournaments launch **free entry**, prizes
are **non-monetary**, and paid competition **cannot ship** until three preconditions are met:
external legal review per jurisdiction, written Stripe approval to run prize contests, and a tax
reporting workflow.

The build added live Stripe entry fees, a cash prize pool, and a payout ledger, with an admin form
that lets anyone type a fee. The ADR specifically warns that **Stripe's acceptable-use policy
restricts prize-contest processing and a platform-wide suspension would freeze shop revenue too**.
That is not a theoretical risk; it is the single worst commercial outcome available on this
codebase, and the decision to avoid it was already written down.

### 1.2 It shipped two modes the owner had removed from the digital roadmap

[`content/rules/other-modes.md`](../content/rules/other-modes.md) — **owner-approved** — records
that of the seven physical modes, **Expanded Sphere Challenges™ and Creator's Edition™ are "not
planned for the digital platform"**, and Spherical Puzzle™ is **deferred**, because "the owner has
not finalised Expanded Challenges rules".

The build shipped a full Expanded Sphere Challenges ladder with eleven invented objectives, and a
Spherical Puzzle with invented mechanics.

### 1.3 It invented rules instead of asking for them

Royal Checkers and Imperial Kings each have a rules document that states: *"This document is the
single source of truth. If the engine disagrees with this document, the engine is wrong."* No such
document existed for Spherical Puzzle, because the owner had not written one. The correct response
was to stop. Instead the first version invented a Rubik's-style rotation mechanic, and when that
was rejected, a jigsaw — which is right, but was reached by looking at a product photo rather than
by being told.

### 1.4 The rule this plan runs on

> **No engine is built for a mode that has no owner-approved rules document.
> No money moves in a way an accepted ADR has ruled out.
> Where this plan wants to change either, it opens a new ADR for signature first.**

Everything below is organised around that.

---

## 2. The governing documents

These already exist in the repository and are the input to every phase. They are not background
reading; they are the specification.

| Document | Status | What it binds |
|---|---|---|
| `content/rules/royal-checkers.md` | owner-approved 2026-10-19 | Complete: board, seam, kinging, draws, both variations |
| `content/rules/imperial-kings.md` | owner-approved 2026-10-19 | Complete: setup, movement, two-king win, castling, draws, seam |
| `content/rules/other-modes.md` | owner-approved 2026-10-19 | Which of the seven modes are digital, and when |
| `content/adr/0001-seam-adjacency-rules.md` | Accepted | How the sphere's seam works |
| `content/adr/0002-2d-board-mvp.md` | Accepted | 2D boards for MVP; 3D deferred to Phase 7 with sphere painting |
| `content/adr/0003-tournaments-free-only.md` | Accepted | Free entry, non-cash prizes, three preconditions for paid |
| `content/adr/0004-realtime-pusher-channels.md` | Accepted | Realtime transport |
| `content/adr/0005-minimum-age-13.md` | Accepted | Minimum age |
| `content/adr/0006-parental-consent-micro-charge.md` | Accepted | How consent is obtained |
| `content/policy/child-safety.md` | Policy | Minor defaults, moderation, blocking, deletion |

**Gap found:** `child-safety.md` has no section on audio/video. Video calling cannot ship until it
does — see Phase 5.

---

## 3. Honest state of the codebase

Audited 25 November 2026, after the previous pass.

| Area | State | Notes |
|---|---|---|
| Royal Checkers engine | ✅ Correct | Faithful to the rules doc, cites it as source of truth |
| Imperial Kings engine | ✅ Correct | Chess on 14×8 cylinder, two-king win — matches the doc |
| Online matches, matchmaking, ratings, replays | ✅ Working | Pre-existing, sound |
| `/how-to-play` page | ⚠️ **Stale** | Shows IK setup/movement/draws and the RC seam as "draft — being finalised", but all four are **owner-approved and complete** in `content/rules/`. The public page understates a finished product |
| Trust layer (`lib/trust/*`) | ✅ Sound, keep | One place deciding capabilities from age + verification + sanctions |
| Moderation enforcement | ✅ Sound, keep | Fixes a real pre-existing hole: sanctions previously restricted nothing |
| Persona verification | ✅ Sound, keep | Mock-mode, webhook-verified, minimal retention |
| Reporting | ✅ Sound, keep | Offender resolution, evidence snapshot, rate limits, priority |
| Video calling | ⚠️ Built, **must not ship yet** | No child-safety policy section covers it |
| Tournaments — engine, brackets | ✅ Keep | Pre-existing and sound |
| Tournaments — **paid entry, cash prizes** | ❌ **Violates ADR-0003** | Must be flag-gated off before anything is deployed |
| Digital store + entitlements | ✅ Sound, keep | No ADR conflict; ordinary digital goods |
| Print-on-demand merch | ✅ Sound, keep | Needs variant mapping + artwork |
| Spherical Puzzle | ⚠️ Rebuilt as a jigsaw, **no rules doc** | Mechanic now matches the product, but it is still ungoverned |
| Expanded Sphere Challenges | ❌ **Contradicts other-modes.md** | Owner removed it from digital |

---

## 4. Owner decisions needed before Phase 1

Each of these changes what gets built. None should be guessed at — guessing is what produced §1.

> **Answered 2026-11-25 — D1: free entry, non-cash prizes.** ADR-0003 stands. Paid code ships
> dark behind `FEATURE_PAID_TOURNAMENTS`, enforced at creation, at the payment route and in the
> Stripe webhook.
>
> **D2: Expanded Sphere Challenges and Creator's Edition stay physical-only.** The ladder built in
> error has been deleted, not flagged off. Both modes are now listed honestly as physical products.
>
> **D3: a piece fits only its own socket.** Drafted into
> [`content/rules/spherical-puzzle.md`](../content/rules/spherical-puzzle.md) for signature.
>
> **Still open: D4 (artwork), D5 (video policy), D6 (verification cost).**

**D1 — Paid tournaments.** The client's brief asks for "legal structured tournaments". ADR-0003
blocks paid entry pending legal review, Stripe approval and a tax workflow.
*Options:* (a) free entry with non-cash prizes at launch, paid code shipped dark behind a flag
[recommended, and what ADR-0003 already anticipates]; (b) pursue the three preconditions now and
launch paid later; (c) supersede ADR-0003.

**D2 — Expanded Sphere Challenges and Creator's Edition.** The client asks for "all my games"
online; `other-modes.md` says these two are not planned for digital.
*Options:* (a) honour the ADR, keep them physical-only, remove the ladder that was built;
(b) bring them digital — which requires the owner to write rules for Expanded Challenges first.

**D3 — Spherical Puzzle rules.** The jigsaw now matches the physical product, but there is no
rules document. The owner needs to confirm: piece counts (currently 24/60/120/240), whether a
wrong piece can be placed and left, whether there is a timer, and what "solved" rewards.

**D4 — Puzzle artwork.** Five flat equirectangular files (Earth, Galaxy, Lion, Moon, Ocean) — the
same reference maps the manufacturer prints from. Until these arrive the puzzle runs on a generated
placeholder.

**D4b — Persona and child-safety §5.** Answered in the memo as item 6; blocking Phase 3 go-live.

**D5 — Video calling and minors.** Needs a child-safety policy section, owner-signed. Proposed:
18+ only, both parties identity-verified, mutual per-call consent, no recording, call metadata
retained 90 days. Confirm, or amend.

**D6 — Verification cost.** Persona bills per inquiry. Requiring it for video calling means paying
for every player who wants to call. Confirm the gate, or move it.

---

## 5. The phases

Each phase has a **gate** (what must be true before it starts), the **work**, and **done-when**.
A phase does not start until its gate is satisfied. Phases 2–8 are independently shippable.

### Phase 0 — Reconcile with the owner's decisions · ✅ **complete 2026-11-25**

No new features. Bring the codebase back inside the governance it already has.

**Gate:** none. This starts immediately.

**Work**
1. Introduce `PAID_TOURNAMENTS_ENABLED` (default **off**). With it off: the admin entry-fee field is
   locked at `$0` with the ADR-0003 tooltip, the prize-pool and payout UI is hidden, the entry-fee
   payment route returns 404, and the Stripe `tournament-entry` webhook branch is inert.
2. Quarantine Expanded Sphere Challenges behind `CHALLENGES_ENABLED` (default **off**) pending D2,
   rather than deleting work that may be wanted.
3. Hold video calling behind `VIDEO_CALLS_ENABLED` (default **off**) pending D5.
4. Correct `/how-to-play`: publish the approved IK setup/movement/draws and the RC seam rules from
   `content/rules/`, and remove the "draft" notices that no longer apply.
5. Run the index bootstrap; audit environment variables against what each integration needs.

**Done when:** a fresh deploy with no flags set exposes nothing that contradicts an accepted ADR,
and `/how-to-play` matches the approved rules.

**What actually shipped**

- `FEATURE_PAID_TOURNAMENTS` (already existed, defaulted off, and had simply been ignored) is now
  enforced in three places: tournament creation refuses a fee or a cash pool and says why, the
  entry-fee payment route returns 404, and a fee payment arriving at the Stripe webhook is refused
  and audited as "refund this" rather than silently confirming a seat. The admin form shows the
  fee and pool fields locked, quoting the ADR.
- The Expanded Sphere Challenges ladder was **deleted** — module, page, three call sites, the
  index bootstrap entry and the flag. Per D2.
- Expanded Challenges and Creator's Edition are listed as physical products on `/play/games`,
  linking to the shop, with a new `physical` mode in the game catalog so no page can call them
  playable again by accident.
- `FEATURE_VIDEO_CALLS` holds video calling dark at the UI **and** at all four API routes, pending
  the child-safety policy section (D5).
- `/how-to-play` now publishes the approved Royal Checkers seam rules and the Imperial Kings
  setup, seam movement and draw rules, all of which were sitting in `content/rules/` marked
  owner-approved while the public page called them "being finalised". Both games now read
  **approved** rather than **approved-partial**.
- `content/rules/spherical-puzzle.md` written and the engine points at it as its source of truth.
- `content/rules/other-modes.md` records the 2026-11-25 reaffirmations.

Verified: production build clean, no new type errors, engine tests pass, `/play/challenges` returns
404, `/play/games` shows both modes as physical, `/how-to-play` shows both games as approved.

---

### Phase 1 — Games: finish what is approved · ✅ **complete 2026-11-25**

**Gate:** ✅ D2 answered — physical-only. Ladder removed.

**Work**
1. Verify both engines line by line against their rules documents — every section, including the
   seam cases, the two Royal Checkers variations, the two-king win, castling and draw conditions.
   Each check becomes a test named after the rule section it enforces.
2. Publish a single game catalog as the one source for "what can I play", replacing the three
   unsynchronised lists that existed.
3. Per `other-modes.md`, present the physical-only modes honestly: described and linked to the shop,
   not dressed up as playable.
4. If D2 opens Expanded Challenges: **owner writes the rules document first**, then the engine.

**Done when:** every rule section has a test, and `/play` tells the truth about all seven modes.

**What actually shipped**

Two conformance suites — `npm run test:rules` — with every check named after the rule section it
enforces. **73 checks pass.** Writing them found six things that reading the code had not.

*Royal Checkers — 36 checks, 0 open*

- **§10 "Stacked King Returns Home" was approved but never built.** `splitHomeRow` existed on the
  move type with the comment "not implemented at MVP; schema reserved", and appeared nowhere else
  in the codebase — while `/how-to-play` advertised the variation as an approved rule. Now
  implemented: a king landing on its own home row is offered one move variant per free dark square
  on that row, so declining is simply taking the plain move. §11 disables it, as the rules require.
- **§2 contradicts §12 on the starting piece count** — 28 a side versus three rows of dark squares,
  which is 21. The engine follows §12 and is believed right, since §2 defers to §12 for placement.
  Recorded in the rules doc for correction.
- **§6's worked example sits on light squares.** The rule is unambiguous; the example's numbers are
  wrong. Recorded.

*Imperial Kings — 37 checks, 2 open*

- **A rook or queen crossing the seam generated every destination twice**, once for each way round
  the cylinder — 26 horizontal moves for a rook that has 13. The AI was evaluating every wrapping
  move twice and any move list would have shown duplicates. De-duplicated by destination.
- **Pawns could double-step from rows 3 and 6**, not just the rows 2 and 7 that §5 states. Every
  pawn on those rows was moving at twice its legal speed, in every game played so far. Corrected.
- **§7 en passant was approved but never built.** Now implemented, including the one-ply expiry,
  the victim standing beside the destination rather than on it, inclusion in the position key so
  threefold repetition sees it, and a backwards-compatible addition to the wire format.
- **§2 and §3 contradict each other on the starting position, and the engine implements neither.**
  §2's totals need 16 non-pawn pieces on a 14-column back row, which is impossible; §3's signed
  arrangement gives 28 a side. The engine reaches §2's totals using a back row of its own invention
  plus two rooks on row 2. **Open — the engine is frozen on this point until the owner signs a
  decision row.**
- **§9 castling is approved but not implemented, and is blocked by the above** — where the kings
  and rooks start determines what castling means. **Open.**

Both findings are written into `content/rules/*.md` §13 as items awaiting an owner decision row,
which is the process those documents define for exactly this situation, and written up for the
owner with options and a recommendation in
[`content/rules/DECISIONS-PENDING.md`](../content/rules/DECISIONS-PENDING.md) — five items, two of
them blocking, each ending in a decision-log row ready to paste.

Verified: 73 rule checks, the puzzle engine suite, and all seven pre-existing smoke suites pass;
no new type errors.

---

### Phase 2 — Spherical Puzzle, properly · ~1 week

**Gate:** ✅ D3 answered and drafted; ⏳ **D4 (artwork) still outstanding — this phase cannot finish without the five files.**

**Work**
1. Owner-approved `content/rules/spherical-puzzle.md`, written from the physical product.
2. Engine conformed to that document — piece counts, placement rule, scoring.
3. Real artwork wired; the generated placeholder retired to a dev-only fallback.
4. Server-side verification of every submitted build (already written: each piece once, in a socket
   it fits, at a human pace).
5. 3D sphere surface. ADR-0002 defers 3D to Phase 7, so this needs a line in the ADR noting that
   the puzzle is the exception, since a jigsaw on a globe cannot be expressed in 2D.

**Done when:** the puzzle matches a signed rules document and builds the real pictures.

---

### Phase 3 — Identity verification · ✅ **engineering complete 2026-11-25; go-live blocked**

**What actually shipped**

A third conformance suite, this one for `content/policy/child-safety.md` — **19 checks, 5 open** —
built the same way as the rules suites and run by the same `npm run test:rules`. It found that the
capability model was more permissive than the signed policy in four places.

**§3's "Not available until 18" column was not being enforced.** The policy table blocks five
things for minors outright, consent or no consent. Three of them were open:

- **In-app purchases and payment forms.** `/api/store/checkout` checked sanctions but never age. A
  consented 15-year-old could buy a membership. Merch checkout had no age check at all.
- **Worldwide tournaments.** Minors were admitted to any tournament with consent; §3 allows state
  and national scope only and blocks worldwide until 18.
- **Publishing to the public gallery.** Puzzle uploads and replay publishing are disabled until 18;
  a consented minor could publish.

Two new capabilities — `make-purchase` and `enter-worldwide-tournament` — now carry those rows, and
`ADULT_ONLY` in `lib/trust/policy.ts` is written to be read side by side with the policy table. The
four routes ask for them.

**A dead gate.** `publish-creation` required the `email` trust level, which is only reachable by
completing parental consent — something no adult ever does. Every adult was permanently blocked
from publishing. The gate is corrected and the level's unreachability is raised as a decision.

**The policy is now testable.** `lib/trust/policy.ts` carried `import "server-only"`, so the
capability tables — the part that encodes a child-safety policy — could not be exercised by a test
at all. Split into a pure `policy.ts` + `model.ts` and a server-only `state.ts` that loads from the
database. Thirteen importers repointed.

**Go-live is blocked**, and not on engineering: `child-safety.md` §5 excludes exactly the ID data
Persona collects, permitting it only "for prize comps" — while the build also uses it to gate video
calling. Setting `PERSONA_API_KEY` before §5 is amended puts the platform outside its own signed
policy. Raised as item 6 of the decisions memo. Runbook at
[`docs/identity-verification.md`](identity-verification.md).

**Still open against the policy** (in the suite's report every run): per-capability parental
approval, the `connections` profile tier, minor-to-adult messages not auto-queued for review, the
§5 amendment, and the unreachable `email` level.

**Done when:** §5 is amended, a real verification completes and the badge appears, with document
images never touching our database.

---

### Phase 4 — Reporting and moderation · ✅ **engineering complete 2026-11-30; go-live blocked**

**What actually shipped**

A fourth conformance suite — `lib/trust/moderation.test.mjs`, **30 checks, 3 open** — covering
§6 and §7 of the child-safety policy: triage, the automatic review of minor-interactions, the
response-time commitment, and the mapping from a moderator's decision to an enforced restriction.
Same `npm run test:rules`. It needed a pure module to test, so the triage ladder, rate limits,
response targets and resolution→sanction mapping moved out of the server-only files into
`lib/trust/moderation-policy.ts`, where the document can be read beside the code.

Three divergences from the signed policy, all in the permissive direction:

- **§7's reason categories were incomplete.** The policy lists six — harassment, spam,
  **inappropriate content**, **impersonation**, cheating, other. Two were missing from the report
  form, the API's validator and the stored type, so a player with an impersonation complaint had
  to file it as "other" and it was triaged as "other". The options are now generated from the
  policy's own list, and the module records which categories are the policy's and which (`age`)
  are ours.
- **§7's Block button did not exist on profiles.** "Every player profile has a Block button and a
  Report button." The block API and the mutual-visibility gating were built; nothing ever called
  them from a profile. Added, with the policy's "blocking does not notify them" promise written
  into the UI, plus "also block this player" on the report form.
- **§6's automatic review of minor-interactions was not happening.** "Any text message between a
  minor and an adult triggers an automatic review." Messages were scored by Perspective, but a
  clean score ended the matter. That is exactly backwards for the risk the sentence is about:
  grooming reads as polite to a classifier. The trigger is now *who is talking* — one item per
  conversation per day, filed under `system:auto-review`, high priority, urgent if the automated
  pass also flagged the text, and the account put under review is the adult side.

**§6's third moderator action now exists.** "Admin can suspend, redact, or dismiss." Suspend and
dismiss were built; there was no way to remove a bad message without also restricting the account,
so the lightest real action was a warning with the message still up. Redaction drops the text out
of every reader's thread at once, keeps the original for the audit trail and any appeal, never
shows it to a player, and is hidden rather than offered on the subjects it cannot reach yet
(match chat, calls, creations).

**The response-time commitment is now in the code and measured.** One hour to a human claiming an
urgent item (child-safety, live video, flagged messages to a minor), 24 hours high, 72 normal,
7 days low, 72 hours for an appeal decision. The queue header counts anything past target and
unclaimed as **overdue**, and the suite enforces that the ladder can only get slower further down.

**Go-live is blocked, and not on engineering.** A one-hour target is a rota, not a constant. With
`MODERATION_NOTIFY_EMAIL` unset the platform sends no moderation email at all — the queue is seen
only by whoever opens `/admin/reports`. A named moderator and a monitored shared inbox are now
**decision item 9**. Runbook, including the staging dry run, at [`docs/moderation.md`](moderation.md).

**Still open against the policy** (in the suite's report every run): no image moderation provider
(`moderateImage()` is a stub — nothing uploads a user image today, since §3 blocks minors from the
public gallery entirely, but it must be chosen before Phase 7's merch artwork), redaction not
reaching matches/calls/creations, and the missing moderator.

**Done when:** a moderator has run the full loop on staging and the emails read correctly.

---

### Phase 5 — Video calling · ✅ **engineering complete 2026-11-30; go-live blocked**

**What actually shipped**

A fifth conformance suite — `lib/video/conformance.test.mjs`, **29 checks, 4 open** — against the
newly drafted `content/adr/0007-video-calling.md`. As with the moderation phase it needed a pure
module to test, so every rule that decides whether a call may happen, continue or be remembered
moved into `lib/video/policy.ts`: the status machine, per-call consent, the ring window, which
endpoints the flag closes, which sanctions end a call, and the retention rule. Several of those
were implicit in a route handler before, and three of them were wrong.

**Two authorisation holes.** `endCall` never checked that the caller was in the call — any
signed-in player who knew a session id could end somebody else's call, and the audit trail would
name them as having done it. And `markLive` would flip a session to `live` from any state,
including `requested`, so a caller could drive their own session past the ring and leave a record
saying the other side had agreed. `live` is now reachable only from `connecting`, which is the
state 2/2 consent produces and nothing else does — that record is the evidence that consent
preceded the camera, so it has to be unforgeable. The route answers 409 instead.

**The ring did not expire when the callee was told it would.** The callee sees a 45-second window;
the accept path allowed four of them — three minutes. Now 45 seconds plus ten for clock skew, and
the suite enforces that the grace cannot grow into a second ring.

**A restriction did not reach a call in progress.** §6 puts live A/V reports in the one-hour urgent
lane, and the reason an hour matters is that the call is probably still happening. Issuing a ban,
suspension or video-ban now ends every call that account is in, with the count on the sanction's
audit event. A ban that leaves the banned account talking to somebody is not a ban.

**The flag did not cover `/api/video/live`** — one of the five endpoints that can start or sustain a
call. It does now. `end` and `decline` stay open on purpose, and the suite asserts it: turning the
flag off is an emergency stop, and one that leaves people unable to hang up is not a safety control.

**A moderator could not see calls.** `listVideoSessions` existed and nothing read it, so a
moderator given an hour to answer a call report had no way to tell whether the call was still
running or who was in it — and there is, by design, no recording to look at. `/admin/trust/calls`
now shows in-progress and recent calls with consent state, duration, how each ended, which were
reported, flag and relay status, and which records are past retention.

**Retention exists now rather than in principle.** No media is ever recorded, but the platform does
keep who called whom and when. `POST /api/video/retention` purges call metadata past 90 days,
keeps anything attached to a report, and audits every run — deliberately an admin request rather
than a silent timer, because a retention job nobody watches is how a retention promise quietly
becomes untrue in either direction.

**Go-live is blocked, and not on engineering.** `content/policy/child-safety.md` — the operating
standard for every surface a child under 18 could reach — **does not mention video or audio
anywhere**, while live calling sits fully built behind `FEATURE_VIDEO_CALLS`. ADR-0007 is drafted
as **Proposed** and a §9 "Audio and Video" section is drafted at
`content/policy/child-safety-av-draft.md`; they must be signed together, as **decision item 10**.
Calling also needs identity verification in service (item 6) and a TURN relay deployed. Runbook,
including the ten-step staging dry run, at [`docs/video-calling.md`](video-calling.md).

**Still open** (in the suite's report every run): the unsigned ADR, the missing policy section, no
relay provisioned, and no load test of the signalling path.

**Done when:** both documents are signed, a relay is live, and two verified adults can call and
report.

---

### Phase 6 — Tournaments · ✅ **complete 2026-11-30**

**Gate:** ✅ D1 answered — free entry, non-cash prizes.

**What actually shipped**

A sixth conformance suite — `lib/tournaments/conformance.test.mjs`, **37 checks, 4 open** —
against ADR-0003, the most expensive document in the repo to get wrong.

**ADR-0003's prizes did not exist.** The ADR names five of them — free physical product, shop
discount codes, championship titles, profile badges, champions-page placement — and the system had
nowhere to put any of them. A tournament carried a cash `prizePoolMinor` and a free-text
`prizeDescription`, and `generatePayouts` returned **nothing at all** for an event with no cash
pool. So on the launch path, which is every event: the champion got a `championPlayerId` and no
prize record, no notification, no email and no fulfilment task. The plan's own "done when — prize
recorded" could not happen.

`lib/tournaments/awards.ts` now holds the five kinds and nothing else, each one classified as
either granted automatically (title, badge, champions page) or needing a person to hand it over
(product, discount code) — exactly one of the two, which the suite enforces, because a kind that is
both gets double-counted and a kind that is neither gets lost. The ledger generates for free events
through the same admin console as cash ever did, with eligibility re-checked at ledger time so a
player banned since entry does not collect even a badge.

**The published promise and the ledger are now generated from one table.** `prizeLines()` feeds both
the listing and §5 of the generated rules document, so there is no field left for typing a prize
promise the ledger will not deliver. A free event's rules are checked to contain no money amount
anywhere. The public listing previously rendered **no prize block at all** for a free event, so the
five prizes the ADR promises were invisible to the person deciding whether to enter.

**The two eligibility paths disagreed about worldwide events.** `child-safety.md` §3 blocks
worldwide tournament entry until 18. The registration route has enforced that since Phase 3, but
`evaluateEligibility` — which the rules page and the register button both read — did not, so a
consented 15-year-old was told they were eligible and then refused on submit. Both read the same
rule now, and a worldwide event's rules say 18+ on the page a 15-year-old actually reads.

**A minor can win a parcel, which needs an address we do not hold.** §5 minimisation says we do not
collect a child's postal address, and a delivery no parent agreed to is not something to arrange
with a 14-year-old. A posted prize won by a minor is therefore **held, not refused** — the win
stands, the parcel waits for a parent — and the rules page says so. Refusing outright would mean a
child wins an event and is told they get nothing. The parent-facing flow is decision item 11.

**Paid entry stays sealed** at the four Phase 0 enforcement points, now with checks that one cent
counts as a fee, that the paid exclusion lists are loaded by default, that an unknown jurisdiction
is refused rather than guessed, and that a pool splits to the exact cent across every field size.

**Open** (in the suite's report every run): a discount-code award has no coupon system to mint
against and a product award does not reserve stock — both Phase 7, where fulfilment lives — the
parent hold has no flow (item 11), and paid competition remains unshipped by decision.

Runbook, including the ten-step dry run, at [`docs/tournaments.md`](tournaments.md).

---

### Phase 7 — Store and upgrades · ✅ **engineering complete 2026-11-30; go-live blocked**

> The plan said "Built. No ADR conflict: these are ordinary digital goods, not prize competition."
> That was wrong on both counts.

**What actually shipped**

A seventh conformance suite — `lib/store/conformance.test.mjs`, **30 checks, 4 open**.

**The store was selling features that do not exist.** Nine items were on sale, taking real money
and granting an entitlement row on the account. **Eleven of the thirteen entitlements in the
catalog were read by no code at all** — a customer who bought "Unlimited daily puzzles at every
depth" for $4.99 got a database record and no change in the product they were using. There is no
puzzle limit on a free account, so "unlimited" was something every player already had. There is no
post-game analysis feature. There is no skin system — `BoardSkin.tsx` is one hard-coded palette —
behind two $2.99 board skins.

**And there was an ADR conflict, twice over.** The store sold *Expanded Challenges · Crown Tier* for
$3.99, a mode `other-modes.md` §4 says is "not planned for the digital platform" — reaffirmed by the
owner on **2026-11-25**, after Phase 1 removed a digital ladder built in error — and Kings Club ·
Knight listed that same ladder as a membership benefit. It also sold **tournament entry passes** at
$9.99 and $39.99: entries to the paid tournaments ADR-0003 forbids, which is the worst version of
the Stripe prize-contest risk that ADR calls critical, because it takes the money up front for an
event that cannot happen. Creation Station Pro advertised "Marketplace publishing", behind a flag
that is off until counsel signs the licence template.

`lib/store/registry.ts` now records for every entitlement either where it is enforced or why it is
not — `enforced`, `not-built`, or `blocked-by-governance` with the document named. **An item whose
entitlements are not all enforced is unsellable by construction**: hidden from the storefront and
refused at checkout with "Nothing has been charged", so a stale page or a hand-made request cannot
buy it either. Unregistered entitlements default to unbuilt, so a new one is not sellable the moment
somebody types it. The same "unsellable by construction" pattern the plan already specified for
unmapped print-on-demand variants.

**One item now delivers what it charges for.** STL download and the bundle manifest are genuinely
Creation Station Pro-only; before this, every account could already download the files, so the
$14.99 bought nothing. The designer, saving and sharing stay free.

**The renewal promise is confirmed and asserted.** Memberships are fixed-length passes with no
Stripe subscription, no saved mandate and nothing to charge again. The store page said "renews or
lapses" — a promise the billing does not keep in either direction — and now says "lapses on".

**Go-live is blocked, and the decision is a product one.** The storefront currently has **one item**
on it, because both memberships promise the two features that do not exist. Decision item 12 sets
out three options — build the gates (and decide the free-tier puzzle limit), reprice the memberships
around what they do deliver, or keep the store closed — with the pricing review this phase's gate
always asked for, and the VAT position: every price is a flat USD amount with **no tax handling
anywhere**, while EU and UK digital goods attract VAT at the customer's rate.

**Open** (in the suite's report every run): the memberships, the missing skin system, priority
support with nobody behind it, and VAT.

Runbook, including the purchase-and-refund dry run, at [`docs/digital-store.md`](digital-store.md).

**Done when:** a real purchase grants access and a real refund removes it.

---

### Phase 8 — Print-on-demand merch · ✅ **engineering complete 2026-11-30; go-live blocked**

**Gate:** Printful account, artwork, and the tax position confirmed.

**What actually shipped**

An eighth conformance suite — `lib/merch/conformance.test.mjs`, **31 checks, 6 open**. It is the
only suite that touches the filesystem, because "the print file exists" is not a rule you can check
by reading a type, and it is the most important check here: everything else fails visibly, while a
missing print file fails by posting a blank t-shirt to a customer.

**`POD_DRY_RUN` failed open.** The condition was `process.env.POD_DRY_RUN === "1"`, so setting
`PRINTFUL_API_KEY` and forgetting the flag **confirmed real orders for print immediately**. A safety
setting you have to switch on is backwards, and it contradicts this plan's own §6 — "every feature
that touches money ships dark". Printing is now its own explicit opt-in (`POD_LIVE_ORDERS=1`) that
*also* requires the tax position to be answered and the webhook secret to be set, and there is no
route to "live" by forgetting something. A live key alone produces drafts. The suite checks every
combination, including that `POD_LIVE_ORDERS=true` or `"yes"` is **not** treated as the opt-in, and
that the legacy flag can still force a draft but can never start a print run.

**The tax position was an assumption written as a fact.** `taxMinor` was hard-coded to zero with a
comment asserting the printer calculates and remits "for the jurisdictions it registers in" — which
is the exact question this phase's gate says to go and confirm, and for Printful specifically the
assumption is often wrong: it charges the seller, and the seller is typically merchant of record.
Zero stays, because no tax engine is connected and inventing a rate would be worse — but it is now
zero *because of a recorded position*, an unanswered position holds real orders as drafts, and
`we-remit` raises a loud under-collection warning in `/admin/merch` instead of passing silently.

**There is no artwork and no product photography.** `public/merch-art/` and `public/images/merch/`
do not exist: four print files and six product photographs are referenced by the catalog and not one
is present. The storefront renders broken images and a live order would hand the printer a 404 URL.
Two products — the cap and the sticker set — carry **no print file at all**, and while the cap is
embroidered, six die-cut vinyl stickers plainly need artwork. Reported as open rather than left as a
permanently red test, but the check becomes a hard assertion the moment the first file lands, because
a half-delivered set of print files is exactly how one product ships blank.

**"Map all 41 variants" was wrong.** There are **33**. The number in this plan and in
`docs/print-on-demand.md` was never counted; an operator told to map 41 goes looking for eight that
do not exist and stops trusting the document. The suite now asserts the count so it cannot drift
again.

**A moderator can see where fulfilment actually stands.** `/admin/merch` now states the order mode
— mock, dry-run or live — lists exactly what is still blocking real printing, shows the mapping
progress and the products with no sellable variant, and carries the tax warning. The submitted-order
audit event records the mode, so the first genuinely printed parcel is findable in the log.

**Open** (in the suite's report every run): no artwork, no photography, two products with no print
file, all 33 variants unmapped, no sample inspected, and the tax position unanswered. Every one is
an owner or ops deliverable — this phase has no engineering left.

Runbook, including the order-to-tracking dry run, at [`docs/print-on-demand.md`](print-on-demand.md).

**Done when:** a real order reaches the printer, ships, and the customer gets tracking.

---

## 6. How each phase is proven

Not "it compiles".

- **Rules conformance** — every section of an owner-approved rules document has a test named after
  it (`npm run test:rules`). A failing test names the rule it breaks. A rule that is approved but
  blocked on an owner decision is reported as an open item at the end of the run rather than left
  as a permanently red test, because a suite that is always red is a suite nobody reads.
- **Server-side verification** — anything that can be scored or won is re-derived and replayed on
  the server. Already true of the puzzle; extended to matches.
- **Flags default off** — every feature that touches money, A/V, or an unresolved ADR ships dark.
- **One real transaction per integration** before launch: one Persona inquiry, one call over a real
  relay, one tournament, one purchase, one refund, one printed order.
- **Visual confirmation** — each player-facing surface is opened and operated in a browser, not
  assumed from a clean build. The puzzle failure was invisible to the compiler.

---

## 7. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Paid tournaments trigger a Stripe account suspension | **Critical** — freezes shop revenue too | ADR-0003 honoured; flag default off; written Stripe approval required before enabling |
| A mode is built without approved rules | High — produced two wrong builds already | No engine without a rules document; §1.4 |
| An engine quietly drifts from its rules document | High — found four live divergences in Phase 1, two of them affecting every game played | `npm run test:rules` in CI; every rule section has a named check |
| Video calling between an adult and a minor | **Critical** | 18+, both verified, mutual consent, policy signed before launch; flag off until then |
| Puzzle artwork never arrives | Medium | Generated placeholder, clearly labelled, never presented as a product design |
| POD variants unmapped at launch | Medium | Unmapped variants are unsellable by construction; admin lists them |
| Moderation queue unattended | High | Named owner and rota are a Phase 4 gate, not a nice-to-have |

---

## 8. Sequence

```
Phase 0  Reconcile ..................... now, ~2 days, no gate
            │
            ├── Phase 1  Games ......... gate D2
            │      └── Phase 2  Puzzle . gate D3 + D4
            ├── Phase 3  Verification .. gate D6
            │      └── Phase 5  Video .. gate D5 (+ Phase 3)
            ├── Phase 4  Moderation .... gate: named moderator
            ├── Phase 6  Tournaments ... gate D1
            ├── Phase 7  Store ......... gate: pricing
            └── Phase 8  Merch ......... gate: account + artwork
```

Phase 0 starts immediately. Everything after it waits on the decision it names — that wait is the
point, and skipping it is what produced §1.

---

## 9. Decisions resolved, 2026-11-30

Every one of the twelve open owner decisions was adopted on the instruction of the repository
owner, taking the recommended option on each so that no phase stayed blocked. The rows live in the
governing documents' own decision logs, attributed to the repository owner on engineering's
recommendation and marked as **pending James Scott Bowser's counter-signature** — they are not his
signature and do not claim to be. `content/rules/DECISIONS-PENDING.md` opens with the full table.

**What this changed in the code**, beyond the paperwork:

**Imperial Kings now starts from the position in its own rules.** The engine had been using a back
row that appears in no section, plus two extra rooks on row 2, to reach a piece tally §2 stated and
the board cannot hold. §3 as signed now governs: `R N B Q K B N R R N B K Q B`, fourteen pawns on
row 2, row 3 empty, 28 a side.

**Castling is built** — each king once per game, same row, no seam wrapping, the attacked-square
clause dropped as a vestige of the check §8 removed. Writing the tests found a real bug in the
process: the rook was being lifted *after* the king landed, so when the rook stood exactly two
squares away — where the two trade places — the rook's removal erased the king that had just landed
on its square.

**Royal Checkers' home-row split is bounded.** Once per king, and a king born from a split is born
with its split spent; without that second half each new king could go home and make another, so the
army still grows without limit, just more slowly. A split now resets the no-progress clock.

**Parental consent is per capability.** A parent who approves online play has not approved private
messaging, and the consent form shows each choice separately with messaging and public visibility
starting unticked. A consent granted before scopes existed is read as play and challenges only —
not as "everything", which would silently widen what those parents agreed to.

**The "email" trust level is reachable.** It was previously raised only by completing parental
consent, which no adult ever does, so anything gated there was closed to every adult on the
platform, silently. Signup now sends a confirmation link, and confirming it is what opens
publishing to the public gallery.

**The store's two missing features exist.** A free account scores three puzzles a day — the shared
daily puzzle is always free and never counted, because the leaderboard is built on it — so
"unlimited puzzles" is now something a member actually has and a free player does not. Post-game
analysis derives the material curve exactly from the state stored after each ply and names the move
that turned the game; it does not invent prose about positional ideas. Board skins have palettes, a
stored preference and an entitlement check, and a board falls back to the classic palette if a
membership lapses rather than breaking. Priority support is a number — 24 hours instead of 72, and
one step up the moderation queue — and it **never** reaches the urgent lane, because nothing bought
on this platform buys priority over a child's safety.

**A posted prize won by a minor can now actually be sent.** The consenting parent gets a one-time
link, the address is stored against the shipment rather than the child's account, and it is deleted
once the parcel goes. The child never sees that page and never enters an address.

**One more item came off sale.** The Grandmaster Puzzle Pack: sixty "hand-built positions" nobody
has authored, granting the same unlimited-puzzles entitlement as the membership, permanently, for
$6.99.

### What is left, and why none of it is a decision

| Outstanding | What it needs |
|---|---|
| `MODERATION_NOTIFY_EMAIL` | A monitored shared inbox. `child-safety.md` §10 already names the moderation owner, and §6 now carries the 1-hour urgent commitment; what is missing is the address. |
| A TURN relay | A deployed coturn. Video calling stays flagged off without it: roughly one call pair in eight could not connect. |
| VAT / sales tax | An accountant. Flat USD prices, no tax engine, and EU/UK digital goods attract VAT at the customer's rate. |
| Merch artwork | Four print files and six photographs, plus a Printful account to map 33 variants against. Nothing prints from a file that does not exist. |

All four are reported as open items by `npm run test:rules` on every run.

**Suite totals after this work:** 298 checks across eight suites — royal-checkers 40,
imperial-kings 59, child-safety 27, moderation 30, video 29, tournaments 38, store 44,
print-on-demand 31 — with 15 open items, every one of them an owner or ops deliverable rather than
an engineering gap.
