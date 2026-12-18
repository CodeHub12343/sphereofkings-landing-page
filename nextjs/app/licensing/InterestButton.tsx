"use client";

import { useState } from "react";
import styled from "styled-components";
import { INTEREST_DISCLAIMER } from "@/lib/licensing/studio";

/**
 * Register interest in a format or a category.
 *
 * Deliberately not called a vote in the interface: a visitor pressing
 * this is telling us what they would like to see, not approving
 * anything and not committing any rights holder. The disclaimer sits
 * beside the button, not in small print somewhere else.
 */
export default function InterestButton({
  kind, id, label, compact = false,
}: {
  kind: "format" | "category" | "brand-concept";
  id: string;
  label: string;
  /** Inside a concept card: no disclaimer, it sits once on the page. */
  compact?: boolean;
}) {
  const [state, setState] = useState<"idle" | "sending" | "done" | "already" | "error">("idle");

  async function send() {
    setState("sending");
    try {
      const res = await fetch("/api/licensing/interest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setState("error"); return; }
      setState(data.counted ? "done" : "already");
    } catch {
      setState("error");
    }
  }

  return (
    <Box>
      <Btn type="button" onClick={send}
           disabled={state === "sending" || state === "done" || state === "already"}>
        {state === "done" ? "Noted — thank you"
          : state === "already" ? "Already noted"
          : state === "sending" ? "Sending…"
          : compact ? `Vote for ${label}`
          : `Yes, I would like to see ${label}`}
      </Btn>
      {state === "error"
        ? <Err role="alert">We could not record that. Try again in a moment.</Err>
        : null}
      {/* The disclaimer belongs beside the control, but a page of ten
          concept cards must not repeat it ten times. */}
      {compact ? null : <Small>{INTEREST_DISCLAIMER}</Small>}
    </Box>
  );
}

const Box = styled.div`display:flex;flex-direction:column;gap:10px;align-items:flex-start;`;

const Btn = styled.button`
  font-family: "Cinzel", Georgia, serif; font-weight: 700; font-size: 0.78rem;
  letter-spacing: 0.08em; text-transform: uppercase; cursor: pointer;
  background: var(--gold, #c9a227); color: #15110a; border: none;
  border-radius: 5px; padding: 11px 20px; text-align: left;
  &:disabled { opacity: .6; cursor: default; }
  &:hover:not(:disabled) { background: var(--gold-light, #f0c040); }
`;

const Err = styled.p`margin:0;color:#ff6b7a;font-size:0.84rem;`;

const Small = styled.p`
  margin: 0; color: #8a7c66; font-size: 0.78rem; line-height: 1.6; max-width: 46ch;
`;
