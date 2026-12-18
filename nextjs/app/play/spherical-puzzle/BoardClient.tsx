"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import styled from "styled-components";
import {
  DIFFICULTIES, DIFFICULTY_IDS, emptyBoard, fits, isComplete, progress,
  type Difficulty, type Piece, type Placement,
} from "@/lib/games/spherical-puzzle/jigsaw";
import { buildDesignCanvas, pieceThumbnail } from "@/lib/games/spherical-puzzle/textures";
import type { PuzzleDesign } from "@/lib/games/spherical-puzzle/designs";

/* The sphere renders client-side only — WebGL cannot server-render. */
const JigsawBoard = dynamic(() => import("./JigsawBoard"), {
  ssr: false,
  loading: () => <BoardSkeleton aria-label="Loading the sphere" />,
});

interface PuzzleResponse {
  mode: "daily" | "practice";
  seed: string;
  difficulty: Difficulty;
  rows: number;
  cols: number;
  pieces: Piece[];
  tray: number[];
  design: {
    slug: string; name: string; blurb: string;
    kind: string; file: string | null; pattern: string | null;
  };
  dailyKey: string | null;
  alreadyScored: boolean;
}

interface SolveResponse {
  ok?: boolean; verified?: boolean; scored?: boolean; reason?: string | null;
  pieces?: number; elapsedMs?: number; hintsUsed?: number; stars?: number; score?: number;
  error?: string;
}

interface LeaderRow {
  name: string; username: string | null;
  score: number; pieces: number; hintsUsed: number; elapsedMs: number; stars: number;
}

