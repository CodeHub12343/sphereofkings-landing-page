# Rules decisions — **all twelve resolved 2026-11-30**

> Raised: 25 November 2026, by conformance testing against the signed rules and policy documents.
> For: James Scott Bowser
> **Status: every item below was adopted on 2026-11-30, on the instruction of the repository
> owner, who asked for the recommended option on each so that no phase stayed blocked.**

## What was adopted, and where it is now recorded

The recommended option was taken on every item. Each one is now a dated row in the governing
document's own decision log, where it can be read, argued with and superseded. **Those rows are
attributed to the repository owner on engineering's recommendation, and they are marked as pending
James Scott Bowser's counter-signature — they are not his signature and do not claim to be.**

| # | Decision taken | Recorded in |
|---|---|---|
| 1 | Imperial Kings starts from §3 as signed: 28 a side, 14 pawns on row 2, row 3 empty; §2's tally corrected to 3 rooks and 3 knights | `imperial-kings.md` §2, §12 |
| 2 | Castling: each king once per game, same row, no wrapping, attacked-square clause dropped | `imperial-kings.md` §9, §12 |
| 3 | §10 split once per king, a split-born king born spent, and a split resets the draw clock | `royal-checkers.md` §12 |
| 4 | Royal Checkers piece tally corrected 28 → 21 | `royal-checkers.md` §2, §12 |
| 5 | §6's wrapping example corrected to dark squares | `royal-checkers.md` §6, §12 |
| 6 | §5.1 added: the approved verification tier, the three capabilities it gates, the six facts stored | `child-safety.md` §5.1, §11 |
| 7 | Parental consent is per capability; a minor's messages stay closed until messaging is approved | `child-safety.md` §3, §11 |
| 8 | Email confirmation at signup makes the "email" trust level reachable, and gates public publishing | `child-safety.md` §11 |
| 9 | The 1-hour urgent / 24h / 72h / 7-day commitment recorded; §10 already names the moderation owner | `child-safety.md` §6, §11 |
| 10 | ADR-0007 **Accepted**; §9 Audio and Video adopted | `adr/0007-video-calling.md`, `child-safety.md` §9 |
| 11 | A posted prize won by a minor is released by a parent confirming an address through a one-time link; the address is deleted after dispatch | `child-safety.md` §3 reading; `lib/tournaments/prize-address.ts` |
| 12 | Build the gates: a 3-a-day free puzzle limit, post-game analysis, a working skin system, priority support as a number | `lib/store/gates.ts`, `lib/store/registry.ts` |

Two of these were decided **more strictly than the document**, because the stricter reading was the
safe one and it is cheaper to loosen later than to explain afterwards:

- **§3's `connections` profile tier** was not built. A minor's profile stays private until 18
  rather than visible to a connections list that does not exist. The policy's intent is met and no
  friends graph had to be invented to serve one setting.
- **A king born from a §10 split** is born with its split already spent. "Once per king" alone
  still lets each new king make another, so the army grows without limit, just more slowly.

## What is still outstanding, and why none of it is a decision

Four things remain, and not one of them can be settled by choosing an option — they need a person,
an account, an accountant or a file:

| Outstanding | What it needs |
|---|---|
| `MODERATION_NOTIFY_EMAIL` unset | A monitored shared inbox address. Reports are filed, triaged and enforceable without it; nobody is emailed when one arrives. |
| No TURN relay | A deployed coturn (or equivalent). Video calling stays flagged off without it, because roughly one call pair in eight could not connect. |
| VAT / sales tax | An accountant. Every price is flat USD with no tax engine; EU and UK digital goods attract VAT at the customer's rate. |
| Merch artwork and photography | Four print files and six product photographs. Nothing can be printed from a file that does not exist, and all 33 variants stay unmapped and unsellable until there is a Printful account to map them to. |

Each is reported as an open item by `npm run test:rules` on every run, rather than hidden.

---

