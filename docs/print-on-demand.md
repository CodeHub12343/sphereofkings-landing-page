# Print-on-demand merchandise — setup and operations

Referenced from `lib/pod/provider.ts` and `lib/merch/*`. Read this before connecting a provider
account or taking a real merch order.

---

## 1. How the pipeline works

```
customer picks a variant
      ↓
/api/merch/quote        server prices the basket, provider quotes shipping
      ↓
/api/merch/checkout     merchOrder written as `pending`, Stripe PaymentIntent created
      ↓
Stripe webhook          payment confirmed → order flips to `paid`
      ↓
submitToPod()           ONLY NOW is the printer told to make anything
      ↓
/api/pod/webhook        status updates → in-production → shipped (+ tracking email, once)
```

Two invariants worth keeping:

1. **Nothing is printed before the money arrives.** The printer is only called from the paid path.
2. **A paid order that fails to reach the printer is loud, not silent.** It sits in
   `/admin/merch` under "Needs action" with the provider's error text, emails
   `FULFILMENT_NOTIFY_EMAIL` after the second attempt, and stops retrying after five so it cannot
   spin forever.

## 2. Connecting Printful

1. Create the store and generate a private API token.
2. Set the environment:

   ```bash
   PRINTFUL_API_KEY=...
   PRINTFUL_STORE_ID=...
   POD_WEBHOOK_SECRET=<generate a long random string>
   POD_DRY_RUN=1          # keep this until you have inspected a real sample
   FULFILMENT_NOTIFY_EMAIL=ops@yourdomain
   ```

3. Register the webhook in Printful, pointing at:

   ```
   https://your-site/api/pod/webhook?secret=<POD_WEBHOOK_SECRET>
   ```

   Subscribe to at least: `order_updated`, `package_shipped`, `order_canceled`, `order_failed`.

   The secret in the URL is verified in constant time. Printful does not sign payloads, so if you
   front the webhook with your own relay you can instead send an `x-pod-signature` header
   containing `sha256=<hmac of the raw body>` and that will be checked preferentially.

4. `POD_DRY_RUN=1` creates orders as **drafts** at the printer rather than confirming them for
   production. Use it to walk a complete order through the system without anything being made.
   Remove it to go live.

## 3. Mapping variants — the step that gates launch

Each entry in `lib/merch/catalog.ts` has a `providerVariantId`. They all ship **empty**, which means:

- the storefront shows that variant as unavailable and will not sell it
- `/admin/merch` lists it under "Variants not yet mapped at the printer"

This is deliberate. An unmapped variant that was still purchasable would take money for something
that cannot be made.

To map one:

1. Find the product in Printful's catalogue and get the numeric variant id for that exact
   size/colour.
2. Paste it into the matching `sku` in `lib/merch/catalog.ts`.
3. Deploy. The variant becomes purchasable immediately.

The current catalogue has 6 products and **33** variants, all unmapped (the figure read 41 until
Phase 8 counted them — an operator told to map 41 goes looking for eight that do not exist;
`lib/merch/conformance.test.mjs` now asserts the number so it cannot drift again):

| Product | Variants |
|---|---|
| `crown-tee` | 3 colours × 5 sizes = 15 |
| `royal-checkers-hoodie` | 2 colours × 5 sizes = 10 |
| `seam-cap` | 2 |
| `board-poster` | 3 sizes |
| `kings-mug` | 2 sizes |
| `sticker-set` | 1 |

## 4. Artwork still needed

The catalogue references files that are **not yet in the repository**. Each must be committed
before the matching product can be printed:

| Referenced path | What it is |
|---|---|
| `/merch-art/crown-mark.png` | Crown chest print |
| `/merch-art/royal-checkers-diagram.png` | Board diagram, hoodie back |
| `/merch-art/board-projection.png` | Flat board projection, poster |
| `/merch-art/imperial-kings-wrap.png` | Mug wrap |
| `/images/merch/*.jpg` | Product photography for the six storefront cards |

Print files should be at the provider's required DPI for the physical print area — check each
blank's template, not a general rule. A print file that is technically valid but low-resolution is
the most common cause of a reprint.

## 5. Pricing

Retail prices live in `lib/merch/catalog.ts`, **set independently of the provider's cost**. This is
on purpose: a supplier price change must never silently change what a customer pays. It also means
margin is yours to check — compare each variant's price against the current provider cost plus
fulfilment before launch, and again whenever the provider updates pricing.

2XL carries the standard upcharge (+$3) because the blanks do.

Shipping: live rates from the provider, with free shipping over $75
(`FREE_SHIPPING_THRESHOLD_MINOR` in `lib/merch/fulfilment.ts`). When the provider is unreachable the
quote falls back to a flat estimate and the UI says the rates are estimated.

## 6. Tax

Merch currently adds **no tax line**. The assumption is that the print provider is the merchant of
record for the jurisdictions in which it is registered and remits sales tax or VAT itself.

**Confirm this against your provider's documentation and your own registrations before launching in
the EU or UK.** If it turns out you are the merchant of record, this needs a tax calculation step
in `createMerchOrder` and a `taxMinor` value that is currently always zero.

