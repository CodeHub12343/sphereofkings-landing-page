"use client";

import { useState, useTransition } from "react";
import styled from "styled-components";
import { formatCount, formatDate } from "@/lib/format-date";
import {
  STAGE_LABEL, TERMINAL_STAGES, type PartnerStage,
} from "@/lib/creator-kingdom/board-programme";
import {
  approveAction, rejectAction, approveVideoAction, rejectVideoAction,
  startBoostAction, awaitFulfilmentAction, recordFulfilmentAction,
  completeAction, suspendAction, notesAction,
} from "./actions";

export interface PartnerRow {
  id: string;
  displayName: string;
  email: string;
  platform: string;
  profileUrl: string;
  followers: number | null;
  boardName: string;
  stage: PartnerStage;
  createdAt: string;
  updatedAt: string;
  referralCode: string;
  referralClicks: number;
  agreementVersion: string;
  agreementAcceptedAt: string;
  adminNotes: string;
  rejectionReason?: string;
  fulfilment?: { recordedAt: string; recordedBy: string; carrier?: string; tracking?: string };
  videos: {
    n: 1 | 2; normalizedUrl: string; platform: string; submittedAt: string;
    approved?: boolean; reviewNote?: string; boostStartedAt?: string;
  }[];
  historyCount: number;
}

const d = (iso: string) => formatDate(iso);

export default function PartnerAdmin({
  rows, summary, total,
}: {
  rows: PartnerRow[];
  summary: { stage: string; label: string; n: number }[];
  total: number;
}) {
  const [filter, setFilter] = useState<string>("all");
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [pending, start] = useTransition();

  const shown = filter === "all" ? rows : rows.filter((r) => r.stage === filter);

  function run(fn: () => Promise<{ ok: true; message: string } | { error: string }>) {
    setMsg(null);
    start(async () => {
      try {
        const r = await fn();
        setMsg("error" in r ? { tone: "err", text: r.error } : { tone: "ok", text: r.message });
      } catch (e) {
        setMsg({ tone: "err", text: (e as Error).message || "Something went wrong." });
      }
    });
  }

  return (
    <Wrap>
      <Header>
        <h1>Creator partners</h1>
        <p>
          The two-video board programme. Separate from Creator Kingdom credits —
          nothing here moves a credit balance or a tier.
        </p>
      </Header>

      {msg ? <Note $err={msg.tone === "err"} role="status">{msg.text}</Note> : null}

      <Summary>
        <Tab $on={filter === "all"} onClick={() => setFilter("all")}>
          All <b>{total}</b>
        </Tab>
        {summary.map((s) => (
          <Tab key={s.stage} $on={filter === s.stage} onClick={() => setFilter(s.stage)}>
            {s.label} <b>{s.n}</b>
          </Tab>
        ))}
      </Summary>

      {shown.length === 0 ? (
        <Empty>
          {total === 0
            ? "No applications yet. They appear here as they arrive."
            : "No partnerships at this stage."}
        </Empty>
      ) : (
        shown.map((p) => (
          <Card key={p.id}>
            <Top>
              <div>
                <h2>{p.displayName}</h2>
                <Meta>
                  {p.email} · <a href={p.profileUrl} target="_blank" rel="noreferrer">
                    {p.platform}
                  </a>
                  {p.followers !== null ? ` · ${formatCount(p.followers)} followers`
                                        : " · followers not given"}
                </Meta>
              </div>
              <Stage $terminal={TERMINAL_STAGES.includes(p.stage)}>
                {STAGE_LABEL[p.stage]}
              </Stage>
            </Top>

            <Facts>
              <span>Board: <b>{p.boardName}</b></span>
              <span>Applied {d(p.createdAt)}</span>
              <span>Agreement {p.agreementVersion}, accepted {d(p.agreementAcceptedAt)}</span>
              <span>Code {p.referralCode} · {p.referralClicks} visits</span>
            </Facts>

            {p.videos.length > 0 ? (
              <Videos>
                {p.videos.map((v) => (
                  <li key={`${v.n}-${v.normalizedUrl}`}>
                    <b>Video {v.n}</b>
                    <a href={v.normalizedUrl} target="_blank" rel="noreferrer">
                      {v.normalizedUrl}
                    </a>
                    <i>
                      sent {d(v.submittedAt)}
                      {v.approved === true ? " · approved"
                        : v.approved === false ? " · sent back" : " · in review"}
                      {v.boostStartedAt ? ` · boosting since ${d(v.boostStartedAt)}` : ""}
                    </i>
                    {v.reviewNote ? <em>{v.reviewNote}</em> : null}
                  </li>
                ))}
              </Videos>
            ) : null}

            {p.fulfilment ? (
              <Fulfilled>
                Board recorded as sent {d(p.fulfilment.recordedAt)} by {p.fulfilment.recordedBy}
                {p.fulfilment.carrier ? ` · ${p.fulfilment.carrier}` : ""}
                {p.fulfilment.tracking ? ` · ${p.fulfilment.tracking}` : ""}
              </Fulfilled>
            ) : null}

            {p.rejectionReason ? <Fulfilled>Declined: {p.rejectionReason}</Fulfilled> : null}

            <Actions partnership={p} run={run} pending={pending} />
          </Card>
        ))
      )}
    </Wrap>
  );
}

