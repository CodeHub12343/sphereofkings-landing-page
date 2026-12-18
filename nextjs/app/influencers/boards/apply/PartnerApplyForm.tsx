"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styled from "styled-components";
import {
  FBanner, FField, FLabel, FInput, FSelect, FBtnGold,
} from "@/components/feature/primitives";
import { PARTNER_AGREEMENT_VERSION } from "@/lib/creator-kingdom/board-programme";

type Board = { id: string; name: string; tagline: string };

const PLATFORMS = [
  ["tiktok", "TikTok"], ["instagram", "Instagram"], ["facebook", "Facebook"],
  ["youtube", "YouTube"], ["twitch", "Twitch"], ["x", "X"], ["other", "Somewhere else"],
] as const;

export default function PartnerApplyForm({ boards }: { boards: Board[] }) {
  const router = useRouter();
  const [platform, setPlatform] = useState("");
  const [profileUrl, setProfileUrl] = useState("");
  const [followers, setFollowers] = useState("");
  const [boardId, setBoardId] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  const badUrl = touched && !!profileUrl && !/^https?:\/\/\S+\.\S+/.test(profileUrl);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    setErr(null);
    if (!platform) return setErr("Tell us where you publish.");
    if (!/^https?:\/\/\S+\.\S+/.test(profileUrl)) {
      return setErr("Enter the full address of your profile, starting with https://");
    }
    if (!boardId) return setErr("Choose the board you would like.");
    if (!agreed) return setErr("Please accept the partner agreement to continue.");

    setBusy(true);
    try {
      const res = await fetch("/api/partners/apply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          platform, profileUrl,
          followers: followers === "" ? null : Number(followers),
          boardId, agreed: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.redirect) { router.push(data.redirect); return; }
        setErr(data.error ?? "Something went wrong. Try again.");
        return;
      }
      router.push("/influencers/boards/dashboard");
    } catch {
      setErr("We could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const chosen = boards.find((b) => b.id === boardId);

  return (
    <Form onSubmit={submit} noValidate>
      {err ? <FBanner $tone="danger" role="alert">{err}</FBanner> : null}

      <FField>
        <FLabel htmlFor="p-platform">Where do you publish?</FLabel>
        <FSelect id="p-platform" value={platform} onChange={(e) => setPlatform(e.target.value)}
                 $invalid={touched && !platform}
                 aria-invalid={(touched && !platform) || undefined}>
          <option value="">Choose a platform…</option>
          {PLATFORMS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </FSelect>
        <Hint>Your main channel. You can post on others too.</Hint>
      </FField>

      <FField>
        <FLabel htmlFor="p-url">Your profile address</FLabel>
        <FInput id="p-url" type="url" inputMode="url" placeholder="https://"
                value={profileUrl} onBlur={() => setTouched(true)}
                onChange={(e) => setProfileUrl(e.target.value)} $invalid={badUrl}
                aria-invalid={badUrl || undefined} />
        <Hint>So we can look at your work before we decide.</Hint>
      </FField>

      <FField>
        <FLabel htmlFor="p-followers">Roughly how many followers? (optional)</FLabel>
        <FInput id="p-followers" type="number" min={0} inputMode="numeric" placeholder="—"
                value={followers} onChange={(e) => setFollowers(e.target.value)} />
        <Hint>There is no minimum. Leave it blank if you would rather not say.</Hint>
      </FField>

      <FField>
        <FLabel htmlFor="p-board">Which board would you like?</FLabel>
        <FSelect id="p-board" value={boardId} onChange={(e) => setBoardId(e.target.value)}
                 $invalid={touched && !boardId}
                 aria-invalid={(touched && !boardId) || undefined}>
          <option value="">Choose a board…</option>
          {boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </FSelect>
        <Hint>One board per partner. We record your choice with your partnership.</Hint>
        {chosen ? <Chosen>{chosen.tagline}</Chosen> : null}
      </FField>

      <Agreement>
        <label>
          <input type="checkbox" checked={agreed}
                 onChange={(e) => setAgreed(e.target.checked)} />
          <span>
            I will publish two original, publicly visible videos, and I will{" "}
            <strong>clearly disclose in both that the board was a gift</strong>. My review
            will be honest; I understand a positive review is not expected or required.
            I allow Sphere of Kings to put advertising spend behind the videos it boosts.
          </span>
        </label>
        <small>
          Recorded as partner agreement version {PARTNER_AGREEMENT_VERSION}, with the date
          you accepted it.
        </small>
      </Agreement>

      <FBanner $tone="warn">
        Boards are made and sent <strong>after a successful campaign</strong>. We are not
        promising a delivery date, and if the campaign does not fund there is no board.
      </FBanner>

      <FBtnGold type="submit" disabled={busy}>
        {busy ? "Sending…" : "Send my application"}
      </FBtnGold>
    </Form>
  );
}

const Form = styled.form`
  display: flex; flex-direction: column; gap: 18px; max-width: 560px;
`;

const Hint = styled.p`
  margin: 0; color: #8a7c66; font-size: 0.8rem; line-height: 1.5;
`;

const Chosen = styled.p`
  margin: 2px 0 0; color: var(--text-muted, #a89880);
  font-size: 0.86rem; font-style: italic;
`;

const Agreement = styled.div`
  background: var(--bg2, #0d0b08);
  border: 1px solid var(--border, #2a2218);
  border-radius: 10px;
  padding: 14px 16px;

  label { display: flex; gap: 10px; align-items: flex-start; cursor: pointer; }
  input { margin-top: 3px; flex: none; width: 16px; height: 16px; accent-color: #c9a227; }
  span {
    color: var(--text-muted, #a89880); font-size: 0.9rem; line-height: 1.6;
    strong { color: var(--text, #f5f0e8); }
  }
  small {
    display: block; margin-top: 10px; color: #8a7c66; font-size: 0.78rem;
  }
`;
