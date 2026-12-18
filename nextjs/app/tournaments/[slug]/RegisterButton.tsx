"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import styled from "styled-components";
import { loadStripe, type Stripe as StripeJs } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";

/* Registration, with the three things a prize competition needs before
 * it takes anyone's money or their seat:
 *
 *   1. the exact rules version, accepted explicitly
 *   2. an entry fee paid before the seat is confirmed
 *   3. an honest refusal when the player is not eligible, naming the
 *      reason and where to fix it
 */

interface Props {
  slug: string;
  alreadyRegistered: boolean;
  status: string;
  /** Entry fee in minor units; 0 or absent means free. */
  entryFeeMinor?: number;
  /** The version string the entrant must accept. */
  termsVersion: string;
  /** Set when the player has an entry awaiting payment. */
  awaitingPayment?: boolean;
  /** True when the event offers a free alternative method of entry. */
  freeEntryAvailable?: boolean;
}

interface PayState {
  clientSecret: string;
  publishableKey: string;
  amountMinor: number;
  tournamentName: string;
}

const fmt = (m: number) => `$${(m / 100).toFixed(m % 100 === 0 ? 0 : 2)}`;

export default function RegisterButton(props: Props) {
  const [accepted, setAccepted] = useState(false);
  const [state, setState] = useState<"idle" | "ok" | "err">("idle");
  const [msg, setMsg] = useState("");
  const [blockers, setBlockers] = useState<string[]>([]);
  const [remedy, setRemedy] = useState<string | null>(null);
  const [pay, setPay] = useState<PayState | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const open = props.status === "registration";
  const paid = (props.entryFeeMinor ?? 0) > 0;

  const startPayment = useCallback(async () => {
    const res = await fetch(`/api/tournaments/${props.slug}/pay`, { method: "POST" });
    const data = (await res.json()) as PayState & { ok?: boolean; error?: string; alreadyPaid?: boolean };
    if (!res.ok) { setState("err"); setMsg(data.error ?? "Could not start payment."); return; }
    if (data.alreadyPaid) { startTransition(() => router.refresh()); return; }
    if (!data.clientSecret || !data.publishableKey) {
      setState("err");
      setMsg("Payments are not available on this environment.");
      return;
    }
    setPay(data);
  }, [props.slug, router]);

  const register = useCallback(async (freeEntry = false) => {
    setState("idle"); setBlockers([]); setRemedy(null);
    const res = await fetch(`/api/tournaments/${props.slug}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acceptTermsVersion: props.termsVersion, freeEntry }),
    });
    const data = (await res.json()) as {
      ok?: boolean; state?: string; error?: string; blockers?: string[];
      remedyHref?: string; rulesHref?: string;
    };
    if (!res.ok) {
      setState("err");
      setMsg(data.error ?? "Could not register.");
      setBlockers(data.blockers ?? []);
      setRemedy(data.remedyHref ?? data.rulesHref ?? null);
      return;
    }
    if (data.state === "awaiting-payment") {
      await startPayment();
      return;
    }
    setState("ok"); setMsg("You're in.");
    startTransition(() => router.refresh());
  }, [props.slug, props.termsVersion, router, startPayment]);

  const withdraw = useCallback(async () => {
    if (!confirm(
      paid
        ? "Withdraw from this tournament? Your entry fee is refunded in full before the bracket is drawn."
        : "Withdraw from this tournament?",
    )) return;
    const res = await fetch(`/api/tournaments/${props.slug}/register`, { method: "DELETE" });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setState("err"); setMsg(data.error ?? "Could not withdraw.");
      return;
    }
    startTransition(() => router.refresh());
  }, [props.slug, paid, router]);

  if (pay) {
    return (
      <PayPanel
        pay={pay}
        onPaid={() => { setPay(null); setState("ok"); setMsg("Paid — your seat is confirmed."); startTransition(() => router.refresh()); }}
        onCancel={() => setPay(null)}
      />
    );
  }

  if (props.awaitingPayment) {
    return (
      <Col>
        <Warn>
          Your entry is held but not confirmed — the fee of {fmt(props.entryFeeMinor ?? 0)} has not
          been paid yet.
        </Warn>
        <Row>
          <Primary onClick={() => void startPayment()} disabled={pending}>
            Pay {fmt(props.entryFeeMinor ?? 0)} to confirm
          </Primary>
          <Secondary onClick={withdraw} disabled={pending}>Cancel entry</Secondary>
        </Row>
        {state === "err" && <Err>{msg}</Err>}
      </Col>
    );
  }

  if (props.alreadyRegistered) {
    return (
      <Row>
        <Chip>Registered</Chip>
        {open && <Secondary onClick={withdraw} disabled={pending}>Withdraw</Secondary>}
      </Row>
    );
  }

  return (
    <Col>
      {open && (
        <Accept>
          <input
            id={`accept-${props.slug}`}
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          <label htmlFor={`accept-${props.slug}`}>
            I have read and accept the{" "}
            <a href={`/tournaments/${props.slug}/rules`} target="_blank" rel="noreferrer">
              event rules
            </a>{" "}
            (version {props.termsVersion})
            {paid && <> and understand the entry fee of {fmt(props.entryFeeMinor ?? 0)}</>}.
          </label>
        </Accept>
      )}
      <Row>
        <Primary onClick={() => void register(false)} disabled={!open || pending || !accepted}>
          {!open
            ? "Registration not open"
            : paid
              ? `Enter · ${fmt(props.entryFeeMinor ?? 0)}`
              : "Register"}
        </Primary>
        {open && paid && props.freeEntryAvailable && (
          <Secondary onClick={() => void register(true)} disabled={pending || !accepted}>
            Free entry instead
          </Secondary>
        )}
      </Row>
      {state === "err" && (
        <Col>
          <Err>{msg}</Err>
          {blockers.length > 1 && (
            <ul>
              {blockers.slice(1).map((b) => <li key={b}>{b}</li>)}
            </ul>
          )}
          {remedy && <a href={remedy}>Sort this out →</a>}
        </Col>
      )}
      {state === "ok" && <Ok>{msg}</Ok>}
    </Col>
  );
}

function PayPanel({
  pay, onPaid, onCancel,
}: { pay: PayState; onPaid: () => void; onCancel: () => void }) {
  const stripePromise = useMemo<Promise<StripeJs | null>>(
    () => loadStripe(pay.publishableKey),
    [pay.publishableKey],
  );
  return (
    <PayBox>
      <h3>Entry fee · {fmt(pay.amountMinor)}</h3>
      <p>
        Your seat in {pay.tournamentName} is confirmed once this clears. Withdraw before the bracket
        is drawn and it is refunded in full.
      </p>
      <Elements
        stripe={stripePromise}
        options={{
          clientSecret: pay.clientSecret,
          appearance: { theme: "night", variables: { colorPrimary: "#c9a227" } },
        }}
      >
        <EntryPayForm onPaid={onPaid} onCancel={onCancel} />
      </Elements>
    </PayBox>
  );
}

function EntryPayForm({ onPaid, onCancel }: { onPaid: () => void; onCancel: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true); setErr(null);
    const { error, paymentIntent } = await stripe.confirmPayment({ elements, redirect: "if_required" });
    if (error) { setErr(error.message ?? "Payment failed."); setBusy(false); return; }
    if (paymentIntent && (paymentIntent.status === "succeeded" || paymentIntent.status === "processing")) {
      onPaid();
      return;
    }
    setErr("Your payment did not complete. Nothing has been charged.");
    setBusy(false);
  };

  return (
    <form onSubmit={submit}>
      <PaymentElement />
      {err && <Err>{err}</Err>}
      <Row>
        <Primary type="submit" disabled={busy || !stripe}>{busy ? "Processing…" : "Pay and enter"}</Primary>
        <Secondary type="button" onClick={onCancel} disabled={busy}>Back</Secondary>
      </Row>
    </form>
  );
}

const Row = styled.div`display:flex;gap:10px;align-items:center;flex-wrap:wrap;`;
const Col = styled.div`
  display:flex;flex-direction:column;gap:8px;
  ul{margin:0;padding-left:18px;font-size:12.5px;color:var(--text-muted,#a89880);}
  a{color:var(--gold-light,#f0c040);font-size:13px;}
`;
const Accept = styled.div`
  display:flex;gap:8px;align-items:flex-start;max-width:60ch;
  label{font-size:12.5px;line-height:1.55;color:var(--text-muted,#a89880);}
  a{color:var(--gold-light,#f0c040);}
  input{margin-top:3px;}
`;
const Primary = styled.button`
  background:var(--gold,#c9a227);color:#000;border:none;border-radius:6px;
  padding:9px 14px;font-size:14px;font-weight:600;cursor:pointer;
  &:hover:not(:disabled){background:var(--gold-light,#f0c040);}
  &:disabled{opacity:.5;cursor:not-allowed;}
`;
const Secondary = styled.button`
  background:var(--bg2,#0d0b08);color:var(--text,#f5f0e8);border:1px solid var(--border,#2a2218);
  border-radius:6px;padding:9px 14px;font-size:14px;cursor:pointer;
  &:disabled{opacity:.5;cursor:not-allowed;}
`;
const Chip = styled.span`
  padding:5px 10px;border-radius:4px;background:rgba(79,176,125,.1);
  color:var(--status-online,#4fb07d);font-size:13px;border:1px solid var(--status-online,#4fb07d);
`;
const Err = styled.span`color:var(--status-urgent,#ff6b7a);font-size:13px;line-height:1.5;`;
const Ok = styled.span`color:var(--status-online,#4fb07d);font-size:13px;`;
const Warn = styled.p`
  margin:0;font-size:12.5px;line-height:1.55;color:#ffb347;max-width:60ch;
`;
const PayBox = styled.div`
  max-width:460px;padding:16px;border-radius:10px;background:var(--bg2,#0d0b08);
  border:1px solid var(--border,#2a2218);
  h3{margin:0 0 6px;font-family:'Cinzel',serif;font-size:16px;color:var(--gold-light,#f0c040);}
  p{margin:0 0 14px;font-size:12.5px;line-height:1.6;color:var(--text-muted,#a89880);}
  form{display:grid;gap:12px;}
`;
