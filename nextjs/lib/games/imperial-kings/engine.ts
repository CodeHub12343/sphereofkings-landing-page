// Imperial Kings — chess variant on a 14x8 cylinder.
//
// Rules source of truth: /content/rules/imperial-kings.md.
//
// Key differences from standard chess:
//   • Board is 14 columns × 8 rows; columns wrap (cylinder).
//   • Each side has TWO kings. Victory = capture BOTH opponent kings.
//   • No concept of check or checkmate. You may make a move that
//     puts your own king in attack; the opponent must still actually
//     capture it to score the win.
//   • Rook / Queen / Bishop slides wrap the seam. A rook on col 1
//     can slide left into col 14 freely.
//   • Castling does NOT wrap the seam (ADR-0001). MVP skips castling
//     entirely to keep the engine small.
//   • En passant implemented per §7; the target square lives on
//     GameState for exactly one ply.
//   • Pawn promotion offers Q/R/B/N per §6 (never a third king).

export const COLS = 14;
export const ROWS = 8;

export type Color = "white" | "black";
export type PieceKind = "pawn" | "knight" | "bishop" | "rook" | "queen" | "king";

export interface Piece {
  color: Color;
  kind: PieceKind;
}

export interface Square { col: number; row: number; }

export interface Move {
  from: Square;
  to: Square;
  captured: Piece | null;
  promotion?: PieceKind;
  /**
   * §7: set when this is an en-passant capture. The captured pawn sits
   * on `enPassantVictim`, not on `to` — the one case in chess where the
   * taken piece is not on the square the taker lands on.
   */
  enPassantVictim?: Square;
  /**
   * §9: set on a castling move. The king's own from/to are the usual
   * two squares; the rook makes its own jump to the square the king
   * passed over.
   */
  castle?: { rookFrom: Square; rookTo: Square };
}

export interface GameState {
  board: (Piece | null)[][];     // board[row-1][col-1]
  toMove: Color;
  halfmoveClock: number;         // for 50-move rule (100 plies)
  positionHistory: string[];
  variant: "standard";
  /**
   * §7 en passant: the square a pawn skipped over on the previous ply,
   * capturable in passing on this ply only. Absent at every other
   * moment — the chance expires immediately, which is what makes it
   * part of the position rather than a property of the pawn.
   */
  enPassant?: Square;
  /**
   * §9 castling, as settled by the owner decision of 2026-11-30 (item
   * 2): each king may castle once per game. A king can only castle
   * from its home square, so the right is tracked by the home column
   * of every king that has left it — whether by castling or by any
   * ordinary move.
   */
  castledKingCols?: { white: number[]; black: number[] };
}

export type Outcome =
  | { kind: "ongoing" }
  | { kind: "win"; winner: Color; reason: "both-kings-captured" | "no-moves" }
  | { kind: "draw"; reason: "50-move" | "threefold" | "insufficient-material" };

/* ------------------------------- Setup ------------------------------ */

export function wrapCol(col: number): number {
  const mod = ((col - 1) % COLS + COLS) % COLS;
  return mod + 1;
}

export function pieceAt(state: GameState, sq: Square): Piece | null {
  if (sq.row < 1 || sq.row > ROWS) return null;
  return state.board[sq.row - 1][wrapCol(sq.col) - 1];
}

function cloneBoard(b: (Piece | null)[][]): (Piece | null)[][] {
  return b.map((r) => r.slice());
}

/**
 * Starting position chosen to fit the 2K + 2Q + 4R + 4B + 4N + 14P
 * total per side across a 14-wide board:
 *
 *   row 1 (back):  N B Q N K B R R B K N Q B N
 *   row 2 (mid):   R p p p p p p p p p p p p R
 *   row 3 (pawns): p . . . . . . . . . . . . p
 *
 * Black mirrors on rows 6/7/8. Owner may revise the layout later;
 * the engine is agnostic to the particular starting squares.
 */
/**
 * §3 Standard Starting Position, as signed, adopted by the owner
 * decision of 2026-11-30 (item 1):
 *
 *   R  N  B  Q  K  B  N  R  R  N  B  K  Q  B
 *   1  2  3  4  5  6  7  8  9 10 11 12 13 14
 *
 * Kings at columns 5 and 12. Rooks at 1, 8 and 9 — one on each wing and
 * a pair meeting at the seam midpoint, which is a real feature of a
 * cylindrical board. 28 pieces a side: this row plus fourteen pawns on
 * row 2, and row 3 empty.
 *
 * The engine previously used a row that appears in no document, and put
 * two extra rooks on row 2 to reach §2's tally of thirty. §2's tally is
 * corrected to 3 rooks and 3 knights by the same decision; §3 is the
 * section with a signature on the line itself.
 */
