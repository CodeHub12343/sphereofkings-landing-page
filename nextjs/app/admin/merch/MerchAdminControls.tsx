"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import styled from "styled-components";
import {
  cancelAtPrinterAction, retryAllAction, retryOrderAction,
  setTrackingAction, syncOrdersAction,
} from "./actions";

export function QueueTools() {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const run = async (fn: () => Promise<{ ok: boolean; message: string }>) => {
    const out = await fn();
    setMsg(out.message);
    start(() => router.refresh());
  };

  return (
    <Panel>
      <Row>
        <Btn onClick={() => void run(retryAllAction)} disabled={pending}>
          Retry everything stuck
        </Btn>
        <Btn onClick={() => void run(syncOrdersAction)} disabled={pending}>
          Refresh tracking from the printer
        </Btn>
      </Row>
      {msg && <Msg>{msg}</Msg>}
    </Panel>
  );
}

export function OrderControls({ orderRef, canRetry, atPrinter }: {
  orderRef: string; canRetry: boolean; atPrinter: boolean;
}) {
  const [tracking, setTracking] = useState("");
  const [carrier, setCarrier] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const after = (m: string) => { setMsg(m); start(() => router.refresh()); };

  return (
    <Panel>
      <Row>
        {canRetry && (
          <Btn
            disabled={pending}
            onClick={async () => after((await retryOrderAction(orderRef)).message)}
          >
            Send to printer
          </Btn>
        )}
        {atPrinter && (
          <Danger
            disabled={pending}
            onClick={async () => after((await cancelAtPrinterAction(orderRef)).message)}
          >
            Cancel at printer
          </Danger>
        )}
      </Row>
      <Row>
        <Field value={tracking} onChange={(e) => setTracking(e.target.value)}
               placeholder="Tracking number" />
        <Field value={carrier} onChange={(e) => setCarrier(e.target.value)}
               placeholder="Carrier" style={{ maxWidth: 110 }} />
        <Btn
          disabled={pending || tracking.trim().length < 4}
          onClick={async () =>
            after((await setTrackingAction({ ref: orderRef, trackingNumber: tracking, carrier })).message)
          }
        >
          Mark shipped
        </Btn>
      </Row>
      {msg && <Msg>{msg}</Msg>}
    </Panel>
  );
}

const Panel = styled.div`display: flex; flex-direction: column; gap: 6px; min-width: 300px;`;
const Row = styled.div`display: flex; gap: 5px; flex-wrap: wrap; align-items: center;`;
const Field = styled.input`
  background: var(--bg3, #111009); color: var(--text, #f5f0e8);
  border: 1px solid var(--border, #2a2218); border-radius: 5px; padding: 6px 8px;
  font-size: 12px; flex: 1; min-width: 0;
`;
const Btn = styled.button`
  background: var(--bg3, #111009); color: var(--text, #f5f0e8);
  border: 1px solid var(--border, #2a2218); border-radius: 5px; padding: 5px 10px;
  font-size: 12px; cursor: pointer;
  &:hover:not(:disabled) { border-color: var(--gold, #c9a227); }
  &:disabled { opacity: .5; cursor: not-allowed; }
`;
const Danger = styled.button`
  background: var(--status-urgent, #ff6b7a); color: #000; border: none; border-radius: 5px;
  padding: 5px 10px; font-size: 12px; font-weight: 700; cursor: pointer;
  &:disabled { opacity: .45; cursor: not-allowed; }
`;
const Msg = styled.p`margin: 0; font-size: 11.5px; color: var(--text-muted, #a89880);`;
