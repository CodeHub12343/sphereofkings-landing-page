"use client";

/* =================================================================== *
 * MindSphere Quest — board.
 *
 * Rules: /content/rules/mindsphere-quest.md (DRAFT). Every rule
 * decision lives in lib/games/mindsphere-quest/engine.ts; this file
 * only draws the state the engine returns and calls back into it.
 *
 * The one thing the UI owns is §5: the sphere shows about half its
 * sockets at a time and the player rotates it. That is modelled as a
 * seven-column window onto the fourteen-column cylinder, wrapping at
 * the seam — not as a flat grid, because a flat grid is a different
 * game.
 * =================================================================== */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styled from "styled-components";
import {
  COLS, PEEK_MS, SIZE_LABEL, SIZE_ROWS,
  type BoardSize, type GameState, type Socket,
  deal, lift, resolve, outcome, liftBlocker, pairsRemaining,
  perfectLifts, wastedLifts,
} from "@/lib/games/mindsphere-quest/engine";

/** §9 decision 3: placeholder glyphs, swapped wholesale for the real artwork. */
const GLYPH: Record<string, string> = {
  crown: "♔", sword: "⚔", shield: "🛡", castle: "🏰", anchor: "⚓",
  compass: "🧭", lantern: "🏮", key: "🗝", scroll: "📜", chalice: "🏆",
  harp: "🎵", feather: "🪶", hourglass: "⏳", bell: "🔔", star: "★",
  moon: "☾", sun: "☀", comet: "☄", mountain: "⛰", wave: "🌊",
  leaf: "🍃", flame: "🔥", snowflake: "❄", acorn: "🌰", beacon: "🗼",
  bridge: "🌉", gate: "⛩", throne: "💺",
};

/** §5: half of fourteen. */
const WINDOW_COLS = 7;

const Wrap = styled.div`display: grid; gap: 16px;`;

const Bar = styled.div`
  display: flex; flex-wrap: wrap; gap: 10px; align-items: center;
  justify-content: space-between;
`;

const Controls = styled.div`display: flex; flex-wrap: wrap; gap: 8px; align-items: center;`;

const Btn = styled.button<{ $primary?: boolean }>`
  font: inherit; font-size: 13px; font-weight: 600; cursor: pointer;
  padding: 7px 13px; border-radius: 8px;
  border: 1px solid ${(p) => (p.$primary ? "var(--gold,#c9a227)" : "rgba(255,255,255,.18)")};
  background: ${(p) => (p.$primary ? "var(--gold,#c9a227)" : "transparent")};
  color: ${(p) => (p.$primary ? "#140f04" : "var(--text,#e9e3d2)")};
  &:disabled { opacity: .4; cursor: not-allowed; }
`;

const Select = styled.select`
  font: inherit; font-size: 13px; padding: 7px 10px; border-radius: 8px;
  border: 1px solid rgba(255,255,255,.18);
  background: #15110a; color: var(--text,#e9e3d2);
`;

const Sphere = styled.div`
  position: relative;
  border: 1px solid rgba(201,162,39,.35);
  border-radius: 18px;
  background:
    radial-gradient(130% 100% at 50% 0%, rgba(255,255,255,.07), transparent 60%),
    #0d0a05;
  padding: 18px 14px;
  overflow: hidden;
  touch-action: pan-y;
`;

const Rows = styled.div<{ $cols: number }>`
  display: grid; gap: 8px;
  grid-template-columns: repeat(${(p) => p.$cols}, minmax(0, 1fr));
`;

const Hole = styled.button<{ $state: string; $dim: boolean }>`
  position: relative;
  aspect-ratio: 1;
  border-radius: 50%;
  cursor: pointer;
  display: grid; place-items: center;
  font-size: clamp(14px, 4vw, 26px);
  line-height: 1;
  transition: transform .12s ease, opacity .2s ease, background .2s ease;
  opacity: ${(p) => (p.$dim ? 0.35 : 1)};
  border: 2px solid
    ${(p) => (p.$state === "claimed" ? "rgba(201,162,39,.25)" : "var(--gold,#c9a227)")};
  background: ${(p) =>
    p.$state === "hidden"
      ? "linear-gradient(160deg,#241a08,#120d05)"
      : p.$state === "revealed"
      ? "linear-gradient(160deg,#f3e7c8,#d9c893)"
      : "transparent"};
  box-shadow: ${(p) =>
    p.$state === "claimed" ? "none" : "inset 0 2px 6px rgba(0,0,0,.6)"};
  color: #241a08;
  &:hover:not(:disabled) { transform: ${(p) => (p.$state === "hidden" ? "scale(1.06)" : "none")}; }
  &:disabled { cursor: default; }
`;

