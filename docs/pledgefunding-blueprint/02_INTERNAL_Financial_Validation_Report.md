# Financial Validation Report — Sphere of Kings Investor Model

**Deliverable 3** · Prepared 2026-12-10 · **INTERNAL — NOT FOR INVESTORS**

Subject: the investment structure in the Sphere of Kings investor video script, assessed for
arithmetic accuracy, internal consistency, operational feasibility and legal exposure.

**Headline conclusion.** The arithmetic is clean — every figure in the script computes correctly.
The problems are **structural**, and there are seven of them. Four are serious enough that the
model should not be presented to an investor until James resolves them.

---

## 1. Arithmetic verification — PASSES

### 1.1 Marketing capital at 20% of cumulative pledges

| Cumulative pledges | 20% calculated | Script states | Result |
|---|---|---|---|
| $10,000 | $2,000 | $2,000 | ✅ |
| $100,000 | $20,000 | $20,000 | ✅ |
| $500,000 | $100,000 | $100,000 | ✅ |
| $1,000,000 | $200,000 | $200,000 | ✅ |
| $5,000,000 | $1,000,000 | $1,000,000 | ✅ |
| $30,000,000 | $6,000,000 | $6,000,000 | ✅ |

Internally consistent at exactly 20% across all six milestones.

### 1.2 Investor compensation at 15% of collected revenue

| Collected revenue | 15% calculated | Script states | Result |
|---|---|---|---|
| $500,000 | $75,000 | $75,000 | ✅ |
| $1,000,000 | $150,000 | $150,000 | ✅ |
| $5,000,000 | $750,000 | $750,000 | ✅ |
| $10,000,000 | $1,500,000 | $1,500,000 | ✅ |
| $20,000,000 | $3,000,000 | $3,000,000 | ✅ |
| $30,000,000 | $4,500,000 | $4,500,000 | ✅ |

Internally consistent at exactly 15%. The combined $30M case ($4.5M + $6.0M = $10.5M) also adds up
**on the script's own assumptions** — but see Finding 1, which invalidates those assumptions.

---

## 2. Finding 1 — Two different revenue bases, treated as one · **SERIOUS**

This is the most consequential flaw in the model.

- **Principal deployed** is calculated on **cumulative pledges** — 20% of pledges.
- **Compensation** is calculated on **successfully collected revenue** — 15% of collections.

These are not the same number. Kickstarter pledges fail at collection through declined cards,
expired cards and cancellations; a **8–15% shortfall is normal**, and larger on campaigns with heavy
paid-traffic acquisition, which is precisely what this model funds.

### Restating the headline case

| | Script | At 90% collection | At 85% collection |
|---|---|---|---|
| Pledges | $30,000,000 | $30,000,000 | $30,000,000 |
| Collected | *(assumed $30,000,000)* | $27,000,000 | $25,500,000 |
| Principal (20% × **pledges**) | $6,000,000 | $6,000,000 | $6,000,000 |
| Compensation (15% × **collected**) | $4,500,000 | $4,050,000 | $3,825,000 |
| **Combined payment** | **$10,500,000** | **$10,050,000** | **$9,825,000** |
| Overstatement in script | — | **$450,000** | **$675,000** |

There is a second-order effect that matters more than the overstatement: the investor's principal
claim is indexed to pledges, so as a share of the money that *actually arrives* it rises from 20% to
**22.2% at 90% collection and 23.5% at 85%**. The creator carries the entire collection-failure risk
while the investor's principal is insulated from it.

**Required fix.** Pick one base and use it for both legs. Recommended: calculate **both** principal
and compensation on **collected** revenue, which aligns the investor's interest with cash that
actually exists.

---

## 3. Finding 2 — The compensation tier table does not exist · **SERIOUS**

The script gives two anchors and nothing in between:

- a range, "3% to 15%"
- one defined point, "$100,000 or more qualifies for 15%"

Chain the rules together and a gap opens up:

