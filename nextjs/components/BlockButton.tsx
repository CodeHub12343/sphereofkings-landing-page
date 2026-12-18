"use client";

import { useEffect, useState } from "react";
import styled from "styled-components";

/* child-safety.md §7: "Every player profile has a Block button and a
 * Report button." Block is self-service and instant — it hides the
 * blocker from the blocked user's search, challenge and messaging
 * surfaces, and it does NOT notify them. The "no notification" promise
 * is why this button says so out loud and why nothing here sends a
 * message to the other side.
 */

interface Props { username: string; playerId: string; displayName: string; }

export default function BlockButton({ username, playerId, displayName }: Props) {
  const [blocked, setBlocked] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    fetch("/api/players/block")
      .then((r) => (r.ok ? r.json() : { blocked: [] }))
      .then((d: { blocked?: string[] }) => {
        if (live) setBlocked((d.blocked ?? []).includes(playerId));
      })
      .catch(() => { if (live) setBlocked(false); });
    return () => { live = false; };
  }, [playerId]);

  const toggle = async () => {
    setBusy(true); setErr("");
    const action = blocked ? "unblock" : "block";
    const res = await fetch("/api/players/block", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, action }),
    });
    setBusy(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setErr((d as { error?: string }).error ?? "That did not work.");
      return;
    }
    setBlocked(action === "block");
  };

  if (blocked === null) return <Btn disabled>Block</Btn>;

  return (
    <Wrap>
      <Btn
        onClick={toggle}
        disabled={busy}
        $on={blocked}
        title={blocked
          ? `Unblock ${displayName}`
          : `${displayName} will not be able to message or challenge you. They are not told.`}
      >
        {busy ? "…" : blocked ? "Unblock" : "Block"}
      </Btn>
      {err && <Err>{err}</Err>}
    </Wrap>
  );
}

const Wrap = styled.div`display:flex;flex-direction:column;gap:4px;`;
const Btn = styled.button<{ $on?: boolean }>`
  background:transparent;
  color:${(p) => (p.$on ? "var(--status-urgent,#ff6b7a)" : "var(--text-muted,#a89880)")};
  border:1px solid ${(p) => (p.$on ? "var(--status-urgent,#ff6b7a)" : "var(--border,#2a2218)")};
  border-radius:5px;padding:5px 10px;font-size:12px;cursor:pointer;
  &:hover:not(:disabled){color:var(--status-urgent,#ff6b7a);border-color:var(--status-urgent,#ff6b7a);}
  &:disabled{opacity:.55;cursor:not-allowed;}
`;
const Err = styled.div`color:var(--status-urgent,#ff6b7a);font-size:11px;`;
