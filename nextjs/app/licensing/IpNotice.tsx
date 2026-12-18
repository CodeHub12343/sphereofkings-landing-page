"use client";

import styled from "styled-components";
import { IP_NOTICE, IP_NOTICE_TITLE } from "@/lib/licensing/studio";

/**
 * The intellectual-property notice.
 *
 * Required on EVERY public licensing page, including the private
 * showcase. One component so it cannot say different things in
 * different places, and so a page that forgets it is visibly missing
 * something rather than quietly non-compliant.
 */
export default function IpNotice({ compact = false }: { compact?: boolean }) {
  return (
    <Box aria-label={IP_NOTICE_TITLE} $compact={compact}>
      <h2>{IP_NOTICE_TITLE}</h2>
      {IP_NOTICE.map((para) => <p key={para.slice(0, 24)}>{para}</p>)}
    </Box>
  );
}

const Box = styled.section<{ $compact: boolean }>`
  border: 1px solid var(--border, #2a2218);
  border-left: 3px solid var(--gold, #c9a227);
  border-radius: 0 10px 10px 0;
  background: rgba(201, 162, 39, 0.04);
  padding: ${(p) => (p.$compact ? "13px 16px" : "17px 20px")};
  margin-top: ${(p) => (p.$compact ? "22px" : "40px")};

  h2 {
    margin: 0 0 8px;
    font-family: "Cinzel", Georgia, serif;
    font-size: ${(p) => (p.$compact ? "0.8rem" : "0.86rem")};
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--gold, #c9a227);
  }
  p {
    margin: 0 0 7px;
    color: var(--text-muted, #a89880);
    font-size: ${(p) => (p.$compact ? "0.78rem" : "0.82rem")};
    line-height: 1.65;
    &:last-child { margin-bottom: 0; }
  }
`;
