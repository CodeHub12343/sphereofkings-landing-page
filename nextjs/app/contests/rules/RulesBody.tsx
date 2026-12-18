"use client";

import styled from "styled-components";

/** Typography for the rendered rules document. */
export default function RulesBody({ html }: { html: string }) {
  return <Body dangerouslySetInnerHTML={{ __html: html }} />;
}

const Body = styled.div`
  color: var(--text-muted, #a89880);
  font-size: 0.96rem;
  line-height: 1.7;

  h1 {
    font-family: "Cinzel", Georgia, serif;
    color: var(--text, #f5f0e8);
    font-size: 1.4rem;
    margin: 0 0 18px;
  }
  h2 {
    font-family: "Cinzel", Georgia, serif;
    color: var(--gold-light, #f0c040);
    font-size: 1.05rem;
    margin: 32px 0 10px;
    padding-top: 18px;
    border-top: 1px solid var(--border, #2a2218);
  }
  p { margin: 0 0 14px; }
  strong { color: var(--text, #f5f0e8); }
  ul { margin: 0 0 14px; padding-left: 20px; }
  li { margin-bottom: 6px; }
  code {
    background: #1a1612;
    border: 1px solid var(--border, #2a2218);
    border-radius: 4px;
    padding: 1px 5px;
    font-size: 0.86em;
    color: var(--gold-light, #f0c040);
  }
  a { color: var(--gold-light, #f0c040); }
`;
