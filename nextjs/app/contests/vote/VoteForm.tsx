"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import styled from "styled-components";
import {
  FInput, FLabel, FField, FBanner, FBtnGold,
} from "@/components/feature/primitives";
import type { BallotEntry } from "@/lib/contests/config";
import { formatCount } from "@/lib/format-date";

export interface BoardStat { boardId: string; votes: number }

interface Props {
  boards: BallotEntry[];
  stats: BoardStat[];
  totalVotes: number;
  open: boolean;
  closedReason?: string;
}

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "error"; message: string }
  | { kind: "done"; message: string; alreadyVoted: boolean; needsConfirmation: boolean };

/**
 * The ballot. One vote per person, and the person has to confirm their
 * email address before it counts — the form says so before it is
 * submitted, not only after.
 */
export default function VoteForm({ boards, stats, totalVotes, open, closedReason }: Props) {
  const [boardId, setBoardId] = useState<string>("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [age13Plus, setAge13Plus] = useState(false);
  const [agreeRules, setAgreeRules] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const votesById = useMemo(
    () => new Map(stats.map((s) => [s.boardId, s.votes])), [stats],
  );
  const leader = Math.max(1, ...stats.map((s) => s.votes));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!boardId) {
      setStatus({ kind: "error", message: "Choose a game board first." });
      return;
    }
    setStatus({ kind: "sending" });
    try {
      const res = await fetch("/api/contests/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ boardId, email, displayName, age13Plus, agreeRules }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus({ kind: "error", message: data.error ?? "Something went wrong. Please try again." });
        return;
      }
      setStatus({
        kind: "done",
        message: data.message ?? "Your vote is recorded.",
        alreadyVoted: Boolean(data.alreadyVoted),
        needsConfirmation: Boolean(data.needsConfirmation),
      });
    } catch {
      setStatus({
        kind: "error",
        message: "We could not reach the server. Check your connection and try again.",
      });
    }
  }

  if (status.kind === "done") {
    return (
      <FBanner $tone={status.alreadyVoted ? "info" : "success"}>
        <strong>{status.alreadyVoted ? "Already voted." : "Vote recorded."}</strong>{" "}
        {status.message}
        {status.needsConfirmation && (
          <p style={{ marginTop: 10 }}>
            Nothing counts until you click the link in that email. If it does not
            arrive within a few minutes, check your spam folder.
          </p>
        )}
        <p style={{ marginTop: 10 }}>
          <Link href="/contests" style={{ color: "var(--gold-light,#f0c040)" }}>
            Back to the contests →
          </Link>
        </p>
      </FBanner>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      {!open && (
        <FBanner $tone="info" style={{ marginBottom: 20 }}>
          <strong>Voting is not open yet.</strong>{" "}
          {closedReason ?? "The official rules are being finalised."}
        </FBanner>
      )}

      <Counter>
        <strong>{formatCount(totalVotes)}</strong>{" "}
        confirmed {totalVotes === 1 ? "vote" : "votes"} so far. A vote appears here
        once the voter has clicked the link in their confirmation email.
      </Counter>

      <fieldset disabled={!open || status.kind === "sending"} style={{ border: 0, padding: 0, margin: 0 }}>
        <Grid role="radiogroup" aria-label="Choose one game board">
          {boards.map((b) => {
            const votes = votesById.get(b.boardId) ?? 0;
            const selected = boardId === b.boardId;
            return (
              <Card
                key={b.boardId}
                $selected={selected}
                $accent={b.accent}
                onClick={() => open && setBoardId(b.boardId)}
              >
                <input
                  type="radio"
                  name="boardId"
                  value={b.boardId}
                  checked={selected}
                  onChange={() => setBoardId(b.boardId)}
                  style={{ position: "absolute", opacity: 0, pointerEvents: "none" }}
                  aria-label={b.name}
                />
                {b.image && <Thumb src={b.image} alt="" loading="lazy" />}
                <CardBody>
                  <Name style={{ color: b.accent }}>{b.name}</Name>
                  <Tag>{b.tagline}</Tag>
                  <Bar aria-hidden="true">
                    <Fill style={{ width: `${Math.round((votes / leader) * 100)}%`, background: b.accent }} />
                  </Bar>
                  <Votes>
                    {formatCount(votes)} {votes === 1 ? "vote" : "votes"}
                    {selected && <Chosen> · your choice</Chosen>}
                  </Votes>
                </CardBody>
              </Card>
            );
          })}
        </Grid>

        <Panel>
          <FField>
            <FLabel htmlFor="vote-email">Your email</FLabel>
            <FInput
              id="vote-email" type="email" required value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com" autoComplete="email"
            />
            <Hint>We email you one link to confirm your vote. One vote per person.</Hint>
          </FField>

          <FField>
            <FLabel htmlFor="vote-name">Your name (optional)</FLabel>
            <FInput
              id="vote-name" value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="So we know who to congratulate" autoComplete="name"
            />
          </FField>

          <Check>
            <input type="checkbox" checked={age13Plus}
                   onChange={(e) => setAge13Plus(e.target.checked)} />
            <span>I am 13 or older. If I am under 18, a parent or guardian has agreed to my entry.</span>
          </Check>

          <Check>
            <input type="checkbox" checked={agreeRules}
                   onChange={(e) => setAgreeRules(e.target.checked)} />
            <span>
              I agree to the{" "}
              <Link href="/contests/rules" style={{ color: "var(--gold-light,#f0c040)" }}>
                official rules
              </Link>. Entry is free and no purchase is necessary.
            </span>
          </Check>

          {status.kind === "error" && (
            <FBanner $tone="danger" style={{ marginTop: 14 }} role="alert">
              {status.message}
            </FBanner>
          )}

          <FBtnGold type="submit" style={{ marginTop: 16 }}>
            {status.kind === "sending" ? "Recording your vote…" : "Cast my vote"}
          </FBtnGold>
        </Panel>
      </fieldset>
    </form>
  );
}