> 15% requires ≥ $100,000 deployed → under the 20% rule, $100,000 deployed requires ≥ $500,000 in
> pledges → **therefore for any campaign below $500,000 in pledges, the applicable rate is undefined.**

Every worked example in the script uses 15%. The two lowest milestones ($2,000 and $20,000 deployed)
sit squarely in the undefined zone, and the $500,000 example sits exactly on the cliff edge.

There is also an unresolved conflict with WhatsApp (Dec 6), where James said the range was
**"3 to 20%"** — a five-point difference in the ceiling.

**Illustrative schedule for James to approve, amend or replace — not a recommendation of rates:**

| Capital deployed | Illustrative rate |
|---|---|
| Under $25,000 | 3% |
| $25,000 – $49,999 | 6% |
| $50,000 – $74,999 | 9% |
| $75,000 – $99,999 | 12% |
| $100,000 and above | 15% |

**James must decide the ceiling (15% or 20%) and the intermediate steps.** Nothing should go to an
investor until he has.

---

## 4. Finding 3 — The $100,000 cap contradicts the headline scenario · **SERIOUS**

| Source | Statement |
|---|---|
| WhatsApp, Dec 6 | "**100k max loan**" |
| Video script | $6,000,000 deployed at the $30M tier |

The script's flagship scenario is **60× the stated maximum**. These cannot both be policy.

Three ways out, all James's call:

1. The $100k cap is the platform's per-campaign limit, and the $30M/$6M scenario is removed from
   all materials. *(Most defensible. Also kills the 600%-return optics in Finding 4.)*
2. The cap applies to the platform's own pooled lending, while an individual angel may commit more
   under a bespoke agreement — in which case the two regimes must be labelled distinctly.
3. The cap is withdrawn. *(Removes a meaningful risk control; hard to justify to a cautious investor.)*

Until this is settled the model has no defined maximum exposure, which is one of the first questions
any real investor asks.

---

## 5. Finding 4 — The implied return rate is extraordinary · **SERIOUS**

Because both legs are flat percentages of the same base, the return multiple is **constant at every
scale**: compensation ÷ principal = 15 ÷ 20 = **0.75**.

| Collected | Principal | Compensation | Return on capital |
|---|---|---|---|
| $500,000 | $100,000 | $75,000 | +75% |
| $1,000,000 | $200,000 | $150,000 | +75% |
| $5,000,000 | $1,000,000 | $750,000 | +75% |
| $30,000,000 | $6,000,000 | $4,500,000 | +75% |

A 75% return over a 45-day term is approximately **600% on a simple annualised basis** (far higher
compounded). For comparison, merchant cash advances — among the most expensive legitimate business
financing available — typically price in the 40–130% APR range.

This creates three problems, in increasing order of severity:

1. **Credibility.** A sophisticated angel reading 600% APR concludes either that the model is
   mispriced or that the creator does not understand the cost of the capital. It can lose the
   investor rather than attract them.
2. **Affordability.** See Finding 5.
3. **Regulatory attention.** Returns at this level materially raise the profile of the securities
   question in Finding 7, and in some structures invite usury analysis.

**Recommendation:** have James sanity-check the rate against what the campaign can actually bear
(Finding 5) before it is published anywhere. A lower, defensible rate is a stronger pitch than an
implausible one.

---

## 6. Finding 5 — Campaign affordability: the model works, but on one unvalidated assumption

Full waterfall on the model's own terms, assuming 90% collection and 40% total product cost:

| | $30M pledges | $500k pledges |
|---|---|---|
| Collected (90%) | $27,000,000 | $450,000 |
| Less Kickstarter platform fee (5%) | ($1,350,000) | ($22,500) |
| Less payment processing (~3% + per-pledge) | ($851,000) | ($14,200) |
| Less investor principal (20% × pledges) | ($6,000,000) | ($100,000) |
| Less investor compensation (15% × collected) | ($4,050,000) | ($67,500) |
| **Available before product** | **$14,749,000** | **$245,800** |
| Less COGS + fulfilment @ 40% of collected | ($10,800,000) | ($180,000) |
| **Remaining to creator** | **$3,949,000** | **$65,800** |
| As % of collected | 14.6% | 14.6% |

