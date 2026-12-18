"use client";

import { useState } from "react";
import styled from "styled-components";
import {
  FCard, FChip, FBanner, FBtnGold, FTextarea, FField, FLabel,
} from "@/components/feature/primitives";

interface SanctionView {
  id: string;
  kind: string;
  label: string;
  reason: string;
  issuedAt: string;
  expiresAt: string | null;
  lifted: boolean;
  appeal: { status: string; decisionNote: string | null; createdAt: string } | null;
}

export default function AppealClient(
  { sanctions, preselect }: { sanctions: SanctionView[]; preselect: string | null },
) {
  const [openId, setOpenId] = useState<string | null>(preselect);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneId, setDoneId] = useState<string | null>(null);

  if (sanctions.length === 0) {
    return (
      <FBanner $tone="success">
        There are no moderation decisions on your account. Nothing to appeal.
      </FBanner>
    );
  }

  const submit = async (sanctionId: string) => {
    setBusy(true); setError(null);
    try {
      const r = await fetch("/api/appeals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sanctionId, body }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!r.ok || !j.ok) { setError(j.error ?? "Could not file your appeal."); return; }
      setDoneId(sanctionId); setOpenId(null); setBody("");
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <List>
      {sanctions.map((s) => {
        const appealed = !!s.appeal || doneId === s.id;
        return (
          <FCard key={s.id}>
            <Head>
              <div>
                <Kind>{s.label}</Kind>
                <Meta>
                  Issued {fmt(s.issuedAt)}
                  {s.expiresAt ? ` · ends ${fmt(s.expiresAt)}` : " · no end date"}
                </Meta>
              </div>
              <FChip $tone={s.lifted ? "success" : "danger"}>
                {s.lifted ? "Removed" : "Active"}
              </FChip>
            </Head>

            <Reason><strong>Moderator&rsquo;s reason:</strong> {s.reason}</Reason>

            {s.appeal && (
              <FBanner $tone={s.appeal.status === "overturned" ? "success" : s.appeal.status === "upheld" ? "danger" : "info"}>
                {s.appeal.status === "open"
                  ? `Appeal filed ${fmt(s.appeal.createdAt)} — waiting on a moderator.`
                  : s.appeal.status === "overturned"
                    ? `Appeal upheld in your favour. ${s.appeal.decisionNote ?? ""}`
                    : `Appeal reviewed; the decision stands. ${s.appeal.decisionNote ?? ""}`}
              </FBanner>
            )}

            {doneId === s.id && !s.appeal && (
              <FBanner $tone="success">
                Appeal received. A moderator will reply by email — usually within two business days.
              </FBanner>
            )}

            {!appealed && !s.lifted && (
              openId === s.id ? (
                <>
                  <FField>
                    <FLabel htmlFor={`appeal-${s.id}`}>Your appeal</FLabel>
                    <FTextarea
                      id={`appeal-${s.id}`}
                      value={body}
                      maxLength={4000}
                      rows={5}
                      placeholder="Explain what happened from your side. Specific detail helps — match links, dates, what was said."
                      onChange={(e) => setBody(e.target.value)}
                    />
                  </FField>
                  {error && <FBanner $tone="danger">{error}</FBanner>}
                  <FBtnGold type="button" onClick={() => submit(s.id)} disabled={busy || body.trim().length < 20}>
                    {busy ? "Sending…" : "Send appeal"}
                  </FBtnGold>
                </>
              ) : (
                <FBtnGold type="button" onClick={() => { setOpenId(s.id); setError(null); }}>
                  Appeal this decision
                </FBtnGold>
              )
            )}
          </FCard>
        );
      })}
    </List>
  );
}

function fmt(iso: string): string {
  try { return new Date(iso).toLocaleDateString("en-US", { dateStyle: "medium" }); }
  catch { return iso.slice(0, 10); }
}

const List = styled.div`display: grid; gap: 16px;`;
const Head = styled.div`display: flex; justify-content: space-between; gap: 14px; align-items: flex-start;`;
const Kind = styled.div`
  font-family: 'Cinzel', serif; font-size: 17px; color: var(--gold-light, #f0c040);
`;
const Meta = styled.div`font-size: 12.5px; color: var(--text-muted); margin-top: 4px;`;
const Reason = styled.p`
  margin: 12px 0 14px; font-size: 14px; line-height: 1.6; color: var(--text, #f5f0e8);
  strong { color: var(--text-muted); font-weight: 600; }
`;
