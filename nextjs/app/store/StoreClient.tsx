"use client";

import { useCallback, useMemo, useState } from "react";
import styled from "styled-components";
import { loadStripe, type Stripe as StripeJs } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";

/* The storefront: pick an item, pay inline, see it land in your library.
 *
 * Prices shown here are for display only. Every total is recomputed on
 * the server at checkout, so a tampered basket cannot change the charge. */

interface ItemView {
  slug: string;
  name: string;
  blurb: string;
  kind: string;
  priceMinor: number;
  durationDays: number | null;
  benefits: string[];
  badge: string | null;
  grants: string[];
  quantity: number | null;
  tier: number | null;
}

interface Props {
  items: ItemView[];
  kindOrder: string[];
  kindLabels: Record<string, string>;
  ownedSlugs: string[];
  signedIn: boolean;
  currentTier: number;
}

interface CheckoutState {
  clientSecret: string | null;
  publishableKey: string | null;
  orderRef: string;
  subtotalMinor: number;
  upgradeCreditMinor: number;
  totalMinor: number;
  upgradeNote: string | null;
  free?: boolean;
}

function fmt(minor: number): string {
  return `$${(minor / 100).toFixed(minor % 100 === 0 ? 0 : 2)}`;
}

export default function StoreClient(props: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkout, setCheckout] = useState<CheckoutState | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const owned = useMemo(() => new Set(props.ownedSlugs), [props.ownedSlugs]);

  const buy = useCallback(async (slug: string) => {
    setBusy(slug); setError(null);
    try {
      const r = await fetch("/api/store/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: [{ itemSlug: slug, qty: 1 }] }),
      });
      const j = (await r.json()) as CheckoutState & { ok?: boolean; error?: string };
      if (!r.ok || !j.ok) { setError(j.error ?? "Checkout could not be started."); return; }
      if (j.free) { setDone(j.orderRef); return; }
      setCheckout(j);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(null);
    }
  }, []);

  const grouped = props.kindOrder
    .map((kind) => ({ kind, rows: props.items.filter((i) => i.kind === kind) }))
    .filter((g) => g.rows.length > 0);

  if (done) {
    return (
      <Success role="status">
        <h2>Added to your account</h2>
        <p>
          Order <strong>{done}</strong> is complete. Everything it unlocked is live now —{" "}
          <a href="/me/library">open your library</a>.
        </p>
      </Success>
    );
  }

  if (checkout?.clientSecret && checkout.publishableKey) {
    return (
      <PayPanel
        state={checkout}
        onCancel={() => setCheckout(null)}
        onPaid={() => { setDone(checkout.orderRef); setCheckout(null); }}
      />
    );
  }

  return (
    <>
      {error && <ErrorBox role="alert">{error}</ErrorBox>}
      {checkout && !checkout.clientSecret && (
        <ErrorBox role="alert">
          Order {checkout.orderRef} was created but no payment could be started on this environment.
        </ErrorBox>
      )}

      {grouped.map((group) => (
        <Section key={group.kind}>
          <SectionTitle>{props.kindLabels[group.kind] ?? group.kind}</SectionTitle>
          <Grid>
            {group.rows.map((item) => {
              const ownsAll = item.grants.every((g) => owned.has(g)) && !item.quantity;
              const isUpgrade =
                item.tier !== null && props.currentTier > 0 && item.tier > props.currentTier;
              const isDowngrade =
                item.tier !== null && props.currentTier > 0 && item.tier < props.currentTier;
              return (
                <Card key={item.slug} $owned={ownsAll}>
                  <CardHead>
                    <h3>{item.name}</h3>
                    {item.badge && <Badge>{item.badge}</Badge>}
                  </CardHead>
                  <Price>
                    {fmt(item.priceMinor)}
                    {item.durationDays ? (
                      <span>
                        {" "}
                        / {item.durationDays >= 365 ? "year" : `${item.durationDays} days`}
                      </span>
                    ) : (
                      <span> one-off</span>
                    )}
                  </Price>
                  <Blurb>{item.blurb}</Blurb>
                  <Benefits>
                    {item.benefits.map((b) => <li key={b}>{b}</li>)}
                  </Benefits>
                  {ownsAll ? (
                    <OwnedTag>Already on your account</OwnedTag>
                  ) : (
                    <Buy
                      type="button"
                      disabled={!props.signedIn || busy !== null || isDowngrade}
                      onClick={() => void buy(item.slug)}
                    >
                      {busy === item.slug
                        ? "Opening…"
                        : !props.signedIn
                          ? "Sign in to buy"
                          : isDowngrade
                            ? "Lower than your plan"
                            : isUpgrade
                              ? "Upgrade"
                              : "Buy"}
                    </Buy>
                  )}
                  {isUpgrade && (
                    <Note>
                      Unused time on your current plan is credited against this at checkout.
                    </Note>
                  )}
                </Card>
              );
            })}
          </Grid>
        </Section>
      ))}

      <Fine>
        Digital purchases are available on your account immediately. Because they are delivered at
        once, they are non-refundable except where the law says otherwise or where something did not
        work — in which case contact support and we will put it right. A membership is a fixed-length
        pass, not an automatic subscription: nothing renews or charges you again unless you buy it
        again.
      </Fine>
    </>
  );
}