const Seam = styled.div`
  position: absolute; top: 0; bottom: 0; width: 2px;
  background: linear-gradient(180deg, transparent, rgba(201,162,39,.55), transparent);
  pointer-events: none;
`;

const Score = styled.div<{ $active: boolean }>`
  display: flex; align-items: baseline; gap: 7px;
  padding: 6px 11px; border-radius: 9px;
  border: 1px solid ${(p) => (p.$active ? "var(--gold,#c9a227)" : "rgba(255,255,255,.12)")};
  background: ${(p) => (p.$active ? "rgba(201,162,39,.12)" : "transparent")};
  font-size: 13px;
  b { font-size: 16px; color: var(--gold-light,#f0c040); }
`;

const Note = styled.p`
  margin: 0; font-size: 13px; line-height: 1.6; color: var(--text-muted,#a99f86);
  min-height: 2.6em;
`;

const Banner = styled.div`
  padding: 12px 14px; border-radius: 10px; font-size: 14px;
  border: 1px solid rgba(201,162,39,.45); background: rgba(201,162,39,.1);
`;

type Setup = { size: BoardSize; players: string[] };

const PRESETS: { label: string; players: string[] }[] = [
  { label: "Solo", players: ["You"] },
  { label: "2 players", players: ["Player 1", "Player 2"] },
  { label: "3 players", players: ["Player 1", "Player 2", "Player 3"] },
  { label: "4 players", players: ["Player 1", "Player 2", "Player 3", "Player 4"] },
];

