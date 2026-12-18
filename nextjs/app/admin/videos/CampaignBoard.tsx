"use client";

import styled from "styled-components";

interface Slot {
  order: number;
  title: string;
  purpose: string;
  audience: string;
  callToAction: string;
  needs: string;
  videoId: string | null;
  published: boolean;
  listedNotPlayable: boolean;
}

/**
 * The twenty-video campaign, measured against the gallery.
 *
 * A slot shows as published only when a video with its id actually has
 * a file. Everything else is openly marked as planned — the point of
 * this board is to show what is missing, not to look finished.
 */
export default function CampaignBoard({
  groups, progress, size,
}: {
  groups: { window: string; label: string; slots: Slot[] }[];
  progress: { published: number; planned: number; total: number };
  size: number;
}) {
  const pct = Math.round((progress.published / progress.total) * 100);
  return (
    <Wrap>
      <Head>
        <h1>The {size}-video campaign</h1>
        <p>
          Our own promotional videos, organised as one run supporting the two contests and
          the Kickstarter launch. Separate from the creator partnership videos, which are
          creators&rsquo; own work.
        </p>
      </Head>

      <Progress>
        <Bar aria-hidden><span style={{ width: `${pct}%` }} /></Bar>
        <b>{progress.published} of {progress.total} published</b>
        <i>
          {progress.planned} still to make. A slot counts as published only when a video
          with its id actually plays.
        </i>
      </Progress>

      {groups.map((g) => (
        <Group key={g.window}>
          <h2>{g.label}</h2>
          <List>
            {g.slots.map((s) => (
              <Row key={s.order} $published={s.published}>
                <Num>{s.order}</Num>
                <Body>
                  <h3>
                    {s.title}
                    <Tag $tone={s.published ? "live" : s.listedNotPlayable ? "listed" : "plan"}>
                      {s.published ? "published"
                        : s.listedNotPlayable ? "listed, no file" : "planned"}
                    </Tag>
                  </h3>
                  <Facts>
                    <span><b>Purpose</b> {s.purpose}</span>
                    <span><b>Audience</b> {s.audience}</span>
                    <span><b>Ask</b> {s.callToAction}</span>
                  </Facts>
                  <Needs><b>Needs</b> {s.needs}</Needs>
                  {s.videoId ? <Id>gallery id: {s.videoId}</Id> : null}
                </Body>
              </Row>
            ))}
          </List>
        </Group>
      ))}

      <Foot>
        To publish one: add it to <code>lib/videos.ts</code> with a <code>src</code>, then
        point the slot&rsquo;s <code>videoId</code> at it in{" "}
        <code>lib/video-campaign.ts</code>. This board reads the gallery, so it updates
        itself.
      </Foot>
    </Wrap>
  );
}

const Wrap = styled.div`
  padding: 24px 20px 60px; max-width: 920px; margin: 0 auto;
  display: flex; flex-direction: column; gap: 22px;
`;

const Head = styled.div`
  h1 { margin: 0 0 6px; font-family: "Cinzel", Georgia, serif;
       font-size: 1.35rem; color: #f0c040; }
  p { margin: 0; color: #a89880; font-size: 0.9rem; line-height: 1.65; }
`;

const Progress = styled.div`
  display: flex; flex-direction: column; gap: 7px;
  background: #0d0b08; border: 1px solid #2a2218; border-radius: 10px; padding: 14px 16px;
  b { color: #f5f0e8; font-size: 0.9rem; }
  i { color: #8a7c66; font-size: 0.8rem; font-style: normal; line-height: 1.5; }
`;

const Bar = styled.div`
  height: 5px; border-radius: 3px; background: #2a2218; overflow: hidden;
  span { display: block; height: 100%; background: linear-gradient(90deg,#b8901e,#f0c040); }
`;

const Group = styled.section`
  h2 { margin: 0 0 9px; font-family: "Cinzel", serif; font-size: 0.82rem;
       letter-spacing: .14em; text-transform: uppercase; color: #c9a227; }
`;

const List = styled.div`display:flex;flex-direction:column;gap:8px;`;

const Row = styled.article<{ $published: boolean }>`
  display: flex; gap: 12px; align-items: flex-start;
  background: #0d0b08; border-radius: 9px; padding: 12px 14px;
  border: 1px solid ${(p) => (p.$published ? "#4fb07d" : "#2a2218")};
`;

const Num = styled.span`
  flex: none; width: 26px; height: 26px; border-radius: 50%;
  display: grid; place-items: center; font-size: 0.76rem; font-weight: 700;
  border: 1px solid #2a2218; color: #f0c040; background: #000;
`;

const Body = styled.div`
  min-width: 0;
  h3 { margin: 0 0 5px; font-family: "Cinzel", serif; font-size: 0.93rem; color: #f5f0e8;
       display: flex; gap: 9px; align-items: center; flex-wrap: wrap; }
`;

const Tag = styled.span<{ $tone: "live" | "listed" | "plan" }>`
  font-family: "Trebuchet MS", sans-serif; font-size: 0.6rem; letter-spacing: .14em;
  text-transform: uppercase; padding: 2px 8px; border-radius: 10px; border: 1px solid;
  ${(p) => p.$tone === "live"
    ? "color:#4fb07d;border-color:#4fb07d;background:rgba(79,176,125,.08);"
    : p.$tone === "listed"
    ? "color:#e0a94a;border-color:#e0a94a;background:rgba(224,169,74,.08);"
    : "color:#8a7c66;border-color:#2a2218;"}
`;

const Facts = styled.div`
  display: flex; flex-wrap: wrap; gap: 3px 16px;
  span { color: #a89880; font-size: 0.8rem; line-height: 1.5;
         b { color: #8a7c66; font-weight: 400; margin-right: 5px; } }
`;

const Needs = styled.p`
  margin: 5px 0 0; color: #8a7c66; font-size: 0.78rem; line-height: 1.5;
  b { color: #c9a227; font-weight: 400; margin-right: 5px; }
`;

const Id = styled.p`
  margin: 4px 0 0; color: #8a7c66; font-size: 0.72rem;
  font-family: ui-monospace, Consolas, monospace;
`;

const Foot = styled.p`
  color: #8a7c66; font-size: 0.8rem; line-height: 1.6;
  border-top: 1px solid #2a2218; padding-top: 14px; margin: 0;
  code { color: #c9a227; font-size: 0.76rem; }
`;
