"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import styled from "styled-components";
import { formatCount } from "@/lib/format-date";
import {
  setCloseDateAction, setStatusAction, runSelectionAction,
  notifyWinnersAction, exportPoolAction, exportSubmissionsAction,
  disqualifyEntrantAction,
} from "./actions";

export interface ContestRow {
  id: string;
  kind: "vote" | "invention";
  title: string;
  status: string;
  closesAt: string | null;
  selectionAt: string | null;
  winnerCount: number;
  rulesVersion: string;
  entrants: number;
  eligible: number;
  submissions: number;
  draw: {
    id: string; drawnAt: string; poolSize: number; poolHash: string;
    winners: number; method: string; shortfall: number;
    notifiedAt: string | null; notifiedCount: number | null; runBy: string;
  } | null;
}

type Reply = { ok?: boolean; error?: string; message?: string };

export default function ContestControls({ rows }: { rows: ContestRow[] }) {
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const router = useRouter();

  // Both contests share one closing date, so it is set once here.
  const existing = rows.find((r) => r.closesAt)?.closesAt;
  const [closeInput, setCloseInput] = useState(
    existing ? toLocalInput(existing) : "",
  );
  const [confirmDraw, setConfirmDraw] = useState<string | null>(null);

  const call = async (fn: () => Promise<Reply>) => {
    setBusy(true); setMsg(null);
    try {
      const r = await fn();
      setMsg(r.error ? { tone: "bad", text: r.error }
                     : { tone: "ok", text: r.message ?? "Done." });
      startTransition(() => router.refresh());
    } catch (e) {
      setMsg({ tone: "bad", text: e instanceof Error ? e.message : "That failed." });
    } finally { setBusy(false); }
  };

  const download = async (name: string, fn: () => Promise<{ csv?: string; error?: string }>) => {
    setBusy(true); setMsg(null);
    try {
      const r = await fn();
      if (r.error || !r.csv) { setMsg({ tone: "bad", text: r.error ?? "Nothing to export." }); return; }
      const url = URL.createObjectURL(new Blob([r.csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url; a.download = name; a.click();
      URL.revokeObjectURL(url);
      setMsg({ tone: "ok", text: `${name} downloaded.` });
    } finally { setBusy(false); }
  };

  return (
    <>
      <Card>
        <H>The shared closing date</H>
        <P>
          Both contests close the day the Kickstarter campaign ends. Setting it here also
          sets winner selection to 15 days later — that is derived, not typed, so it cannot
          drift from the owner&apos;s instruction.
        </P>
        <Row>
          <label style={{ flex: "1 1 240px", fontSize: 13, color: "var(--text-muted,#a89880)" }}>
            Campaign end (your local time)
            <Input type="datetime-local" value={closeInput}
                   onChange={(e) => setCloseInput(e.target.value)} />
          </label>
          <Btn disabled={busy || !closeInput}
               onClick={() => call(() => setCloseDateAction(rows.map((r) => r.id),
                                                            new Date(closeInput).toISOString()))}>
            Set for both contests
          </Btn>
        </Row>
        {!existing && (
          <Warn>
            No closing date is set. Every date on the public site reads &ldquo;to be
            announced&rdquo; until one is — nothing guesses it.
          </Warn>
        )}
      </Card>

      {rows.map((r) => (
        <Card key={r.id}>
          <Head>
            <H style={{ margin: 0 }}>{r.title}</H>
            <Status $status={r.status}>{r.status}</Status>
          </Head>
          <P style={{ marginTop: 2 }}>
            {r.winnerCount} winners · rules {r.rulesVersion} ·{" "}
            {r.closesAt ? `closes ${new Date(r.closesAt).toUTCString()}` : "no closing date"}
            {r.selectionAt ? ` · selection ${new Date(r.selectionAt).toUTCString()}` : ""}
          </P>

          <Stats>
            <Stat label="Entrants" value={r.entrants} />
            <Stat label="Eligible pool" value={r.eligible}
                  hint="Confirmed, unflagged, not disqualified" />
            {r.kind === "invention" && <Stat label="Entries on file" value={r.submissions} />}
          </Stats>

          <Row>
            {r.status !== "selected" && (
              <>
                <Btn disabled={busy || r.status === "open" || !r.closesAt}
                     onClick={() => call(() => setStatusAction(r.id, "open"))}>
                  Open entries
                </Btn>
                <Btn disabled={busy || r.status === "draft" || r.status === "closed"
                                     || r.status === "sealed"}
                     onClick={() => call(() => setStatusAction(r.id, "closed"))}>
                  Close entries
                </Btn>
              </>
            )}
            <Btn disabled={busy}
                 onClick={() => download(`${r.id}-pool.csv`, () => exportPoolAction(r.id))}>
              Export pool (CSV)
            </Btn>
            {r.kind === "invention" && (
              <Btn disabled={busy}
                   onClick={() => download(`${r.id}-entries.csv`,
                                           () => exportSubmissionsAction(r.id))}>
                Export entries (CSV)
              </Btn>
            )}
          </Row>

          {/* ---------------------------- the draw ---------------------------- */}
          {r.draw ? (
            <Audit>
              <strong style={{ color: "var(--gold-light,#f0c040)" }}>
                {r.draw.winners} winners recorded
              </strong>{" "}
              on {new Date(r.draw.drawnAt).toUTCString()}, by {r.draw.runBy}.
              <dl>
                <dt>Pool size</dt><dd>{formatCount(r.draw.poolSize)}</dd>
                <dt>Pool fingerprint</dt><dd style={{ wordBreak: "break-all" }}>{r.draw.poolHash}</dd>
                <dt>Method</dt><dd>{r.draw.method}</dd>
                {r.draw.shortfall > 0 && (
                  <><dt>Shortfall</dt>
                    <dd>{r.draw.shortfall} places unfilled — the pool was smaller than {r.winnerCount}.</dd></>
                )}
                <dt>Winners emailed</dt>
                <dd>{r.draw.notifiedAt
                  ? `${r.draw.notifiedCount ?? 0} on ${new Date(r.draw.notifiedAt).toUTCString()}`
                  : "not yet"}</dd>
              </dl>
              {!r.draw.notifiedAt && (
                <Btn disabled={busy} onClick={() => call(() => notifyWinnersAction(r.id))}>
                  Email the winners
                </Btn>
              )}
            </Audit>
          ) : (
            <DrawBox>
              <P style={{ margin: "0 0 8px" }}>
                {r.kind === "vote"
                  ? `Draws ${r.winnerCount} winners at random from the whole eligible pool.`
                  : `Selects the ${r.winnerCount} highest-scoring eligible entries. Score them first.`}
                {" "}This writes a permanent audit record and cannot be undone or run twice.
              </P>
              {confirmDraw === r.id ? (
                <Row>
                  <Danger disabled={busy} onClick={() => { setConfirmDraw(null); call(() => runSelectionAction(r.id)); }}>
                    Yes — select {r.winnerCount} winners from {r.eligible} eligible now
                  </Danger>
                  <Btn disabled={busy} onClick={() => setConfirmDraw(null)}>Cancel</Btn>
                </Row>
              ) : (
                <Btn disabled={busy || r.status === "draft" || r.status === "open"}
                     onClick={() => setConfirmDraw(r.id)}>
                  {r.kind === "vote" ? "Draw the winners" : "Select the winners"}
                  {(r.status === "draft" || r.status === "open") && " — close entries first"}
                </Btn>
              )}
            </DrawBox>
          )}

          <Disqualify contestStatus={r.status} busy={busy}
                      onSubmit={(id, reason) => call(() => disqualifyEntrantAction(id, reason))} />
        </Card>
      ))}

      {msg && <Toast $bad={msg.tone === "bad"}>{msg.text}</Toast>}
    </>
  );
}

function Disqualify({
  contestStatus, busy, onSubmit,
}: { contestStatus: string; busy: boolean; onSubmit: (id: string, reason: string) => void }) {
  const [id, setId] = useState("");
  const [reason, setReason] = useState("");
  const locked = contestStatus === "selected";
  return (
    <details style={{ marginTop: 14 }}>
      <summary style={{ cursor: "pointer", color: "var(--text-muted,#a89880)", fontSize: 13 }}>
        Disqualify an entrant
      </summary>
      <P style={{ marginTop: 8 }}>
        {locked
          ? "Winners are already selected; removing someone now would not change the result."
          : "The reason is written to the audit log. Paste the entrant id from the exported CSV."}
      </P>
      {!locked && (
        <Row>
          <Input style={{ flex: "1 1 220px" }} placeholder="entrant id"
                 value={id} onChange={(e) => setId(e.target.value)} />
          <Input style={{ flex: "2 1 280px" }} placeholder="reason — goes in the audit record"
                 value={reason} onChange={(e) => setReason(e.target.value)} />
          <Btn disabled={busy || !id.trim() || !reason.trim()}
               onClick={() => { onSubmit(id.trim(), reason.trim()); setId(""); setReason(""); }}>
            Disqualify
          </Btn>
        </Row>
      )}
    </details>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div style={{ padding: "10px 12px", background: "var(--bg3,#111009)",
                  border: "1px solid var(--border,#2a2218)", borderRadius: 8, minWidth: 130 }}>
      <div style={{ fontSize: 11, letterSpacing: ".1em", textTransform: "uppercase",
                    color: "var(--text-muted,#a89880)" }}>{label}</div>
      <div style={{ fontSize: 20, color: "var(--text,#f5f0e8)", fontWeight: 700 }}>
        {formatCount(value)}
      </div>
      {hint && <div style={{ fontSize: 11, color: "var(--text-muted,#a89880)" }}>{hint}</div>}
    </div>
  );
}

/** An ISO instant as the value a datetime-local input wants. */
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
         `T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/* ------------------------------- styles ------------------------------- */

const Card = styled.section`
  padding:16px; margin-bottom:16px; background:var(--bg2,#0d0b08);
  border:1px solid var(--border,#2a2218); border-radius:10px;
`;
const Head = styled.div`display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;`;
const H = styled.h2`font-size:15px;color:var(--gold-light,#f0c040);margin:0 0 6px;`;
const P = styled.p`font-size:13px;color:var(--text-muted,#a89880);line-height:1.6;margin:0 0 10px;`;
const Row = styled.div`display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-top:10px;`;
const Stats = styled.div`display:flex;gap:10px;flex-wrap:wrap;margin:12px 0 4px;`;
const Input = styled.input`
  width:100%;margin-top:4px;background:var(--bg3,#111009);color:var(--text,#f5f0e8);
  border:1px solid var(--border,#2a2218);border-radius:5px;padding:7px 9px;font-size:13px;
`;
const Btn = styled.button`
  font-family:'Cinzel',serif;font-weight:700;font-size:12px;letter-spacing:.1em;text-transform:uppercase;
  background:var(--bg3,#111009);color:var(--text,#f5f0e8);
  border:1px solid var(--gold,#c9a227);border-radius:5px;padding:9px 14px;cursor:pointer;
  &:hover:not(:disabled){background:rgba(201,162,39,.08);color:var(--gold-light,#f0c040);}
  &:disabled{opacity:.4;cursor:not-allowed;}
`;
const Danger = styled(Btn)`
  border-color:#c0504d;color:#f0b8b6;
  &:hover:not(:disabled){background:rgba(192,80,77,.12);color:#ffd6d4;}
`;
const Status = styled.span<{ $status: string }>`
  font-size:11px;letter-spacing:.1em;text-transform:uppercase;padding:3px 9px;border-radius:999px;
  border:1px solid ${(p) => p.$status === "open" ? "#5aa469"
    : p.$status === "selected" ? "#c9a227" : "#4a4238"};
  color:${(p) => p.$status === "open" ? "#8fd3a0"
    : p.$status === "selected" ? "#f0c040" : "#a89880"};
`;
const DrawBox = styled.div`
  margin-top:14px;padding:12px;border:1px dashed var(--border,#2a2218);border-radius:8px;
`;
const Audit = styled.div`
  margin-top:14px;padding:12px;background:var(--bg3,#111009);
  border:1px solid var(--border,#2a2218);border-radius:8px;
  font-size:13px;color:var(--text-muted,#a89880);line-height:1.6;
  dl{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;margin:8px 0 10px;}
  dt{color:var(--text-muted,#a89880);font-size:11px;letter-spacing:.08em;text-transform:uppercase;}
  dd{margin:0;color:var(--text,#f5f0e8);font-size:12px;}
`;
const Warn = styled.p`
  margin:10px 0 0;font-size:13px;color:#e0a94a;line-height:1.6;
`;
const Toast = styled.div<{ $bad: boolean }>`
  position:sticky;bottom:12px;margin-top:16px;padding:12px 14px;border-radius:8px;font-size:13px;
  background:${(p) => p.$bad ? "rgba(192,80,77,.12)" : "rgba(90,164,105,.12)"};
  border:1px solid ${(p) => p.$bad ? "#c0504d" : "#5aa469"};
  color:var(--text,#f5f0e8);line-height:1.6;
`;
