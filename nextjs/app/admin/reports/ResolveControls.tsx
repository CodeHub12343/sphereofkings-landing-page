"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import styled from "styled-components";
import {
  claimReportAction, dismissReportAction, redactSubjectAction, resolveReportAction,
} from "./actions";
import type { SanctionKind } from "@/lib/db/collections/trust";
// child-safety.md §6 lists three moderator actions: suspend, redact,
// dismiss. Redaction only reaches the surfaces that have one.
import { canRedact, type ReportSubjectKind } from "@/lib/trust/moderation-policy";

interface Props {
  reportId: string;
  /** What the report is about — decides whether redaction is offered. */
  subjectKind: ReportSubjectKind;
  /** Null when the report could not be attached to an account. */
  offenderId: string | null;
  /** Live strike total, used to preselect the escalation ladder step. */
  recommended: { kind: SanctionKind; days?: number };
  claimed: boolean;
}

const KINDS: Array<{ value: SanctionKind; label: string; timed: boolean }> = [
  { value: "warning", label: "Warning only", timed: false },
  { value: "chat-mute", label: "Mute chat", timed: true },
  { value: "video-ban", label: "Disable video", timed: true },
  { value: "match-ban", label: "Disable matchmaking", timed: true },
  { value: "tournament-ban", label: "Disable tournaments", timed: true },
  { value: "suspension", label: "Suspend account", timed: true },
  { value: "ban", label: "Permanent ban", timed: false },
];

export default function ResolveControls({
  reportId, subjectKind, offenderId, recommended, claimed,
}: Props) {
  const [note, setNote] = useState("");
  const [kind, setKind] = useState<SanctionKind>(recommended.kind);
  const [days, setDays] = useState<number>(recommended.days ?? 7);
  const [pending, startTransition] = useTransition();
  const [redacted, setRedacted] = useState("");
  const router = useRouter();
  const refresh = () => startTransition(() => router.refresh());
  const timed = KINDS.find((k) => k.value === kind)?.timed ?? false;

  const enforce = async () => {
    const resolution =
      kind === "ban" ? "ban" : kind === "warning" ? "warning" : "suspension";
    await resolveReportAction({
      reportId,
      resolution,
      note,
      sanctionKind: kind,
      days: timed ? days : undefined,
    });
    refresh();
  };

  return (
    <Panel>
      <input value={note} onChange={(e) => setNote(e.target.value)}
             placeholder="Reason shown to the player (required for fairness)" />
      <Row>
        <Select value={kind} onChange={(e) => setKind(e.target.value as SanctionKind)}>
          {KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}{k.value === recommended.kind ? " · suggested" : ""}
            </option>
          ))}
        </Select>
        {timed && (
          <DayInput type="number" min={1} max={365} value={days}
                    onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))}
                    aria-label="Duration in days" />
        )}
        {timed && <Unit>days</Unit>}
      </Row>
      {!offenderId && (
        <Warn>
          No account is attached to this report, so no restriction can be applied. Resolve it with
          a note instead.
        </Warn>
      )}
      {redacted && <Note>{redacted}</Note>}
      <Row>
        {!claimed && (
          <Button onClick={async () => { await claimReportAction(reportId); refresh(); }} disabled={pending}>
            Claim
          </Button>
        )}
        <Button onClick={async () => { await dismissReportAction(reportId, note); refresh(); }} disabled={pending}>
          Dismiss
        </Button>
        {canRedact(subjectKind) && (
          <Button
            title="Remove the offending content and leave the account alone (child-safety §6)"
            onClick={async () => {
              try {
                const r = await redactSubjectAction({ reportId, note });
                setRedacted(`Removed ${r.what}.`);
              } catch (e) {
                setRedacted(e instanceof Error ? e.message : "Redaction failed.");
              }
              refresh();
            }}
            disabled={pending}
          >
            Redact
          </Button>
        )}
        <Danger onClick={enforce} disabled={pending || !offenderId || note.trim().length < 5}>
          {pending ? "Applying…" : "Apply restriction"}
        </Danger>
      </Row>
    </Panel>
  );
}

const Panel = styled.div`
  display:flex;flex-direction:column;gap:6px;min-width:300px;
  input{background:var(--bg3,#111009);color:var(--text,#f5f0e8);border:1px solid var(--border,#2a2218);
    border-radius:5px;padding:6px 8px;font-size:12px;}
`;
const Row = styled.div`display:flex;gap:4px;flex-wrap:wrap;align-items:center;`;
const Select = styled.select`
  background:var(--bg3,#111009);color:var(--text,#f5f0e8);border:1px solid var(--border,#2a2218);
  border-radius:5px;padding:5px 8px;font-size:12px;flex:1;min-width:150px;
`;
const DayInput = styled.input`
  width:68px;background:var(--bg3,#111009);color:var(--text,#f5f0e8);
  border:1px solid var(--border,#2a2218);border-radius:5px;padding:5px 8px;font-size:12px;
`;
const Unit = styled.span`font-size:11px;color:var(--text-muted,#a89880);`;
const Note = styled.p`
  margin:0;font-size:11.5px;line-height:1.5;color:var(--status-online,#4fb07d);
`;
const Warn = styled.p`
  margin:0;font-size:11.5px;line-height:1.5;color:var(--status-urgent,#ff6b7a);
`;
const Button = styled.button`
  background:var(--bg3,#111009);color:var(--text,#f5f0e8);
  border:1px solid var(--border,#2a2218);border-radius:5px;padding:5px 9px;font-size:12px;cursor:pointer;
  &:hover{border-color:var(--gold,#c9a227);} &:disabled{opacity:.6;cursor:not-allowed;}
`;
const Danger = styled.button`
  background:var(--status-urgent,#ff6b7a);color:#000;border:none;
  border-radius:5px;padding:5px 9px;font-size:12px;font-weight:700;cursor:pointer;
  &:disabled{opacity:.45;cursor:not-allowed;}
`;
