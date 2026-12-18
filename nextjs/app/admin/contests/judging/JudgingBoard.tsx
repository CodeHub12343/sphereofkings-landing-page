"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import styled from "styled-components";
import {
  scoreSubmissionAction, setSubmissionStatusAction,
  publishConceptAction, unpublishConceptAction,
} from "../actions";
import { formatDate } from "@/lib/format-date";

export interface JudgingEntry {
  id: string;
  gameName: string;
  category: string;
  players: string;
  concept: string;
  rules: string;
  pieces: string;
  printing: string;
  assetUrls: string[];
  status: string;
  totalScore: number | null;
  scores: { judge: string; total: number; notes: string }[];
  eligible: boolean;
  entrantNote: string;
  submittedAt: string;
  /** Published to the public concept gallery. */
  showcased: boolean;
  showcaseCredit: string;
  showcaseSummary: string;
}

export interface Criterion { key: string; label: string; max: number }

/** The six published criteria, as the scoring action expects them. */
export interface CriteriaScores {
  originality: number; printability: number; gameplay: number;
  commercial: number; sphericalFit: number; assembly: number;
}

type Sort = "rank" | "newest" | "unscored";

export default function JudgingBoard({
  entries, criteria, locked,
}: { entries: JudgingEntry[]; criteria: Criterion[]; locked: boolean }) {
  const [sort, setSort] = useState<Sort>("rank");
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ bad: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const router = useRouter();

  const sorted = useMemo(() => {
    const rows = [...entries];
    if (sort === "newest") rows.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    else if (sort === "unscored") {
      rows.sort((a, b) => Number(a.totalScore !== null) - Number(b.totalScore !== null)
                       || a.submittedAt.localeCompare(b.submittedAt));
    } else {
      // Rank order: exactly how the winners are chosen — eligible first,
      // then highest total, ties to the earliest entry.
      rows.sort((a, b) =>
        Number(b.eligible) - Number(a.eligible)
        || (b.totalScore ?? -1) - (a.totalScore ?? -1)
        || a.submittedAt.localeCompare(b.submittedAt));
    }
    return rows;
  }, [entries, sort]);

  const call = async (fn: () => Promise<{ ok?: boolean; error?: string; message?: string }>) => {
    setBusy(true); setMsg(null);
    try {
      const r = await fn();
      setMsg(r.error ? { bad: true, text: r.error } : { bad: false, text: r.message ?? "Saved." });
      startTransition(() => router.refresh());
    } finally { setBusy(false); }
  };

  return (
    <>
      <Tabs>
        {(["rank", "unscored", "newest"] as Sort[]).map((s) => (
          <Tab key={s} $on={sort === s} onClick={() => setSort(s)}>
            {s === "rank" ? "Rank order" : s === "unscored" ? "Needs scoring" : "Newest first"}
          </Tab>
        ))}
      </Tabs>

      {sorted.map((e, i) => (
        <Entry key={e.id} $dim={!e.eligible}>
          <Head onClick={() => setOpen(open === e.id ? null : e.id)}>
            <div>
              <Rank>{sort === "rank" && e.eligible && e.totalScore !== null ? `#${i + 1}` : "—"}</Rank>
              <Name>{e.gameName}</Name>
              <Meta>{e.category} · {e.players} · {formatDate(e.submittedAt)}</Meta>
            </div>
            <div style={{ textAlign: "right" }}>
              <Total>{e.totalScore !== null ? `${e.totalScore}/100` : "unscored"}</Total>
              <Meta>
                {e.scores.length
                  ? `${e.scores.length} judge${e.scores.length === 1 ? "" : "s"}`
                  : "no scores yet"}
                {" · "}{e.status}
              </Meta>
              {!e.eligible && <Bad>{e.entrantNote} — cannot win</Bad>}
            </div>
          </Head>

          {open === e.id && (
            <Body>
              <Field label="The concept">{e.concept}</Field>
              <Field label="How it is played and won">{e.rules}</Field>
              <Field label="Pieces and accessories">{e.pieces}</Field>
              <Field label="How it could be 3D printed">{e.printing}</Field>
              {e.assetUrls.length > 0 && (
                <Field label="Files">
                  {e.assetUrls.map((u) => (
                    <a key={u} href={u} target="_blank" rel="noreferrer"
                       style={{ color: "var(--gold-light,#f0c040)", marginRight: 12 }}>
                      {u.split("/").pop()}
                    </a>
                  ))}
                </Field>
              )}
              {e.scores.length > 0 && (
                <Field label="Scores on record">
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {e.scores.map((s, n) => (
                      <li key={n}>{s.judge}: <strong>{s.total}/100</strong>
                        {s.notes ? ` — ${s.notes}` : ""}</li>
                    ))}
                  </ul>
                  <Meta style={{ marginTop: 4 }}>
                    The total above is the mean of every judge&apos;s score.
                  </Meta>
                </Field>
              )}

              {locked ? (
                <Meta>Scoring is closed — the winners are already selected.</Meta>
              ) : (
                <>
                  <ScoreForm criteria={criteria} busy={busy}
                             onSubmit={(v, notes) => call(() =>
                               scoreSubmissionAction(e.id, { ...v, notes }))} />
                  <Row>
                    {(["under-review", "shortlisted", "rejected", "submitted"] as const)
                      .filter((s) => s !== e.status)
                      .map((s) => (
                        <Small key={s} disabled={busy}
                               onClick={() => call(() => setSubmissionStatusAction(e.id, s))}>
                          Mark {s}
                        </Small>
                      ))}
                  </Row>
                  <ShowcasePanel entry={e} busy={busy} call={call} />
                </>
              )}
            </Body>
          )}
        </Entry>
      ))}

      {msg && <Toast $bad={msg.bad}>{msg.text}</Toast>}
    </>
  );
}