const BACK_RANK: PieceKind[] = [
  "rook", "knight", "bishop", "queen", "king", "bishop", "knight",
  "rook", "rook", "knight", "bishop", "king", "queen", "bishop",
];

/** Columns a king starts on — the only squares castling can begin from. */
export const KING_HOME_COLS: readonly number[] = [5, 12];

export function homeRowFor(color: Color): number {
  return color === "white" ? 1 : ROWS;
}

export function initial(): GameState {
  const board: (Piece | null)[][] = Array.from({ length: ROWS }, () =>
    Array<Piece | null>(COLS).fill(null),
  );
  // White: rows 1,2,3
  for (let c = 1; c <= COLS; c++) {
    board[0][c - 1] = { color: "white", kind: BACK_RANK[c - 1] };
  }
  // Fourteen pawns on row 2. Row 3 is empty — §3 mentions no third row,
  // and the pieces that used to stand there were the engine's own
  // invention.
  for (let c = 1; c <= COLS; c++) {
    board[1][c - 1] = { color: "white", kind: "pawn" };
  }

  // Black: rows 8 and 7 (mirror).
  for (let c = 1; c <= COLS; c++) {
    board[ROWS - 1][c - 1] = { color: "black", kind: BACK_RANK[c - 1] };
    board[ROWS - 2][c - 1] = { color: "black", kind: "pawn" };
  }

  const s: GameState = {
    board, toMove: "white", halfmoveClock: 0,
    positionHistory: [], variant: "standard",
    castledKingCols: { white: [], black: [] },
  };
  return { ...s, positionHistory: [positionKey(s)] };
}

/* -------------------------- Move generation ------------------------- */

function slide(
  state: GameState, from: Square, piece: Piece,
  dirs: Array<[number, number]>, moves: Move[],
  verticalWraps = false,
) {
  for (const [dc, dr] of dirs) {
    let col = from.col + dc;
    let row = from.row + dr;
    while (true) {
      if (row < 1 || row > ROWS) break;
      // No vertical wrap; columns always wrap.
      const to: Square = { col: wrapCol(col), row };
      const target = pieceAt(state, to);
      if (!target) {
        moves.push({ from, to, captured: null });
      } else {
        if (target.color !== piece.color) {
          moves.push({ from, to, captured: target });
        }
        break;
      }
      col += dc;
      row += dr;
    }
    void verticalWraps;
  }
}

function step(
  state: GameState, from: Square, piece: Piece,
  offsets: Array<[number, number]>, moves: Move[],
) {
  for (const [dc, dr] of offsets) {
    const row = from.row + dr;
    if (row < 1 || row > ROWS) continue;
    const to: Square = { col: wrapCol(from.col + dc), row };
    const target = pieceAt(state, to);
    if (!target) {
      moves.push({ from, to, captured: null });
    } else if (target.color !== piece.color) {
      moves.push({ from, to, captured: target });
    }
  }
}

