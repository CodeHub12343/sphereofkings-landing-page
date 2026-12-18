# SOK STRATEOSPHERE™ — Official Rules (digital)

> Status: **DRAFT — awaiting owner sign-off.**
> Source of truth for `nextjs/lib/games/strateosphere/engine.ts`. If the engine disagrees with
> this document, the engine is wrong.
>
> Written 2026-12-03 from the product artwork (`new-sok-strateosphere.jpg`) and the reward
> catalog text. The artwork is unusually explicit — it names the player count, the hidden-rank
> mechanic, the eight unit types **and their quantities**, and the win condition — so far less
> here is invented than in the other new titles. What is still invented is flagged in §9.

---

## 1. What the box says

> **2 PLAYERS (TOP vs BOTTOM)** · **HIDDEN RANKS** · **DOUBLE-STACKED PIECES (HIDDEN ICON INSIDE)**
> · **CAPTURE ENEMY PIECES** · **CAPTURE THE WAR FLAG TO WIN**

Blue pieces start at the top of the sphere, red at the bottom. The equator is a band of green
land with two blue lakes moulded into it. Each piece is two interlocking parts: a solid cover
that hides the unit, and a base carrying its icon on the inside face.

## 2. The board

- **14 columns × 8 rows**, the standard sphere. Longitude wraps — column 14 and column 1 are
  neighbours, so an army can march round the world and arrive behind the enemy.
- **Two lakes** sit on the equator, as moulded on the product: rows 4–5 at columns 4–5, and
  rows 4–5 at columns 11–12. No piece may enter or cross a lake.
- Rows 7–8 are **Blue's home**, rows 1–2 are **Red's home**. Rows 3–6 are open ground.

## 3. The army — 28 pieces a side

Quantities are the numbers printed on the rank tokens on the box.

| Icon | Unit | Rank | Count |
|---|---|---|---|
| Crown | Marshal | 10 | 1 |
| Star | General | 9 | 1 |
| Chevrons | Colonel | 8 | 2 |
| Swords | Major | 7 | 3 |
| Castle | Captain | 6 | 4 |
| Knight | Lieutenant | 5 | 4 |
| Winged emblem | Sergeant | 4 | 5 |
| Hat | Scout | 3 | 6 |
| — | **War Flag** | immobile | 1 |
| — | **Bomb** | immobile | 1 |

Twenty-six ranked units, one Flag, one Bomb: **28**, which is exactly the two home rows.

## 4. Moving

- A piece moves **one square** up, down, left or right. No diagonals. Longitude wraps.
- A **Scout** may move any distance in a straight line through empty squares — the recon unit,
  and the reason the seam matters.
- The **Flag** and the **Bomb** never move.
- You may not move onto your own piece, and you may not enter a lake.

## 5. Fighting

Moving onto an enemy piece is an attack. **Both pieces are revealed to both players** and stay
revealed for the rest of the game if they survive.

- **Higher rank wins.** The loser is removed; the winner takes the square.
- **Equal rank: both are removed.**
- **The Bomb destroys any attacker** and stays where it is — except a **Scout**, who defuses it.
  Both are removed. (§9, decision 2.)
- **A Scout attacking the Marshal wins.** The one piece that can take the best piece on the
  board is the smallest, and it only works on the attack — a Marshal that attacks a Scout
  simply wins. (§9, decision 3.)
- **Taking the War Flag wins the game immediately.**

## 6. Winning

1. **Capture the enemy War Flag**, or
2. **the enemy has no legal move** — every remaining piece is immobile or blocked.

There is no draw. A position where neither side can move is impossible while any ranked unit
survives, and the side that runs out loses.

## 7. Hidden information

A player sees their own ranks and the enemy's covers. An enemy rank becomes visible only when
it has fought. The engine keeps this honest in two places, not one:

- `redactFor(state, side)` strips every unrevealed enemy rank from the state before it reaches
  the screen, and
- the computer opponent plays from the same redacted view, so it cannot read ranks it has not
  earned the right to see.

That second one matters more than it looks. An opponent that peeks is not hard, it is
unbeatable, and the player would never be able to prove it.

## 8. Setup

Both armies are placed at random inside their own two home rows, from a seed carried in the
game state. A player may **re-deal** their own side before the first move. Hand-placing an
army is the better experience and is not built yet — §10.

## 9. Decisions needed from the owner

| # | Decision | Assumed | Why it matters |
|---|---|---|---|
| 1 | Rank order (is the Crown highest?) | Crown 10 down to Hat 3 | If the numbers on the tokens are ranks rather than counts, the whole ladder inverts |
| 2 | How is a Bomb removed? | A Scout defuses it | The box shows no Miner. Without a defuser a Bomb is permanent |
| 3 | Does the Scout beat the Marshal on the attack? | Yes | Classic Stratego's Spy rule. Without it the Marshal is unanswerable |
| 4 | Lake positions | Rows 4–5 at columns 4–5 and 11–12 | Read off the artwork; the real mould may differ |
| 5 | Home rows | Two each | Three each would make 42 pieces, not 28 |
| 6 | Hand-placed setup | Random, with re-deal | Placing your own army is half of Stratego |

---

## 10. Known gaps

- **No hand-placed setup.** Armies are dealt at random. Flagged as decision 6.
- **Two-player hot-seat is not built** — hidden ranks on one shared screen need a pass-the-device
  step, and the honest version of that is a real design job. Today it is one human against the
  computer.
- **The computer opponent is deliberately simple**: it plays from the same hidden information a
  human has, prefers attacks it can win from what it has seen, and otherwise advances. It is a
  sparring partner, not a challenge.

## 11. Change log

| Date | Change |
|---|---|
| 2026-12-03 | Drafted from product artwork. Awaiting owner sign-off. |
