"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import styled from "styled-components";
import {
  forfeitPayoutAction, generatePayoutsAction, markPayoutPaidAction,
  requestPrizeAddressAction,
} from "./actions";

/** Record or refuse one prize payment. Deliberately manual. */
export function PayoutRowControls(
  { payoutId, parentHold = false }: { payoutId: string; parentHold?: boolean },
) {
  const [method, setMethod] = useState("");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const after = (out: { ok?: boolean; error?: string; message?: string }) => {
    setMsg(out.error ?? out.message ?? "Saved.");
    start(() => router.refresh());
  };

  return (
    <Panel>
      <Row>
        <Field value={method} onChange={(e) => setMethod(e.target.value)}
               placeholder="Paid how? (bank transfer, PayPal…)" />
        <Field value={reference} onChange={(e) => setReference(e.target.value)}
               placeholder="Reference" style={{ maxWidth: 120 }} />
        <Btn
          disabled={pending || method.trim().length < 2}
          onClick={async () => after(await markPayoutPaidAction({ payoutId, method, reference }))}
        >
          Mark paid
        </Btn>
      </Row>
      {/* child-safety.md §3 / decision item 11: a posted prize won by a
          minor waits for a parent to confirm an address. */}
      {parentHold && (
        <Row>
          <Btn
            disabled={pending}
            onClick={async () => after(await requestPrizeAddressAction(payoutId))}
            title="Email the consenting parent a one-time link to confirm a delivery address"
          >
            Ask the parent for an address
          </Btn>
        </Row>
      )}
      <Row>
        <Field value={reason} onChange={(e) => setReason(e.target.value)}
               placeholder="Reason to forfeit this prize" />
        <Danger
          disabled={pending || reason.trim().length < 5}
          onClick={async () => after(await forfeitPayoutAction({ payoutId, reason }))}
        >
          Forfeit
        </Danger>
      </Row>
      {msg && <Msg>{msg}</Msg>}
    </Panel>
  );
}

export function GeneratePayouts({ slug }: { slug: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Panel>
      <Btn
        disabled={pending}
        onClick={async () => {
          const out = await generatePayoutsAction(slug);
          setMsg(out.error ?? "Prize ledger created.");
          start(() => router.refresh());
        }}
      >
        Build prize ledger
      </Btn>
      {msg && <Msg>{msg}</Msg>}
    </Panel>
  );
}

const Panel = styled.div`display:flex;flex-direction:column;gap:5px;min-width:260px;`;
const Row = styled.div`display:flex;gap:5px;flex-wrap:wrap;align-items:center;`;
const Field = styled.input`
  background:var(--bg3,#111009);color:var(--text,#f5f0e8);border:1px solid var(--border,#2a2218);
  border-radius:5px;padding:5px 8px;font-size:12px;flex:1;min-width:0;
`;
const Btn = styled.button`
  background:var(--bg3,#111009);color:var(--text,#f5f0e8);border:1px solid var(--border,#2a2218);
  border-radius:5px;padding:5px 10px;font-size:12px;cursor:pointer;
  &:hover:not(:disabled){border-color:var(--gold,#c9a227);}
  &:disabled{opacity:.5;cursor:not-allowed;}
`;
const Danger = styled.button`
  background:var(--status-urgent,#ff6b7a);color:#000;border:none;border-radius:5px;
  padding:5px 10px;font-size:12px;font-weight:700;cursor:pointer;
  &:disabled{opacity:.45;cursor:not-allowed;}
`;
const Msg = styled.p`margin:0;font-size:11.5px;color:var(--text-muted,#a89880);`;