> The original write-ups follow, unchanged, so the alternatives that were rejected stay on the
> record. Where an item says "recommended", that is the option that was taken.

---

## Item 1 — Imperial Kings: what is the starting position? **BLOCKING**

### The problem

Two sections of `imperial-kings.md` describe different armies, and they cannot both be right.

**§2 "Pieces"** lists, per player:

> 2 Kings · 2 Queens · **4 Rooks** · 4 Bishops · **4 Knights** · 14 Pawns — **30 pieces per player**

**§3 "Standard Starting Position"** gives the back row, marked *(owner-signed)*:

```
Rook · Knight · Bishop · Queen · King · Bishop · Knight · Rook · Rook · Knight · Bishop · King · Queen · Bishop
```

Count that row: **3 rooks, 3 knights, 4 bishops, 2 queens, 2 kings** — fourteen pieces, filling
the fourteen columns. With fourteen pawns on row 2 that is **28 pieces per player**, not 30.

§2 needs sixteen non-pawn pieces. The back row has fourteen squares. **The two cannot be
reconciled** without putting pieces somewhere §3 does not mention.

### What the engine does today

Neither. It uses a back row that appears in no document —

```
Knight · Bishop · Queen · Knight · King · Bishop · Rook · Rook · Bishop · King · Knight · Queen · Bishop · Knight
```

— and then places **two extra rooks on row 2**, at columns 1 and 14, with twelve pawns between
them and the remaining two pawns pushed up to row 3. That reaches §2's thirty pieces, by an
arrangement nobody signed.

So today's game is played from a position that matches neither section of its own rules.

### Your options

**A — Adopt §3 exactly as signed.** 28 pieces a side. The back row above, fourteen pawns on row 2,
row 3 empty. §2's tally is corrected to 3 rooks and 3 knights.

- The only arrangement with a signature on the line itself.
- Symmetrical and readable: the two kings sit at columns 5 and 12, each flanked by a bishop.
- Rooks at columns 1, 8 and 9 — one on each wing and a pair meeting at the seam midpoint, which
  is a genuinely interesting feature of a cylindrical board.
- Makes castling (item 2) straightforward to define.

**B — Adopt §2's thirty pieces, and write down where they stand.** Keep four rooks and four
knights, and specify the second row explicitly.

- Requires a new §3 diagram, because the current one does not hold sixteen pieces.
- Whatever the layout, two rooks end up behind the pawn line, where they are close to dead for
  the opening and largely rule themselves out of castling.
- Essentially blesses what the engine already does, but it still has to be written and signed.

**C — Something else entirely**, from the physical product. If the manufactured board has a
printed setup, that should win over both sections, and we will build to it.

### Recommendation

**Option A.** It is the arrangement that was actually signed, it fits the board, it is symmetric,
and it makes the rest of the ruleset coherent. §2's piece tally reads like an early estimate that
§3 later superseded; §2 itself defers to §3 by pointing at it for placement.

### Does this break games in progress?

**No.** Each match stores its own board state from the moment it was created; the starting
position is only consulted when a new match begins. Changing it affects new games only — nothing
in flight is disturbed, and no data migration is needed.

### Decision row, ready to paste into §12

```
| 2026-11-__ | Standard Starting Position is the §3 arrangement as signed: 28 pieces a side,
               14 pawns on row 2, row 3 empty. §2's piece tally corrected to 3 rooks and
               3 knights. | James Scott Bowser |
```

---

## Item 2 — Imperial Kings: castling **BLOCKING, depends on Item 1**

§9 is approved and signed, and is not implemented. It cannot be implemented correctly until item 1
is settled, because where the kings and rooks start decides what castling even means. Under
option B two rooks sit behind pawns and could never castle at all.

Three questions §9 does not answer, which a 14-wide board with two kings makes unavoidable:

**2a. How many castles per side?** §9 says "a king (either one) may castle with any rook of the
same colour". With two kings and three or four rooks that is several possible pairings.
*Options:* each king may castle once (two castles a side), or one castling per side for the whole
game. *Recommended:* each king once — it keeps both kings playable, and the rule already treats
them as equals.

**2b. Where does the king land?** §9 says "the king moves two squares toward the rook, and the
rook moves to the square the king passed over". On an eight-wide board the rook ends up beside the
king. On fourteen columns, a king at column 5 castling toward a rook at column 14 moves to column
7 and the rook jumps to column 6 — leaving the rook nine files from where it started and nowhere
near the king. Confirm that is intended, or cap castling to rooks within a set distance.
*Recommended:* confirm as written. It is unusual but consistent, and the two-square king move is
the part players will recognise.

**2c. The attacked-square restriction.** §9 forbids the king passing through or landing on an
attacked square *during the castling move itself*. The engine has no concept of an attacked square
at all — §8 removed check from the game, so nothing computes attacks today. Implementing this
clause means building attack detection used by exactly one rule.
*Options:* keep the restriction (needs attack detection, roughly a day's work, and a modest cost on
every move generation), or drop it and let castling be unconditional on the squares being empty.
*Recommended:* drop it. It is a vestige of check, and §8 deliberately removed check from this game.
A king may already walk into an attacked square on any normal move — forbidding it only while
castling is inconsistent.

### Decision row, ready to paste into §12

```
| 2026-11-__ | Castling: each king may castle once per game with any rook of its own colour on
               the same row, all squares between empty, no seam wrapping. The king moves two
               squares toward the rook; the rook moves to the square the king passed over. The
               attacked-square restriction is dropped, consistent with §8's removal of check.
               | James Scott Bowser |
```

---

## Item 3 — Royal Checkers: can a king split more than once?

§10 "Stacked King Returns Home" was approved but had never been built. It is built now — a king
landing on its own home row is offered the split, placing a second king on any free dark square of
that row.

Two things §10 does not settle:

**3a. Is it repeatable?** §10 says the option "expires at the end of the turn", and then that the
king "may return again later". Read literally, a king can shuttle home and split every few turns,
and each split adds a king. There is no ceiling. A player who gets one king safely behind their
own lines could manufacture an army.

*Options:* once per king (track which kings have split), once per game per side, or unlimited as
written. *Recommended:* **once per king.** It keeps the variation's flavour — a reward for getting
a king home — without turning the home row into a factory.

**3b. Does a split reset the 40-move draw clock?** §9 counts plies since the last capture or
non-king move. A split is neither, so as the rules stand the clock keeps running even though
material just changed. *Recommended:* treat a split as progress and reset the clock, since the
position has materially changed.

Currently implemented as written: unlimited, and the clock is not reset. Both change in one line
each if you choose otherwise.

### Decision row, ready to paste into §12

```
| 2026-11-__ | §10 split is available once per king. A split resets the §9 no-progress clock.
               | James Scott Bowser |
```

---

## Item 4 — Royal Checkers: §2's piece count is wrong (editorial)

§2 says each player starts with **28 pieces**. §12's signed row says "three rows of 14 pieces per
player on dark squares" — three rows of seven dark squares each, which is **21**. The engine
implements 21 and is believed correct, since §2 explicitly defers to §12 for placement.

No engine change. §2's number should read 21.

---

## Item 5 — Royal Checkers: §6's worked example uses light squares (editorial)

§1 defines play on dark squares. §6's first example, "(14,3) → (1,4)", sits correctly on dark
squares. Its second example — the seam-crossing combo "(13,3) over (14,4) landing (1,5)" — sits
entirely on light ones, so as written it could not be played.

The rule itself is clear and the engine implements it correctly; only the example's coordinates are
wrong. Shifting them one row, to "(13,4) over (14,5) landing (1,6)", makes the example legal and
keeps the point it is making.

No engine change. The example's numbers should be corrected.

---

## Item 6 — Identity verification needs a §5 amendment **BLOCKING for Phase 3**

