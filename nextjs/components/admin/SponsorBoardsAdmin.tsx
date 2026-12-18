"use client";

import { useState, useTransition } from "react";
import styled from "styled-components";
import { recordSponsorBoardsSentAction } from "@/app/admin/sponsorships/actions";

export interface SponsorBoardsAdminProps {
  sponsorshipRef: string;
  paid: boolean;
  count: number;
  chosen: { boardId: string; boardName: string; chosenISO: string }[];
  shipped?: { recordedISO: string; recordedBy: string; carrier?: string; tracking?: string };
}

/**
 * What fulfilment needs to know about a sponsor's included boards:
 * what they chose, whether anything has shipped, and one place to
 * record that it has.
 */
export default function SponsorBoardsAdmin({
  sponsorshipRef, paid, count, chosen, shipped,
}: SponsorBoardsAdminProps) {
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function send() {
    setMsg(null);
    start(async () => {
      const r = await recordSponsorBoardsSentAction({ ref: sponsorshipRef, carrier, tracking });
      setMsg(r.ok
        ? { ok: true, text: "Recorded as sent." }
        : { ok: false, text: r.message });
    });
  }

  const d = (iso: string) => new Date(iso).toLocaleDateString(undefined,
    { day: "numeric", month: "short", year: "numeric" });

  return (
    <Box>
      <h3>Included game boards ({count})</h3>

      {!paid ? (
        <P>Not paid yet. Selection opens to the sponsor once payment clears.</P>
      ) : chosen.length === 0 ? (
        <Waiting>
          <strong>Waiting on the sponsor.</strong> They have not chosen their {count} boards
          yet. Nothing to pack until they do.
        </Waiting>
      ) : (
        <>
          <Picked>
            {chosen.map((c) => (
              <li key={c.boardId}>
                <b>{c.boardName}</b>
                <code>{c.boardId}</code>
              </li>
            ))}
          </Picked>
          <P>Chosen {d(chosen[0].chosenISO)}.</P>

          {shipped ? (
            <Sent>
              Sent {d(shipped.recordedISO)} by {shipped.recordedBy}
              {shipped.carrier ? ` · ${shipped.carrier}` : ""}
              {shipped.tracking ? ` · ${shipped.tracking}` : ""}
            </Sent>
          ) : (
            <Row>
              <Inp value={carrier} onChange={(e) => setCarrier(e.target.value)}
                   placeholder="Carrier (optional)" aria-label="Carrier" />
              <Inp value={tracking} onChange={(e) => setTracking(e.target.value)}
                   placeholder="Tracking (optional)" aria-label="Tracking" />
              <Btn type="button" onClick={send} disabled={pending}>
                {pending ? "Saving…" : "Record as sent"}
              </Btn>
            </Row>
          )}
        </>
      )}

      {msg ? <Msg $err={!msg.ok} role="status">{msg.text}</Msg> : null}
    </Box>
  );
}

const Box = styled.section`
  background: #0d0b08; border: 1px solid #2a2218; border-radius: 10px;
  padding: 15px 17px; display: flex; flex-direction: column; gap: 10px;
  h3 { margin: 0; font-family: "Cinzel", Georgia, serif; font-size: 0.95rem; color: #f0c040; }
`;

const P = styled.p`margin:0;color:#a89880;font-size:0.85rem;line-height:1.6;`;

const Waiting = styled.p`
  margin: 0; color: #a89880; font-size: 0.85rem; line-height: 1.6;
  background: rgba(201,162,39,.06); border-left: 2px solid #c9a227;
  padding: 8px 11px; border-radius: 0 6px 6px 0;
  strong { color: #f5f0e8; }
`;

const Picked = styled.ul`
  list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px;
  li { display: flex; gap: 10px; align-items: baseline; }
  b { color: #f5f0e8; font-size: 0.88rem; }
  code { color: #8a7c66; font-size: 0.74rem; font-family: ui-monospace, Consolas, monospace; }
`;

const Sent = styled.p`
  margin: 0; color: #4fb07d; font-size: 0.84rem;
`;

const Row = styled.div`display:flex;gap:8px;flex-wrap:wrap;align-items:center;`;

const Inp = styled.input`
  background: #000; color: #f5f0e8; font-size: 0.82rem;
  border: 1px solid #2a2218; border-radius: 5px; padding: 8px 10px;
  flex: 1 1 150px; min-width: 130px;
`;

const Btn = styled.button`
  font-family: "Cinzel", serif; font-size: 0.72rem; font-weight: 700;
  letter-spacing: .08em; text-transform: uppercase; cursor: pointer;
  background: #c9a227; color: #15110a; border: none;
  border-radius: 5px; padding: 9px 15px;
  &:disabled { opacity: .5; cursor: not-allowed; }
`;

const Msg = styled.p<{ $err: boolean }>`
  margin: 0; font-size: 0.84rem; color: ${(p) => (p.$err ? "#ff6b7a" : "#4fb07d")};
`;