The structure is linear, so it preserves about **14.6% of collected revenue** to the creator at every
scale. That is survivable.

**But the entire result rests on the 40% product cost.** Sensitivity:

| COGS + fulfilment | Remaining to creator (on $27M collected) |
|---|---|
| 35% | $5,299,000 |
| 40% | $3,949,000 |
| 45% | $2,599,000 |
| 50% | $1,249,000 |
| **54.6%** | **$0 — breakeven** |
| 55% | ($101,000) — loss |

**Breakeven is at roughly 54.6% total product cost.** The Sphere of Kings v1.2 blueprint targets
~$30 direct cost against a ~$130 blended price (≈23%) — but that same document explicitly flags the
bill of materials as **not yet validated**, and 23% excludes fulfilment and shipping. For a heavy
spherical boxed product shipping internationally, fulfilment commonly adds 15–25 points, putting the
realistic central case at **40–48%** and a BOM miss comfortably past 55%.

**Conclusion:** the model is affordable if and only if the unvalidated BOM holds. Validating the BOM
is therefore not a manufacturing task — it is a **precondition of the financing**.

A second gap: at $500k+ in pledges the campaign must fund **injection-mould tooling** (v1.2 puts this
after ~10,000 proven units). That capital call appears nowhere in the waterfall.

---

## 7. Finding 6 — The 45-day repayment timeline is not achievable · **MODERATE**

Kickstarter's own process, applied to a January 19, 2027 launch:

| Day | Event |
|---|---|
| 0 | Campaign launches (Jan 19) |
| 30 | Campaign closes (Feb 18) |
| 30–37 | Pledge collection; initial charge attempts |
| 37–44 | Grace window for backers to fix failed cards |
| ~44 | Funds begin arriving in the creator's account in the normal course |
| 44+ | Large or flagged campaigns: additional review, and Kickstarter may hold a reserve |

The script targets repayment "within approximately 45 days of campaign launch." **Day 44 is the
earliest the money plausibly arrives** — leaving essentially zero days to reconcile collections,
compute each investor's entitlement and remit.

Realistic full settlement: **Day 55–75 from launch**, and plausibly Day 90+ on a multi-million
campaign where Kickstarter holds a reserve.

**Required fix:** restate as "approximately 15–30 days following receipt and reconciliation of
campaign proceeds, which Kickstarter typically transfers around 14 days after campaign close."
Accurate, still attractively short, and does not create a promise that will be missed in week seven.

---

## 8. Finding 7 — Securities, licensing and the multi-investor waterfall · **SERIOUS**

### 8.1 These instruments are very likely securities

Passive capital supplied in expectation of a return derived from someone else's enterprise is the
textbook *Howey* investment contract. A revenue-participation note repaid from campaign proceeds,
offered to passive investors, is almost certainly a **security** under US federal law.

Consequences, none of which are optional:

- The offering needs a registration or an exemption — realistically **Reg D 506(b) or 506(c)** with
  accredited-investor verification, or **Reg CF** with its caps and portal requirement.
- **State blue-sky** filings on top.
- A public "investor marketplace" on PledgeFunding.com that lets **any** visitor register and fund
  campaigns is, absent an exemption, a **public offering of unregistered securities**. This is the
  single largest legal exposure in the entire plan.

### 8.2 Two further licensing questions

- **Broker-dealer / funding portal.** Receiving compensation for connecting investors to investment
  opportunities can require FINRA broker-dealer registration, or registration as a Reg CF funding
  portal. The platform's core function sits directly on this line.
- **Money transmission.** Routing investor funds through to creators and handling repayments may
  constitute money transmission, requiring state licensing or a licensed escrow/payment partner.

### 8.3 No waterfall exists for multiple investors

