"use client";

import { useState } from "react";
import styled from "styled-components";
import { FCard, FBanner, FBtnGold, FBtnGhost } from "@/components/feature/primitives";

type Outcome = "approved" | "declined" | "needs-review";

export default function SimulateClient() {
  const [busy, setBusy] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async (outcome: Outcome) => {
    setBusy(outcome); setError(null);
    try {
      const r = await fetch("/api/verification/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome }),
      });
      if (!r.ok) {
        const j = (await r.json().catch(() => ({}))) as { error?: string };
        setError(j.error ?? "Could not apply the simulated outcome.");
        return;
      }
      window.location.href = "/me/verify?returned=1";
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <FCard>
      <FBanner $tone="info">
        Nothing is uploaded and no document is requested. This page only writes the chosen outcome
        onto your verification record so the gates downstream can be exercised.
      </FBanner>
      {error && <FBanner $tone="danger">{error}</FBanner>}
      <Row>
        <FBtnGold type="button" onClick={() => send("approved")} disabled={busy !== null}>
          {busy === "approved" ? "Applying…" : "Approve"}
        </FBtnGold>
        <FBtnGhost type="button" onClick={() => send("needs-review")} disabled={busy !== null}>
          {busy === "needs-review" ? "Applying…" : "Send to review"}
        </FBtnGhost>
        <FBtnGhost type="button" onClick={() => send("declined")} disabled={busy !== null}>
          {busy === "declined" ? "Applying…" : "Decline"}
        </FBtnGhost>
      </Row>
    </FCard>
  );
}

const Row = styled.div`
  display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px;
`;
