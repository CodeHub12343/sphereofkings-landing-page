# Digital store — runbook

> The operating document for in-platform purchases and upgrades.
>
> The machine-checked half lives in `nextjs/lib/store/registry.ts`, verified by
> `nextjs/lib/store/conformance.test.mjs` (`npm run test:rules`). The store is the one surface where
> a document and the code disagreeing is not a bug report — it is a customer who paid for something
> they did not get.

---

## 0. The rule

**An entitlement that nothing reads may not be sold.**

Before Phase 7, eleven of the thirteen entitlements in the catalog were read by no code at all. A
customer who bought *"Unlimited daily puzzles at every depth"* for $4.99 received a row in a
database and no change in the product. Three items also sold things the governing documents rule
out — a mode the owner had removed, and entries to tournaments ADR-0003 forbids.

So `lib/store/registry.ts` records for **every** entitlement either where it is enforced or why it
is not, in one of three states:

| Status | Meaning | Sellable? |
|---|---|---|
| `enforced` | Something reads it and behaviour changes. `enforcedAt` names the files. | **Yes** |
| `not-built` | The feature does not exist. | No |
| `blocked-by-governance` | Built, but a signed document forbids selling it. `governedBy` names it. | No |

An item is sellable only if **every** entitlement it grants is enforced — not most of them. A
membership that delivers one of five advertised benefits is still a product that does not do what
the card says.

Unregistered entitlements default to `not-built`, so a new entitlement is not sellable the moment
somebody types it.

**To make something sellable: build the gate, point `enforcedAt` at it, set the status. Not the
other way round.**

---

## 1. Where it is enforced

| Point | What it does |
|---|---|
| `listStorefront()` | An unsellable item never reaches the storefront |
| `app/api/store/checkout/route.ts` | Refuses it with 409 and *"Nothing has been charged"* — so a stale page, a saved basket or a hand-made request cannot buy it either |
| `lib/store/conformance.test.mjs` | Fails the build-time suite if an item on sale grants something unenforced |

The age gate is **not** here. `child-safety.md` §3 blocks purchases until 18 and that is enforced on
the checkout route, not by hiding the store. A minor may browse; they may not buy.

---

## 2. What is on sale today

> **Updated 2026-11-30.** Decision item 12 was resolved by taking option (a) — build the gates.
> Before that, one item was sellable: both memberships promised a puzzle limit and an analysis
> feature that did not exist, and the two board skins depended on a skin system that was not
> there. All three were built.

| Item | What it actually does |
|---|---|
| Kings Club · Knight ($4.99 / 30 days) | Unlimited scored puzzles, post-game analysis, the Knight chip |
| Kings Club · Sovereign ($49.99 / year) | All of Knight, plus Creation Station Pro, the Aurum skin, and priority support at 24 hours |
| Creation Station Pro ($14.99) | STL download and the bundle manifest. The designer, saving and sharing stay free |
| Obsidian / Ivory board skin ($2.99) | A real palette, selected on the account and applied to every board |

**The free tier is three scored puzzles a day**, and the **shared daily puzzle is always free and
never counted** — charging for it would make the leaderboard a paid leaderboard, which is a
different product. A build is always verified and always shown to the player; what the quota limits
is scoring it. Refusing to acknowledge a puzzle somebody just finished would be a worse product
than the one we are charging to improve.

**Post-game analysis** derives the material curve exactly from the state stored after each ply and
names the move that turned the game. It is not a commentary engine and the card does not claim one:
a player told "you were four points up until move 23" learns something true.

**Priority support never reaches the urgent moderation lane.** That lane is child-safety and live
A/V. Nothing bought on this platform buys priority over a child's safety, and
`supportLiftsPriority` enforces that rather than a comment.

**A lapsed skin falls back** to the classic board rather than erroring — a player whose Aurum came
with a membership that has since expired sees the free board.

### Still withheld

| Item | Why |
|---|---|
| Grandmaster Puzzle Pack ($6.99) | **Withdrawn 2026-11-30.** The sixty "hand-built positions" do not exist and there is no pack system to hold them — and it granted the same unlimited-puzzles entitlement as the membership, permanently, for less |
| Expanded Challenges · Crown Tier ($3.99) | **Withdrawn.** `other-modes.md` §4: not planned for digital, reaffirmed 2026-11-25 |
| Tournament entry pass ($9.99 / $39.99) | **Withdrawn.** ADR-0003 forbids the paid tournaments they buy into |

Withdrawn items stay in the catalog so a legacy purchase still resolves to a known slug. They are
simply never on sale.

---

## 3. How a purchase works

1. The basket is **priced on the server**. A client-supplied price is never trusted.
2. Unsellable lines are refused before an order exists.
3. An order row is written `pending` and a Stripe PaymentIntent is created against the
   server-computed total.
4. **Entitlements are granted by the webhook, never by the checkout route.** A client that reaches
   the success page without a cleared payment gets nothing.
5. A total of zero — an upgrade fully covered by credit — is fulfilled immediately, because there is
   no payment to wait for.
6. A refund revokes the entitlements it granted.

### Memberships never auto-renew

Confirmed as the intended behaviour and now asserted in code (`MEMBERSHIPS_AUTO_RENEW === false`):
a membership is a **fixed-length pass**, bought once. There is no Stripe subscription, no saved
mandate and no renewal charge. If a player wants another month they buy another month.

The store page said *"renews or lapses"*, which was a promise the billing does not keep in either
direction. It now says *"lapses on"*.

Moving up a tier credits the unused value of the current pass against the new one. The suite checks
that a higher tier grants everything a lower one does, so upgrading can never lose a benefit, and
that the ladder is strictly increasing in price, so the credit cannot go negative.

---

## 4. The dry run, before this is called done

With Stripe test keys on staging:

1. Open `/store` as a signed-out visitor. One item. No mention of Expanded Challenges, the
   marketplace, ad-free, or tournament passes anywhere on the page.
2. `POST /api/store/checkout` by hand for `challenge-expansion`. Expect 409 and *"Nothing has been
   charged"*.
3. Buy Creation Station Pro with a test card.
4. Download an STL from a design. It must work.
5. Refund the order in Stripe. The webhook must revoke the entitlement, and the **same STL download
   must then return 402**. That is the one test that proves grant and revoke both work.
6. Try the STL download from a second account that has not bought Pro. 402.
7. Confirm the library page shows the purchase, then shows it as refunded.
8. Check the Stripe dashboard total matches the server-computed total to the cent.

Steps 1, 2 and 6 are covered at the rule level by the suite; 3–5 are the "one real purchase and one
real refund" the plan asks for and cannot be faked.

---

## 5. Known gaps

Reported as "open" by `npm run test:rules` rather than hidden:

- **No VAT or sales-tax position.** Every price is a flat USD amount with no tax handling anywhere.
  EU and UK digital goods attract VAT at the customer's rate; US economic-nexus rules can apply per
  state. Stripe Tax would do it and nothing is wired to it. This needs an accountant, and it needs
  an answer **before** the first real sale, not after.
- **`feature.ad-free` stays unbuilt and unsold.** There are no advertisements anywhere on the
  platform, so there is nothing for it to remove — charging to switch off something already off is
  not a product. It is listed in the registry as unbuilt rather than quietly deleted.