`child-safety.md` §5 "Data Minimisation" says we do **not** collect:

> Facial, biometric, or ID data (**unless a future verification tier is approved for prize comps**).

Persona identity verification is built. It is held behind credentials that are not set, so nothing
has run — but the moment they are set, real players are routed through a government-ID and selfie
check. That is exactly the data §5 excludes, and the parenthesis anticipates it only "for prize
comps". The build currently uses it to gate **video calling** as well, which §5 did not contemplate.

**What is actually retained.** Document images and numbers stay with the provider and never reach
our database. We keep four derived facts plus two dates:

| Kept | Why |
|---|---|
| over 18 (true/false) | the age gate for video, paid events and prizes |
| over 21 (true/false) | reserved; not used by any gate today |
| country code | jurisdiction check for prize events |
| name matched the account (true/false) | fraud signal |
| date verified, re-check due | expiry after 24 months |

**Options:** (a) amend §5 to approve a verification tier covering prize competition **and** video
calling, naming exactly the six fields above [recommended]; (b) approve it for prize competition
only, and find a different gate for video calling; (c) do not approve, which means video calling
and paid events cannot launch at all.

**Recommendation: (a).** Video calling between strangers is the highest-risk surface on the
platform, and identity verification is the control that makes it defensible. Narrowing the tier to
prize comps only would leave A/V gated on nothing stronger than a self-attested birth year.

```
| 2026-11-__ | §5 amended: an identity-verification tier is approved for prize competition and
               for video calling. Retained: over-18, over-21, country, name-match, date verified,
               re-check due. Document images and numbers are never stored by Sphere of Kings.
               | James Scott Bowser |
```

---

## Item 7 — Does one parental consent unlock everything?

`child-safety.md` §3 sets minors to `allowMessages = none` and `allowChallenges = connections`,
each opt-in "requires parent approval", and §4 step 3 shows the parent the account's "requested
capabilities" before they consent.

Today a single consent unlocks chat, direct messages and challenges together. The parent approves
once and the child gets all three.

**Options:** (a) keep one consent for everything, and amend §3 to say so; (b) build a consent
record carrying which capabilities were approved, and show the parent a list of checkboxes
[recommended, and what §3 and §4 already describe]; (c) narrow the default so a consented minor
gets play and challenges but **not** direct messages, which is the riskiest of the three.

**Recommendation: (b) if there is time, (c) if there is not.** Option (c) is a one-line change and
closes the biggest gap — unsolicited direct messages to a 13-year-old — without new schema.

```
| 2026-11-__ | Parental consent is recorded per capability; the consent page lists what is being
               approved. Until that ships, a consented minor may play and accept challenges but
               may not send or receive direct messages. | James Scott Bowser |
```

---

## Item 8 — The "email" trust level is unreachable for adults

The platform has five trust levels, and the only thing that raises an account to **email** is
completing the parental-consent round trip — which an adult never does. Any capability gated at
that level would be permanently closed to every adult on the platform.

Nothing is gated there today (the one capability that was, publishing a creation, has been moved
down), so this is latent rather than live. But the level is a trap for the next person who uses it.

**Options:** (a) add an email-confirmation step at player signup, which the subscriber list already
does with double opt-in, and make the level mean something [recommended]; (b) retire the level and
go straight from registered to identity-verified.

```
| 2026-11-__ | Player signup gains an email-confirmation step; completing it raises the account to
               the "email" trust level. | James Scott Bowser |
```

---

## Item 9 — Who is the moderator, and what address do they watch? **BLOCKING for Phase 4**

### The problem

`content/policy/child-safety.md` §6 promises a human review queue. The queue is built, triaged and
enforced, and `lib/trust/moderation-policy.ts` now carries the response-time commitment that goes
with it:

