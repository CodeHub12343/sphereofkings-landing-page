"use client";

import { useCallback, useMemo, useState } from "react";
import styled from "styled-components";
import { loadStripe, type Stripe as StripeJs } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";

/* Product page and checkout in one flow: pick a variant, get a real
 * shipping quote for the destination, then pay. Three steps, no cart —
 * print-on-demand baskets are almost always a single item, and a cart
 * would add a page for no one. */

interface VariantView {
  sku: string;
  label: string;
  size: string | null;
  color: string | null;
  colorHex: string | null;
  priceMinor: number;
  sellable: boolean;
}

interface Props {
  product: {
    slug: string;
    name: string;
    description: string;
    image: string;
    alt: string;
    sizeNote: string | null;
    variants: VariantView[];
  };
  defaultEmail: string | null;
}

interface ShippingOption {
  id: string;
  name: string;
  rateMinor: number;
  chargedMinor: number;
  minDays?: number;
  maxDays?: number;
}

interface Quote {
  subtotalMinor: number;
  freeShipping: boolean;
  freeShippingThresholdMinor: number;
  shippingOptions: ShippingOption[];
  liveRates: boolean;
}

interface Checkout {
  clientSecret: string;
  publishableKey: string;
  orderRef: string;
  subtotalMinor: number;
  shippingMinor: number;
  totalMinor: number;
}

const fmt = (m: number) => `$${(m / 100).toFixed(m % 100 === 0 ? 0 : 2)}`;