/* ------------------------------ Payment ---------------------------- */

function PayPanel({
  state, onCancel, onPaid,
}: { state: CheckoutState; onCancel: () => void; onPaid: () => void }) {
  const stripePromise = useMemo<Promise<StripeJs | null>>(
    () => loadStripe(state.publishableKey as string),
    [state.publishableKey],
  );
  return (
    <Checkout>
      <h2>Checkout · {state.orderRef}</h2>
      <Summary>
        <li><span>Subtotal</span><strong>{fmt(state.subtotalMinor)}</strong></li>
        {state.upgradeCreditMinor > 0 && (
          <li><span>Upgrade credit</span><strong>−{fmt(state.upgradeCreditMinor)}</strong></li>
        )}
        <li className="total"><span>Total</span><strong>{fmt(state.totalMinor)}</strong></li>
      </Summary>
      {state.upgradeNote && <Note>{state.upgradeNote}</Note>}
      <Elements
        stripe={stripePromise}
        options={{
          clientSecret: state.clientSecret as string,
          appearance: { theme: "night", variables: { colorPrimary: "#c9a227" } },
        }}
      >
        <PayForm onPaid={onPaid} onCancel={onCancel} />
      </Elements>
    </Checkout>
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
    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
    });
    if (error) {
      setErr(error.message ?? "Your payment could not be completed.");
      setBusy(false);
      return;
    }
    if (paymentIntent && (paymentIntent.status === "succeeded" || paymentIntent.status === "processing")) {
      // The webhook grants the entitlements; this only moves the UI on.
      onPaid();
      return;
    }
    setErr("Your payment did not complete. Nothing has been charged.");
    setBusy(false);
  };

  return (
    <form onSubmit={submit}>
      <PaymentElement />
      {err && <ErrorBox role="alert">{err}</ErrorBox>}
      <Row>
        <Buy type="submit" disabled={busy || !stripe}>
          {busy ? "Processing…" : "Pay now"}
        </Buy>
        <Ghost type="button" onClick={onCancel} disabled={busy}>Cancel</Ghost>
      </Row>
      <Note>
        Your unlocks appear once your bank confirms the payment — usually instantly, occasionally a
        few seconds. You do not need to keep this page open.
      </Note>
    </form>
  );
}

/* ------------------------------- styles ---------------------------- */

