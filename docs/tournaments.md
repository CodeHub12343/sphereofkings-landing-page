# Tournaments — runbook

> The operating document for competitive events. It implements
> `content/adr/0003-tournaments-free-only.md` (**Accepted**) and `content/policy/child-safety.md`
> §3/§4.
>
> The machine-checked half lives in `nextjs/lib/tournaments/awards.ts` and
> `nextjs/lib/tournaments/legal.ts`, verified by `nextjs/lib/tournaments/conformance.test.mjs`
> (`npm run test:rules`). If the code disagrees with ADR-0003, the code is wrong.

---

## 0. The one thing to understand

**Every event is free to enter and every prize is non-cash.** That is not a soft default — it is
an accepted ADR, and ADR-0003 spells out why the paid path is the expensive mistake: many US states
treat paid-entry skill contests with prizes as games of chance, and **Stripe's acceptable-use
policy restricts prize-contest processing, so a suspension would freeze the shop's revenue too, not
just tournaments.**

Paid entry is sealed behind `FEATURE_PAID_TOURNAMENTS` at four independent points:

| Where | What it stops |
|---|---|
| `app/admin/tournaments/actions.ts` | An admin cannot create an event with a fee or a cash pool |
| `app/api/tournaments/[slug]/pay/route.ts` | No route can take a fee |
| `app/api/tournaments/[slug]/register/route.ts` | No entry is recorded as paid |
| `lib/payments/platform-webhooks.ts` | A fee payment that somehow arrives is refused and audited loudly |

Unsealing it needs all three of the ADR's preconditions — legal review per jurisdiction, **written**
Stripe approval for prize contests, and a tax documentation workflow — plus a new signed ADR
superseding 0003. Not a flag flip.

---

## 1. The prize model

ADR-0003: *"free physical product, discount codes against the shop, championship titles, badges on
profiles, and inclusion on the public champions page."* Those five, and nothing else — a sixth kind
is an owner decision, because the reason the list is short is that every item on it can be handed
over without a legal review.

| Kind | Needs an operator? | Needs an address? |
|---|---|---|
| `title` | No — granted on the spot | No |
| `badge` | No | No |
| `champion-page` | No | No |
| `discount-code` | **Yes** | No |
| `product` | **Yes** | **Yes** |

Every kind is **exactly one** of automatic or fulfilment-bearing — the suite enforces it, because a
kind that is both gets double-counted and a kind that is neither gets lost.

The default table by field size (`defaultAwardTable`) is three places deep at most, deliberately: a
promise to the top eight of a 32-player free event is eight parcels to post, and an operator who
cannot keep up turns a prize into a complaint.

### The listing and the rules cannot drift

`prizeLines()` generates the published prize text from the event's own award table, and the §5 body
of the generated rules document is built from the same call. There is no field anywhere for typing
a prize promise by hand that the ledger would not then deliver. A free event's published rules are
also checked to contain **no money amount at all**.

---

## 2. Running an event

1. **Create it** in `/admin/tournaments`. A free event is given the launch award table
   automatically, so it has real prizes rather than a sentence about prizes. The fee and cash-pool
   fields refuse anything above zero.
2. **Registration.** Each entry snapshots the exact ruleset and terms version accepted, the IP and
   time of acceptance, the country/state asserted, and the full eligibility decision. That snapshot
   is what makes an entry defensible months later in a dispute.
3. **Draw the bracket.** Seeding is by rating, a bye goes to the higher seed, and every tie is
   broken by playing again — never by a draw or a toss. That is what keeps an event skill-based
   rather than a lottery, and the rules document says so in §2.
4. **Play.** Round windows, server-enforced turn clocks, forfeits on expiry.
5. **Finish**, then **Build prize ledger** in the admin console.

### The ledger

One row per prize-bearing place, whether or not money is involved:

- **Automatic awards** (title, badge, champions page) are written straight to `paid` with method
  `automatic`. Nothing for anyone to do.
- **Fulfilment awards** (product, discount code) sit at `owed` until an operator records them.
- **An ineligible winner** is `withheld` with the reason. Eligibility is re-checked at ledger time,
  not just at entry: a player banned since they entered does not collect, not even a badge.
