"use client";

import { useCallback, useEffect, useState } from "react";
import styled from "styled-components";
import {
  FCard, FChip, FBanner, FBtnGold, FBtnGhost, FSectionTitle,
} from "@/components/feature/primitives";
import type { TrustLevel, VerificationStatus } from "@/lib/db/collections/trust";

interface Props {
  level: TrustLevel;
  isMinor: boolean;
  attempt: { status: VerificationStatus; reason: string | null; createdAt: string } | null;
  approved: { approvedAt: string | null; expiresAt: string | null; countryCode: string | null } | null;
  restricted: boolean;
  providerLive: boolean;
}

const UNLOCKS = [
  { label: "Video calling in matches", detail: "Both players must be verified before a call can connect." },
  { label: "Paid tournaments", detail: "Entry fees and skill-based competition require a verified identity." },
  { label: "Prize payouts", detail: "We can only pay a prize to a verified, named account holder." },
  { label: "Verified badge", detail: "Shown on your profile, the leaderboard and in every match lobby." },
];

const IN_FLIGHT: VerificationStatus[] = ["created", "pending", "processing", "needs-review"];

export default function VerifyClient(props: Props) {
  const [status, setStatus] = useState<VerificationStatus | null>(props.attempt?.status ?? null);
  const [reason, setReason] = useState<string | null>(props.attempt?.reason ?? null);
  const [level, setLevel] = useState<TrustLevel>(props.level);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const verified = level === "identity" || level === "trusted";
  const inFlight = !verified && !!status && IN_FLIGHT.includes(status);

  // Poll while an inquiry is open — the verdict arrives by webhook, so
  // the page has to learn about it out of band.
  useEffect(() => {
    if (!inFlight) return;
    let live = true;
    const tick = async () => {
      try {
        const r = await fetch("/api/verification/status", { cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as { level: TrustLevel; status: VerificationStatus | null; reason: string | null };
        if (!live) return;
        setLevel(j.level);
        setStatus(j.status);
        setReason(j.reason);
      } catch { /* offline — next tick retries */ }
    };
    const h = setInterval(tick, 6000);
    void tick();
    return () => { live = false; clearInterval(h); };
  }, [inFlight]);

  const start = useCallback(async () => {
    setBusy(true); setError(null);
    try {
      const r = await fetch("/api/verification/start", { method: "POST" });
      const j = (await r.json()) as { ok?: boolean; hostedUrl?: string; error?: string };
      if (!r.ok || !j.hostedUrl) { setError(j.error ?? "Could not start verification."); return; }
      window.location.href = j.hostedUrl;
    } catch {
      setError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }, []);

  if (props.isMinor) {
    return (
      <FBanner $tone="info">
        Identity verification is for players aged 18 and over. Under-18 accounts are protected by
        parental consent instead — you can manage that from <a href="/me/consent">your consent page</a>.
      </FBanner>
    );
  }

  return (
    <>
      {props.restricted && (
        <FBanner $tone="danger">
          Verification is paused while your account is restricted. Resolve the restriction first —
          you can <a href="/me/appeal">appeal a moderation decision</a> here.
        </FBanner>
      )}

      <FCard style={{ marginBottom: 24 }}>
        <Row>
          <div>
            <FSectionTitle style={{ margin: 0 }}>Status</FSectionTitle>
            <StatusLine>{describe(verified, status, reason)}</StatusLine>
          </div>
          <FChip $tone={verified ? "success" : inFlight ? "info" : status === "declined" ? "danger" : "muted"}>
            {verified ? "Verified" : inFlight ? "In progress" : status === "declined" ? "Declined" : "Not verified"}
          </FChip>
        </Row>

        {verified && props.approved && (
          <Meta>
            Verified{props.approved.approvedAt ? ` on ${fmt(props.approved.approvedAt)}` : ""}
            {props.approved.countryCode ? ` · ${props.approved.countryCode}` : ""}
            {props.approved.expiresAt ? ` · re-check due ${fmt(props.approved.expiresAt)}` : ""}
          </Meta>
        )}

        {error && <FBanner $tone="danger" style={{ marginTop: 14 }}>{error}</FBanner>}

        {!verified && !props.restricted && (
          <Actions>
            <FBtnGold type="button" onClick={start} disabled={busy}>
              {busy ? "Opening…" : inFlight ? "Resume verification" : "Start verification"}
            </FBtnGold>
            {inFlight && (
              <FBtnGhost type="button" onClick={() => window.location.reload()}>
                Refresh status
              </FBtnGhost>
            )}
          </Actions>
        )}

        {!props.providerLive && (
          <Meta style={{ marginTop: 14 }}>
            Verification provider is not configured on this environment, so the flow runs in
            simulation mode. No real document is ever requested or stored.
          </Meta>
        )}
      </FCard>

      <FSectionTitle>What verifying unlocks</FSectionTitle>
      <List>
        {UNLOCKS.map((u) => (
          <li key={u.label}>
            <strong>{u.label}</strong>
            <span>{u.detail}</span>
          </li>
        ))}
      </List>

      <FSectionTitle>What we keep</FSectionTitle>
      <Privacy>
        Your document and selfie go directly to our verification partner and are never stored on
        Sphere of Kings. We keep only four derived facts: that you are over 18, your country, that
        the name matched your account, and the date you were verified. You can request deletion of
        the verification record at any time from <a href="/me">your account page</a>; deleting it
        removes the verified badge and the features it unlocks.
      </Privacy>
    </>
  );
}

function describe(verified: boolean, status: VerificationStatus | null, reason: string | null): string {
  if (verified) return "Your identity is verified. Every verified-only feature is unlocked on this account.";
  switch (status) {
    case "pending":
    case "created":
      return "Your verification is open. Finish the steps with our partner and this page will update by itself.";
    case "processing":
      return "Your documents are being reviewed. This usually takes a couple of minutes, occasionally a few hours.";
    case "needs-review":
      return reason
        ? `A reviewer is taking a closer look — ${reason}`
        : "A reviewer is taking a closer look at your submission.";
    case "declined":
      return reason
        ? `Your last attempt was not approved — ${reason}. You can try again.`
        : "Your last attempt was not approved. You can try again.";
    case "expired":
      return "Your last attempt expired before it was completed. Start a new one when you are ready.";
    default:
      return "You have not verified yet. It takes about two minutes and needs a government ID plus a selfie.";
  }
}

function fmt(iso: string): string {
  try { return new Date(iso).toLocaleDateString("en-US", { dateStyle: "medium" }); }
  catch { return iso.slice(0, 10); }
}

const Row = styled.div`
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px;
`;
const StatusLine = styled.p`
  margin: 8px 0 0; color: var(--text-muted); font-size: 14px; line-height: 1.6; max-width: 56ch;
`;
const Meta = styled.p`
  margin: 10px 0 0; color: var(--text-muted); font-size: 12.5px; line-height: 1.6;
`;
const Actions = styled.div`
  display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px;
`;
const List = styled.ul`
  list-style: none; margin: 0 0 32px; padding: 0; display: grid; gap: 10px;
  li { display: grid; gap: 2px; padding: 12px 14px; border: 1px solid var(--border, #2a2218);
       border-radius: 10px; background: rgba(255,255,255,.02); }
  strong { font-size: 14px; color: var(--text, #f5f0e8); }
  span { font-size: 13px; color: var(--text-muted); line-height: 1.55; }
`;
const Privacy = styled.p`
  color: var(--text-muted); font-size: 13.5px; line-height: 1.7; max-width: 70ch;
  a { color: var(--gold-light, #f0c040); }
`;
