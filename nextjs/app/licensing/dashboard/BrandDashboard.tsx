"use client";

import { useState, useTransition } from "react";
import styled from "styled-components";
import { decideAction, messageAction } from "./actions";
import { formatDate, formatDateTime } from "@/lib/format-date";

interface Concept {
  formatId: string; number: number; name: string; summary: string;
  howBrandingWorks: string; accent: string; drawn: boolean;
  statusLabel: string | null; statusMeaning: string | null;
  decision: string; decisionLabel: string; feedback: string;
}

interface Terms {
  royalties: { rate: string; basis: string; reportingCadence?: string; note?: string }[];
  territories: { territory: string; exclusive: boolean; startsISO?: string;
                 endsISO?: string; note?: string }[];
  agreementSignedISO?: string;
  agreementReference?: string;
  updatedISO: string;
}

/**
 * The rights holder's own view.
 *
 * Two things are kept visibly apart throughout: what WE say about the
 * legal status of a concept, and what THEY say about the drawing.
 * Pressing "I like this" is a design opinion; the page says so every
 * time, because a dashboard that looked like a licence would be the
 * most expensive mistake in this portal.
 */
export default function BrandDashboard({
  brandName, concepts, decisions, terms, hasTerms, executed, termsDisclaimer,
  assets, messages,
}: {
  brandName: string;
  concepts: Concept[];
  decisions: { id: string; label: string; meaning: string }[];
  terms: Terms | null;
  hasTerms: boolean;
  executed: boolean;
  termsDisclaimer: string;
  assets: { id: string; filename: string; bytes: number; uploadedISO: string }[];
  messages: { id: string; from: string; by: string; body: string; at: string }[];
}) {
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState("");

  const run = (fn: () => Promise<{ ok: true; message: string } | { error: string }>) =>
    start(async () => {
      const r = await fn();
      setNote("error" in r ? { bad: true, text: r.error } : { bad: false, text: r.message });
    });

  const drawn = concepts.filter((c) => c.drawn);
  const notYet = concepts.filter((c) => !c.drawn);

  return (
    <>
      <Lead>
        <strong>Nothing on this page is a licence.</strong> Telling us you like a concept is
        a design opinion — it helps us know what to pursue. Nothing is manufactured, sold or
        shown publicly until an agreement is signed with {brandName}.
      </Lead>

      {note ? <Msg $bad={note.bad} role="status">{note.text}</Msg> : null}

      {/* -------------------------- concepts ------------------------- */}
      <Section>
        <h2>Your concepts <small>{drawn.length} drawn</small></h2>
        {drawn.length === 0 ? (
          <Empty>
            We have not drawn anything for you yet. When we do, each one appears here for
            you to react to.
          </Empty>
        ) : drawn.map((c) => (
          <Card key={c.formatId}>
            <h3 style={{ color: c.accent }}>
              {String(c.number).padStart(2, "0")} · {c.name}
            </h3>
            <p>{c.summary}</p>
            <Branding>{c.howBrandingWorks}</Branding>

            {/* ours */}
            <Split>
              <Half>
                <label>Where it stands with us</label>
                <b>{c.statusLabel}</b>
                <small>{c.statusMeaning}</small>
              </Half>
              {/* theirs */}
              <Half>
                <label>What you think</label>
                <Choices>
                  {decisions.map((d) => (
                    <Choice key={d.id} $on={c.decision === d.id} type="button"
                            disabled={pending}
                            title={d.meaning}
                            onClick={() => run(() =>
                              decideAction(c.formatId, d.id, feedback[c.formatId]))}>
                      {d.label}
                    </Choice>
                  ))}
                </Choices>
                {c.decision === "changes-requested" || feedback[c.formatId] !== undefined ? (
                  <>
                    <textarea
                      rows={2}
                      placeholder="What should we change?"
                      defaultValue={c.feedback}
                      onChange={(e) =>
                        setFeedback({ ...feedback, [c.formatId]: e.target.value })}
                    />
                    <Send type="button" disabled={pending}
                          onClick={() => run(() =>
                            decideAction(c.formatId, "changes-requested",
                                         feedback[c.formatId] ?? c.feedback))}>
                      Send this note
                    </Send>
                  </>
                ) : null}
                {c.feedback && c.decision === "changes-requested" ? (
                  <small>You asked for: {c.feedback}</small>
                ) : null}
              </Half>
            </Split>
          </Card>
        ))}

        {notYet.length ? (
          <NotYet>
            <b>Not drawn yet:</b>{" "}
            {notYet.map((c) => c.name).join(", ")}. Say the word and we will.
          </NotYet>
        ) : null}
      </Section>

      {/* ---------------------------- terms -------------------------- */}
      <Section>
        <h2>Terms</h2>
        <Disclaimer>{termsDisclaimer}</Disclaimer>
        {!hasTerms ? (
          <Empty>
            Nothing has been agreed yet. When royalties or territories are discussed, our
            notes of them appear here so we are both looking at the same thing.
          </Empty>
        ) : (
          <>
            <Pill $on={executed}>
              {executed
                ? `Agreement signed ${formatDate(terms!.agreementSignedISO!)}`
                : "No agreement signed — these are notes of a conversation"}
            </Pill>
            {terms!.royalties.length ? (
              <Table>
                <caption>Royalties</caption>
                <tbody>
                  {terms!.royalties.map((r, i) => (
                    <tr key={i}>
                      <th>{r.rate}</th>
                      <td>{r.basis}{r.reportingCadence ? ` · reported ${r.reportingCadence}` : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : null}
            {terms!.territories.length ? (
              <Table>
                <caption>Territories</caption>
                <tbody>
                  {terms!.territories.map((t, i) => (
                    <tr key={i}>
                      <th>{t.territory}</th>
                      <td>
                        {t.exclusive ? "Exclusive" : "Non-exclusive"}
                        {t.startsISO ? ` · from ${formatDate(t.startsISO)}` : ""}
                        {t.endsISO ? ` to ${formatDate(t.endsISO)}` : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : null}
          </>
        )}
      </Section>

      {/* --------------------------- assets -------------------------- */}
      <Section>
        <h2>Your brand assets</h2>
        {assets.length === 0 ? (
          <Empty>
            Nothing yet. Send us logos, style guides or artwork by message below and we
            will add them here.
          </Empty>
        ) : (
          <ul>
            {assets.map((a) => (
              <li key={a.id}>
                {a.filename} · {Math.round(a.bytes / 1024)} KB ·{" "}
                {formatDate(a.uploadedISO)}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* -------------------------- messages ------------------------- */}
      <Section>
        <h2>Messages</h2>
        {messages.length === 0 ? (
          <Empty>Nothing yet.</Empty>
        ) : (
          <Thread>
            {messages.map((m) => (
              <Bubble key={m.id} $mine={m.from === "them"}>
                <b>{m.from === "them" ? m.by : "Sphere of Kings"}</b>
                <p>{m.body}</p>
                <time>{formatDateTime(m.at)}</time>
              </Bubble>
            ))}
          </Thread>
        )}
        <textarea rows={3} value={draft} placeholder="Write to us…"
                  onChange={(e) => setDraft(e.target.value)} />
        <Send type="button" disabled={pending || draft.trim().length < 2}
              onClick={() => run(async () => {
                const r = await messageAction(draft);
                if ("ok" in r) setDraft("");
                return r;
              })}>
          {pending ? "Sending…" : "Send"}
        </Send>
      </Section>
    </>
  );
}

const Lead = styled.p`
  border: 1px solid var(--gold,#c9a227); border-left-width: 3px;
  border-radius: 0 9px 9px 0; background: rgba(201,162,39,.05);
  padding: 13px 16px; margin: 0 0 22px;
  color: var(--text-muted,#a89880); font-size: 0.86rem; line-height: 1.65;
  strong { color: var(--gold-light,#f0c040); }
`;

const Msg = styled.p<{ $bad: boolean }>`
  margin: 0 0 18px; padding: 10px 14px; border-radius: 8px; font-size: 0.86rem;
  border: 1px solid ${(p) => (p.$bad ? "#ff6b7a" : "#4fb07d")};
  color: ${(p) => (p.$bad ? "#ff6b7a" : "#4fb07d")};
`;

const Section = styled.section`
  margin-bottom: 34px;
  display: flex; flex-direction: column; gap: 10px;
  > h2 { margin: 0; font-family: "Cinzel", Georgia, serif; font-size: 0.8rem;
         letter-spacing: .14em; text-transform: uppercase; color: var(--gold,#c9a227);
         small { color: #8a7c66; margin-left: 8px; letter-spacing: 0; } }
  ul { margin: 0; padding-left: 18px;
       li { color: var(--text-muted,#a89880); font-size: 0.84rem; line-height: 1.7; } }
  textarea {
    width: 100%; background: #000; color: #f5f0e8; border: 1px solid var(--border,#2a2218);
    border-radius: 6px; padding: 9px 11px; font-size: 0.86rem; font-family: inherit;
    resize: vertical;
  }
`;

const Card = styled.article`
  border: 1px solid var(--border,#2a2218); border-radius: 10px;
  background: var(--bg2,#0d0b08); padding: 14px 16px;
  h3 { margin: 0 0 6px; font-family: "Cinzel", serif; font-size: 0.97rem; }
  p { margin: 0; color: var(--text-muted,#a89880); font-size: 0.86rem; line-height: 1.6; }
`;

const Branding = styled.p`
  && { margin-top: 8px; color: var(--text,#f5f0e8); font-size: 0.84rem; }
`;

const Split = styled.div`
  display: grid; gap: 16px; grid-template-columns: 1fr 1.3fr; margin-top: 14px;
  padding-top: 14px; border-top: 1px solid var(--border,#2a2218);
  @media (max-width: 620px) { grid-template-columns: 1fr; }
`;

const Half = styled.div`
  display: flex; flex-direction: column; gap: 6px; min-width: 0;
  label { color: var(--gold,#c9a227); font-size: 0.66rem; letter-spacing: .13em;
          text-transform: uppercase; }
  b { color: var(--text,#f5f0e8); font-size: 0.88rem; font-family: "Cinzel", serif; }
  small { color: #8a7c66; font-size: 0.78rem; line-height: 1.55; }
`;

const Choices = styled.div`display:flex;gap:6px;flex-wrap:wrap;`;

const Choice = styled.button<{ $on: boolean }>`
  cursor: pointer; font-size: 0.72rem; padding: 7px 12px; border-radius: 5px;
  font-family: inherit; background: transparent;
  border: 1px solid ${(p) => (p.$on ? "var(--gold,#c9a227)" : "var(--border,#2a2218)")};
  color: ${(p) => (p.$on ? "var(--gold-light,#f0c040)" : "var(--text-muted,#a89880)")};
  &:hover:not(:disabled) { border-color: var(--gold,#c9a227); }
  &:disabled { opacity: .55; cursor: default; }
`;

const Send = styled.button`
  align-self: flex-start; cursor: pointer; font-family: "Cinzel", serif;
  font-size: 0.7rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase;
  background: var(--gold,#c9a227); color: #15110a; border: none; border-radius: 5px;
  padding: 9px 16px;
  &:disabled { opacity: .5; cursor: default; }
`;

const NotYet = styled.p`
  margin: 0; color: #8a7c66; font-size: 0.82rem; line-height: 1.6;
  b { color: var(--gold,#c9a227); font-weight: 400; }
`;

const Disclaimer = styled.p`
  margin: 0; color: #8a7c66; font-size: 0.8rem; line-height: 1.6; max-width: 66ch;
`;

const Pill = styled.span<{ $on: boolean }>`
  align-self: flex-start; font-size: 0.68rem; letter-spacing: .1em; text-transform: uppercase;
  padding: 4px 11px; border-radius: 11px; border: 1px solid;
  color: ${(p) => (p.$on ? "#4fb07d" : "#e0a94a")};
  border-color: ${(p) => (p.$on ? "#4fb07d" : "#e0a94a")};
`;

const Table = styled.table`
  width: 100%; border-collapse: collapse;
  caption { text-align: left; color: var(--gold,#c9a227); font-size: 0.7rem;
            letter-spacing: .12em; text-transform: uppercase; padding-bottom: 6px; }
  th, td { text-align: left; padding: 7px 10px; font-size: 0.84rem;
           border-top: 1px solid var(--border,#2a2218); vertical-align: top; }
  th { color: var(--text,#f5f0e8); font-weight: 600; white-space: nowrap; }
  td { color: var(--text-muted,#a89880); }
`;

const Thread = styled.div`display:flex;flex-direction:column;gap:8px;`;

const Bubble = styled.div<{ $mine: boolean }>`
  border: 1px solid var(--border,#2a2218); border-radius: 9px; padding: 10px 13px;
  background: ${(p) => (p.$mine ? "rgba(201,162,39,.05)" : "var(--bg2,#0d0b08)")};
  b { color: var(--gold,#c9a227); font-size: 0.74rem; }
  p { margin: 4px 0; color: var(--text-muted,#a89880); font-size: 0.86rem;
      line-height: 1.6; white-space: pre-wrap; }
  time { color: #8a7c66; font-size: 0.7rem; }
`;

const Empty = styled.p`
  margin: 0; color: #8a7c66; font-size: 0.84rem; line-height: 1.6;
  border: 1px dashed var(--border,#2a2218); border-radius: 9px; padding: 15px;
`;