/* --------------------------- per-row actions --------------------------- */

function Actions({
  partnership: p, run, pending,
}: {
  partnership: PartnerRow;
  run: (fn: () => Promise<{ ok: true; message: string } | { error: string }>) => void;
  pending: boolean;
}) {
  const [reason, setReason] = useState("");
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [notes, setNotes] = useState(p.adminNotes);

  const btn = (label: string, fn: () => Promise<never | { ok: true; message: string } | { error: string }>,
               kind: "go" | "no" = "go") => (
    <Btn type="button" $no={kind === "no"} disabled={pending}
         onClick={() => run(fn as () => Promise<{ ok: true; message: string } | { error: string }>)}>
      {label}
    </Btn>
  );

  return (
    <Act>
      {p.stage === "applied" ? (
        <>
          {btn("Approve", () => approveAction(p.id))}
          <Field value={reason} onChange={setReason} placeholder="Reason, shown to them" />
          {btn("Decline", () => rejectAction(p.id, reason), "no")}
        </>
      ) : null}

      {p.stage === "video1_submitted" || p.stage === "video2_submitted" ? (
        <>
          {btn(`Approve video ${p.stage === "video1_submitted" ? 1 : 2}`,
               () => approveVideoAction(p.id, p.stage === "video1_submitted" ? 1 : 2))}
          <Field value={reason} onChange={setReason} placeholder="What needs changing" />
          {btn("Send back",
               () => rejectVideoAction(p.id, p.stage === "video1_submitted" ? 1 : 2, reason), "no")}
        </>
      ) : null}

      {p.stage === "video1_approved" || p.stage === "video2_approved" ? (
        <>
          <Field value={carrier} onChange={setCarrier} placeholder="Campaign ref / spend (optional)" />
          {btn(`Start boosting video ${p.stage === "video1_approved" ? 1 : 2}`,
               () => startBoostAction(p.id, p.stage === "video1_approved" ? 1 : 2, carrier))}
          {p.stage === "video1_approved"
            ? btn("Skip boosting → queue board", () => awaitFulfilmentAction(p.id))
            : btn("Close as complete", () => completeAction(p.id))}
        </>
      ) : null}

      {p.stage === "video1_boosting"
        ? btn("Queue board for fulfilment", () => awaitFulfilmentAction(p.id)) : null}
      {p.stage === "video2_boosting"
        ? btn("Close as complete", () => completeAction(p.id)) : null}

      {p.stage === "awaiting_fulfilment" ? (
        <>
          <Field value={carrier} onChange={setCarrier} placeholder="Carrier (optional)" />
          <Field value={tracking} onChange={setTracking} placeholder="Tracking (optional)" />
          {btn("Record board as sent",
               () => recordFulfilmentAction(p.id, carrier, tracking, ""))}
          <Hint>Only after this can they submit their second video.</Hint>
        </>
      ) : null}

      {p.stage === "fulfilled" ? (
        <Hint>Waiting on their second video. Nothing to do here.</Hint>
      ) : null}

      {!TERMINAL_STAGES.includes(p.stage) && p.stage !== "complete" && p.stage !== "applied" ? (
        <>
          <Field value={reason} onChange={setReason} placeholder="Reason to suspend" />
          {btn("Suspend", () => suspendAction(p.id, reason), "no")}
        </>
      ) : null}

      <NotesRow>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)}
                  placeholder="Private notes" rows={2} />
        {btn("Save notes", () => notesAction(p.id, notes))}
      </NotesRow>
    </Act>
  );
}

function Field({ value, onChange, placeholder }: {
  value: string; onChange: (v: string) => void; placeholder: string;
}) {
  return <Inp value={value} placeholder={placeholder} aria-label={placeholder}
              onChange={(e) => onChange(e.target.value)} />;
}

/* ------------------------------- styles -------------------------------- */

const Wrap = styled.div`
  padding: 24px 20px 60px; max-width: 980px; margin: 0 auto;
  display: flex; flex-direction: column; gap: 14px;
`;

const Header = styled.div`
  h1 { font-family: "Cinzel", Georgia, serif; color: var(--gold-light,#f0c040);
       font-size: 1.35rem; margin: 0 0 6px; }
  p { color: var(--text-muted,#a89880); font-size: 0.9rem; line-height: 1.6; margin: 0; }
`;