James requires multi-investor syndication (Dec 6), but the model defines nothing for it. Minimum
required before the feature is built:

1. **Allocation** — pro-rata by deployed capital, or first-come?
2. **Priority** — is all principal repaid before any compensation, or does each investor receive
   principal-plus-compensation pro-rata?
3. **Shortfall** — if proceeds cover only part of the obligations, who takes the loss and in what order?
4. **Timing** — simultaneous distribution, or as funds arrive in tranches?

Without these rules, a shortfall on a syndicated campaign becomes a dispute between investors with
no contractual answer.

**Required action: engage securities counsel before any investor outreach.** Not after the blueprint
is written, and not after Jellop replies.

---

## 9. Market research — figures are too inconsistent to state as fact

Searched 2026-12-10. The published estimates do not converge, so the blueprint presents a **sourced
range** rather than a single number. Stating any one of these as *the* market size would be
indefensible under scrutiny.

**Global crowdfunding market, 2026 estimates:**

| Source | 2026 estimate | Growth |
|---|---|---|
| Straits Research / Fortune Business Insights | $2.11B | 13.7% CAGR to 2034 |
| Global Growth Insights | $18.75B | → $48.75B by 2035 |
| The Business Research Company | $23.82B | 17.1% CAGR |
| Mordor Intelligence | $27.93B | → $58.88B by 2031 |

A **13× spread** between the lowest and highest. The divergence is definitional — whether donation
and lending crowdfunding are included. Any figure used must state its definition.

**Reward-based share:** approximately **40–43%** of global crowdfunding activity (Straits Research
puts the segment at 42.8% in 2025; Global Growth Insights says "over 40%"). These two roughly agree,
so the share figure is more defensible than the absolute market size.

**Kickstarter platform totals** — first-party and therefore the most reliable figures available:

| Metric | Value | Note |
|---|---|---|
| All-time pledged | ~$8.0 billion | Official stats page snapshot; a third-party source claims $9.41B, unverified |
| Successfully funded projects | ~257,000 | Official |
| Total backers | ~23 million | Official |
| Success rate | ~40% | A Q1 2026 third-party sample of 551 campaigns found 40.7% funded — a sample, not platform-wide |

**Action:** re-pull `kickstarter.com/help/stats` on the day the blueprint is submitted and date the
citation. These numbers move.

Sources: [Kickstarter official stats](https://www.kickstarter.com/help/stats?ref=), [Statista — total Kickstarter funding](https://statista.com/statistics/310218/total-kickstarter-funding), [Mordor Intelligence](https://www.mordorintelligence.com/industry-reports/crowdfunding-market), [Straits Research](https://straitsresearch.com/report/crowdfunding-market), [The Business Research Company](https://www.thebusinessresearchcompany.com/report/crowdfunding-global-market-report), [Global Growth Insights](https://www.globalgrowthinsights.com/market-reports/crowdfunding-market-114404), [TCF Q1 2026 crowdfunding report](https://www.tcf.team/blog/q1-2026-crowdfunding-report)

---

## 10. Summary of findings

| # | Finding | Severity | Blocks investor release? |
|---|---|---|---|
| — | Arithmetic accuracy | ✅ Passes | — |
| 1 | Pledges vs collected revenue conflated | Serious | **Yes** |
| 2 | Compensation tier table undefined; 15% vs 20% conflict | Serious | **Yes** |
| 3 | $100k cap contradicts the $6M scenario | Serious | **Yes** |
| 4 | ~600% annualised implied return | Serious | **Yes** — needs James's explicit decision |
| 5 | Affordability depends on an unvalidated BOM | Moderate | No — but must be disclosed |
| 6 | 45-day timeline not achievable | Moderate | No — restate the wording |
| 7 | Securities / licensing / no waterfall | Serious | **Yes** — counsel required |

**Four blocking findings.** The Sphere of Kings campaign model appears in the investor blueprint as a
clearly-labelled **reference model with its open questions shown**, not as a validated structure and
not as the terms of the PledgeFunding platform raise.