export default function MindSphereBoard() {
  const [setup, setSetup] = useState<Setup>({ size: "hemisphere", players: PRESETS[0].players });
  const [state, setState] = useState<GameState | null>(null);
  const [offset, setOffset] = useState(0);
  const [message, setMessage] = useState("");
  const [startedAt, setStartedAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const peekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const newGame = useCallback((s: Setup) => {
    if (peekTimer.current) clearTimeout(peekTimer.current);
    setState(deal({ size: s.size, players: s.players }));
    setOffset(0);
    setMessage("");
    setStartedAt(Date.now());
    setElapsed(0);
  }, []);

  // Deal on mount so the page is never an empty frame. Seeded from the
  // clock inside the engine, which keeps this component pure of policy.
  useEffect(() => { newGame(setup); /* eslint-disable-next-line */ }, []);

  const result = state ? outcome(state) : { kind: "ongoing" as const };

  useEffect(() => {
    if (!state || result.kind !== "ongoing") return;
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(t);
  }, [state, result.kind, startedAt]);

  // §4.4: the peek window runs itself, and the player may cut it short.
  useEffect(() => {
    if (!state || state.phase !== "resolving") return;
    peekTimer.current = setTimeout(() => {
      setState((s) => (s && s.phase === "resolving" ? resolve(s) : s));
    }, PEEK_MS);
    return () => { if (peekTimer.current) clearTimeout(peekTimer.current); };
  }, [state]);

  const onLift = useCallback((id: string) => {
    setState((s) => {
      if (!s) return s;
      const why = liftBlocker(s, id);
      if (why) { setMessage(why); return s; }
      setMessage("");
      return lift(s, id);
    });
  }, []);

  const continueNow = useCallback(() => {
    if (peekTimer.current) clearTimeout(peekTimer.current);
    setState((s) => (s ? resolve(s) : s));
  }, []);

  const rotate = useCallback((by: number) => {
    setOffset((o) => (o + by + COLS) % COLS);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") rotate(-1);
      if (e.key === "ArrowRight") rotate(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rotate]);

  /** §5: the visible window onto the cylinder, wrapping at the seam. */
  const visibleCols = useMemo(
    () => Array.from({ length: WINDOW_COLS }, (_, i) => ((offset + i) % COLS) + 1),
    [offset],
  );

  const rows = useMemo(() => {
    if (!state) return [];
    const [lo, hi] = SIZE_ROWS[state.size];
    const byKey = new Map(state.sockets.map((s) => [`${s.col}:${s.row}`, s]));
    // Top row first, so the sphere reads the way it is drawn.
    const out: { row: number; cells: (Socket | null)[] }[] = [];
    for (let row = hi; row >= lo; row--) {
      out.push({ row, cells: visibleCols.map((col) => byKey.get(`${col}:${row}`) ?? null) });
    }
    return out;
  }, [state, visibleCols]);

  if (!state) return <Wrap><Note>Dealing the sphere…</Note></Wrap>;

  const solo = state.players.length === 1;
  const seamAt = visibleCols.indexOf(1);

  return (
    <Wrap>
      <Bar>
        <Controls>
          {state.players.map((p, i) => (
            <Score key={p.name} $active={i === state.toMove && result.kind === "ongoing"}>
              {p.name}<b>{p.pairs}</b>
            </Score>
          ))}
        </Controls>
        <Controls>
          <Select
            value={state.size}
            onChange={(e) => {
              const size = e.target.value as BoardSize;
              setSetup((s) => ({ ...s, size }));
              newGame({ ...setup, size });
            }}
            aria-label="Board size"
          >
            {(Object.keys(SIZE_LABEL) as BoardSize[]).map((k) => (
              <option key={k} value={k}>{SIZE_LABEL[k]}</option>
            ))}
          </Select>
          <Select
            value={String(state.players.length)}
            onChange={(e) => {
              const players = PRESETS[Number(e.target.value) - 1].players;
              setSetup((s) => ({ ...s, players }));
              newGame({ ...setup, players });
            }}
            aria-label="Players"
          >
            {PRESETS.map((p, i) => (
              <option key={p.label} value={String(i + 1)}>{p.label}</option>
            ))}
          </Select>
          <Btn onClick={() => newGame(setup)}>New game</Btn>
        </Controls>
      </Bar>

      <Sphere>
        {seamAt > 0 && <Seam style={{ left: `calc(${(seamAt / WINDOW_COLS) * 100}% + 7px)` }} />}
        <Rows $cols={WINDOW_COLS}>
          {rows.map(({ row, cells }) =>
            cells.map((socket, i) =>
              socket ? (
                <Hole
                  key={socket.id}
                  $state={socket.state}
                  $dim={state.phase === "resolving" && !state.lifted.includes(socket.id)}
                  disabled={socket.state === "claimed" || result.kind !== "ongoing"}
                  onClick={() => onLift(socket.id)}
                  aria-label={
                    socket.state === "hidden"
                      ? `Covered socket, column ${socket.col}, row ${socket.row}`
                      : `${socket.symbol}, column ${socket.col}, row ${socket.row}`
                  }
                >
                  {socket.state !== "hidden" && (GLYPH[socket.symbol] ?? "●")}
                </Hole>
              ) : (
                <div key={`gap-${row}-${i}`} aria-hidden />
              ),
            ),
          )}
        </Rows>
      </Sphere>

      <Bar>
        <Controls>
          <Btn onClick={() => rotate(-1)} aria-label="Rotate the sphere left">← Rotate</Btn>
          <Btn onClick={() => rotate(1)} aria-label="Rotate the sphere right">Rotate →</Btn>
          <span style={{ fontSize: 12.5, color: "var(--text-muted,#a99f86)" }}>
            Showing {WINDOW_COLS} of {COLS} columns — the far side is behind the sphere
          </span>
        </Controls>
        {state.phase === "resolving" && (
          <Btn $primary onClick={continueNow}>Cover them</Btn>
        )}
      </Bar>

      {result.kind === "win" ? (
        <Banner role="status">
          {solo ? (
            <>
              Solved in <b>{state.lifts}</b> lifts
              {wastedLifts(state) === 0
                ? " — a perfect game, every socket lifted exactly once."
                : `, ${wastedLifts(state)} more than the perfect ${perfectLifts(state.size)}.`}{" "}
              {elapsed}s.
            </>
          ) : result.winners.length > 1 ? (
            <>
              A shared win on {result.pairs} pairs:{" "}
              <b>{result.winners.map((i) => state.players[i].name).join(" and ")}</b>.
            </>
          ) : (
            <><b>{state.players[result.winners[0]].name}</b> wins with {result.pairs} pairs.</>
          )}
        </Banner>
      ) : (
        <Note role="status">
          {message ? (
            message
          ) : state.phase === "resolving" ? (
            "No match. Remember where they were — they cover again in a moment."
          ) : state.lifted.length === 1 ? (
            "Now find its partner, anywhere on the sphere."
          ) : solo ? (
            `${pairsRemaining(state)} pairs left · ${state.lifts} lifts · ${elapsed}s`
          ) : (
            `${state.players[state.toMove].name} to lift · ${pairsRemaining(state)} pairs left`
          )}
        </Note>
      )}
    </Wrap>
  );
}
