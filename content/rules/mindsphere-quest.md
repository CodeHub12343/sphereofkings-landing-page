# MindSphere Quest™ — Official Rules (digital)

> Status: **DRAFT — awaiting owner sign-off.**
> This document is the single source of truth for the digital MindSphere Quest engine. If the
> engine disagrees with this document, the engine is wrong.
>
> It was written on 2026-12-03 from the brand's own reward-catalog copy (reward #26) and from
> nothing else. The copy names the pieces, the action and the goal; it gives no numbers. Every
> number below is therefore **engineering's proposal**, flagged in §9, and every clause is a
> proposal until this document is signed.

---

## 0. Why this document exists

MindSphere Quest has been on sale at $129 since November 2026 and had no digital version and no
rules. Every playable title on this platform gets a signed rules document first and an engine
second, because that order is what stops the code inventing the owner's game for them.

The source copy is reproduced here in full so the gap between what is known and what is assumed
is visible in one place:

> *Double-Stacking Game Pieces: each playing space features two stackable pieces that conceal a
> unique symbol between them. Reveal the Mystery: lift the top piece to discover the hidden icon
> underneath. Match Across the Sphere: remember where each symbol is located and find its matching
> partner anywhere around the globe. Challenge Your Mind: strengthen memory, concentration,
> observation, and strategic thinking. Play Together: enjoy friendly competition with family and
> friends.*

Everything in §§1–8 that is not in that quote is an assumption.

---

## 1. The product being modelled

A spherical memory-matching game. The playing surface is the whole sphere; each socket holds a
stacked pair of pieces with a symbol hidden between them. A player lifts a top piece to see the
symbol beneath, and tries to find the one other socket on the sphere bearing the same symbol.

The digital version models that and nothing else. It is **not** a sliding puzzle, **not** a
pattern-matching puzzle, and **not** a race against a timer by default.

## 2. The board

- The sphere uses the **same moulded geometry as the other Sphere of Kings boards**: a 14-column ×
  8-row cylindrical grid. Longitude wraps — column 14 and column 1 are neighbours. Latitude does
  not wrap; row 1 is the bottom band and row 8 the top.
- **Sockets sit on the dark cells only**, as on the physical sphere: a cell is dark when
  `(col + row)` is odd. That gives **7 sockets per row** and **56 on the full sphere**.
- Adjacency is irrelevant to play. Sockets are addresses to remember, not squares to move between.

### Board sizes

| Size | Rows used | Sockets | Pairs |
|---|---|---|---|
| Equator | 4–5 | 14 | 7 |
| Hemisphere | 3–6 | 28 | 14 |
| Full sphere | 1–8 | 56 | 28 |

Every size has an even socket count, because a board that cannot be fully paired is not a memory
game. The engine refuses to deal any other size.

## 3. The deal

- Each symbol is placed on **exactly two** sockets. No symbol appears once, and none appears three
  times.
- Placement is a uniform shuffle from a seed. The **seed is part of the game state**, so a board
  can be replayed, shared, or reproduced in a bug report.
- No socket starts revealed. The sphere opens fully covered.

## 4. A turn

A turn is **lift two, then resolve**:

1. The player lifts a covered socket. Its symbol is shown.
2. The player lifts a **second, different** covered socket. Its symbol is shown.
3. **If the symbols match**, both sockets are **claimed** by that player, score +1, and **the same
   player takes another turn.**
4. **If they do not match**, both stay visible for the peek window, then both re-cover and **the
   turn passes to the next player.**

A claimed socket is out of play. It can never be lifted again and never re-covers.

The second lift must be a different socket from the first: lifting the same socket twice is not a
pair, and the engine refuses it rather than scoring it.

### The peek window

After a non-matching pair, both symbols stay visible for **4 seconds**, or until the player who
lifted them chooses to continue. Opponents cannot shorten it; the player who lifted cannot be made
to wait longer than they want. That asymmetry is deliberate — the memory burden belongs to
everyone watching, and the pace belongs to whoever is playing.

## 5. Rotation, and why this is not flat memory

The sphere shows roughly **half its sockets at a time**. A player can rotate it freely at any
point, including while deciding, and rotation is never a move and never costs a turn.

This is the whole of what makes the game spherical rather than a grid of cards: a symbol seen on
the far side has to be remembered **as a place on a globe**, not as a position in a rectangle, and
its partner may be across the seam. §6 of the Royal Checkers rules makes the same point about
columns 14 and 1 being neighbours, and it applies here identically.

## 6. Players and the end of the game

- **2 to 4 players**, hot-seat on one device, or **solo**.
- The game ends when **every pair has been claimed**. There is no other ending: there is no
  resignation, no timeout loss, and no draw by exhaustion, because the board always empties.
- **Most pairs wins.** An exact tie at the top is a **shared win** — the engine reports every tied
  player as a winner rather than inventing a tie-break, because no tie-break exists in the
  physical game.

### Solo play

A solo game is scored on **lifts used**. The floor is twice the pair count (a perfect game lifts
every socket exactly once); anything above that is the cost of forgetting. Solo play reports that
number and the elapsed time, and is never presented as a win or a loss.

## 7. What a player may rely on

- A symbol, once seen, is never moved. The deal is fixed at the start and nothing reshuffles.
- A claimed pair is never returned to the board.
- The engine never reveals a symbol the player has not lifted — not in the state it sends to the
  screen, and not in a network payload.

That last one is a rule, not an implementation note. A memory game that leaks the board is not a
memory game, and it is the single easiest thing to get wrong.

## 8. Fair play

Nothing in this mode is ranked, rated or prize-bearing at launch. It is hot-seat and solo only, so
there is no opponent to cheat against and no ladder to protect. If online play is added, §7's
last clause becomes a server-side requirement rather than a client-side courtesy, and this
document must be revised before that is built.

---

## 9. Decisions needed from the owner

Every one of these is a number engineering chose because the game could not run without it. None
of them comes from the brand's copy.

| # | Decision | What was assumed | Why it matters |
|---|---|---|---|
| 1 | **How many sockets does the physical set have?** | 56, on the dark cells of the standard 14×8 sphere | Sets the real "full sphere" size; everything else is a convenience board |
| 2 | **Does a match earn another turn?** | Yes | This is the single biggest swing in how the game plays. Without it, skill barely pays |
| 3 | **The symbol set** | 28 generic placeholder icons | The physical set has real artwork. The digital one should use the same symbols |
| 4 | **Peek window after a miss** | 4 seconds | Too short and it is unfair; too long and the game drags |
| 5 | **Maximum players** | 4 | The copy says "family and friends" and gives no number |
| 6 | **Tie at the top** | Shared win, no tie-break | A sudden-death tie-break is the obvious alternative |
| 7 | **Solo scoring** | Lifts used, with time reported alongside | Could equally be time-only, or a star rating |

Until these are answered the mode ships as a **digital preview**, labelled as such on the page, and
is excluded from ranking and tournaments.

---

## 10. Change log

| Date | Change |
|---|---|
| 2026-12-03 | Drafted from reward-catalog copy #26. Awaiting owner sign-off. |
