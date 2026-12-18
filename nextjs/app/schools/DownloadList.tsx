"use client";

import styled from "styled-components";
import type { ResolvedDownload } from "@/lib/downloads";

/**
 * The download list.
 *
 * A file that is present is a link carrying its real size, read from
 * disk. A file that is not present is shown as awaited, with what is
 * missing — never as a dead link, and never silently dropped.
 */
export default function DownloadList({ items }: { items: ResolvedDownload[] }) {
  if (items.length === 0) {
    return <Empty>No resources are published yet.</Empty>;
  }
  return (
    <List>
      {items.map((d) => (
        <Item key={d.id} $muted={!d.present}>
          <Top>
            <h3>{d.title}</h3>
            {d.present ? (
              <Meta>{d.format} · {d.sizeLabel}</Meta>
            ) : (
              <Pending>not published yet</Pending>
            )}
          </Top>
          <p>{d.description}</p>
          {d.present && d.href ? (
            <Actions>
              <Get href={d.href} download>Download</Get>
              <View href={d.href} target="_blank" rel="noreferrer">Open in a new tab</View>
            </Actions>
          ) : (
            <Await>{d.awaiting ?? "This file has not been supplied yet."}</Await>
          )}
        </Item>
      ))}
    </List>
  );
}

const List = styled.div`display:flex;flex-direction:column;gap:12px;`;

const Item = styled.article<{ $muted: boolean }>`
  background: var(--bg2, #0d0b08);
  border: 1px solid var(--border, #2a2218);
  border-radius: 10px;
  padding: 16px 18px;
  opacity: ${(p) => (p.$muted ? 0.75 : 1)};

  h3 {
    font-family: "Cinzel", Georgia, serif;
    color: var(--gold-light, #f0c040);
    font-size: 1rem;
    margin: 0;
  }
  p {
    color: var(--text-muted, #a89880);
    font-size: 0.9rem;
    line-height: 1.6;
    margin: 8px 0 0;
  }
`;

const Top = styled.div`
  display: flex; justify-content: space-between; align-items: baseline;
  gap: 12px; flex-wrap: wrap;
`;

const Meta = styled.span`
  color: var(--text-muted, #a89880);
  font-size: 0.78rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
`;

const Pending = styled(Meta)`color:#e0a94a;`;

const Actions = styled.div`display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;`;

const Get = styled.a`
  font-family: "Cinzel", serif; font-weight: 700; font-size: 0.74rem;
  letter-spacing: 0.1em; text-transform: uppercase;
  background: var(--gold, #c9a227); color: #15110a;
  border-radius: 5px; padding: 9px 16px; text-decoration: none;
  &:hover { background: var(--gold-light, #f0c040); }
`;

const View = styled.a`
  font-family: "Cinzel", serif; font-weight: 700; font-size: 0.74rem;
  letter-spacing: 0.1em; text-transform: uppercase;
  border: 1px solid var(--border, #2a2218); color: var(--text-muted, #a89880);
  border-radius: 5px; padding: 9px 16px; text-decoration: none;
  &:hover { border-color: var(--gold, #c9a227); color: var(--gold-light, #f0c040); }
`;

const Await = styled.p`
  && {
    margin-top: 12px;
    color: #e0a94a;
    font-size: 0.84rem;
    line-height: 1.6;
  }
`;

const Empty = styled.p`
  color: var(--text-muted, #a89880); font-size: 0.92rem;
`;