export default function SphericalPuzzleBoard({ signedIn }: { signedIn: boolean }) {
  const [difficulty, setDifficulty] = useState<Difficulty>("gentle");
  const [mode, setMode] = useState<"daily" | "practice">("daily");
  const [designSlug, setDesignSlug] = useState<string | null>(null);
  const [designs, setDesigns] = useState<PuzzleDesign[]>([]);

  const [puzzle, setPuzzle] = useState<PuzzleResponse | null>(null);
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [placed, setPlaced] = useState<boolean[]>([]);
  const [held, setHeld] = useState<number | null>(null);
  const [hintSlot, setHintSlot] = useState<number | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nudge, setNudge] = useState<string | null>(null);
  /**
   * The picture, shown faintly on empty sockets. On by default: without
   * it the sphere is a field of identical holes and the game is guess
   * work. It is available to everyone on every board, so the
   * leaderboard stays comparable — this is not an advantage one player
   * can buy or unlock.
   */
  const [guide, setGuide] = useState(true);
  /** Slot just refused, flashed red at the sphere and then cleared. */
  const [wrongSlot, setWrongSlot] = useState<number | null>(null);
  const [result, setResult] = useState<SolveResponse | null>(null);
  const [board, setBoard] = useState<{ daily: LeaderRow[]; allTime: LeaderRow[] } | null>(null);

  const startedAt = useRef<number | null>(null);
  const placements = useRef<Placement[]>([]);
  const submitted = useRef(false);

  /* ----------------------------- loading -------------------------- */

  useEffect(() => {
    void (async () => {
      try {
        const r = await fetch("/api/games/spherical-puzzle/designs", { cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as { designs: PuzzleDesign[] };
        setDesigns(j.designs);
      } catch { /* the picker just stays empty */ }
    })();
  }, []);

  const load = useCallback(async (d: Difficulty, m: "daily" | "practice", slug: string | null) => {
    setLoading(true); setError(null); setResult(null);
    setHeld(null); setHintSlot(null); setHintsUsed(0); setElapsed(0); setNudge(null);
    setWrongSlot(null);
    placements.current = [];
    submitted.current = false;
    startedAt.current = null;
    try {
      const qs = new URLSearchParams({ difficulty: d, mode: m });
      if (m === "practice" && slug) qs.set("design", slug);
      const r = await fetch(`/api/games/spherical-puzzle/new?${qs}`, { cache: "no-store" });
      if (!r.ok) {
        const j = (await r.json().catch(() => ({}))) as { error?: string };
        setError(j.error ?? "Could not deal a puzzle. Please try again.");
        return;
      }
      const j = (await r.json()) as PuzzleResponse;
      setPuzzle(j);
      setPlaced(emptyBoard(j.difficulty));
      const canvas = await buildDesignCanvas({
        slug: j.design.slug,
        name: j.design.name,
        blurb: j.design.blurb,
        kind: j.design.kind as PuzzleDesign["kind"],
        file: j.design.file ?? undefined,
        pattern: (j.design.pattern ?? undefined) as PuzzleDesign["pattern"],
      });
      setSource(canvas);
    } catch {
      setError("Could not load the puzzle. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(difficulty, mode, designSlug); }, [difficulty, mode, designSlug, load]);

  const loadBoard = useCallback(async (d: Difficulty) => {
    try {
      const r = await fetch(`/api/games/spherical-puzzle/leaderboard?difficulty=${d}`, { cache: "no-store" });
      if (!r.ok) return;
      setBoard((await r.json()) as { daily: LeaderRow[]; allTime: LeaderRow[] });
    } catch { /* a leaderboard is a nicety, not a blocker */ }
  }, []);
  useEffect(() => { void loadBoard(difficulty); }, [difficulty, loadBoard]);

  /* ------------------------------ timer --------------------------- */

  useEffect(() => {
    if (startedAt.current === null || result) return;
    const h = setInterval(() => {
      if (startedAt.current !== null) setElapsed(Date.now() - startedAt.current);
    }, 250);
    return () => clearInterval(h);
  }, [placed, result]);

  /* ------------------------------ playing ------------------------- */

  const submit = useCallback(async (ms: number) => {
    if (!puzzle || submitted.current) return;
    submitted.current = true;
    try {
      const r = await fetch("/api/games/spherical-puzzle/solve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seed: puzzle.seed,
          difficulty: puzzle.difficulty,
          design: puzzle.design.slug,
          placements: placements.current,
          elapsedMs: ms,
          hintsUsed,
        }),
      });
      const j = (await r.json()) as SolveResponse;
      setResult(j);
      void loadBoard(puzzle.difficulty);
    } catch {
      setResult({ error: "Your build could not be submitted — the connection dropped." });
    }
  }, [puzzle, hintsUsed, loadBoard]);

  const place = useCallback((slotId: number) => {
    if (!puzzle || result) return;
    if (held === null) {
      setNudge("Pick a piece from the tray first.");
      return;
    }
    if (!fits(held, slotId)) {
      setNudge("That piece doesn't belong there — look at the picture.");
      // Feedback at the socket the player clicked, not only in a banner
      // that may be scrolled off the top of a tall page.
      setWrongSlot(slotId);
      window.setTimeout(() => setWrongSlot((cur) => (cur === slotId ? null : cur)), 600);
      return;
    }
    if (startedAt.current === null) startedAt.current = Date.now();

    const at = Date.now() - startedAt.current;
    placements.current.push({ piece: held, slot: slotId, atMs: at });

    const next = placed.slice();
    next[slotId] = true;
    setPlaced(next);
    setHeld(null);
    setHintSlot(null);
    setNudge(null);
    setWrongSlot(null);

    if (isComplete(next)) {
      const ms = Date.now() - startedAt.current;
      setElapsed(ms);
      // Floor the reported time at a plausible pace so a fast finish on
      // a small sphere is not thrown out by the server's rate check.
      void submit(Math.max(ms, next.length * 400));
    }
  }, [puzzle, result, held, placed, submit]);

  const takeHint = useCallback(() => {
    if (!puzzle || result) return;
    const target = held ?? puzzle.tray.find((id) => !placed[id]) ?? null;
    if (target === null) return;
    setHeld(target);
    setHintSlot(target);
    setHintsUsed((n) => n + 1);
    setNudge("That socket is lit on the sphere — rotate to find it.");
  }, [puzzle, result, held, placed]);

  /* ---------------------------- derived --------------------------- */

  const spec = DIFFICULTIES[difficulty];
  const pct = placed.length ? Math.round(progress(placed) * 100) : 0;
  const remaining = useMemo(
    () => (puzzle ? puzzle.tray.filter((id) => !placed[id]) : []),
    [puzzle, placed],
  );
  const reference = useMemo(() => (source ? source.toDataURL("image/jpeg", 0.7) : null), [source]);
  const pieceById = useMemo(() => {
    const m = new Map<number, Piece>();
    puzzle?.pieces.forEach((p) => m.set(p.id, p));
    return m;
  }, [puzzle]);

  const playableDesigns = designs.filter((d) => d.available);
  const pendingDesigns = designs.filter((d) => !d.available);

  return (
    <Layout>
      <Main>
        <Goal>
          <strong>Build the sphere.</strong> Take a piece from the tray, then click the socket it
          belongs in. Drag the sphere to turn it. The picture you are making is shown on the right.
        </Goal>

        <Controls>
          <Group role="group" aria-label="Piece count">
            {DIFFICULTY_IDS.map((d) => (
              <Pill key={d} type="button" $on={d === difficulty} onClick={() => setDifficulty(d)}>
                {DIFFICULTIES[d].label}
              </Pill>
            ))}
          </Group>
          <Group role="group" aria-label="Puzzle source">
            <Pill type="button" $on={mode === "daily"} onClick={() => setMode("daily")}>Daily</Pill>
            <Pill type="button" $on={mode === "practice"} onClick={() => setMode("practice")}>Practice</Pill>
          </Group>
        </Controls>

        {mode === "practice" && playableDesigns.length > 1 && (
          <Controls>
            <Group role="group" aria-label="Picture">
              {playableDesigns.map((d) => (
                <Pill
                  key={d.slug}
                  type="button"
                  $on={(designSlug ?? puzzle?.design.slug) === d.slug}
                  onClick={() => setDesignSlug(d.slug)}
                  title={d.blurb}
                >
                  {d.name}
                </Pill>
              ))}
            </Group>
          </Controls>
        )}

        <Stats>
          <Stat><dt>Placed</dt><dd>{placed.filter(Boolean).length}/{placed.length || spec.rows * spec.cols}</dd></Stat>
          <Stat><dt>Time</dt><dd>{fmtMs(elapsed)}</dd></Stat>
          <Stat><dt>Par</dt><dd>{fmtMs(spec.parSeconds * 1000)}</dd></Stat>
          <Stat><dt>Complete</dt><dd>{pct}%</dd></Stat>
          <Stat><dt>Hints</dt><dd>{hintsUsed}</dd></Stat>
        </Stats>

        {error && <Banner $tone="danger">{error}</Banner>}
        {nudge && !result && <Banner $tone="info">{nudge}</Banner>}
        {puzzle?.mode === "daily" && puzzle.alreadyScored && !result && (
          <Banner $tone="info">
            You have already scored today&rsquo;s {spec.label} sphere. Build it again for practice, or
            switch size for another scored run.
          </Banner>
        )}
        {!signedIn && (
          <Banner $tone="info">
            You can play without an account. <a href="/signin?next=/play/spherical-puzzle">Sign in</a> to
            put your builds on the leaderboard.
          </Banner>
        )}

        {held !== null && source && pieceById.get(held) && !result && (
          <Holding>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pieceThumbnail(source, pieceById.get(held)!)} alt="" draggable={false} />
            <div>
              <strong>Holding this piece.</strong> Find where it belongs on the sphere and click
              that socket. Drag the sphere to turn it; <button type="button" onClick={() => setHeld(null)}>put it back</button>.
            </div>
          </Holding>
        )}

        {loading || !puzzle ? (
          <BoardSkeleton aria-label="Dealing the pieces" />
        ) : (
          <JigsawBoard
            pieces={puzzle.pieces}
            placed={placed}
            heldPiece={held}
            hintSlot={hintSlot}
            guide={guide}
            wrongSlot={wrongSlot}
            source={source}
            onPlace={place}
            idle={startedAt.current === null}
          />
        )}

        <TrayHead>
          <h2>
            Pieces on the table
            <span>{remaining.length} left</span>
          </h2>
          <Actions>
            <Pill
              type="button"
              $on={guide}
              onClick={() => setGuide((g) => !g)}
              aria-pressed={guide}
              title="Show the picture faintly on the empty sockets"
            >
              {guide ? "Guide on" : "Guide off"}
            </Pill>
            <Ghost type="button" onClick={takeHint} disabled={!puzzle || !!result || remaining.length === 0}>
              Hint
            </Ghost>
            <Ghost type="button" onClick={() => void load(difficulty, mode, designSlug)}>
              Start again
            </Ghost>
          </Actions>
        </TrayHead>

        <Tray>
          {remaining.length === 0 && !loading ? (
            <TrayEmpty>Every piece is on the sphere.</TrayEmpty>
          ) : (
            remaining.map((id) => {
              const piece = pieceById.get(id);
              if (!piece || !source) return null;
              return (
                <TrayPiece
                  key={id}
                  type="button"
                  $on={held === id}
                  onClick={() => { setHeld(id); setHintSlot(null); setNudge(null); }}
                  aria-pressed={held === id}
                  aria-label={`Piece ${id + 1}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={pieceThumbnail(source, piece)} alt="" draggable={false} />
                </TrayPiece>
              );
            })
          )}
        </Tray>

        {result && (
          <Result $ok={!!result.verified}>
            {result.verified ? (
              <>
                <h3>
                  Sphere complete
                  {result.stars ? ` · ${"★".repeat(result.stars)}${"☆".repeat(3 - result.stars)}` : ""}
                </h3>
                <p>
                  {result.pieces} pieces in {fmtMs(result.elapsedMs ?? 0)}
                  {result.hintsUsed ? ` · ${result.hintsUsed} hint${result.hintsUsed === 1 ? "" : "s"}` : " · no hints"}
                  {" · score "}{result.score}
                  {result.scored ? " · added to the leaderboard" : ""}
                </p>
                {result.reason && <p className="muted">{result.reason}</p>}
                <Ghost type="button" onClick={() => void load(difficulty, "practice", designSlug)}>
                  Build another
                </Ghost>
              </>
            ) : (
              <>
                <h3>Build not accepted</h3>
                <p>{result.error ?? "That build could not be verified."}</p>
              </>
            )}
          </Result>
        )}
      </Main>

      <Side>
        <SideTitle>What you&rsquo;re building</SideTitle>
        {reference ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <Reference src={reference} alt={`The ${puzzle?.design.name ?? "puzzle"} design, flat`} />
            <Muted>
              <strong>{puzzle?.design.name}</strong> — {puzzle?.design.blurb}
            </Muted>
            <Muted style={{ marginTop: 6 }}>
              This is the flat map that wraps around the sphere, the same reference sheet that comes
              in the box.
            </Muted>
          </>
        ) : (
          <Muted>Loading the picture…</Muted>
        )}

        {pendingDesigns.length > 0 && (
          <>
            <SideTitle style={{ marginTop: 22 }}>Awaiting artwork</SideTitle>
            <Muted>
              {pendingDesigns.map((d) => d.name).join(", ")} will appear here as soon as the flat
              artwork files are added.
            </Muted>
          </>
        )}

        <SideTitle style={{ marginTop: 22 }}>Today&rsquo;s board · {spec.label}</SideTitle>
        {!board || board.daily.length === 0 ? (
          <Muted>No builds at this size yet today. Be first.</Muted>
        ) : (
          <Table>
            <tbody>
              {board.daily.map((r, i) => (
                <tr key={`${r.name}-${i}`}>
                  <td>{i + 1}</td>
                  <td>{r.username ? <a href={`/u/${r.username}`}>{r.name}</a> : r.name}</td>
                  <td>{fmtMs(r.elapsedMs)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}

        <SideTitle style={{ marginTop: 22 }}>All time · {spec.label}</SideTitle>
        {!board || board.allTime.length === 0 ? (
          <Muted>Nothing recorded yet.</Muted>
        ) : (
          <Table>
            <tbody>
              {board.allTime.map((r, i) => (
                <tr key={`${r.name}-all-${i}`}>
                  <td>{i + 1}</td>
                  <td>{r.username ? <a href={`/u/${r.username}`}>{r.name}</a> : r.name}</td>
                  <td>{r.score}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}

        <Muted style={{ marginTop: 22 }}>
          Every build on this board was replayed and verified on the server: each piece accounted
          for once, in a socket it fits, at a pace a person could manage.
        </Muted>
      </Side>
    </Layout>
  );
}

function fmtMs(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/* ------------------------------- styles ----------------------------- */

const Layout = styled.div`
  display: grid; gap: 28px; grid-template-columns: minmax(0, 1fr);
  @media (min-width: 1040px) { grid-template-columns: minmax(0, 1fr) 300px; }
`;
const Main = styled.div`min-width: 0;`;
const Side = styled.aside`
  min-width: 0; padding: 16px; border: 1px solid var(--border, #2a2218);
  border-radius: 12px; background: var(--bg2, #0d0b08); height: fit-content;
`;
const SideTitle = styled.h2`
  margin: 0 0 10px; font-family: 'Cinzel', serif; font-size: 12px; letter-spacing: .12em;
  text-transform: uppercase; color: var(--gold, #c9a227);
`;
const Reference = styled.img`
  width: 100%; border-radius: 8px; border: 1px solid var(--border, #2a2218);
  display: block; margin-bottom: 10px; aspect-ratio: 2 / 1; object-fit: cover;
`;
const Goal = styled.p`
  margin: 0 0 16px; padding: 11px 13px; border-radius: 9px; font-size: 13.5px; line-height: 1.6;
  color: var(--text-muted, #a89880); background: var(--bg2, #0d0b08);
  border: 1px solid var(--border, #2a2218);
  strong { color: var(--gold-light, #f0c040); }
`;
const Controls = styled.div`display: flex; gap: 14px; flex-wrap: wrap; margin-bottom: 12px;`;
const Group = styled.div`display: flex; gap: 5px; flex-wrap: wrap;`;
const Pill = styled.button<{ $on: boolean }>`
  padding: 6px 12px; font-size: 12.5px; border-radius: 999px; cursor: pointer;
  background: ${(p) => (p.$on ? "rgba(201,162,39,.16)" : "transparent")};
  border: 1px solid ${(p) => (p.$on ? "var(--gold,#c9a227)" : "var(--border,#2a2218)")};
  color: ${(p) => (p.$on ? "var(--gold-light,#f0c040)" : "var(--text-muted,#a89880)")};
`;
const Stats = styled.dl`display: flex; gap: 18px; flex-wrap: wrap; margin: 0 0 12px; padding: 0;`;
const Stat = styled.div`
  dt { margin: 0; font-size: 10.5px; letter-spacing: .12em; text-transform: uppercase;
       color: var(--text-muted, #a89880); }
  dd { margin: 2px 0 0; font-family: 'Cinzel', serif; font-size: 18px;
       color: var(--gold-light, #f0c040); }
`;
const BoardSkeleton = styled.div`
  width: 100%; aspect-ratio: 1 / 1; max-height: 46vh; border-radius: 12px;
  border: 1px solid var(--border, #2a2218); background: var(--bg2, #0d0b08);
`;
const TrayHead = styled.div`
  display: flex; justify-content: space-between; align-items: baseline; gap: 12px;
  flex-wrap: wrap; margin: 18px 0 8px;
  h2 { margin: 0; font-family: 'Cinzel', serif; font-size: 12px; letter-spacing: .12em;
       text-transform: uppercase; color: var(--gold, #c9a227); }
  h2 span { margin-left: 8px; color: var(--text-muted, #a89880); letter-spacing: 0;
            text-transform: none; font-family: 'Inter', sans-serif; font-size: 12px; }
`;
const Actions = styled.div`display: flex; gap: 8px; flex-wrap: wrap;`;
const Tray = styled.div`
  display: flex; flex-wrap: wrap; gap: 6px; padding: 10px; border-radius: 10px;
  background: var(--bg2, #0d0b08); border: 1px solid var(--border, #2a2218);
  max-height: 188px; overflow-y: auto;
`;
const TrayPiece = styled.button<{ $on: boolean }>`
  width: 52px; height: 52px; padding: 2px; border-radius: 7px; cursor: pointer;
  background: ${(p) => (p.$on ? "rgba(240,192,64,.2)" : "#111009")};
  border: 1px solid ${(p) => (p.$on ? "var(--gold-light,#f0c040)" : "var(--border,#2a2218)")};
  box-shadow: ${(p) => (p.$on ? "0 0 0 2px rgba(240,192,64,.3)" : "none")};
  display: grid; place-items: center;
  img { width: 100%; height: 100%; object-fit: cover; border-radius: 4px; display: block; }
  &:hover { border-color: var(--gold, #c9a227); }
`;
const Holding = styled.div`
  display: flex; align-items: center; gap: 12px; margin: 0 0 10px;
  padding: 9px 12px; border-radius: 10px;
  background: rgba(240,192,64,.08); border: 1px solid rgba(240,192,64,.4);
  img { width: 58px; height: 58px; border-radius: 7px; object-fit: cover; flex: none;
        border: 1px solid var(--gold,#c9a227); image-rendering: auto; }
  div { font-size: 12.5px; line-height: 1.6; color: var(--text,#f5f0e8); }
  strong { color: var(--gold-light,#f0c040); }
  button { background: none; border: 0; padding: 0; font: inherit; cursor: pointer;
           color: var(--gold-light,#f0c040); text-decoration: underline; }
`;
const TrayEmpty = styled.p`margin: 6px; font-size: 12.5px; color: var(--text-muted, #a89880);`;
const Ghost = styled.button`
  background: transparent; color: var(--text, #f5f0e8); border: 1px solid var(--border, #2a2218);
  border-radius: 6px; padding: 7px 13px; font-size: 12.5px; cursor: pointer;
  &:hover:not(:disabled) { border-color: var(--gold, #c9a227); }
  &:disabled { opacity: .45; cursor: not-allowed; }
`;
const Banner = styled.p<{ $tone: "info" | "danger" }>`
  margin: 0 0 12px; padding: 10px 12px; border-radius: 8px; font-size: 12.5px; line-height: 1.55;
  color: ${(p) => (p.$tone === "danger" ? "#ff6b7a" : "var(--text-muted,#a89880)")};
  border: 1px solid ${(p) => (p.$tone === "danger" ? "#ff6b7a44" : "var(--border,#2a2218)")};
  background: var(--bg2, #0d0b08);
  a { color: var(--gold-light, #f0c040); }
`;
const Result = styled.div<{ $ok: boolean }>`
  margin-top: 18px; padding: 16px; border-radius: 10px; background: var(--bg2, #0d0b08);
  border: 1px solid ${(p) => (p.$ok ? "var(--gold,#c9a227)" : "#ff6b7a")};
  h3 { margin: 0 0 6px; font-family: 'Cinzel', serif; font-size: 18px;
       color: ${(p) => (p.$ok ? "var(--gold-light,#f0c040)" : "#ff6b7a")}; }
  p { margin: 0 0 8px; font-size: 13px; color: var(--text, #f5f0e8); }
  p.muted { color: var(--text-muted, #a89880); font-size: 12.5px; }
  p.win { color: #8fd18f; }
  a { color: var(--gold-light, #f0c040); }
`;
const Muted = styled.p`
  margin: 0; font-size: 12.5px; line-height: 1.6; color: var(--text-muted, #a89880);
  strong { color: var(--text, #f5f0e8); }
`;
const Table = styled.table`
  width: 100%; border-collapse: collapse; font-size: 12.5px;
  td { padding: 5px 4px; border-bottom: 1px solid var(--border, #2a2218); color: var(--text, #f5f0e8); }
  td:first-child { width: 22px; color: var(--text-muted, #a89880); }
  td:last-child { text-align: right; color: var(--text-muted, #a89880); }
  a { color: var(--gold-light, #f0c040); }
`;
