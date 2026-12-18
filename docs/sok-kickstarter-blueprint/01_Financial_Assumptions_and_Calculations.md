# Financial Assumptions & Calculation Summary

**Sphere of Kings Game Boards — Kickstarter Campaign Investment Blueprint v1.0**
Prepared 2026-12-10 · Companion to `SOK_Kickstarter_Investment_Blueprint_v1.0.html`

This document records every assumption and every calculation behind the figures in the blueprint,
so that any figure can be reproduced or challenged.

---

## 1. Assumptions

| # | Assumption | Value used | Basis | Status |
|---|---|---|---|---|
| A1 | Pledge collection rate | 90% of pledges | 8–15% collection failure is ordinary on Kickstarter; paid-traffic campaigns sit at the worse end | Illustrative |
| A2 | Kickstarter platform fee | 5% of collected | Kickstarter's standard fee on funded projects | Confirmed |
| A3 | Payment processing | 3.15% of collected | ~3% + small per-pledge charge, blended at assumed average pledge value | Illustrative |
| A4 | Product cost + worldwide fulfilment | 40% of collected | **Not validated.** Central case only — see §4 | **Pending** |
| A5 | Compensation rate applied | 15% | The only rate the source proposal defines | Flagged |
| A6 | Campaign launch | January 19, 2027 | Founder-confirmed; Jellop-confirmed | Confirmed |
| A7 | Campaign duration | 30 days → closes February 18, 2027 | Proposed duration; close date derived | Proposed |

**Explicitly excluded from all models** (their omission makes every figure *more* favourable than
reality): taxes and duties, customs brokerage, injection-mould tooling, customer service and
replacement units, currency effects, founder compensation, and any campaign costs other than
marketing.

---

## 2. Arithmetic verification of the source proposal

### 2.1 Marketing capital = 20% of cumulative pledges — **PASSES**

| Pledge milestone | 20% calculated | Source states | Result |
|---|---|---|---|
| $10,000 | $2,000 | $2,000 | ✅ |
| $100,000 | $20,000 | $20,000 | ✅ |
| $500,000 | $100,000 | $100,000 | ✅ |
| $1,000,000 | $200,000 | $200,000 | ✅ |
| $5,000,000 | $1,000,000 | $1,000,000 | ✅ |
| $30,000,000 | $6,000,000 | $6,000,000 | ✅ |

Exactly 20.0% at every milestone.

### 2.2 Investor compensation = 15% of revenue — **PASSES**

| Revenue | 15% calculated | Source states | Result |
|---|---|---|---|
| $500,000 | $75,000 | $75,000 | ✅ |
| $1,000,000 | $150,000 | $150,000 | ✅ |
| $5,000,000 | $750,000 | $750,000 | ✅ |
| $10,000,000 | $1,500,000 | $1,500,000 | ✅ |
| $20,000,000 | $3,000,000 | $3,000,000 | ✅ |
| $30,000,000 | $4,500,000 | $4,500,000 | ✅ |

### 2.3 Total payment = capital + compensation — **PASSES**

All six totals ($175,000 / $350,000 / $1,750,000 / $3,500,000 / $7,000,000 / $10,500,000) are
exactly capital plus compensation.

**Conclusion: the source arithmetic is correct and internally consistent.** Every problem below is
structural, not computational.

---

## 3. The dual-base restatement

The source sizes **capital on pledges** and **compensation on collected revenue**, then presents
both against one revenue column — which assumes collected = pledged.

| Line | As presented | At 90% collection | At 85% collection |
|---|---|---|---|
| Pledges | $30,000,000 | $30,000,000 | $30,000,000 |
| Collected | *(assumed equal)* | $27,000,000 | $25,500,000 |
| Capital (20% × pledges) | $6,000,000 | $6,000,000 | $6,000,000 |
| Compensation (15% × collected) | $4,500,000 | $4,050,000 | $3,825,000 |
| **Combined payment** | **$10,500,000** | **$10,050,000** | **$9,825,000** |
| Overstatement | — | $450,000 | $675,000 |
| **Capital claim as % of cash received** | **20.0%** | **22.2%** | **23.5%** |

The last row is the material finding: the capital claim is indexed to pledges, so it rises as a
share of cash actually received. The campaign absorbs 100% of collection-failure risk.

**Recommended fix:** calculate both legs on **successfully collected proceeds**. On that basis the
$30M case settles at **$9,450,000** ($5,400,000 capital + $4,050,000 compensation).

### Restated scenario table (90% collection, source model)

