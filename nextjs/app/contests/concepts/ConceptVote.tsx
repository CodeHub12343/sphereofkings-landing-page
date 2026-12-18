"use client";

/* =================================================================== *
 * The public concept gallery and its ballot.
 *
 * Contest #2's public half: visitors look at the shortlisted invention
 * concepts and vote for a favourite. One vote per confirmed person,
 * refused at the database by a unique index rather than only here.
 * =================================================================== */

import { useState } from "react";
import styled from "styled-components";
import Link from "next/link";
import {
  FInput, FLabel, FField, FBtnGold, FBanner,
} from "@/components/feature/primitives";
import { MMosaic, MCount } from "@/components/feature/mobile";
import type { PublicConcept } from "@/lib/db/collections/contests";

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "error"; message: string }
  | { kind: "done"; message: string; needsConfirmation: boolean };

export default function ConceptVote({
  concepts, open, closedReason,
}: {
  concepts: PublicConcept[];
  open: boolean;
  closedReason?: string;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [age, setAge] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const leader = Math.max(1, ...concepts.map((c) => c.votes));
  const total = concepts.reduce((n, c) => n + c.votes, 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!chosen) {
      setStatus({ kind: "error", message: "Choose a concept first." });
      return;
    }
    setStatus({ kind: "sending" });
    try {
      const res = await fetch("/api/contests/concept-vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId: chosen, email, displayName: name || undefined,
          agreeRules: agree, age13Plus: age,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ kind: "error", message: data.error ?? "Something went wrong." });
        return;
      }
      setStatus({
        kind: "done",
        message: data.message,
        needsConfirmation: !!data.needsConfirmation,
      });
    } catch {
      setStatus({
        kind: "error",
        message: "We could not reach the server. Check your connection and try again.",
      });
    }
  }

  if (concepts.length === 0) {
    return (
      <FBanner $tone="info">
        <strong>No concepts have been published yet.</strong> Entries are read and
        cleared before they appear here, so the gallery fills up after the first
        inventions arrive. In the meantime you can{" "}
        <Link href="/contests/invent" style={{ color: "var(--gold-light,#f0c040)" }}>
          submit your own
        </Link>.
      </FBanner>
    );
  }

  if (status.kind === "done") {
    return (
      <FBanner $tone={status.needsConfirmation ? "info" : "success"}>
        <strong>{status.needsConfirmation ? "Almost there." : "Vote counted."}</strong>{" "}
        {status.message}
      </FBanner>
    );
  }

  return (
    <>
      <Counter>
        <strong>{total.toLocaleString()}</strong> confirmed{" "}
        {total === 1 ? "vote" : "votes"} across {concepts.length}{" "}
        {concepts.length === 1 ? "concept" : "concepts"}. A vote appears here once
        the voter has clicked the link in their confirmation email.
      </Counter>

      {!open && (
        <FBanner $tone="info" style={{ marginBottom: 18 }}>
          <strong>Voting is not open.</strong> {closedReason ?? "Please check back soon."}
        </FBanner>
      )}

      <form onSubmit={submit}>
        <fieldset
          disabled={!open || status.kind === "sending"}
          style={{ border: 0, padding: 0, margin: 0 }}
        >
          <MCount>{concepts.length} shortlisted</MCount>
          <MMosaic role="radiogroup" aria-label="Choose one concept">
            {concepts.map((c) => {
              const selected = chosen === c.id;
              return (
                <Card
                  key={c.id}
                  $selected={selected}
                  onClick={() => open && setChosen(c.id)}
                >
                  <input
                    type="radio"
                    name="submissionId"
                    value={c.id}
                    checked={selected}
                    onChange={() => setChosen(c.id)}
                    style={{ position: "absolute", opacity: 0, pointerEvents: "none" }}
                    aria-label={c.gameName}
                  />
                  {c.images[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <Shot src={c.images[0]} alt="" loading="lazy" />
                  ) : (
                    <ShotEmpty aria-hidden="true">{c.category}</ShotEmpty>
                  )}
                  <Body>
                    <Name>{c.gameName}</Name>
                    <Meta>
                      {c.category} · {c.players}
                      {c.credit ? ` · ${c.credit}` : ""}
                    </Meta>
                    <Summary>{c.summary}</Summary>
                    <Bar aria-hidden="true">
                      <Fill style={{ width: `${Math.round((c.votes / leader) * 100)}%` }} />
                    </Bar>
                    <Votes>
                      {c.votes.toLocaleString()} {c.votes === 1 ? "vote" : "votes"}
                      {selected && <Chosen> · your choice</Chosen>}
                    </Votes>
                  </Body>
                </Card>
              );
            })}
          </MMosaic>

          <FormWrap>
            <FField>
              <FLabel htmlFor="cv-email">Email address</FLabel>
              <FInput
                id="cv-email" type="email" required value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com" autoComplete="email"
              />
            </FField>
            <FField>
              <FLabel htmlFor="cv-name">Display name (optional)</FLabel>
              <FInput
                id="cv-name" value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="How we should greet you"
              />
            </FField>

            <Check>
              <input
                type="checkbox" checked={age}
                onChange={(e) => setAge(e.target.checked)}
              />
              <span>I am 13 or older.</span>
            </Check>
            <Check>
              <input
                type="checkbox" checked={agree}
                onChange={(e) => setAgree(e.target.checked)}
              />
              <span>
                I agree to the{" "}
                <Link href="/contests/rules" style={{ color: "var(--gold-light,#f0c040)" }}>
                  official rules
                </Link>
                . One vote per person; it counts once I confirm my email.
              </span>
            </Check>

            {status.kind === "error" && (
              <FBanner $tone="danger" style={{ marginTop: 14 }}>{status.message}</FBanner>
            )}

            <FBtnGold type="submit" style={{ marginTop: 16 }}>
              {status.kind === "sending" ? "Sending…" : "Cast my vote"}
            </FBtnGold>
          </FormWrap>
        </fieldset>
      </form>
    </>
  );
}