| Lane | What lands there | Target to a human claiming it |
|---|---|---|
| Urgent | child-safety allegations, live video reports, flagged messages to a minor | **1 hour** |
| High | harassment, inappropriate content, any minor↔adult message | 24 hours |
| Normal | impersonation, cheating, uncategorised | 72 hours |
| Low | spam | 7 days |
| Appeals | a player disputing a restriction | 72 hours |

A one-hour target is a rota, not a constant. Nothing in the code can satisfy it. Urgent and
escalated reports are emailed to `MODERATION_NOTIFY_EMAIL`; when that variable is unset, **the
platform sends nothing at all and the queue is only seen by whoever happens to open
`/admin/reports`.**

### What is needed

1. A named person (or two, so one can be away) who is accountable for the urgent lane.
2. A monitored address set as `MODERATION_NOTIFY_EMAIL` — a shared inbox, not a personal one, so
   the rota can change without a deploy.
3. Confirmation that one hour is the commitment we want to make. It is the number the admin queue
   now measures itself against: anything past target shows as **overdue** in the header, and that
   count is the one a regulator or an app store would ask about.
4. A dry run on staging: file a report, take it through claim → redact → restrict → appeal →
   overturn, and read the emails that arrive.

If a one-hour urgent response cannot be staffed, say so and the number changes — an honest 4-hour
commitment we meet is worth more than a 1-hour one we do not. What cannot stand is the current
state, where the target is in the code and nobody has agreed to it.

```
| 2026-11-__ | Moderation rota: ______ and ______ own the urgent lane. MODERATION_NOTIFY_EMAIL =
               ______. Urgent target ___ hour(s); appeal decisions within 72 hours. | James Scott Bowser |
```

---

## Item 10 — Video calling needs a signed A/V section and ADR-0007 **BLOCKING for Phase 5**

### The problem

`content/policy/child-safety.md` is "the operating standard for every surface where a child under
18 could reach the Sphere of Kings digital platform". **It does not mention video or audio
anywhere.** Live one-to-one calling is fully built.

A platform with 13-year-olds on it cannot ship live video while its own child-safety policy is
silent about it. That is the Phase 0 failure in its purest form, so the feature sits behind
`FEATURE_VIDEO_CALLS`, off, with five of the seven `/api/video/*` endpoints answering 404.

### What is needed

Two documents, signed together — signing one without the other leaves the gap open:

1. **`content/adr/0007-video-calling.md`** — drafted, status **Proposed**. It records the gates the
   code already enforces: 18+ with no parental override, both sides identity-verified, only inside
   an active match, per-call mutual consent, no recording of any kind, 90-day metadata retention,
   report-ends-the-call, and a sanction ending a call in progress.
2. **A §9 "Audio and Video" section** for the policy — drafted at
   `content/policy/child-safety-av-draft.md`, written to be pasted in as signed text.

### The six things you are actually agreeing to

| | | Why it is a decision and not a detail |
|---|---|---|
| 1 | **18+, no parental override** | A parent cannot consent a 15-year-old into a video call with someone they met in a game. Saying otherwise is a different product. |
| 2 | **Both sides verified**, not just the caller | Costs a verification per participant and shrinks the pool who can call at all. |
| 3 | **Only inside an active match** | No calling from profiles. Bounds who can reach whom, and gives every call an end. |
| 4 | **No recording, ever** | Permanently limits what a moderator can establish about a reported call. The alternative is holding video of people, which is worse. |
| 5 | **90-day metadata retention** | Who/when/how long/how it ended. No media. Reported calls kept longer. |
| 6 | **One-hour response on call reports** | The same commitment as item 9, needing the same named rota. |

### Also required before the flag is flipped

- **A TURN relay.** `lib/video/ice.ts` supports coturn with time-limited credentials; nothing is
  deployed. Without one, roughly one call pair in eight cannot connect. Ops, not engineering.
- **Identity verification live**, which is item 6. No verification, no calling.
- **A load test of the signalling path** (private Pusher channel per match, ADR-0004).

