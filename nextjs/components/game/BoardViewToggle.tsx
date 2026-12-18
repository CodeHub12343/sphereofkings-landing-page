"use client";

// Renders the playable 3D sphere board. The sphere view imports Three
// dynamically so the WebGL stack code-splits off the main bundle.

import { ReactNode, useEffect, useState } from "react";
import styled from "styled-components";
import dynamic from "next/dynamic";
import type { SpherePiece, SphereCell, LegalDest } from "./SphereBoardView";
import { PHONE_LANDSCAPE } from "@/lib/app-routes";
import { useFullscreenLandscape } from "./useFullscreenLandscape";

const SphereBoardView = dynamic(() => import("./SphereBoardView"), {
  ssr: false,
  loading: () => (
    <Loading className="sok-board-area sok-sphere">Loading sphere view…</Loading>
  ),
});

type Props = {
  cols: number;
  rows: number;
  pieces: SpherePiece[];
  children: ReactNode; // the flat board
  // Interactive props — when supplied, the sphere becomes fully
  // playable. onCellClick receives (col, row) in exactly the same way
  // the flat board's square-click handler does, so the parent can
  // reuse its existing move logic.
  selected?: SphereCell | null;
  legalDests?: LegalDest[];
  onCellClick?: (cell: SphereCell) => void;
  // Viewer plays the side whose home rows are the high row numbers.
  flipped?: boolean;
  // The board's own colours, so each title renders as the ball on its
  // box rather than one shared default. See lib/games/shared/skins.ts.
  darkSquare?: string;
  lightSquare?: string;
  seam?: string;
};

// Once dismissed, the "turn sideways" tip stays away.
const ROTATE_HINT_KEY = "sok.rotateHint.dismissed";

// The sphere IS the board. The flat grid is no longer offered as a
// choice; it survives only as an automatic fallback for a browser
// without WebGL, so such a visitor still gets a playable game rather
// than an empty panel.
function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(
      c.getContext("webgl2") ||
      c.getContext("webgl") ||
      c.getContext("experimental-webgl"),
    );
  } catch {
    return false;
  }
}

export default function BoardViewToggle({
  cols,
  rows,
  pieces,
  children,
  selected,
  legalDests,
  onCellClick,
  flipped,
  darkSquare,
  lightSquare,
  seam,
}: Props) {
  // null until the capability check has run on the client; the sphere
  // renders meanwhile, behind its own dynamic-import loading state.
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => { setWebgl(webglAvailable()); }, []);

  const [hintDismissed, setHintDismissed] = useState(true);
  useEffect(() => {
    try { setHintDismissed(localStorage.getItem(ROTATE_HINT_KEY) === "1"); }
    catch { setHintDismissed(false); }
  }, []);
  const dismissHint = () => {
    setHintDismissed(true);
    try { localStorage.setItem(ROTATE_HINT_KEY, "1"); } catch { /* not persisted */ }
  };

  const fullscreen = useFullscreenLandscape();

  return (
    <>
      <Toolbar>
      {fullscreen.supported && (
        <FsBtn type="button" onClick={fullscreen.toggle} aria-pressed={fullscreen.active}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            {fullscreen.active
              ? <path d="M5 1v4H1M9 1v4h4M5 13V9H1M9 13V9h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              : <path d="M1 5V1h4M13 5V1H9M1 9v4h4M13 9v4H9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />}
          </svg>
          {fullscreen.active ? "Exit full screen" : "Full screen"}
        </FsBtn>
      )}
      </Toolbar>

      {webgl === false && !hintDismissed && (
        <RotateHint className="sok-rotate-hint" role="note">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="7" y="2" width="10" height="16" rx="2" stroke="currentColor" strokeWidth="1.6" />
            <path d="M3 16a9 9 0 0 0 9 6l-2-2m2 2-2 2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>Turn your phone sideways for a bigger board.</span>
          <button type="button" onClick={dismissHint} aria-label="Dismiss tip">×</button>
        </RotateHint>
      )}

      {webgl === false ? (
        children
      ) : (
        <>
          <SphereBoardView
            cols={cols}
            rows={rows}
            pieces={pieces}
            selected={selected}
            legalDests={legalDests}
            onCellClick={onCellClick}
            flipped={flipped}
            darkSquare={darkSquare}
            lightSquare={lightSquare}
            seam={seam}
          />
          <SphereHint className="sok-sphere-hint">
            Tap a piece, then a highlighted square. Drag to turn the
            sphere · pinch or scroll to zoom.
          </SphereHint>
        </>
      )}
    </>
  );
}

const Toolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  @media ${PHONE_LANDSCAPE} { flex-direction: column; align-items: stretch; }
`;

const FsBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 12px;
  margin-bottom: 10px;
  border-radius: 10px;
  border: 1px solid #2e2618;
  background: transparent;
  color: #a89880;
  font-family: "Inter", sans-serif;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  &[aria-pressed="true"] { color: #f0c040; border-color: #c9a227; }
  @media ${PHONE_LANDSCAPE} { margin-bottom: 0; }
`;

// Only for phones held upright: elsewhere the board already has room.
const RotateHint = styled.div`
  display: none;
  @media (orientation: portrait) and (max-width: 600px) {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 8px 8px 12px;
    border-radius: 10px;
    background: rgba(240, 192, 64, 0.08);
    color: #e8dfcc;
    font-family: "Inter", sans-serif;
    font-size: 13px;
    svg { flex-shrink: 0; color: #f0c040; }
    span { flex: 1; }
    button {
      width: 32px;
      height: 32px;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: #a89880;
      font-size: 20px;
      line-height: 1;
      cursor: pointer;
    }
  }
`;

const Loading = styled.div`
  width: 100%;
  aspect-ratio: 4 / 3;
  max-height: 560px;
  background: linear-gradient(180deg, #15110c 0%, #0a0806 100%);
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #a89880;
  font-family: "Inter", sans-serif;
  font-size: 14px;
`;

const SphereHint = styled.p`
  margin: 10px 0 0;
  color: #a89880;
  font-family: "Inter", sans-serif;
  font-size: 12px;
  line-height: 1.5;
  text-align: center;
`;
