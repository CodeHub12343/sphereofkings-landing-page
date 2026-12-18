"use client";

import { useEffect, useState } from "react";
import styled from "styled-components";
import {
  CONSENT_SCOPE_LABELS, CONSENT_SCOPES, type ConsentScope,
} from "@/lib/trust/policy";

// Client-side Stripe Elements loader. Falls back to a hosted-fields
// placeholder when NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is unset so
// local dev still renders.

export default function ConsentForm({ token }: { token: string }) {
  const [stripe, setStripe] = useState<any>(null);
  const [elements, setElements] = useState<any>(null);
  const [card, setCard] = useState<any>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  /* child-safety.md §3, clarified 2026-11-30: consent is per capability,
   * not one switch. The parent sees each one and ticks what they
   * approve. Playing and challenges start ticked because that is what
   * the consent email asks for; private messaging and public visibility
   * start UNTICKED, because §3 sets them to none/connections pending
   * specific approval and a parent should have to choose them. */
  const [scopes, setScopes] = useState<ConsentScope[]>(["play", "challenges"]);
  const toggle = (scope: ConsentScope) =>
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((x) => x !== scope) : [...prev, scope]);

  useEffect(() => {
    const pk = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
    if (!pk) { setError("Payments not configured."); return; }
    void (async () => {
      try {
        const mod = await import("@stripe/stripe-js");
        const s = await mod.loadStripe(pk);
        if (!s) { setError("Could not load Stripe."); return; }
        setStripe(s);
        const el = s.elements({ appearance: { theme: "night" } });
        setElements(el);
        const c = el.create("card", {
          style: { base: { color: "#f5f0e8", fontFamily: "inherit", fontSize: "15px" } },
        });
        c.mount("#consent-card");
        setCard(c);
        setReady(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Stripe load error");
      }
    })();
  }, []);

  const submit = async () => {
    if (!stripe || !card) return;
    setBusy(true); setError(null);
    const pm = await stripe.createPaymentMethod({ type: "card", card });
    if (pm.error) {
      setError(pm.error.message ?? "Could not read the card.");
      setBusy(false);
      return;
    }
    const res = await fetch("/api/consent/complete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, paymentMethodId: pm.paymentMethod.id, scopes }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Consent failed.");
      setBusy(false);
      return;
    }
    setDone(true);
    setBusy(false);
  };

  if (done) {
    return (
      <Ok>
        Thank you. Consent granted and the $0.50 charge has been refunded.
        {scopes.length > 0
          ? " You approved: "
          : " You approved nothing yet, so the account stays inactive."}
        {scopes.length > 0 && scopes.map((x) => CONSENT_SCOPE_LABELS[x].toLowerCase()).join("; ")}
        {scopes.length > 0 && ". You can change this at any time by writing to us."}
      </Ok>
    );
  }

  return (
    <Wrap>
      <Label>What you are approving</Label>
      <Scopes>
        {CONSENT_SCOPES.map((scope) => (
          <ScopeRow key={scope}>
            <input
              type="checkbox"
              id={`scope-${scope}`}
              checked={scopes.includes(scope)}
              onChange={() => toggle(scope)}
            />
            <label htmlFor={`scope-${scope}`}>{CONSENT_SCOPE_LABELS[scope]}</label>
          </ScopeRow>
        ))}
      </Scopes>
      <Note>
        Tick only what you are happy with. Anything left unticked stays switched off, and you can
        ask us to change it later. Video calling, purchases and worldwide tournaments are not on
        this list: they are not available to anyone under 18, and you cannot approve them.
      </Note>

      <Label>Card details</Label>
      <CardBox id="consent-card" />
      {error && <Err>{error}</Err>}
      <Submit onClick={submit} disabled={!ready || busy}>
        {busy ? "Processing…" : "Approve consent · $0.50 (refunded)"}
      </Submit>
    </Wrap>
  );
}

const Wrap = styled.div`display:flex;flex-direction:column;gap:10px;`;
const Scopes = styled.div`
  display:flex;flex-direction:column;gap:8px;padding:12px 14px;
  background:var(--bg2,#0d0b08);border:1px solid var(--border,#2a2218);border-radius:8px;
`;
const ScopeRow = styled.div`
  display:flex;gap:9px;align-items:flex-start;font-size:14px;color:var(--text,#f5f0e8);
  input{margin-top:3px;accent-color:var(--gold,#c9a227);}
  label{cursor:pointer;line-height:1.5;}
`;
const Note = styled.p`
  margin:0;font-size:12.5px;line-height:1.6;color:var(--text-muted,#a89880);
`;
const Label = styled.div`font-size:12px;color:var(--text-muted,#a89880);text-transform:uppercase;letter-spacing:.05em;`;
const CardBox = styled.div`
  padding:14px;background:var(--bg2,#0d0b08);border:1px solid var(--border,#2a2218);border-radius:8px;
`;
const Err = styled.div`
  padding:8px 10px;color:var(--status-urgent,#ff6b7a);background:rgba(255,107,122,.08);
  border:1px solid var(--status-urgent,#ff6b7a);border-radius:6px;font-size:13px;
`;
const Ok = styled.div`
  padding:14px;color:var(--status-online,#4fb07d);background:rgba(79,176,125,.08);
  border:1px solid var(--status-online,#4fb07d);border-radius:8px;font-size:14px;
`;
const Submit = styled.button`
  background:var(--gold,#c9a227);color:#000;border:none;border-radius:6px;
  padding:12px 14px;font-size:15px;font-weight:600;cursor:pointer;
  &:hover{background:var(--gold-light,#f0c040);} &:disabled{opacity:.6;cursor:not-allowed;}
`;
