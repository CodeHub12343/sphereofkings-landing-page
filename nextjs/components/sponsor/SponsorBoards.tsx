"use client";

import { useState, useTransition } from "react";
import styled from "styled-components";
import { chooseSponsorBoardsAction } from "@/app/sponsor/actions";

export interface SponsorBoardsProps {
  boards: { id: string; name: string; tagline: string }[];
  chosen: { boardId: string; boardName: string; chosenISO: string }[];
  count: number;
  shipped?: { recordedISO: string; carrier?: string; tracking?: string };
  paid: boolean;
}

/**
 * The three game boards included with the sponsorship.
 *
 * Once fulfilment has shipped them the selection is read-only — the
 * sponsor sees what was sent rather than a form that would quietly do
 * nothing.
 */
export default function SponsorBoards({
  boards, chosen, count, shipped, paid,
}: SponsorBoardsProps) {
  const [picked, setPicked] = useState<string[]>(chosen.map((c) => c.boardId));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const locked = !!shipped;

  function toggle(id: string) {
    setMsg(null);
    setPicked((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id)
        : cur.length >= count ? cur
        : [...cur, id],
    );
  }

  function save() {
    setMsg(null);
    start(async () => {
      const r = await chooseSponsorBoardsAction(picked);
      setMsg({ ok: r.ok, text: r.message });
    });
  }

  return (
    <Box>
      <h2>Your {count} game boards</h2>

      {!paid ? (
        <P>
          Three boards of your choice are included with your sponsorship. You will be able
          to pick them here as soon as your payment clears.
        </P>
      ) : locked ? (
        <>
          <P>
            Sent on {new Date(shipped!.recordedISO).toLocaleDateString(undefined,
              { day: "numeric", month: "long", year: "numeric" })}
            {shipped!.carrier ? ` with ${shipped!.carrier}` : ""}.
          </P>
          {shipped!.tracking ? <Mono>{shipped!.tracking}</Mono> : null}
          <Chosen>
            {chosen.map((c) => <li key={c.boardId}>{c.boardName}</li>)}
          </Chosen>
        </>
      ) : (
        <>
          <P>
            Three boards of your choice are included, yours to keep. Pick any {count} —
            you can change your mind until they ship.
          </P>
          <Grid role="group" aria-label={`Choose ${count} game boards`}>
            {boards.map((b) => {
              const on = picked.includes(b.id);
              const full = picked.length >= count && !on;
              return (
                <Pick key={b.id} type="button" $on={on} disabled={full || pending}
                      aria-pressed={on} onClick={() => toggle(b.id)}>
                  <strong>{b.name}</strong>
                  <span>{b.tagline}</span>
                </Pick>
              );
            })}
          </Grid>
          <Foot>
            <Count $done={picked.length === count}>
              {picked.length} of {count} chosen
            </Count>
            <Save type="button" onClick={save}
                  disabled={pending || picked.length !== count}>
              {pending ? "Saving…" : chosen.length ? "Update my choice" : "Confirm my boards"}
            </Save>
          </Foot>
          {msg ? <Msg $err={!msg.ok} role="status">{msg.text}</Msg> : null}
          <Small>
            Boards are manufactured and shipped after a successful Kickstarter campaign.
            We are not promising a delivery date, and if the campaign does not fund the
            boards are not produced.
          </Small>
        </>
      )}
    </Box>
  );
}

const Box = styled.section`
  background: var(--bg2, #0d0b08);
  border: 1px solid var(--border, #2a2218);
  border-radius: 12px;
  padding: 20px 22px;
  display: flex; flex-direction: column; gap: 12px;

  h2 {
    margin: 0; font-family: "Cinzel", Georgia, serif;
    font-size: 1.05rem; color: var(--gold-light, #f0c040);
  }
`;

const P = styled.p`
  margin: 0; color: var(--text-muted, #a89880); font-size: 0.92rem; line-height: 1.65;
`;

const Grid = styled.div`
  display: grid; gap: 9px;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
`;

const Pick = styled.button<{ $on: boolean }>`
  text-align: left; cursor: pointer; border-radius: 9px; padding: 11px 13px;
  background: ${(p) => (p.$on ? "rgba(201,162,39,.12)" : "#000")};
  border: 1px solid ${(p) => (p.$on ? "var(--gold,#c9a227)" : "var(--border,#2a2218)")};
  display: flex; flex-direction: column; gap: 4px;

  strong { font-family: "Cinzel", serif; font-size: 0.88rem;
           color: ${(p) => (p.$on ? "var(--gold-light,#f0c040)" : "var(--text,#f5f0e8)")}; }
  span { color: var(--text-muted,#a89880); font-size: 0.78rem; line-height: 1.45; }

  &:disabled { opacity: .4; cursor: not-allowed; }
  &:hover:not(:disabled) { border-color: var(--gold,#c9a227); }
`;

const Foot = styled.div`
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px; flex-wrap: wrap;
`;

const Count = styled.span<{ $done: boolean }>`
  font-size: 0.82rem;
  color: ${(p) => (p.$done ? "var(--status-online,#4fb07d)" : "var(--text-muted,#a89880)")};
`;

const Save = styled.button`
  font-family: "Cinzel", serif; font-weight: 700; font-size: 0.74rem;
  letter-spacing: .1em; text-transform: uppercase; cursor: pointer;
  background: var(--gold, #c9a227); color: #15110a; border: none;
  border-radius: 5px; padding: 10px 18px;
  &:disabled { opacity: .45; cursor: not-allowed; }
`;

const Msg = styled.p<{ $err: boolean }>`
  margin: 0; font-size: 0.86rem;
  color: ${(p) => (p.$err ? "#ff6b7a" : "var(--status-online,#4fb07d)")};
`;

const Small = styled.p`
  margin: 0; color: #8a7c66; font-size: 0.78rem; line-height: 1.55;
`;

const Mono = styled.p`
  margin: 0; font-family: ui-monospace, Menlo, Consolas, monospace;
  font-size: 0.82rem; color: var(--text,#f5f0e8);
  background: #000; border: 1px solid var(--border,#2a2218);
  border-radius: 6px; padding: 9px 11px; overflow-wrap: anywhere;
`;

const Chosen = styled.ul`
  margin: 0; padding-left: 18px; color: var(--text,#f5f0e8); font-size: 0.9rem;
  li { margin-bottom: 3px; }
`;
