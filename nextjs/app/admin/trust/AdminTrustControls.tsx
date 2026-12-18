"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import styled from "styled-components";
import {
  decideAppealAction, decideVerificationAction, issueSanctionAction, liftSanctionAction,
} from "./actions";
import type { SanctionKind } from "@/lib/db/collections/trust";

/* Small, focused client controls shared by the three trust surfaces. */

export function VerificationDecision({ verificationId }: { verificationId: string }) {
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const act = async (outcome: "approved" | "declined") => {
    await decideVerificationAction({ verificationId, outcome, reason });
    start(() => router.refresh());
  };
  return (
    <Panel>
      <Field value={reason} onChange={(e) => setReason(e.target.value)}
             placeholder="Reviewer note (shown to the player on a decline)" />
      <Row>
        <Btn onClick={() => act("approved")} disabled={pending}>Approve</Btn>
        <Danger onClick={() => act("declined")} disabled={pending}>Decline</Danger>
      </Row>
    </Panel>
  );
}

const KINDS: SanctionKind[] = [
  "warning", "chat-mute", "video-ban", "match-ban", "tournament-ban", "suspension", "ban",
];

export function IssueSanctionForm() {
  const [username, setUsername] = useState("");
  const [kind, setKind] = useState<SanctionKind>("chat-mute");
  const [reason, setReason] = useState("");
  const [days, setDays] = useState(7);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const submit = async () => {
    setError(null);
    try {
      await issueSanctionAction({
        username: username.trim().toLowerCase(),
        kind,
        reason,
        days: kind === "ban" || kind === "warning" ? undefined : days,
      });
      setUsername(""); setReason("");
      start(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not issue the sanction.");
    }
  };

  return (
    <Panel style={{ maxWidth: 560 }}>
      <Row>
        <Field value={username} onChange={(e) => setUsername(e.target.value)}
               placeholder="username" style={{ maxWidth: 180 }} />
        <Select value={kind} onChange={(e) => setKind(e.target.value as SanctionKind)}>
          {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
        </Select>
        {kind !== "ban" && kind !== "warning" && (
          <Field type="number" min={1} max={365} value={days}
                 onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))}
                 style={{ maxWidth: 80 }} aria-label="Days" />
        )}
      </Row>
      <Field value={reason} onChange={(e) => setReason(e.target.value)}
             placeholder="Reason — this exact text is emailed to the player" />
      {error && <Err>{error}</Err>}
      <Row>
        <Danger onClick={submit} disabled={pending || !username.trim() || reason.trim().length < 5}>
          {pending ? "Issuing…" : "Issue sanction"}
        </Danger>
      </Row>
    </Panel>
  );
}

export function LiftSanction({ sanctionId }: { sanctionId: string }) {
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Panel>
      <Field value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why lift it?" />
      <Btn
        onClick={async () => {
          await liftSanctionAction({ sanctionId, reason });
          start(() => router.refresh());
        }}
        disabled={pending || reason.trim().length < 5}
      >
        {pending ? "Lifting…" : "Lift"}
      </Btn>
    </Panel>
  );
}

export function AppealDecision({ appealId }: { appealId: string }) {
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const act = async (status: "upheld" | "overturned") => {
    await decideAppealAction({ appealId, status, note });
    start(() => router.refresh());
  };
  return (
    <Panel>
      <Field value={note} onChange={(e) => setNote(e.target.value)}
             placeholder="Note emailed to the player" />
      <Row>
        <Btn onClick={() => act("overturned")} disabled={pending}>Overturn &amp; lift</Btn>
        <Danger onClick={() => act("upheld")} disabled={pending}>Uphold</Danger>
      </Row>
    </Panel>
  );
}

const Panel = styled.div`display:flex;flex-direction:column;gap:6px;min-width:260px;`;
const Row = styled.div`display:flex;gap:5px;flex-wrap:wrap;align-items:center;`;
const Field = styled.input`
  background:var(--bg3,#111009);color:var(--text,#f5f0e8);border:1px solid var(--border,#2a2218);
  border-radius:5px;padding:6px 8px;font-size:12px;flex:1;min-width:0;
`;
const Select = styled.select`
  background:var(--bg3,#111009);color:var(--text,#f5f0e8);border:1px solid var(--border,#2a2218);
  border-radius:5px;padding:6px 8px;font-size:12px;
`;
const Btn = styled.button`
  background:var(--bg3,#111009);color:var(--text,#f5f0e8);border:1px solid var(--border,#2a2218);
  border-radius:5px;padding:5px 10px;font-size:12px;cursor:pointer;
  &:hover{border-color:var(--gold,#c9a227);} &:disabled{opacity:.5;cursor:not-allowed;}
`;
const Danger = styled.button`
  background:var(--status-urgent,#ff6b7a);color:#000;border:none;border-radius:5px;
  padding:5px 10px;font-size:12px;font-weight:700;cursor:pointer;
  &:disabled{opacity:.45;cursor:not-allowed;}
`;
const Err = styled.p`margin:0;font-size:11.5px;color:var(--status-urgent,#ff6b7a);`;