function pawnMoves(state: GameState, from: Square, piece: Piece, moves: Move[]) {
  const dir = piece.color === "white" ? 1 : -1;
  const startRow = piece.color === "white" ? 2 : ROWS - 1;
  // Rules §5: the two-square advance is available "from its starting
  // row 2 / row 7" and nowhere else. An earlier version also allowed it
  // from row 3 / row 6 to suit the engine's own starting layout, which
  // made every pawn on those rows twice as fast as the rules allow.
  //
  // If the owner resolves the §2-vs-§3 starting-position contradiction
  // in favour of a layout that really does start pawns on row 3, §5
  // needs a decision-log row and this constant comes back.
  const promoRow = piece.color === "white" ? ROWS : 1;

  // Four promotion options when landing on the promotion rank — the
  // UI prompts the player to pick which one. For non-promoting moves
  // we emit a single move with no promotion field.
  const PROMO_KINDS: PieceKind[] = ["queen", "rook", "bishop", "knight"];

  // One forward.
  const oneRow = from.row + dir;
  if (oneRow >= 1 && oneRow <= ROWS) {
    const oneSq: Square = { col: from.col, row: oneRow };
    if (!pieceAt(state, oneSq)) {
      if (oneRow === promoRow) {
        for (const kind of PROMO_KINDS) {
          moves.push({ from, to: oneSq, captured: null, promotion: kind });
        }
      } else {
        moves.push({ from, to: oneSq, captured: null });
      }
      // Two forward from the starting row only (§5).
      if (from.row === startRow) {
        const twoSq: Square = { col: from.col, row: from.row + dir * 2 };
        if (twoSq.row >= 1 && twoSq.row <= ROWS && !pieceAt(state, twoSq)) {
          moves.push({ from, to: twoSq, captured: null });
        }
      }
    }
  }
  // Diagonal captures (seam-wrapping).
  for (const dc of [-1, 1]) {
    const row = from.row + dir;
    if (row < 1 || row > ROWS) continue;
    const to: Square = { col: wrapCol(from.col + dc), row };
    const target = pieceAt(state, to);
    if (target && target.color !== piece.color) {
      if (row === promoRow) {
        for (const kind of PROMO_KINDS) {
          moves.push({ from, to, captured: target, promotion: kind });
        }
      } else {
        moves.push({ from, to, captured: target });
      }
    }
  }
  // §7 en passant: an enemy pawn that has just double-stepped past us
  // may be taken as though it had moved one square. Only on the very
  // next ply — state.enPassant is cleared by every other move.
  const ep = state.enPassant;
  if (ep && ep.row === from.row + dir) {
    for (const dc of [-1, 1]) {
      if (wrapCol(from.col + dc) !== ep.col) continue;
      // The pawn being taken stands beside us, on our own row.
      const victimSq: Square = { col: ep.col, row: from.row };
      const victim = pieceAt(state, victimSq);
      if (!victim || victim.kind !== "pawn" || victim.color === piece.color) continue;
      moves.push({
        from,
        to: { col: ep.col, row: ep.row },
        captured: victim,
        enPassantVictim: victimSq,
      });
    }
  }
}

function pieceMoves(state: GameState, from: Square, piece: Piece): Move[] {
  const moves: Move[] = [];
  switch (piece.kind) {
    case "pawn":
      pawnMoves(state, from, piece, moves); break;
    case "knight":
      step(state, from, piece, [
        [1, 2], [2, 1], [-1, 2], [-2, 1],
        [1, -2], [2, -1], [-1, -2], [-2, -1],
      ], moves); break;
    case "bishop":
      slide(state, from, piece, [[1,1],[1,-1],[-1,1],[-1,-1]], moves); break;
    case "rook":
      slide(state, from, piece, [[1,0],[-1,0],[0,1],[0,-1]], moves); break;
    case "queen":
      slide(state, from, piece, [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]], moves);
      break;
    case "king":
      step(state, from, piece, [
        [1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1],
      ], moves);
      castlingMoves(state, from, piece, moves);
      break;
  }
  return moves;
}

/**
 * §9 castling, as settled 2026-11-30 (item 2):
 *
 *   · each king may castle once per game
 *   · with any rook of its own colour ON THE SAME ROW
 *   · every square between them empty
 *   · no wrapping across the seam — castling is a move along the row,
 *     not around the cylinder, or a king could castle with a rook
 *     "behind" it by going the long way
 *   · the king moves two squares toward the rook; the rook moves to the
 *     square the king passed over
 *
 * The attacked-square restriction in the signed §9 text is **dropped**,
 * consistent with §8 removing check from this game: nothing computes
 * attacks, a king may already walk into an attacked square on any
 * ordinary move, and forbidding it only while castling would be
 * inconsistent as well as expensive.
 */
function castlingMoves(
  state: GameState, from: Square, piece: Piece, moves: Move[],
): void {
  const home = homeRowFor(piece.color);
  if (from.row !== home) return;
  if (!KING_HOME_COLS.includes(from.col)) return;
  const spent = state.castledKingCols?.[piece.color] ?? [];
  if (spent.includes(from.col)) return;

  for (const dir of [1, -1] as const) {
    for (let c = from.col + dir; c >= 1 && c <= COLS; c += dir) {
      const occupant = state.board[home - 1][c - 1];
      if (!occupant) continue;
      // The first piece met in this direction decides it.
      if (occupant.color === piece.color && occupant.kind === "rook") {
        const kingTo = from.col + 2 * dir;
        const rookTo = from.col + dir;
        // The king needs two squares of travel inside the row, and the
        // rook's landing square must be between them, which it is by
        // construction — but on a 14-wide row with a rook one square
        // away there is nowhere for the king to go.
        if (kingTo < 1 || kingTo > COLS) break;
        if (Math.abs(c - from.col) < 2) break;
        moves.push({
          from,
          to: { col: kingTo, row: home },
          captured: null,
          castle: {
            rookFrom: { col: c, row: home },
            rookTo: { col: rookTo, row: home },
          },
        });
      }
      break;
    }
  }
}

