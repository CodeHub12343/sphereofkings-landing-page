"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import styled from "styled-components";
import { FInput } from "@/components/feature/primitives";
import { INTEREST_DISCLAIMER } from "@/lib/licensing/studio";

type Cat = { id: string; name: string; blurb: string };
type Fmt = { id: string; name: string; summary: string; accent: string; number: number };

/**
 * The searchable directory.
 *
 * Two lists — industries and formats — filtered by one box. Interest
 * counts come from the server; a target nobody has asked for shows
 * nothing rather than a zero, because "0 people want this" reads as a
 * verdict when it only means the page is new.
 */
export default function DirectoryClient({
  categories, formats, tallies,
}: { categories: Cat[]; formats: Fmt[]; tallies: Record<string, number> }) {
  const [q, setQ] = useState("");
  const [sent, setSent] = useState<Record<string, "done" | "already" | "error">>({});
  const [busy, setBusy] = useState<string | null>(null);

  const needle = q.trim().toLowerCase();
  const cats = useMemo(
    () => categories.filter((c) => !needle || `${c.name} ${c.blurb}`.toLowerCase().includes(needle)),
    [categories, needle],
  );
  const fmts = useMemo(
    () => formats.filter((f) => !needle || `${f.name} ${f.summary}`.toLowerCase().includes(needle)),
    [formats, needle],
  );

  async function register(kind: "format" | "category", id: string) {
    const key = `${kind}:${id}`;
    setBusy(key);
    try {
      const res = await fetch("/api/licensing/interest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, id }),
      });
      const data = await res.json().catch(() => ({}));
      setSent((s) => ({ ...s, [key]: res.ok ? (data.counted ? "done" : "already") : "error" }));
    } catch {
      setSent((s) => ({ ...s, [key]: "error" }));
    } finally {
      setBusy(null);
    }
  }

  const count = (kind: string, id: string) => tallies[`${kind}:${id}`] ?? 0;

  const row = (kind: "format" | "category", id: string, name: string, blurb: string,
               accent?: string, href?: string) => {
    const key = `${kind}:${id}`;
    const n = count(kind, id);
    const state = sent[key];
    return (
      <Item key={key}>
        <div>
          <h3 style={accent ? { color: accent } : undefined}>
            {href ? <Link href={href}>{name}</Link> : name}
          </h3>
          <p>{blurb}</p>
          {n > 0 ? <Tally>{n} {n === 1 ? "person has" : "people have"} asked for this</Tally> : null}
        </div>
        <Ask type="button" disabled={busy === key || !!state}
             onClick={() => register(kind, id)}>
          {state === "done" ? "Noted"
            : state === "already" ? "Already noted"
            : state === "error" ? "Try again"
            : busy === key ? "…" : "I want this"}
        </Ask>
      </Item>
    );
  };

  return (
    <>
      <Search>
        <label htmlFor="lic-q">Search industries and formats</label>
        <FInput id="lic-q" type="search" value={q} placeholder="sport, puzzle, museum…"
                onChange={(e) => setQ(e.target.value)} />
      </Search>

      <Note>{INTEREST_DISCLAIMER}</Note>

      <Group>
        <h2>Industries <small>{cats.length}</small></h2>
        {cats.length === 0 ? (
          <Empty>Nothing matches “{q}”. Try a broader word.</Empty>
        ) : (
          <List>{cats.map((c) => row("category", c.id, c.name, c.blurb))}</List>
        )}
      </Group>

      <Group>
        <h2>Formats <small>{fmts.length}</small></h2>
        {fmts.length === 0 ? (
          <Empty>Nothing matches “{q}”.</Empty>
        ) : (
          <List>
            {fmts.map((f) => row("format", f.id, f.name, f.summary, f.accent,
                                 `/licensing/formats/${f.id}`))}
          </List>
        )}
      </Group>
    </>
  );
}

const Search = styled.div`
  display: flex; flex-direction: column; gap: 6px; max-width: 420px; margin-bottom: 14px;
  label { color: var(--text-muted,#a89880); font-size: 0.82rem; }
`;

const Note = styled.p`
  color: #8a7c66; font-size: 0.78rem; line-height: 1.6; margin: 0 0 26px; max-width: 60ch;
`;

const Group = styled.section`
  margin-bottom: 34px;
  h2 {
    font-family: "Cinzel", Georgia, serif; font-size: 0.82rem; letter-spacing: .14em;
    text-transform: uppercase; color: var(--gold,#c9a227); margin: 0 0 10px;
    small { color: #8a7c66; margin-left: 8px; letter-spacing: 0; font-size: 0.8rem; }
  }
`;

const List = styled.div`display:flex;flex-direction:column;gap:8px;`;

const Item = styled.article`
  display: flex; gap: 14px; align-items: flex-start; justify-content: space-between;
  background: var(--bg2,#0d0b08); border: 1px solid var(--border,#2a2218);
  border-radius: 9px; padding: 13px 15px; flex-wrap: wrap;

  h3 { margin: 0 0 4px; font-family: "Cinzel", serif; font-size: 0.93rem;
       color: var(--gold-light,#f0c040);
       a { color: inherit; text-decoration: none; &:hover { text-decoration: underline; } } }
  p { margin: 0; color: var(--text-muted,#a89880); font-size: 0.85rem; line-height: 1.55;
      max-width: 62ch; }
`;

const Tally = styled.p`
  && { margin-top: 6px; color: var(--gold,#c9a227); font-size: 0.76rem; }
`;

const Ask = styled.button`
  flex: none; font-family: "Cinzel", serif; font-size: 0.7rem; font-weight: 700;
  letter-spacing: .08em; text-transform: uppercase; cursor: pointer;
  background: transparent; color: var(--text-muted,#a89880);
  border: 1px solid var(--border,#2a2218); border-radius: 5px; padding: 8px 13px;
  &:hover:not(:disabled) { border-color: var(--gold,#c9a227); color: var(--gold-light,#f0c040); }
  &:disabled { opacity: .55; cursor: default; }
`;

const Empty = styled.p`
  color: var(--text-muted,#a89880); font-size: 0.88rem;
  border: 1px dashed var(--border,#2a2218); border-radius: 9px; padding: 18px;
`;