## 7. Day-to-day operations

`/admin/merch` has three lists and four actions.

| Action | What it does |
|---|---|
| Retry everything stuck | Resubmits every paid order the printer has not accepted |
| Refresh tracking from the printer | Re-polls in-flight orders; the safety net for a lost webhook |
| Send to printer | Retries one order |
| Mark shipped | Records tracking by hand and sends the customer's tracking email |
| Cancel at printer | Stops a print run. Does **not** refund — that is a separate decision |

A full refund in Stripe automatically cancels the print run if it has not shipped. A partial refund
does not, and is audited for review.

## 8. Customer-facing promises made on the site

The storefront says, and the operation needs to honour:

- printed to order, so a few days before it ships
- shipped from the region nearest the customer
- if something arrives wrong or damaged, we reprint it and **do not ask for it back**

That last one is a real cost line. It is also the only reasonable policy for print-on-demand, where
return shipping usually costs more than the item.

---

## Launch readiness (Phase 8)

> The machine-checked half of this document is `nextjs/lib/merch/readiness.ts`, verified by
> `nextjs/lib/merch/conformance.test.mjs` (`npm run test:rules`). If the code disagrees with this
> document, the code is wrong.

### Nothing prints by accident

The order mode is derived, never assumed:

| Mode | When | What happens to an order |
|---|---|---|
| `mock` | no `PRINTFUL_API_KEY` | the local mock runs the whole lifecycle; nothing leaves the machine |
| `dry-run` | a live key, but any gate unmet | created at the printer as a **draft**; nothing is produced |
| `live` | every gate met | **confirmed for print** |

Reaching `live` needs all of:

- `PRINTFUL_API_KEY`
- `POD_LIVE_ORDERS=1` — the explicit opt-in, and the recorded fact that **a physical sample of
  every product has been inspected**
- `POD_TAX_POSITION` set to `provider-remits` or `we-remit`
- `POD_WEBHOOK_SECRET`, without which a customer is never told their parcel shipped
- `POD_DRY_RUN` **not** set to `1`

This replaces a condition that read `POD_DRY_RUN === "1"`, which meant setting the API key and
forgetting the flag confirmed real orders for print immediately. A safety setting you have to switch
on is backwards. `POD_LIVE_ORDERS` must be exactly `1` — `true`, `yes` and `1 ` are all refused —
and the legacy `POD_DRY_RUN=1` can still force drafts but can no longer be the only thing standing
between a key and a printed parcel.

`/admin/merch` states the current mode and lists every remaining blocker as a sentence an operator
can act on.

### Tax

`taxMinor` is zero and **nothing is added at checkout**, because no tax engine is connected and
inventing a rate would be worse than charging none. What changed is that zero is now a consequence
of a recorded position rather than an assumption in a code comment:

| `POD_TAX_POSITION` | Meaning | Consequence |
|---|---|---|
| unset | nobody has asked | real orders are held as drafts |
| `provider-remits` | the printer is merchant of record in its markets | no warning; the checkout says the printer handles it |
| `we-remit` | we are merchant of record | **loud under-collection warning** in `/admin/merch` until Stripe Tax or equivalent is wired |

The previous code asserted `provider-remits` in a comment. For Printful specifically that is often
wrong — it charges the seller, and the seller is typically merchant of record — so this needs an
accountant, not a developer, and it is a gate rather than a default.

### The dry run, before this is called done

1. With no API key, place a merch order through the storefront. The mock must take it through
   submitted → in production → shipped, and the tracking email must arrive.
2. Set `PRINTFUL_API_KEY` **only**. `/admin/merch` must say `dry-run` and list the three remaining
   blockers. Place an order: it must appear in Printful as a **draft**.
3. Map one variant. Confirm it becomes sellable and that its unmapped siblings still show
   unavailable.
4. Set `POD_TAX_POSITION=we-remit`. The under-collection warning must appear.
5. Set it to `provider-remits` and add `POD_WEBHOOK_SECRET`. Still `dry-run` — only
   `POD_LIVE_ORDERS=1` completes it.
6. Inspect a physical sample of every product. **Then** set `POD_LIVE_ORDERS=1`.
7. Place one real order. Confirm the audit event records `mode: "live"`, the webhook moves it to
   shipped, and the customer receives tracking.
8. Send a forged webhook with a wrong secret. It must be refused — a forged "shipped" event would
   email a customer tracking for a parcel that does not exist.

Steps 2–5 are covered at the rule level by the suite. Steps 1, 6, 7 and 8 are the ones that cannot
be faked.

### Known gaps

Reported as open by `npm run test:rules` rather than hidden:

- **No artwork.** Four print files referenced, none present. A live order would hand the printer a
  404 URL.
- **No product photography.** Six images referenced, none present.
- **Two products have no print file at all** — the cap (embroidered, which Printful takes as a
  separate embroidery file) and the sticker set, which plainly needs artwork.
- **All 33 variants unmapped**, so nothing is sellable. Safe and by design; needs a Printful account
  with the products created in it.
- **No physical sample inspected.**
- **Tax position unanswered.**

Every one of these is an owner or ops deliverable. There is no engineering left in this phase.
