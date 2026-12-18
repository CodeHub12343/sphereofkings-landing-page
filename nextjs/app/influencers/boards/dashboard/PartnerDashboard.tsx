"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styled from "styled-components";
import {
  FBanner, FChip, FInput, FBtnGold, FBtnGhost,
} from "@/components/feature/primitives";
import {
  STAGE_LABEL, stepsFor, submittableVideo, refusalFor, progressFraction,
  type PartnerStage,
} from "@/lib/creator-kingdom/board-programme";

export interface PartnerView {
  stage: PartnerStage;
  boardName: string;
  platform: string;
  profileUrl: string;
  referralCode: string;
  referralClicks: number;
  agreementVersion: string;
  agreementAcceptedAt: string;
  rejectionReason?: string;
  fulfilment?: { recordedAt: string; carrier?: string; tracking?: string };
  videos: {
    n: 1 | 2; normalizedUrl: string; platform: string; submittedAt: string;
    approved?: boolean; reviewNote?: string; boostStartedAt?: string;
  }[];
}

const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

export default function PartnerDashboard({
  partnership: p, siteUrl,
}: { partnership: PartnerView; siteUrl: string }) {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const next = submittableVideo(p.stage);
  const steps = stepsFor(p.stage, p.boardName);
  const link = `${siteUrl.replace(/\/$/, "")}/contests?ref=${p.referralCode}`;

  async function submitVideo(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!url.trim()) return setErr("Paste the link to your video.");
    setBusy(true);
    try {
      const res = await fetch("/api/partners/video", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: url.trim(), n: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(data.error ?? "We could not accept that link."); return; }
      setUrl("");
      router.refresh();
    } catch {
      setErr("We could not reach the server. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  return (
    <Wrap>
      <Head>
        <FChip $tone={p.stage === "complete" ? "success"
                      : ["rejected", "withdrawn", "suspended"].includes(p.stage) ? "danger"
                      : "gold"}>
          {STAGE_LABEL[p.stage]}
        </FChip>
        <Board>Your board: <strong>{p.boardName}</strong></Board>
      </Head>

      {p.stage === "rejected" ? (
        <FBanner $tone="danger">
          We are not able to take your application forward this time.
          {p.rejectionReason ? <> {p.rejectionReason}</> : null}
        </FBanner>
      ) : null}

      <Bar aria-hidden><span style={{ width: `${Math.round(progressFraction(p.stage) * 100)}%` }} /></Bar>

      {/* --------------------------- the seven steps -------------------------- */}
      <Steps>
        {steps.map((s, i) => (
          <Step key={s.key} $state={s.state}>
            <Mark aria-hidden>{s.state === "done" ? "✓" : i + 1}</Mark>
            <div>
              <h3>
                {s.label}
                {s.state === "current" ? <Now>now</Now> : null}
              </h3>
              <p>{s.detail}</p>
            </div>
          </Step>
        ))}
      </Steps>

      {/* ----------------------------- submission ----------------------------- */}
      {next ? (
        <Panel as="form" onSubmit={submitVideo}>
          <h2>Send us video {next}</h2>
          <p>
            {next === 1
              ? "Introduce the two contests to your audience, publish it, then paste the link."
              : "Now that your board has reached you — unbox it, play it, say what you think."}
          </p>
          {err ? <FBanner $tone="danger" role="alert">{err}</FBanner> : null}
          <Row>
            <FInput type="url" inputMode="url" value={url} aria-label={`Link to video ${next}`}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://www.tiktok.com/@you/video/…" />
            <FBtnGold type="submit" disabled={busy}>{busy ? "Sending…" : "Submit"}</FBtnGold>
          </Row>
          <small>TikTok, Instagram, Facebook or YouTube. The post must be public.</small>
        </Panel>
      ) : (
        <Panel>
          <h2>Nothing to send right now</h2>
          <p>{refusalFor(p.stage, p.videos.some((v) => v.n === 1) ? 2 : 1)}</p>
        </Panel>
      )}

      {/* ------------------------------- videos ------------------------------- */}
      {p.videos.length > 0 ? (
        <Panel>
          <h2>Your videos</h2>
          <List>
            {p.videos.map((v) => (
              <li key={`${v.n}-${v.normalizedUrl}`}>
                <VTop>
                  <strong>Video {v.n}</strong>
                  <FChip $tone={v.approved === true ? "success"
                                : v.approved === false ? "danger" : "muted"}>
                    {v.approved === true ? "approved"
                      : v.approved === false ? "not accepted" : "in review"}
                  </FChip>
                </VTop>
                <a href={v.normalizedUrl} target="_blank" rel="noreferrer">{v.normalizedUrl}</a>
                <span>Sent {dateOf(v.submittedAt)}</span>
                {v.reviewNote ? <em>{v.reviewNote}</em> : null}
                {v.boostStartedAt ? <em>Boosting since {dateOf(v.boostStartedAt)}.</em> : null}
              </li>
            ))}
          </List>
        </Panel>
      ) : null}

      {/* ---------------------------- fulfilment ------------------------------ */}
      <Panel>
        <h2>Your board</h2>
        {p.fulfilment ? (
          <>
            <p>
              Recorded as sent on {dateOf(p.fulfilment.recordedAt)}
              {p.fulfilment.carrier ? ` with ${p.fulfilment.carrier}` : ""}.
            </p>
            {p.fulfilment.tracking ? <Mono>{p.fulfilment.tracking}</Mono> : null}
          </>
        ) : (
          <p>
            Boards are manufactured and sent after a successful campaign.{" "}
            <strong>We are not giving a delivery date</strong> until we can give one that
            holds. You will see it here, and we will email you, the moment yours ships.
          </p>
        )}
      </Panel>

      {/* ------------------------------ referral ------------------------------ */}
      <Panel>
        <h2>Your link</h2>
        <p>
          Send people here and we can see the traffic came from you. It is for recognition,
          not for payment — nothing about your board depends on these numbers.
        </p>
        <Row>
          <Mono as="code">{link}</Mono>
          <FBtnGhost type="button" onClick={() => {
            navigator.clipboard?.writeText(link).then(
              () => { setCopied(true); setTimeout(() => setCopied(false), 2000); },
              () => setCopied(false),
            );
          }}>{copied ? "Copied" : "Copy"}</FBtnGhost>
        </Row>
        <small>{p.referralClicks} visit{p.referralClicks === 1 ? "" : "s"} counted so far.</small>
      </Panel>

      {/* -------------------------- assets + agreement ------------------------ */}
      <Panel>
        <h2>Things you can use</h2>
        <p>Free to use in your videos and posts about Sphere of Kings.</p>
        <Assets>
          <a href="/downloads/sphere-of-kings-contest-flyer.pdf" download>Contest flyer (PDF)</a>
          <a href="/videos">Video gallery</a>
          <a href="/contests">The two contests</a>
          <a href="/contests/rules">Official rules</a>
        </Assets>
        <small>
          You accepted partner agreement version {p.agreementVersion} on{" "}
          {dateOf(p.agreementAcceptedAt)}. Both videos must disclose that the board was a gift.
        </small>
      </Panel>
    </Wrap>
  );
}

/* ------------------------------- styles -------------------------------- */

const Wrap = styled.div`display:flex;flex-direction:column;gap:20px;max-width:720px;`;

const Head = styled.div`
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
`;
const Board = styled.span`
  color: var(--text-muted, #a89880); font-size: 0.92rem;
  strong { color: var(--gold-light, #f0c040); }
`;

const Bar = styled.div`
  height: 5px; border-radius: 3px; background: var(--border, #2a2218); overflow: hidden;
  span { display: block; height: 100%; background: linear-gradient(90deg,#b8901e,#f0c040);
         transition: width .4s ease; }
`;

const Steps = styled.ol`list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;`;

const Step = styled.li<{ $state: "done" | "current" | "todo" }>`
  display: flex; gap: 12px; align-items: flex-start;
  padding: 11px 13px; border-radius: 9px;
  background: ${(p) => (p.$state === "current" ? "rgba(201,162,39,.07)" : "transparent")};
  border: 1px solid ${(p) => (p.$state === "current" ? "var(--gold,#c9a227)" : "transparent")};
  opacity: ${(p) => (p.$state === "todo" ? 0.55 : 1)};

  h3 {
    margin: 0; font-family: "Cinzel", Georgia, serif; font-size: 0.95rem;
    color: ${(p) => (p.$state === "todo" ? "var(--text-muted,#a89880)" : "var(--gold-light,#f0c040)")};
    display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  }
  p { margin: 4px 0 0; color: var(--text-muted,#a89880); font-size: 0.87rem; line-height: 1.55; }
`;

const Mark = styled.span`
  flex: none; width: 24px; height: 24px; border-radius: 50%;
  display: grid; place-items: center; font-size: 0.78rem; font-weight: 700;
  border: 1px solid var(--border, #2a2218); color: var(--gold-light, #f0c040);
  background: var(--bg2, #0d0b08);
`;

const Now = styled.span`
  font-family: "Trebuchet MS", sans-serif; font-size: 0.6rem; letter-spacing: .16em;
  text-transform: uppercase; color: #15110a; background: var(--gold, #c9a227);
  padding: 2px 7px; border-radius: 10px;
`;

const Panel = styled.section`
  background: var(--bg2, #0d0b08);
  border: 1px solid var(--border, #2a2218);
  border-radius: 10px; padding: 16px 18px;
  display: flex; flex-direction: column; gap: 10px;

  h2 { margin: 0; font-family: "Cinzel", Georgia, serif; font-size: 1rem;
       color: var(--gold-light, #f0c040); }
  p { margin: 0; color: var(--text-muted,#a89880); font-size: 0.9rem; line-height: 1.6;
      strong { color: var(--text,#f5f0e8); } }
  small { color: #8a7c66; font-size: 0.78rem; line-height: 1.5; }
`;

const Row = styled.div`
  display: flex; gap: 10px; align-items: center; flex-wrap: wrap;
  > *:first-child { flex: 1 1 260px; min-width: 0; }
`;

const Mono = styled.span`
  font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 0.82rem;
  color: var(--text,#f5f0e8); background: #000; border: 1px solid var(--border,#2a2218);
  border-radius: 6px; padding: 9px 11px; overflow-wrap: anywhere;
`;

const List = styled.ul`
  list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px;
  li { display: flex; flex-direction: column; gap: 4px;
       border-top: 1px solid var(--border,#2a2218); padding-top: 10px;
       &:first-child { border-top: 0; padding-top: 0; } }
  a { color: var(--gold-light,#f0c040); font-size: 0.84rem; overflow-wrap: anywhere; }
  span { color: #8a7c66; font-size: 0.78rem; }
  em { color: var(--text-muted,#a89880); font-size: 0.82rem; font-style: normal; }
`;

const VTop = styled.div`display:flex;align-items:center;gap:10px;`;

const Assets = styled.div`
  display: flex; flex-wrap: wrap; gap: 8px;
  a { font-size: 0.82rem; color: var(--text-muted,#a89880); text-decoration: none;
      border: 1px solid var(--border,#2a2218); border-radius: 6px; padding: 7px 12px;
      &:hover { border-color: var(--gold,#c9a227); color: var(--gold-light,#f0c040); } }
`;