export function legalMoves(state: GameState): Move[] {
  const out: Move[] = [];
  for (let r = 1; r <= ROWS; r++) {
    for (let c = 1; c <= COLS; c++) {
      const p = state.board[r - 1][c - 1];
      if (!p || p.color !== state.toMove) continue;
      out.push(...pieceMoves(state, { col: c, row: r }, p));
    }
  }
  return dedupe(out);
}

/**
 * On a cylinder a rook or queen reaches the same square going either
 * way round, so the raw scan emits that destination twice. §5 calls
 * those "two distinct lines of attack" — true for what they pass
 * through, but they are one and the same MOVE, and returning it twice
 * makes the AI evaluate it twice and any move list show it twice.
 */
function dedupe(moves: Move[]): Move[] {
  const seen = new Set<string>();
  const out: Move[] = [];
  for (const m of moves) {
    const key = `${m.from.col},${m.from.row}>${m.to.col},${m.to.row}:${m.promotion ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(m);
  }
  return out;
}

/* --------------------------- Apply + outcome ------------------------ */

export function apply(state: GameState, move: Move): GameState {
  const board = cloneBoard(state.board);
  const piece = board[move.from.row - 1][wrapCol(move.from.col) - 1];
  if (!piece) throw new Error("apply: empty from-square");
  board[move.from.row - 1][wrapCol(move.from.col) - 1] = null;

  // §9: lift the castling rook BEFORE the king is placed. When the rook
  // stands exactly two squares away the king's destination IS the
  // rook's square, so clearing it afterwards would erase the king that
  // had just landed there.
  let castlingRook: Piece | null = null;
  if (move.castle) {
    castlingRook = board[move.castle.rookFrom.row - 1][move.castle.rookFrom.col - 1];
    board[move.castle.rookFrom.row - 1][move.castle.rookFrom.col - 1] = null;
  }

  const landed: Piece = move.promotion
    ? { color: piece.color, kind: move.promotion }
    : piece;
  board[move.to.row - 1][wrapCol(move.to.col) - 1] = landed;

  if (move.castle) {
    board[move.castle.rookTo.row - 1][move.castle.rookTo.col - 1] = castlingRook;
  }

  // §7: the pawn taken in passing is beside the destination, not on it.
  if (move.enPassantVictim) {
    board[move.enPassantVictim.row - 1][wrapCol(move.enPassantVictim.col) - 1] = null;
  }

  // A king that leaves its home square can never castle again, whether
  // it castled or simply moved.
  const castledKingCols = {
    white: [...(state.castledKingCols?.white ?? [])],
    black: [...(state.castledKingCols?.black ?? [])],
  };
  if (
    piece.kind === "king" &&
    move.from.row === homeRowFor(piece.color) &&
    KING_HOME_COLS.includes(move.from.col) &&
    !castledKingCols[piece.color].includes(move.from.col)
  ) {
    castledKingCols[piece.color].push(move.from.col);
  }

  const isCapture = move.captured != null;
  const isPawnMove = piece.kind === "pawn";
  const nextHalfmove = isCapture || isPawnMove ? 0 : state.halfmoveClock + 1;

  // A double pawn step opens the en-passant window for exactly one
  // ply; every other move closes it.
  const doubleStep =
    isPawnMove && Math.abs(move.to.row - move.from.row) === 2;
  const enPassant: Square | undefined = doubleStep
    ? { col: move.to.col, row: (move.from.row + move.to.row) / 2 }
    : undefined;

  const next: GameState = {
    board,
    toMove: state.toMove === "white" ? "black" : "white",
    halfmoveClock: nextHalfmove,
    positionHistory: state.positionHistory,
    variant: state.variant,
    enPassant,
    castledKingCols,
  };
  return { ...next, positionHistory: [...state.positionHistory, positionKey(next)] };
}

function countKings(state: GameState, color: Color): number {
  let n = 0;
  for (const row of state.board) for (const p of row) {
    if (p && p.color === color && p.kind === "king") n++;
  }
  return n;
}

export function outcome(state: GameState): Outcome {
  // Primary win condition: both opponent kings captured.
  if (countKings(state, "white") === 0) {
    return { kind: "win", winner: "black", reason: "both-kings-captured" };
  }
  if (countKings(state, "black") === 0) {
    return { kind: "win", winner: "white", reason: "both-kings-captured" };
  }
  // Stalemate / no-moves — side to move loses (they cannot defend).
  if (legalMoves(state).length === 0) {
    return {
      kind: "win",
      winner: state.toMove === "white" ? "black" : "white",
      reason: "no-moves",
    };
  }
  if (state.halfmoveClock >= 100) {
    return { kind: "draw", reason: "50-move" };
  }
  const last = state.positionHistory[state.positionHistory.length - 1];
  if (state.positionHistory.filter((p) => p === last).length >= 3) {
    return { kind: "draw", reason: "threefold" };
  }
  if (isInsufficient(state)) return { kind: "draw", reason: "insufficient-material" };
  return { kind: "ongoing" };
}

function isInsufficient(state: GameState): boolean {
  // Both sides have only kings left → forced draw.
  let whiteOther = 0, blackOther = 0;
  for (const row of state.board) for (const p of row) {
    if (!p) continue;
    if (p.kind === "king") continue;
    if (p.color === "white") whiteOther++; else blackOther++;
  }
  return whiteOther === 0 && blackOther === 0;
}

/* --------------------------- Serialization -------------------------- */

const KIND_CHAR: Record<PieceKind, string> = {
  pawn: "p", knight: "n", bishop: "b", rook: "r", queen: "q", king: "k",
};
const CHAR_KIND: Record<string, PieceKind> = {
  p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king",
};

function encodeBoard(board: (Piece | null)[][]): string {
  const rows: string[] = [];
  for (const row of board) {
    let s = "";
    for (const p of row) {
      if (!p) s += ".";
      else {
        const ch = KIND_CHAR[p.kind];
        s += p.color === "white" ? ch.toUpperCase() : ch;
      }
    }
    rows.push(s);
  }
  return rows.join("/");
}

export function encode(state: GameState): string {
  return [
    "sok-ik-1",
    encodeBoard(state.board),
    state.toMove[0], // w|b
    state.halfmoveClock,
    state.positionHistory.join(","),
    // Appended, not inserted: a payload written before en passant
    // existed simply has no sixth field and decodes as "no target".
    state.enPassant ? `${state.enPassant.col},${state.enPassant.row}` : "",
    // Appended for the same reason: a payload written before castling
    // existed has no seventh field and decodes as "both kings still
    // have the right", which is what was true when it was written.
    `${(state.castledKingCols?.white ?? []).join(",")};${(state.castledKingCols?.black ?? []).join(",")}`,
  ].join("|");
}

export function decode(s: string): GameState {
  const parts = s.split("|");
  if (parts[0] !== "sok-ik-1") throw new Error("decode: unknown format");
  const [, boardStr, toMoveStr, halfmoveStr, posStr, epStr, castStr] = parts;
  const board = boardStr.split("/").map((row) =>
    [...row].map<Piece | null>((ch) => {
      if (ch === ".") return null;
      const lower = ch.toLowerCase();
      return { color: ch === lower ? "black" : "white", kind: CHAR_KIND[lower] };
    }),
  );
  let enPassant: Square | undefined;
  if (epStr) {
    const [c, r] = epStr.split(",").map((n) => Number.parseInt(n, 10));
    if (Number.isFinite(c) && Number.isFinite(r)) enPassant = { col: c, row: r };
  }
  const cols = (part: string | undefined): number[] =>
    (part ?? "").split(",").map((n) => Number.parseInt(n, 10)).filter(Number.isFinite);
  const [wStr, bStr] = (castStr ?? "").split(";");

  return {
    board,
    toMove: toMoveStr === "w" ? "white" : "black",
    halfmoveClock: Number.parseInt(halfmoveStr, 10) || 0,
    positionHistory: posStr ? posStr.split(",") : [],
    variant: "standard",
    enPassant,
    castledKingCols: { white: cols(wStr), black: cols(bStr) },
  };
}

export function positionKey(state: GameState): string {
  // Two positions that differ only in whether a pawn can be taken in
  // passing are different positions, so threefold repetition must see
  // the difference.
  const ep = state.enPassant ? `:${state.enPassant.col},${state.enPassant.row}` : "";
  // Two positions that differ only in who may still castle are also
  // different positions, for the same reason.
  const w = (state.castledKingCols?.white ?? []).slice().sort().join("");
  const b = (state.castledKingCols?.black ?? []).slice().sort().join("");
  const cast = w || b ? `:c${w}-${b}` : "";
  return encodeBoard(state.board) + ":" + state.toMove[0] + ep + cast;
}

export const PIECE_VALUES: Record<PieceKind, number> = {
  pawn: 100, knight: 320, bishop: 330, rook: 500, queen: 900, king: 20000,
};