| Pledges | Collected | Capital | Compensation | Total | ROC |
|---|---|---|---|---|---|
| $10,000 | $9,000 | $2,000 | *undefined* | — | — |
| $100,000 | $90,000 | $20,000 | *undefined* | — | — |
| $500,000 | $450,000 | $100,000 | $67,500 | $167,500 | 67.5% |
| $1,000,000 | $900,000 | $200,000 | $135,000 | $335,000 | 67.5% |
| $5,000,000 | $4,500,000 | $1,000,000 | $675,000 | $1,675,000 | 67.5% |
| $10,000,000 | $9,000,000 | $2,000,000 | $1,350,000 | $3,350,000 | 67.5% |
| $20,000,000 | $18,000,000 | $4,000,000 | $2,700,000 | $6,700,000 | 67.5% |
| $30,000,000 | $27,000,000 | $6,000,000 | $4,050,000 | $10,050,000 | 67.5% |

The first two rows are undefined because the 15% rate requires $100,000 deployed, which under the
20% rule requires $500,000 in pledges.

---

## 4. Affordability waterfall and the breakeven that matters

Source model, 90% collection, 40% product + fulfilment cost:

| Line | $500k | $1M | $5M | $30M |
|---|---|---|---|---|
| Pledges | $500,000 | $1,000,000 | $5,000,000 | $30,000,000 |
| Collected (90%) | $450,000 | $900,000 | $4,500,000 | $27,000,000 |
| Kickstarter fee (5%) | ($22,500) | ($45,000) | ($225,000) | ($1,350,000) |
| Processing (3.15%) | ($14,175) | ($28,350) | ($141,750) | ($850,500) |
| Investor capital | ($100,000) | ($200,000) | ($1,000,000) | ($6,000,000) |
| Investor compensation | ($67,500) | ($135,000) | ($675,000) | ($4,050,000) |
| Product + fulfilment (40%) | ($180,000) | ($360,000) | ($1,800,000) | ($10,800,000) |
| **Remaining to campaign** | **$65,825** | **$131,650** | **$658,250** | **$3,949,500** |
| % of collected | 14.6% | 14.6% | 14.6% | 14.6% |

The structure is linear: it preserves ~14.6% of collected revenue at every scale.

### Sensitivity (on $30M pledges / $27M collected)

| Product + fulfilment | Remaining | % of collected |
|---|---|---|
| 30% | $6,649,500 | 24.6% |
| 35% | $5,299,500 | 19.6% |
| **40%** | **$3,949,500** | **14.6%** |
| 45% | $2,599,500 | 9.6% |
| 50% | $1,249,500 | 4.6% |
| **54.63%** | **$0** | **breakeven** |
| 55% | ($100,500) | (0.4%) |

**Breakeven ≈ 54.6% combined product and fulfilment cost.**

Why this is the key risk: prior SOK documentation targets ~$30 direct cost on a ~$130 blended
reward price (≈23%), but records the **bill of materials as not yet validated** and **excludes
fulfilment**. International freight on a heavy spherical boxed product typically adds 15–25 points,
putting the realistic central case at **40–48%** — with a BOM miss landing past 55%.

Also unmodelled: **injection-mould tooling**, required above roughly $500,000 in pledges.

---

## 5. Implied return rate

Both legs are flat percentages of the same base, so return on capital is **constant at all scales**:

- Source basis: 15 ÷ 20 = **75%**
- Restated at 90% collection: **67.5%**

Annualised on a simple basis:

| Settlement period | 67.5% ROC | 75% ROC |
|---|---|---|
| 45 days | ~548% | ~608% |
| 60 days | ~411% | ~456% |
| 75 days | ~329% | ~365% |

For comparison, merchant cash advances — among the most expensive legitimate business finance —
typically price at 40–130% APR.

---

## 6. Timeline derivation

| Day | Date | Event |
|---|---|---|
| 0 | Jan 19, 2027 | Campaign launches |
| 30 | Feb 18, 2027 | Campaign closes |
| 30–37 | Feb 18–25 | Pledge collection, initial charge attempts |
| 37–44 | Feb 25 – Mar 4 | Grace window for backers to fix failed cards |
| ~44 | ~Mar 4, 2027 | Funds begin arriving in the normal course |
| 45 | Mar 5, 2027 | Source proposal's repayment target |

Day 44 is approximately the **earliest** funds plausibly arrive, leaving ~1 day to reconcile and
remit. Realistic full settlement: **Day 55–75**, plausibly Day 90+ if Kickstarter holds a reserve
on a large campaign.

**Recommended wording:** "approximately 15–30 days following receipt and reconciliation of campaign
proceeds, which Kickstarter typically transfers around 14 days after campaign close."

---

## 7. Reproducing these figures

All tables were generated from the formulas above, not transcribed. To reproduce:

```
collected          = pledges × 0.90
kickstarter_fee    = collected × 0.05
processing         = collected × 0.0315
investor_capital   = pledges × 0.20          # source model
investor_comp      = collected × 0.15
product_cost       = collected × 0.40
remaining          = collected − kickstarter_fee − processing
                     − investor_capital − investor_comp − product_cost
breakeven_cost_pct = (collected − kickstarter_fee − processing
                     − investor_capital − investor_comp) ÷ collected
```