const Counter = styled.p`
  color: var(--text-muted, #a89880);
  font-size: 0.94rem;
  margin: 0 0 18px;
  strong { color: var(--gold-light, #f0c040); font-size: 1.1rem; }
`;

/*
 * Two across on a phone. minmax(240px) resolved to a single column at
 * 375px, so the ballot became thirteen full-width cards — a very long
 * scroll in which no two boards could be compared side by side, which
 * is the one thing a ballot is for.
 */
const Grid = styled.div`
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(2, minmax(0, 1fr));

  @media (min-width: 560px) {
    gap: 14px;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  }
`;

const Card = styled.label<{ $selected: boolean; $accent: string }>`
  position: relative;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  overflow: hidden;
  background: var(--bg3, #111009);
  border: 1.5px solid ${(p) => (p.$selected ? p.$accent : "var(--border,#2a2218)")};
  border-radius: 10px;
  transition: border-color 0.15s, box-shadow 0.15s, transform 0.15s;
  box-shadow: ${(p) => (p.$selected ? `0 0 0 3px ${p.$accent}22` : "none")};

  &:hover { border-color: ${(p) => p.$accent}; }
  &:focus-within { outline: 2px solid var(--gold, #c9a227); outline-offset: 2px; }

  fieldset:disabled & { cursor: not-allowed; opacity: 0.65; }
`;

const Thumb = styled.img`
  width: 100%;
  /* Squarer on a phone: at half the screen width a 16:9 strip is only
     about 55px tall, too little to tell one board from another. */
  aspect-ratio: 4 / 3;
  object-fit: cover;
  display: block;
  background: #0a0a0a;

  @media (min-width: 560px) { aspect-ratio: 16 / 9; }
`;

const CardBody = styled.div`
  padding: 10px 11px 12px;

  @media (min-width: 560px) { padding: 14px 14px 16px; }
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
`;

const Name = styled.strong`
  font-family: "Cinzel", Georgia, serif;
  font-size: 0.85rem;
  line-height: 1.22;
  overflow-wrap: anywhere;

  @media (min-width: 560px) { font-size: 0.98rem; line-height: 1.25; }
`;

const Tag = styled.span`
  color: var(--text-muted, #a89880);
  font-size: 0.76rem;
  line-height: 1.4;
  flex: 1;

  /* Two tiles side by side must stay the same height whatever the
     tagline length, or the grid develops ragged gaps. */
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;

  @media (min-width: 560px) {
    font-size: 0.84rem;
    line-height: 1.45;
    -webkit-line-clamp: unset;
  }
`;

const Bar = styled.div`
  height: 5px;
  border-radius: 999px;
  background: #221c12;
  overflow: hidden;
  margin-top: 6px;
`;

const Fill = styled.div`
  height: 100%;
  border-radius: 999px;
  transition: width 0.4s;
  min-width: 2px;
`;

const Votes = styled.span`
  color: #8a7c66;
  font-size: 0.78rem;
`;

const Chosen = styled.span`
  color: var(--gold-light, #f0c040);
  font-weight: 600;
`;

const Panel = styled.div`
  margin-top: 28px;
  background: var(--bg2, #0d0b08);
  border: 1px solid var(--border, #2a2218);
  border-radius: 10px;
  padding: 20px;
  max-width: 560px;
`;

const Hint = styled.span`
  color: #8a7c66;
  font-size: 0.78rem;
`;

const Check = styled.label`
  display: flex;
  gap: 10px;
  align-items: flex-start;
  color: var(--text-muted, #a89880);
  font-size: 0.86rem;
  line-height: 1.5;
  margin-top: 12px;
  cursor: pointer;

  input { margin-top: 3px; flex: none; accent-color: #c9a227; }
`;
