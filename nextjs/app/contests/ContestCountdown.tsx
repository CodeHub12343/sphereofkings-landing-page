"use client";

import { useEffect, useState } from "react";
import styled from "styled-components";

/**
 * Countdown to the contest close. Renders an honest placeholder while
 * the Kickstarter campaign end date is unconfirmed — it never counts
 * down to a guessed date, and never shows a frozen row of zeroes.
 */
export default function ContestCountdown({ closesAt }: { closesAt: string | null }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (!closesAt) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [closesAt]);

  if (!closesAt) {
    return (
      <Pending>
        <strong>Closing date to be announced.</strong> Both contests close the day our
        Kickstarter campaign ends. The campaign launches 19 January 2027; we will publish
        the exact closing date here as soon as the campaign length is confirmed.
      </Pending>
    );
  }

  const target = new Date(closesAt).getTime();
  if (Number.isNaN(target)) return null;
  // Before hydration `now` is null — render the dial empty rather than a
  // server/client mismatch.
  const remaining = now === null ? null : Math.max(0, target - now);

  if (remaining === 0) {
    return <Pending><strong>Entries are closed.</strong> Winner selection follows 15 days after the campaign ends.</Pending>;
  }

  const s = remaining === null ? null : Math.floor(remaining / 1000);
  const unit = (v: number | null) => (v === null ? "--" : String(v).padStart(2, "0"));

  return (
    <Dial aria-label="Time remaining to enter">
      <Cell><Num>{s === null ? "--" : Math.floor(s / 86400)}</Num><Cap>Days</Cap></Cell>
      <Cell><Num>{unit(s === null ? null : Math.floor(s / 3600) % 24)}</Num><Cap>Hours</Cap></Cell>
      <Cell><Num>{unit(s === null ? null : Math.floor(s / 60) % 60)}</Num><Cap>Minutes</Cap></Cell>
      <Cell><Num>{unit(s === null ? null : s % 60)}</Num><Cap>Seconds</Cap></Cell>
    </Dial>
  );
}

const Pending = styled.p`
  color: #a89880;
  font-size: 0.94rem;
  line-height: 1.6;
  margin: 0;
  strong { color: var(--gold-light, #f0c040); }
`;

const Dial = styled.div`
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
`;

const Cell = styled.div`
  min-width: 72px;
  text-align: center;
  background: #111009;
  border: 1px solid #2a2218;
  border-radius: 10px;
  padding: 12px 10px;
`;

const Num = styled.div`
  font-family: "Cinzel", Georgia, serif;
  color: var(--gold-light, #f0c040);
  font-size: 1.5rem;
  font-weight: 800;
  line-height: 1;
`;

const Cap = styled.div`
  color: #8a7c66;
  font-size: 0.68rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  margin-top: 6px;
`;