const Section = styled.section`margin-bottom: 34px;`;
const SectionTitle = styled.h2`
  margin: 0 0 14px; font-family: 'Cinzel', serif; font-size: 13px; letter-spacing: .13em;
  text-transform: uppercase; color: var(--gold, #c9a227);
`;
const Grid = styled.div`
  display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
`;
const Card = styled.div<{ $owned: boolean }>`
  padding: 16px; border-radius: 12px; background: var(--bg2, #0d0b08);
  border: 1px solid ${(p) => (p.$owned ? "#8fd18f55" : "var(--border,#2a2218)")};
  display: flex; flex-direction: column; gap: 8px;
`;
const CardHead = styled.div`
  display: flex; justify-content: space-between; gap: 8px; align-items: flex-start;
  h3 { margin: 0; font-family: 'Cinzel', serif; font-size: 17px; color: var(--text, #f5f0e8); }
`;
const Badge = styled.span`
  padding: 2px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 700;
  text-transform: uppercase; letter-spacing: .08em; background: var(--gold, #c9a227); color: #0a0a0a;
  white-space: nowrap;
`;
const Price = styled.p`
  margin: 0; font-family: 'Cinzel', serif; font-size: 24px; color: var(--gold-light, #f0c040);
  span { font-family: 'Inter', sans-serif; font-size: 12px; color: var(--text-muted, #a89880); }
`;
const Blurb = styled.p`
  margin: 0; font-size: 13px; line-height: 1.6; color: var(--text-muted, #a89880);
`;
const Benefits = styled.ul`
  margin: 0; padding: 0 0 0 16px; display: grid; gap: 4px;
  li { font-size: 12.5px; line-height: 1.5; color: var(--text, #f5f0e8); }
`;
const Buy = styled.button`
  margin-top: auto; padding: 10px 14px; border: none; border-radius: 8px; cursor: pointer;
  background: linear-gradient(135deg, #b8901e 0%, #f0c040 50%, #b8901e 100%); color: #0a0a0a;
  font-family: 'Cinzel', serif; font-size: 13px; font-weight: 700; letter-spacing: .06em;
  &:disabled { opacity: .5; cursor: not-allowed; }
`;
const Ghost = styled.button`
  padding: 10px 14px; border-radius: 8px; cursor: pointer; background: transparent;
  color: var(--text, #f5f0e8); border: 1px solid var(--border, #2a2218); font-size: 13px;
  &:disabled { opacity: .5; cursor: not-allowed; }
`;
const OwnedTag = styled.p`
  margin: auto 0 0; font-size: 12.5px; color: #8fd18f;
`;
const Note = styled.p`
  margin: 8px 0 0; font-size: 11.5px; line-height: 1.55; color: var(--text-muted, #a89880);
`;
const Fine = styled.p`
  margin: 30px 0 0; font-size: 12px; line-height: 1.7; color: var(--text-muted, #a89880);
  max-width: 76ch;
`;
const ErrorBox = styled.p`
  margin: 12px 0; padding: 10px 12px; border-radius: 8px; font-size: 12.5px; line-height: 1.55;
  color: #ff6b7a; border: 1px solid #ff6b7a44; background: rgba(255,107,122,.06);
`;
const Checkout = styled.div`
  max-width: 520px; padding: 20px; border-radius: 12px; background: var(--bg2, #0d0b08);
  border: 1px solid var(--border, #2a2218);
  h2 { margin: 0 0 14px; font-family: 'Cinzel', serif; font-size: 18px; color: var(--text, #f5f0e8); }
  form { display: grid; gap: 14px; margin-top: 14px; }
`;
const Summary = styled.ul`
  list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 6px;
  li { display: flex; justify-content: space-between; font-size: 13px;
       color: var(--text-muted, #a89880); }
  li strong { color: var(--text, #f5f0e8); }
  li.total { padding-top: 8px; border-top: 1px solid var(--border, #2a2218); font-size: 15px; }
  li.total strong { color: var(--gold-light, #f0c040); font-family: 'Cinzel', serif; }
`;
const Row = styled.div`display: flex; gap: 10px; flex-wrap: wrap;`;
const Success = styled.div`
  padding: 24px; border-radius: 12px; background: var(--bg2, #0d0b08);
  border: 1px solid #8fd18f55;
  h2 { margin: 0 0 8px; font-family: 'Cinzel', serif; font-size: 20px; color: #8fd18f; }
  p { margin: 0; font-size: 13.5px; line-height: 1.65; color: var(--text, #f5f0e8); }
  a { color: var(--gold-light, #f0c040); }
`;