function ScoreForm({
  criteria, busy, onSubmit,
}: {
  criteria: Criterion[]; busy: boolean;
  onSubmit: (v: CriteriaScores, notes: string) => void;
}) {
  const blank = Object.fromEntries(criteria.map((c) => [c.key, ""])) as Record<string, string>;
  const [v, setV] = useState<Record<string, string>>(blank);
  const [notes, setNotes] = useState("");

  const filled = criteria.every((c) => v[c.key] !== "" && Number.isFinite(Number(v[c.key])));
  const over = criteria.find((c) => Number(v[c.key]) > c.max);
  const running = filled ? criteria.reduce((a, c) => a + Number(v[c.key]), 0) : null;

  return (
    <Scoring>
      <Meta style={{ marginBottom: 8 }}>
        Your score is recorded against your admin name. Scoring again replaces your own score,
        not another judge&apos;s.
      </Meta>
      <Grid>
        {criteria.map((c) => (
          <label key={c.key} style={{ fontSize: 12, color: "var(--text-muted,#a89880)" }}>
            {c.label} <span style={{ opacity: .7 }}>/{c.max}</span>
            <NumInput type="number" min={0} max={c.max} value={v[c.key]}
                      $bad={Number(v[c.key]) > c.max}
                      onChange={(ev) => setV({ ...v, [c.key]: ev.target.value })} />
          </label>
        ))}
      </Grid>
      <TextArea rows={2} placeholder="Notes for the judging record (optional)"
                value={notes} onChange={(e) => setNotes(e.target.value)} />
      <Row>
        <Small disabled={busy || !filled || Boolean(over)}
               onClick={() => {
                 onSubmit(
                   Object.fromEntries(
                     criteria.map((c) => [c.key, Number(v[c.key])]),
                   ) as unknown as CriteriaScores,
                   notes,
                 );
                 setV(blank); setNotes("");
               }}>
          {over ? `${over.label} is over ${over.max}`
                : running !== null ? `Save score — ${running}/100` : "Save score"}
        </Small>
      </Row>
    </Scoring>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 11, letterSpacing: ".08em", textTransform: "uppercase",
                    color: "var(--text-muted,#a89880)", marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 13, color: "var(--text,#f5f0e8)", lineHeight: 1.6,
                    whiteSpace: "pre-wrap" }}>{children}</div>
    </div>
  );
}

/* ------------------------------- styles ------------------------------- */

const Tabs = styled.div`display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;`;
const Tab = styled.button<{ $on: boolean }>`
  font-size:12px;letter-spacing:.08em;text-transform:uppercase;padding:7px 12px;border-radius:999px;
  cursor:pointer;background:${(p) => p.$on ? "rgba(201,162,39,.12)" : "transparent"};
  border:1px solid ${(p) => p.$on ? "var(--gold,#c9a227)" : "var(--border,#2a2218)"};
  color:${(p) => p.$on ? "var(--gold-light,#f0c040)" : "var(--text-muted,#a89880)"};
`;
const Entry = styled.div<{ $dim: boolean }>`
  background:var(--bg2,#0d0b08);border:1px solid var(--border,#2a2218);border-radius:10px;
  margin-bottom:10px;opacity:${(p) => p.$dim ? .6 : 1};
`;
const Head = styled.div`
  display:flex;justify-content:space-between;gap:12px;padding:14px 16px;cursor:pointer;
  &:hover{background:rgba(201,162,39,.04);}
`;
const Rank = styled.span`
  font-size:12px;color:var(--gold,#c9a227);margin-right:8px;font-weight:700;
`;
const Name = styled.span`font-size:15px;color:var(--text,#f5f0e8);font-weight:600;`;
const Meta = styled.div`font-size:12px;color:var(--text-muted,#a89880);margin-top:2px;`;
const Total = styled.div`font-size:15px;color:var(--gold-light,#f0c040);font-weight:700;`;
const Bad = styled.div`font-size:11px;color:#e08a86;margin-top:2px;`;
const Body = styled.div`padding:0 16px 16px;border-top:1px solid var(--border,#2a2218);padding-top:14px;`;
const Scoring = styled.div`
  margin-top:12px;padding:12px;border:1px dashed var(--border,#2a2218);border-radius:8px;
`;
const Grid = styled.div`
  display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-bottom:10px;
`;
const NumInput = styled.input<{ $bad: boolean }>`
  width:100%;margin-top:4px;background:var(--bg3,#111009);color:var(--text,#f5f0e8);
  border:1px solid ${(p) => p.$bad ? "#c0504d" : "var(--border,#2a2218)"};
  border-radius:5px;padding:7px 9px;font-size:14px;
`;
const TextArea = styled.textarea`
  width:100%;background:var(--bg3,#111009);color:var(--text,#f5f0e8);
  border:1px solid var(--border,#2a2218);border-radius:5px;padding:7px 9px;font-size:13px;
  font-family:inherit;resize:vertical;
`;
const Row = styled.div`display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;`;
const Small = styled.button`
  font-size:11px;letter-spacing:.08em;text-transform:uppercase;padding:7px 11px;border-radius:5px;
  background:var(--bg3,#111009);color:var(--text,#f5f0e8);
  border:1px solid var(--gold,#c9a227);cursor:pointer;
  &:hover:not(:disabled){background:rgba(201,162,39,.08);color:var(--gold-light,#f0c040);}
  &:disabled{opacity:.4;cursor:not-allowed;}
`;
const Toast = styled.div<{ $bad: boolean }>`
  position:sticky;bottom:12px;margin-top:16px;padding:12px 14px;border-radius:8px;font-size:13px;
  background:${(p) => p.$bad ? "rgba(192,80,77,.12)" : "rgba(90,164,105,.12)"};
  border:1px solid ${(p) => p.$bad ? "#c0504d" : "#5aa469"};
  color:var(--text,#f5f0e8);line-height:1.6;
`;

