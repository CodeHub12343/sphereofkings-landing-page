"use client";

import styled from "styled-components";

/**
 * The contest video embed.
 *
 * Renders a player only when a real file has been configured. With no
 * src it renders nothing at all — an empty frame reading "video coming
 * soon" on the page that asks people to enter a contest reads as a site
 * that is not finished, which is worse than no section.
 */
export default function ContestVideo({
  src, poster, title,
}: { src?: string; poster?: string; title: string }) {
  if (!src) return null;
  return (
    <Frame>
      <video controls preload="metadata" poster={poster} playsInline aria-label={title}>
        <source src={src} />
        Your browser cannot play this video.
      </video>
    </Frame>
  );
}

const Frame = styled.div`
  position: relative;
  border: 1px solid var(--border, #2a2218);
  border-radius: 12px;
  overflow: hidden;
  background: #0b0908;
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.45);

  video {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 16 / 9;
    background: #0b0908;
  }
`;