/* ------------------------------ styles ------------------------------ */

const Counter = styled.p`
  color: var(--text-muted, #a89880);
  font-size: 0.9rem;
  line-height: 1.6;
  margin: 0 0 18px;
  strong { color: var(--gold-light, #f0c040); font-size: 1.05rem; }
`;

const Card = styled.label<{ $selected: boolean }>`
  position: relative;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  overflow: hidden;
  background: var(--bg3, #111009);
  border: 1.5px solid ${(p) => (p.$selected ? "#c9a227" : "var(--border,#2a2218)")};
  border-radius: 14px;
  transition: border-color 0.15s, box-shadow 0.15s;
  box-shadow: ${(p) => (p.$selected ? "0 0 0 3px rgba(201,162,39,0.13)" : "none")};

  &:hover { border-color: #c9a227; }
  &:focus-within { outline: 2px solid var(--gold, #c9a227); outline-offset: 2px; }

  fieldset:disabled & { cursor: not-allowed; opacity: 0.65; }
`;

const Shot = styled.img`
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  display: block;
  background: #0a0a0a;
`;

const ShotEmpty = styled.div`
  aspect-ratio: 4 / 3;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at 50% 45%, #c9a2271f, transparent 62%), #0a0a0a;
  color: #8a7c66;
  font-family: "Cinzel", Georgia, serif;
  font-size: 0.68rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  text-align: center;
  padding: 0 10px;
`;

const Body = styled.div`
  padding: 11px 12px 13px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1;

  @media (min-width: 560px) { padding: 14px 15px 16px; gap: 7px; }
`;

const Name = styled.strong`
  font-family: "Cinzel", Georgia, serif;
  font-size: 0.88rem;
  line-height: 1.22;
  color: var(--text, #f5f0e8);
  overflow-wrap: anywhere;

  @media (min-width: 560px) { font-size: 1rem; }
`;

const Meta = styled.span`
  color: #8a7c66;
  font-size: 0.68rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  line-height: 1.35;
`;

const Summary = styled.span`
  color: var(--text-muted, #a89880);
  font-size: 0.78rem;
  line-height: 1.45;
  flex: 1;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;

  @media (min-width: 560px) { font-size: 0.86rem; -webkit-line-clamp: 5; }
`;

const Bar = styled.div`
  height: 5px;
  border-radius: 3px;
  background: #1c1710;
  overflow: hidden;
  margin-top: 4px;
`;

const Fill = styled.div`
  height: 100%;
  border-radius: 3px;
  background: linear-gradient(90deg, #c9a227, #f0c040);
  transition: width 0.3s;
`;

const Votes = styled.span`
  color: #8a7c66;
  font-size: 0.72rem;
`;

const Chosen = styled.span`
  color: var(--gold-light, #f0c040);
  font-weight: 600;
`;

const FormWrap = styled.div`
  margin-top: 26px;
  padding-top: 22px;
  border-top: 1px solid var(--border, #2a2218);
`;

const Check = styled.label`
  display: flex;
  gap: 10px;
  align-items: flex-start;
  color: var(--text-muted, #a89880);
  font-size: 0.88rem;
  line-height: 1.55;
  margin-top: 12px;
  cursor: pointer;

  input { margin-top: 3px; flex: none; accent-color: #c9a227; }
`;