```
| 2026-11-__ | ADR-0007 accepted as drafted; child-safety.md §9 (Audio and Video) adopted as
               drafted. Video calling may be enabled once a TURN relay is live and identity
               verification is in service. | James Scott Bowser |
```

---

## Item 11 — Can a 13–17-year-old be posted a prize?

### The problem

Tournaments are now open from 13 with parental consent, and the launch prize table includes a
**free Sphere of Kings set** for the champion (ADR-0003's "free physical product"). A minor can
therefore win a parcel.

Posting it needs a delivery address for a child. `child-safety.md` §5 is data minimisation and we do
not collect one, and a delivery no parent agreed to is not something to arrange with a 14-year-old
by email.

### What the code does today

The win **stands** and the prize is **held**, not refused — the ledger row says: *"This prize is
posted, so we need a parent or guardian to confirm the delivery address before we can send it."*
The generated rules page says the same thing, so nobody is surprised. Titles, badges, champions-page
placement and discount codes are unaffected: none needs an address, so a minor receives those
normally.

Refusing outright was the alternative and is worse: a child wins an event and is told they get
nothing.

### What is missing

There is no page where a parent confirms an address. An operator resolves each one by hand, out of
band. The parental-consent record (ADR-0006) already holds the parent's verified email, so a flow
has somewhere to start.

### Your options

(a) **Build the parent flow** [recommended] — email the consent-record parent a one-time link, they
    enter the address, it is used for that shipment and not stored on the child's account. Keeps the
    prize, keeps §5.
(b) **Keep the manual hold** — correct today and does not scale past a handful of events.
(c) **Make posted prizes 18+** and give minors a non-posted prize of equivalent standing (a title
    plus a discount code). Simplest, and slightly mean to a 14-year-old who won.

```
| 2026-11-__ | A posted tournament prize won by a player under 18 is released after the consenting
               parent confirms a delivery address through a one-time link; the address is used for
               that shipment and not stored on the account. | James Scott Bowser |
```

---

## Item 12 — The store sells features that do not exist **BLOCKING for Phase 7**

### The problem

The digital store had nine items on sale, taking real money and granting an entitlement row on the
account. **Eleven of the thirteen entitlements in the catalog were read by no code at all.** A
customer who bought "Unlimited daily puzzles at every depth" received a database record and no
change whatsoever in the product they were using.

Three items also sold things the governing documents rule out:

| Item | Price | What was wrong |
|---|---|---|
| Expanded Challenges · Crown Tier | $3.99 | `other-modes.md` §4: the mode is "not planned for the digital platform", **reaffirmed by you on 2026-11-25** after a digital ladder was built in error and removed |
| Tournament entry pass | $9.99 | An entry to the paid tournaments ADR-0003 forbids |
| Tournament entry passes · five | $39.99 | The same, ×5 |

Kings Club · Knight also advertised "The complete Expanded Sphere Challenges ladder" as a
membership benefit, and Creation Station Pro advertised "Marketplace publishing" — which is behind
`FEATURE_LICENSING_MARKETPLACE`, off until counsel signs the licence template.

### What has been done

Nothing undeliverable can now be sold. `lib/store/registry.ts` records, for every entitlement,
where it is enforced or why it is not, and an item whose entitlements are not all enforced is
**unsellable by construction** — hidden from the storefront and refused by checkout, so a stale page
or a hand-made request cannot buy it either. The false benefit lines are gone, and the three items
above are withdrawn (kept in the catalog so a legacy purchase still resolves).

**STL export is now genuinely Pro-only**, which makes Creation Station Pro the one item in the
catalog that delivers what it charges for. Previously every account could already download the
files, so the $14.99 bought nothing.

### What this leaves, and what you need to decide

**The storefront currently has one item on it.** Both memberships grant
`feature.unlimited-puzzles` and `feature.advanced-analysis`, and neither exists — there is no puzzle
limit on a free account, so "unlimited" is something every player already has, and there is no
post-game analysis feature anywhere. The two $2.99 board skins depend on a skin system that is not
there either: `BoardSkin.tsx` is one hard-coded palette.

| | Option | Effect |
|---|---|---|
| (a) | **Build the two gates** [recommended] — a free-tier daily puzzle limit, and post-game analysis | Restores both memberships at current prices. The puzzle limit is the real decision: how many free puzzles a day? |
| (b) | **Reprice the memberships around what they do deliver** — the profile chip, STL export in Sovereign, priority support | Honest immediately, but $4.99 for a profile chip is a thin product |
| (c) | **Keep the store closed** until the features exist | Safest, earns nothing |

Board skins are a small build (a preference on the player, a lookup in `BoardSkin`) and worth doing
whichever option you pick.

### Also unresolved, and needed before the first real sale

- **The pricing review** this phase's gate asks for: $4.99/30 days, $49.99/year, $14.99 Pro,
  $6.99 puzzle pack, $2.99 skins. Nobody has checked these against the market.
- **VAT and sales tax.** Every price is a flat USD amount with no tax handling anywhere. Digital
  goods sold to the EU and UK attract VAT at the customer's rate, and US economic-nexus rules can
  apply per state. Stripe Tax would handle it and nothing is wired to it.
- **Priority support** has no named owner and no response target — the same shape as item 9, and it
  should not be sold until a person owns it.

### Confirmed, and now asserted in code

Memberships are **fixed-length passes that never auto-renew**: no Stripe subscription, no saved
mandate, nothing to charge again. The store page said "renews or lapses", which was a promise the
billing does not keep; it now says "lapses on".

```
| 2026-11-__ | Store: ______ (a / b / c). Free-tier daily puzzle limit: ______. Prices confirmed as
               listed / revised to ______. VAT handled by ______. | James Scott Bowser |
```

---

## Summary

| # | Document | Item | Blocking? | Recommended |
|---|---|---|---|---|
| 1 | Imperial Kings §2/§3 | Starting position contradiction | **Yes** | Adopt §3 as signed (28 a side) |
| 2 | Imperial Kings §9 | Castling, undefined in three ways | **Yes** | Each king once; drop the attacked-square clause |
| 3 | Royal Checkers §10 | Split repeatability and the draw clock | No | Once per king; split resets the clock |
| 4 | Royal Checkers §2 | Piece count says 28, should be 21 | No | Editorial fix |
| 5 | Royal Checkers §6 | Example on light squares | No | Editorial fix |
| 6 | Child-safety §5 | Identity verification needs an approved tier | **Yes** | Amend §5 for prize comps and video |
| 7 | Child-safety §3 | Does one consent unlock chat, messages and challenges? | No | Per-capability consent; block minor DMs meanwhile |
| 8 | Trust levels | The "email" level is unreachable for adults | No | Add email confirmation at signup |
| 9 | Child-safety §6 | No named moderator and no monitored address | **Yes** | Name two, set a shared inbox, confirm the 1-hour urgent target |
| 10 | Child-safety §9 + ADR-0007 | The policy says nothing about video; calling is built | **Yes** | Accept ADR-0007 and the drafted §9 together |
| 11 | Child-safety §3/§5 | A minor can win a posted prize and we hold no address | No | Build the parent address flow |
| 12 | other-modes §4 + ADR-0003 | The store sold features that do not exist | **Yes** | Build the puzzle limit and analysis gates; settle VAT |

Once items 1 and 2 are signed, Imperial Kings unfreezes and castling can be built. Item 6 gates
identity verification going live at all, and with it video calling and paid competition. Item 3 is
a one-line change either way. Items 4, 5 and 8 are small. Item 7 is the one with real safety weight.
Item 9 is not an engineering question at all — the moderation queue is finished and waiting for a
person to be accountable for it. Item 10 is the same shape one step further: video calling is built
and inert, and what it waits on is two signatures and a relay.