const Note = styled.p<{ $err?: boolean }>`
  margin: 0; padding: 10px 13px; border-radius: 8px; font-size: 0.9rem;
  border: 1px solid ${(p) => (p.$err ? "#ff6b7a" : "#4fb07d")};
  background: ${(p) => (p.$err ? "rgba(255,107,122,.08)" : "rgba(79,176,125,.08)")};
  color: ${(p) => (p.$err ? "#ff6b7a" : "#4fb07d")};
`;

const Summary = styled.div`display:flex;flex-wrap:wrap;gap:7px;`;

const Tab = styled.button<{ $on: boolean }>`
  background: ${(p) => (p.$on ? "rgba(201,162,39,.12)" : "transparent")};
  border: 1px solid ${(p) => (p.$on ? "var(--gold,#c9a227)" : "var(--border,#2a2218)")};
  color: ${(p) => (p.$on ? "var(--gold-light,#f0c040)" : "var(--text-muted,#a89880)")};
  border-radius: 20px; padding: 6px 13px; font-size: 0.78rem; cursor: pointer;
  b { color: var(--text,#f5f0e8); margin-left: 4px; }
`;

const Empty = styled.p`
  color: var(--text-muted,#a89880); font-size: 0.92rem;
  border: 1px dashed var(--border,#2a2218); border-radius: 10px; padding: 24px;
  text-align: center;
`;

const Card = styled.article`
  background: var(--bg2,#0d0b08); border: 1px solid var(--border,#2a2218);
  border-radius: 10px; padding: 15px 17px;
  display: flex; flex-direction: column; gap: 11px;
`;

const Top = styled.div`
  display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  h2 { margin: 0; font-family: "Cinzel", serif; font-size: 1rem;
       color: var(--gold-light,#f0c040); }
`;

const Meta = styled.p`
  margin: 3px 0 0; color: var(--text-muted,#a89880); font-size: 0.82rem;
  a { color: var(--gold-light,#f0c040); }
`;

const Stage = styled.span<{ $terminal: boolean }>`
  font-size: 0.7rem; letter-spacing: .12em; text-transform: uppercase;
  padding: 4px 11px; border-radius: 20px; white-space: nowrap; align-self: flex-start;
  border: 1px solid ${(p) => (p.$terminal ? "#ff6b7a" : "var(--gold,#c9a227)")};
  color: ${(p) => (p.$terminal ? "#ff6b7a" : "var(--gold-light,#f0c040)")};
`;

const Facts = styled.div`
  display: flex; flex-wrap: wrap; gap: 4px 16px;
  span { color: #8a7c66; font-size: 0.78rem; b { color: var(--text,#f5f0e8); } }
`;

const Videos = styled.ul`
  list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px;
  li { display: flex; flex-direction: column; gap: 2px;
       border-left: 2px solid var(--border,#2a2218); padding-left: 10px; }
  b { color: var(--text,#f5f0e8); font-size: 0.82rem; }
  a { color: var(--gold-light,#f0c040); font-size: 0.8rem; overflow-wrap: anywhere; }
  i { color: #8a7c66; font-size: 0.76rem; font-style: normal; }
  em { color: var(--text-muted,#a89880); font-size: 0.78rem; font-style: normal; }
`;

const Fulfilled = styled.p`
  margin: 0; color: var(--text-muted,#a89880); font-size: 0.82rem;
  background: rgba(201,162,39,.06); border-left: 2px solid var(--gold,#c9a227);
  padding: 7px 10px; border-radius: 0 6px 6px 0;
`;

const Act = styled.div`
  display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
  border-top: 1px solid var(--border,#2a2218); padding-top: 11px;
`;

const Btn = styled.button<{ $no?: boolean }>`
  font-family: "Cinzel", serif; font-size: 0.72rem; font-weight: 700;
  letter-spacing: .08em; text-transform: uppercase; cursor: pointer;
  border-radius: 5px; padding: 8px 13px;
  border: 1px solid ${(p) => (p.$no ? "#ff6b7a" : "var(--gold,#c9a227)")};
  background: ${(p) => (p.$no ? "transparent" : "var(--gold,#c9a227)")};
  color: ${(p) => (p.$no ? "#ff6b7a" : "#15110a")};
  &:disabled { opacity: .5; cursor: not-allowed; }
`;

const Inp = styled.input`
  background: #000; color: var(--text,#f5f0e8); font-size: 0.82rem;
  border: 1px solid var(--border,#2a2218); border-radius: 5px;
  padding: 8px 10px; min-width: 180px; flex: 1 1 180px;
`;

const Hint = styled.span`color:#8a7c66;font-size:0.78rem;flex:1 1 100%;`;

const NotesRow = styled.div`
  display: flex; gap: 8px; align-items: flex-start; flex: 1 1 100%;
  textarea {
    flex: 1; background: #000; color: var(--text,#f5f0e8); font-size: 0.82rem;
    border: 1px solid var(--border,#2a2218); border-radius: 5px;
    padding: 8px 10px; font-family: inherit; resize: vertical;
  }
`;
