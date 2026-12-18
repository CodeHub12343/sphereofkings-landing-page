"use client";

import styled from "styled-components";

interface Entry {
  handle: string; platform: string; stage: string;
  badges: string[]; videosApproved: number;
}
interface BadgeDef { id: string; label: string; earnedFor: string; accent: string }

export default function LeaderboardTable({
  entries, badges,
}: { entries: Entry[]; badges: BadgeDef[] }) {
  const def = (id: string) => badges.find((b) => b.id === id);

  if (entries.length === 0) {
    return (
      <Empty>
        Nobody is on the board yet. A creator appears here once their first video has been
        published and checked — not for applying.
      </Empty>
    );
  }

  return (
    <>
      <List>
        {entries.map((e, i) => (
          <Row key={e.handle + e.platform}>
            <Rank>{i + 1}</Rank>
            <Who>
              <b>{e.handle}</b>
              <small>{e.platform}</small>
            </Who>
            <Badges>
              {e.badges.map((id) => {
                const d = def(id);
                return d ? (
                  <Badge key={id} style={{ color: d.accent, borderColor: d.accent }}
                         title={d.earnedFor}>
                    {d.label}
                  </Badge>
                ) : null;
              })}
            </Badges>
            <Videos>
              {e.videosApproved} {e.videosApproved === 1 ? "video" : "videos"}
            </Videos>
          </Row>
        ))}
      </List>

      <Key>
        <h2>The badges</h2>
        <ul>
          {badges.map((b) => (
            <li key={b.id}>
              <span style={{ color: b.accent }}>{b.label}</span> — {b.earnedFor}
            </li>
          ))}
        </ul>
      </Key>
    </>
  );
}

const List = styled.div`display:flex;flex-direction:column;gap:7px;`;

const Row = styled.article`
  display: grid; gap: 12px; align-items: center;
  grid-template-columns: 34px minmax(0,1fr) minmax(0,1.6fr) auto;
  background: var(--bg2,#0d0b08); border: 1px solid var(--border,#2a2218);
  border-radius: 9px; padding: 11px 14px;
  @media (max-width: 640px) {
    grid-template-columns: 34px 1fr; row-gap: 8px;
  }
`;

const Rank = styled.span`
  width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center;
  background: #000; border: 1px solid var(--border,#2a2218);
  color: var(--gold-light,#f0c040); font-size: 0.76rem; font-weight: 700;
`;

const Who = styled.div`
  min-width: 0;
  b { display: block; color: var(--text,#f5f0e8); font-size: 0.9rem;
      overflow-wrap: anywhere; }
  small { color: #8a7c66; font-size: 0.74rem; }
`;

const Badges = styled.div`
  display: flex; gap: 5px; flex-wrap: wrap;
  @media (max-width: 640px) { grid-column: 1 / -1; }
`;

const Badge = styled.span`
  font-size: 0.62rem; letter-spacing: .1em; text-transform: uppercase;
  padding: 3px 8px; border-radius: 10px; border: 1px solid;
`;

const Videos = styled.span`
  color: var(--text-muted,#a89880); font-size: 0.78rem; white-space: nowrap;
  @media (max-width: 640px) { grid-column: 2; }
`;

const Key = styled.section`
  margin-top: 30px; border-top: 1px solid var(--border,#2a2218); padding-top: 18px;
  h2 { margin: 0 0 9px; font-family: "Cinzel", Georgia, serif; font-size: 0.76rem;
       letter-spacing: .14em; text-transform: uppercase; color: var(--gold,#c9a227); }
  ul { margin: 0; padding-left: 17px; }
  li { color: var(--text-muted,#a89880); font-size: 0.83rem; line-height: 1.7;
       span { font-weight: 600; } }
`;

const Empty = styled.p`
  color: #8a7c66; font-size: 0.88rem; line-height: 1.65;
  border: 1px dashed var(--border,#2a2218); border-radius: 9px; padding: 20px;
`;