export default function MerchProductClient({ product, defaultEmail }: Props) {
  const colors = useMemo(
    () => [...new Set(product.variants.map((v) => v.color).filter(Boolean))] as string[],
    [product.variants],
  );
  const [color, setColor] = useState<string | null>(colors[0] ?? null);
  const sizesForColor = useMemo(
    () => product.variants.filter((v) => (color ? v.color === color : true)),
    [product.variants, color],
  );
  const [sku, setSku] = useState<string>(
    sizesForColor.find((v) => v.sellable)?.sku ?? sizesForColor[0]?.sku ?? "",
  );
  const [qty, setQty] = useState(1);

  const [email, setEmail] = useState(defaultEmail ?? "");
  const [addr, setAddr] = useState({
    name: "", line1: "", line2: "", city: "", state: "", postal: "", country: "US",
  });

  const [quote, setQuote] = useState<Quote | null>(null);
  const [shippingId, setShippingId] = useState<string | null>(null);
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<string | null>(null);

  const selected = product.variants.find((v) => v.sku === sku) ?? sizesForColor[0];
  const chosenShipping = quote?.shippingOptions.find((o) => o.id === shippingId) ?? quote?.shippingOptions[0];

  const pickColor = (c: string) => {
    setColor(c);
    const first = product.variants.find((v) => v.color === c && v.sellable)
      ?? product.variants.find((v) => v.color === c);
    if (first) setSku(first.sku);
    setQuote(null); setCheckout(null);
  };

  const getQuote = useCallback(async () => {
    if (!selected) return;
    setBusy(true); setError(null); setCheckout(null);
    try {
      const r = await fetch("/api/merch/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: [{ sku: selected.sku, qty }],
          country: addr.country, state: addr.state, postal: addr.postal, city: addr.city,
        }),
      });
      const j = (await r.json()) as Quote & { error?: string };
      if (!r.ok) { setError(j.error ?? "We could not price that."); return; }
      setQuote(j);
      setShippingId(j.shippingOptions[0]?.id ?? null);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }, [selected, qty, addr]);

  const startCheckout = useCallback(async () => {
    if (!selected || !chosenShipping) return;
    setBusy(true); setError(null);
    try {
      const r = await fetch("/api/merch/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: [{ sku: selected.sku, qty }],
          email,
          shipTo: {
            name: addr.name, line1: addr.line1, line2: addr.line2 || undefined,
            city: addr.city, state: addr.state || undefined, postal: addr.postal,
            country: addr.country,
          },
          shippingOptionId: chosenShipping.id,
          shippingOptionName: chosenShipping.name,
          shippingRateMinor: chosenShipping.rateMinor,
        }),
      });
      const j = (await r.json()) as Checkout & { ok?: boolean; error?: string };
      if (!r.ok || !j.ok || !j.clientSecret) {
        setError(j.error ?? "Checkout could not be started.");
        return;
      }
      setCheckout(j);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }, [selected, qty, email, addr, chosenShipping]);

  if (placed) {
    return (
      <Success role="status">
        <h2>Order placed</h2>
        <p>
          Your reference is <strong>{placed}</strong>. It is going into production now, and we will
          email tracking the moment it ships — to {email}.
        </p>
        <p><a href={`/merch/order/${placed}`}>Track this order</a> · <a href="/merch">Back to merch</a></p>
      </Success>
    );
  }

  const addressComplete =
    addr.name.trim() && addr.line1.trim() && addr.city.trim() && addr.postal.trim() && addr.country.trim();
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  return (
    <Layout>
      <figure>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={product.image} alt={product.alt} />
      </figure>

      <div>
        <Desc>{product.description}</Desc>

        {colors.length > 1 && (
          <Field>
            <Label>Colour</Label>
            <Swatches>
              {colors.map((c) => {
                const hex = product.variants.find((v) => v.color === c)?.colorHex ?? "#333";
                return (
                  <Swatch
                    key={c}
                    type="button"
                    $on={c === color}
                    style={{ background: hex }}
                    onClick={() => pickColor(c)}
                    aria-label={c}
                    aria-pressed={c === color}
                    title={c}
                  />
                );
              })}
            </Swatches>
            <Hint>{color}</Hint>
          </Field>
        )}

        <Field>
          <Label>{sizesForColor.some((v) => v.size) ? "Size" : "Option"}</Label>
          <Options>
            {sizesForColor.map((v) => (
              <Option
                key={v.sku}
                type="button"
                $on={v.sku === sku}
                disabled={!v.sellable}
                onClick={() => { setSku(v.sku); setQuote(null); setCheckout(null); }}
                title={v.sellable ? v.label : `${v.label} — not available to print yet`}
              >
                {v.size ?? v.label}
              </Option>
            ))}
          </Options>
          {product.sizeNote && <Hint>{product.sizeNote}</Hint>}
        </Field>

        <Field>
          <Label>Quantity</Label>
          <Qty
            type="number" min={1} max={10} value={qty}
            onChange={(e) => {
              setQty(Math.max(1, Math.min(10, Number(e.target.value) || 1)));
              setQuote(null); setCheckout(null);
            }}
          />
        </Field>

        <PriceRow>
          <strong>{selected ? fmt(selected.priceMinor * qty) : "—"}</strong>
          <span>plus shipping, calculated for your address</span>
        </PriceRow>

        {!selected?.sellable ? (
          <Hint>This option cannot be ordered yet.</Hint>
        ) : (
          <>
            <Divider />
            <SubTitle>Where is it going?</SubTitle>
            <Grid2>
              <Field><Label>Full name</Label>
                <Input value={addr.name} onChange={(e) => setAddr({ ...addr, name: e.target.value })} autoComplete="name" />
              </Field>
              <Field><Label>Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </Field>
              <Field style={{ gridColumn: "1 / -1" }}><Label>Address</Label>
                <Input value={addr.line1} onChange={(e) => setAddr({ ...addr, line1: e.target.value })} autoComplete="address-line1" />
              </Field>
              <Field style={{ gridColumn: "1 / -1" }}><Label>Apartment, suite (optional)</Label>
                <Input value={addr.line2} onChange={(e) => setAddr({ ...addr, line2: e.target.value })} autoComplete="address-line2" />
              </Field>
              <Field><Label>City</Label>
                <Input value={addr.city} onChange={(e) => setAddr({ ...addr, city: e.target.value })} autoComplete="address-level2" />
              </Field>
              <Field><Label>State / province</Label>
                <Input value={addr.state} onChange={(e) => setAddr({ ...addr, state: e.target.value })} autoComplete="address-level1" />
              </Field>
              <Field><Label>Postcode</Label>
                <Input value={addr.postal} onChange={(e) => setAddr({ ...addr, postal: e.target.value })} autoComplete="postal-code" />
              </Field>
              <Field><Label>Country (2-letter code)</Label>
                <Input
                  value={addr.country} maxLength={2} autoComplete="country"
                  onChange={(e) => setAddr({ ...addr, country: e.target.value.toUpperCase() })}
                />
              </Field>
            </Grid2>

            {error && <ErrorBox role="alert">{error}</ErrorBox>}

            {!quote ? (
              <Primary type="button" onClick={getQuote} disabled={busy || !addressComplete}>
                {busy ? "Calculating…" : "Calculate shipping"}
              </Primary>
            ) : checkout ? (
              <PayPanel
                checkout={checkout}
                onPaid={() => setPlaced(checkout.orderRef)}
                onCancel={() => setCheckout(null)}
              />
            ) : (
              <>
                <SubTitle>Shipping</SubTitle>
                <Options style={{ flexDirection: "column", alignItems: "stretch" }}>
                  {quote.shippingOptions.map((o) => (
                    <ShipOption
                      key={o.id} type="button" $on={o.id === (shippingId ?? quote.shippingOptions[0]?.id)}
                      onClick={() => setShippingId(o.id)}
                    >
                      <span>{o.name}{o.minDays ? ` · ${o.minDays}–${o.maxDays} days` : ""}</span>
                      <strong>{o.chargedMinor === 0 ? "Free" : fmt(o.chargedMinor)}</strong>
                    </ShipOption>
                  ))}
                </Options>
                {!quote.liveRates && (
                  <Hint>
                    Shipping shown is our standard estimate; live carrier rates appear once the print
                    partner is connected.
                  </Hint>
                )}
                {!quote.freeShipping && (
                  <Hint>
                    Free shipping over {fmt(quote.freeShippingThresholdMinor)}.
                  </Hint>
                )}
                <Totals>
                  <li><span>Subtotal</span><strong>{fmt(quote.subtotalMinor)}</strong></li>
                  <li><span>Shipping</span><strong>
                    {chosenShipping?.chargedMinor === 0 ? "Free" : fmt(chosenShipping?.chargedMinor ?? 0)}
                  </strong></li>
                  <li className="total"><span>Total</span><strong>
                    {fmt(quote.subtotalMinor + (chosenShipping?.chargedMinor ?? 0))}
                  </strong></li>
                </Totals>
                <Primary type="button" onClick={startCheckout} disabled={busy || !emailValid}>
                  {busy ? "Opening…" : "Continue to payment"}
                </Primary>
                {!emailValid && <Hint>Add a valid email so we can send your confirmation.</Hint>}
              </>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}

/* ------------------------------ Payment ---------------------------- */

function PayPanel({
  checkout, onPaid, onCancel,
}: { checkout: Checkout; onPaid: () => void; onCancel: () => void }) {
  const stripePromise = useMemo<Promise<StripeJs | null>>(
    () => loadStripe(checkout.publishableKey),
    [checkout.publishableKey],
  );
  return (
    <div>
      <SubTitle>Payment · {checkout.orderRef}</SubTitle>
      <Totals>
        <li><span>Subtotal</span><strong>{fmt(checkout.subtotalMinor)}</strong></li>
        <li><span>Shipping</span><strong>
          {checkout.shippingMinor === 0 ? "Free" : fmt(checkout.shippingMinor)}
        </strong></li>
        <li className="total"><span>Total</span><strong>{fmt(checkout.totalMinor)}</strong></li>
      </Totals>
      <Elements
        stripe={stripePromise}
        options={{
          clientSecret: checkout.clientSecret,
          appearance: { theme: "night", variables: { colorPrimary: "#c9a227" } },
        }}
      >
        <PayForm onPaid={onPaid} onCancel={onCancel} />
      </Elements>
    </div>
  );
}

function PayForm({ onPaid, onCancel }: { onPaid: () => void; onCancel: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true); setErr(null);
    const { error, paymentIntent } = await stripe.confirmPayment({ elements, redirect: "if_required" });
    if (error) {
      setErr(error.message ?? "Your payment could not be completed.");
      setBusy(false);
      return;
    }
    if (paymentIntent && (paymentIntent.status === "succeeded" || paymentIntent.status === "processing")) {
      onPaid();
      return;
    }
    setErr("Your payment did not complete. Nothing has been charged.");
    setBusy(false);
  };

  return (
    <PayForm_ onSubmit={submit}>
      <PaymentElement />
      {err && <ErrorBox role="alert">{err}</ErrorBox>}
      <Row>
        <Primary type="submit" disabled={busy || !stripe}>{busy ? "Processing…" : "Pay now"}</Primary>
        <Ghost type="button" onClick={onCancel} disabled={busy}>Back</Ghost>
      </Row>
      <Hint>
        Your order goes into production once your bank confirms the payment. Nothing is printed
        before that, and nothing is charged twice if you refresh.
      </Hint>
    </PayForm_>
  );
}

/* ------------------------------- styles ---------------------------- */

const Layout = styled.div`
  display: grid; gap: 28px; grid-template-columns: minmax(0, 1fr);
  @media (min-width: 900px) { grid-template-columns: minmax(0, 420px) minmax(0, 1fr); }
  figure { margin: 0; border-radius: 12px; overflow: hidden; background: var(--bg3, #111009);
           border: 1px solid var(--border, #2a2218); }
  figure img { width: 100%; height: auto; display: block; }
`;
const Desc = styled.p`
  margin: 0 0 20px; font-size: 14px; line-height: 1.75; color: var(--text-muted, #a89880);
`;
const Field = styled.div`display: grid; gap: 6px; margin-bottom: 16px;`;
const Label = styled.label`
  font-size: 10.5px; letter-spacing: .12em; text-transform: uppercase;
  color: var(--text-muted, #a89880);
`;
const Hint = styled.p`
  margin: 2px 0 0; font-size: 11.5px; line-height: 1.55; color: var(--text-muted, #a89880);
`;
const Swatches = styled.div`display: flex; gap: 8px; flex-wrap: wrap;`;
const Swatch = styled.button<{ $on: boolean }>`
  width: 30px; height: 30px; border-radius: 50%; cursor: pointer;
  border: 2px solid ${(p) => (p.$on ? "var(--gold-light,#f0c040)" : "var(--border,#2a2218)")};
  box-shadow: ${(p) => (p.$on ? "0 0 0 2px rgba(240,192,64,.25)" : "none")};
`;
const Options = styled.div`display: flex; gap: 6px; flex-wrap: wrap;`;
const Option = styled.button<{ $on: boolean }>`
  min-width: 44px; padding: 8px 12px; border-radius: 7px; cursor: pointer; font-size: 13px;
  background: ${(p) => (p.$on ? "rgba(201,162,39,.16)" : "transparent")};
  border: 1px solid ${(p) => (p.$on ? "var(--gold,#c9a227)" : "var(--border,#2a2218)")};
  color: ${(p) => (p.$on ? "var(--gold-light,#f0c040)" : "var(--text,#f5f0e8)")};
  &:disabled { opacity: .35; cursor: not-allowed; text-decoration: line-through; }
`;
const ShipOption = styled.button<{ $on: boolean }>`
  display: flex; justify-content: space-between; gap: 12px; width: 100%; text-align: left;
  padding: 11px 13px; border-radius: 8px; cursor: pointer; font-size: 13px;
  background: ${(p) => (p.$on ? "rgba(201,162,39,.12)" : "transparent")};
  border: 1px solid ${(p) => (p.$on ? "var(--gold,#c9a227)" : "var(--border,#2a2218)")};
  color: var(--text, #f5f0e8);
  strong { color: var(--gold-light, #f0c040); }
`;
const Qty = styled.input`
  width: 80px; padding: 9px 10px; border-radius: 7px; font-size: 13px;
  background: var(--bg3, #111009); color: var(--text, #f5f0e8);
  border: 1px solid var(--border, #2a2218);
`;
const Input = styled.input`
  width: 100%; padding: 9px 11px; border-radius: 7px; font-size: 13.5px; font-family: inherit;
  background: var(--bg3, #111009); color: var(--text, #f5f0e8);
  border: 1px solid var(--border, #2a2218);
  &:focus { outline: none; border-color: var(--gold, #c9a227); }
`;
const Grid2 = styled.div`
  display: grid; gap: 0 14px; grid-template-columns: 1fr;
  @media (min-width: 560px) { grid-template-columns: 1fr 1fr; }
`;
const PriceRow = styled.p`
  margin: 4px 0 0; display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap;
  strong { font-family: 'Cinzel', serif; font-size: 26px; color: var(--gold-light, #f0c040); }
  span { font-size: 12px; color: var(--text-muted, #a89880); }
`;
const Divider = styled.hr`
  border: 0; border-top: 1px solid var(--border, #2a2218); margin: 22px 0 18px;
`;
const SubTitle = styled.h2`
  margin: 0 0 12px; font-family: 'Cinzel', serif; font-size: 13px; letter-spacing: .12em;
  text-transform: uppercase; color: var(--gold, #c9a227);
`;
const Primary = styled.button`
  margin-top: 14px; padding: 12px 20px; border: none; border-radius: 8px; cursor: pointer;
  background: linear-gradient(135deg, #b8901e 0%, #f0c040 50%, #b8901e 100%); color: #0a0a0a;
  font-family: 'Cinzel', serif; font-size: 13.5px; font-weight: 700; letter-spacing: .06em;
  &:disabled { opacity: .5; cursor: not-allowed; }
`;
const Ghost = styled.button`
  margin-top: 14px; padding: 12px 18px; border-radius: 8px; cursor: pointer; background: transparent;
  color: var(--text, #f5f0e8); border: 1px solid var(--border, #2a2218); font-size: 13px;
  &:disabled { opacity: .5; }
`;
const Row = styled.div`display: flex; gap: 10px; flex-wrap: wrap;`;
const Totals = styled.ul`
  list-style: none; margin: 16px 0 0; padding: 0; display: grid; gap: 6px;
  li { display: flex; justify-content: space-between; font-size: 13px; color: var(--text-muted, #a89880); }
  li strong { color: var(--text, #f5f0e8); }
  li.total { padding-top: 8px; border-top: 1px solid var(--border, #2a2218); font-size: 15px; }
  li.total strong { color: var(--gold-light, #f0c040); font-family: 'Cinzel', serif; }
`;
const ErrorBox = styled.p`
  margin: 14px 0 0; padding: 10px 12px; border-radius: 8px; font-size: 12.5px; line-height: 1.55;
  color: #ff6b7a; border: 1px solid #ff6b7a44; background: rgba(255,107,122,.06);
`;
const Success = styled.div`
  padding: 24px; border-radius: 12px; background: var(--bg2, #0d0b08); border: 1px solid #8fd18f55;
  h2 { margin: 0 0 8px; font-family: 'Cinzel', serif; font-size: 20px; color: #8fd18f; }
  p { margin: 0 0 8px; font-size: 13.5px; line-height: 1.65; color: var(--text, #f5f0e8); }
  a { color: var(--gold-light, #f0c040); }
`;
const PayForm_ = styled.form`display: grid; gap: 14px; margin-top: 14px;`;