- **A posted prize won by a minor** is `withheld` for a parent to confirm the delivery address —
  held, not refused. The win stands; the parcel waits. See §4.

Every winner is notified and emailed a list of what they won and what happens next. The ledger is
idempotent: building it twice writes nothing the second time.

Nothing in this pipeline moves money or ships anything by itself. That is deliberate — automatic
fulfilment on a competitive event is how you post a prize to a cheater before the investigation
closes.

---

## 3. Who may enter

One function decides, `evaluateEligibility`, and it is called at registration **and** again before
a prize is released.

| Rule | Free event | Paid event (sealed) |
|---|---|---|
| Minimum age | 13 (ADR-0005) | 18 |
| Parental consent if 13–17 | Required | n/a |
| **Worldwide (`global`) scope** | **18+** | 18+ |
| Identity verification | Not required | Required |
| Excluded countries | None | ~30, conservative |
| Excluded US states | None | 12 |
| Jurisdiction unknown | Fine | Refused, never guessed |
| Live ban / suspension / tournament-ban | Blocked | Blocked |

The worldwide rule is `child-safety.md` §3 — *"Tournament entry (worldwide scope): Blocked. Not
available until 18."* The registration route has enforced it since Phase 3, but `evaluateEligibility`
did not, so the rules page and the register button told a consented 15-year-old they were eligible
and the route then refused them. Both read the same rule now, and a worldwide event's published
rules say 18+ on the page a 15-year-old actually reads.

---

## 4. Minors and prizes

A 14-year-old who wins an event has won it. Titles, badges, champions-page placement and discount
codes all go to them normally — none of those needs an address.

A **posted** prize is different: it needs a postal address for a child, which §5 minimisation says
we do not collect, and a delivery no parent agreed to. So it is held with
`PARENT_HOLD_REASON` on the ledger and stated on the rules page.

**The parent-facing flow was built 2026-11-30** (decision item 11, option (a)). On a held prize the
admin console offers **"Ask the parent for an address"**, which emails the consenting parent — at
the address on the ADR-0006 consent record, never the child — a one-time link valid for 30 days.
They enter an address or decline.

The address is stored **against the shipment, not the account**, and is **deleted once the parcel
has been sent**. §5 says we do not collect a minor's home address, and this does not start: it
collects a parent's address for one delivery. The child never sees that page and never types an
address. The audit trail records that an address arrived and the destination country — never the
address itself.

Declining is a first-class answer: the prize is re-held with "a parent or guardian asked us not to
post this", nobody is asked again, and the title and badge stay on the child's profile.

---

## 5. The dry run, before this is called done

1. Create a free 8-player event in a **regional** scope. Confirm the fee field refuses `5` and the
   cash-pool field refuses `100`.
2. Open its public page. The three prize places must be listed, with the no-cash sentence, and no
   `$` figure anywhere.
3. Open `/tournaments/<slug>/rules`. §4 says free to enter; §5 lists the same three places.
4. Register four adults and one consented 15-year-old. All five should be admitted.
5. Create a second event in **worldwide** scope. The 15-year-old must be refused, with the 18+
   reason, *before* pressing register — not after.
6. Draw, play and finish the first event.
7. **Build prize ledger.** Expect: champion `paid`/automatic for title and champions page but the
   set `owed`; runner-up `owed` for the code; third place `paid`.
8. Make the 15-year-old the champion of a third event. Their row must be `withheld` with the
   parent reason, not refused and not silently paid.
9. Ban an entrant, then build a ledger that would have paid them. Their row must be `withheld`.
10. Read every winner email. They must name what was actually won.

Steps 1–5 and 7–9 are covered at the rule level by the suite; the dry run is what confirms the
wiring and the wording.

---

## 6. Known gaps

Reported as "open" by `npm run test:rules` rather than hidden:

- **A discount-code award has no code to issue.** There is no coupon system in the shop to mint one
  against. Recorded as owed and fulfilled by hand. Phase 7.
- **A product award does not reserve stock.** Nothing decrements inventory or creates a fulfilment
  order, so an operator could promise a set the warehouse does not have. Phase 7.
- **Paid competition is unshipped by decision, not omission** — see §0.