/* ------------------------- concept gallery --------------------------- */

/**
 * Publish an entry to the public gallery.
 *
 * Publishing is deliberately a bit of work: the administrator writes
 * the public summary and ticks each file they are happy to show. The
 * entrant's own words are not published unedited, because people type
 * surnames, schools and phone numbers into free-text boxes, and some
 * of these entrants are children.
 */
function ShowcasePanel({
  entry, busy, call,
}: {
  entry: JudgingEntry;
  busy: boolean;
  call: (fn: () => Promise<{ ok?: boolean; error?: string; message?: string }>) => void;
}) {
  const [credit, setCredit] = useState(entry.showcaseCredit);
  const [summary, setSummary] = useState(entry.showcaseSummary || entry.concept.slice(0, 400));
  const [files, setFiles] = useState<string[]>([]);

  function publish() {
    const form = new FormData();
    form.set("submissionId", entry.id);
    form.set("credit", credit);
    form.set("summary", summary);
    for (const f of files) form.append("assetUrls", f);
    call(() => publishConceptAction(null, form));
  }

  function unpublish() {
    const form = new FormData();
    form.set("submissionId", entry.id);
    call(() => unpublishConceptAction(null, form));
  }

  return (
    <ShowcaseBox>
      <Field label="Public concept gallery">
        {entry.showcased
          ? "This concept is PUBLIC and can be voted on."
          : "Not published. Visitors cannot see this entry."}
      </Field>

      <label style={{ display: "block", fontSize: 12, color: "#a89880", marginTop: 10 }}>
        Credit shown publicly (leave blank to show it unattributed)
        <input
          value={credit}
          onChange={(ev) => setCredit(ev.target.value)}
          placeholder="e.g. Maya R., age 12"
          style={inputStyle}
        />
      </label>

      <label style={{ display: "block", fontSize: 12, color: "#a89880", marginTop: 10 }}>
        Public summary — check it carries no name, school or contact detail
        <textarea
          value={summary}
          onChange={(ev) => setSummary(ev.target.value)}
          rows={4}
          style={{ ...inputStyle, resize: "vertical" }}
        />
      </label>

      {entry.assetUrls.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <Meta>Files to show publicly — none are shown unless ticked.</Meta>
          {entry.assetUrls.map((u) => (
            <label key={u} style={{ display: "flex", gap: 8, alignItems: "center",
                                     fontSize: 12, color: "#a89880", marginTop: 6 }}>
              <input
                type="checkbox"
                checked={files.includes(u)}
                onChange={(ev) => setFiles((prev) =>
                  ev.target.checked ? [...prev, u] : prev.filter((x) => x !== u))}
              />
              <span>{u.split("/").pop()}</span>
            </label>
          ))}
        </div>
      )}

      <Row style={{ marginTop: 12 }}>
        <Small disabled={busy} onClick={publish}>
          {entry.showcased ? "Update the public entry" : "Publish to the gallery"}
        </Small>
        {entry.showcased && (
          <Small disabled={busy} onClick={unpublish}>Remove from the gallery</Small>
        )}
      </Row>
    </ShowcaseBox>
  );
}

const inputStyle: React.CSSProperties = {
  display: "block", width: "100%", marginTop: 4, padding: "8px 10px",
  background: "#0b0a07", border: "1px solid #2a2218", borderRadius: 8,
  color: "#f5f0e8", fontSize: 13, fontFamily: "inherit",
};

const ShowcaseBox = styled.div`
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed #2a2218;
`;
