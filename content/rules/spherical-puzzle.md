# Spherical Puzzle™ — Official Rules (digital)

> Status: **DRAFT — awaiting owner sign-off.**
> This document is the single source of truth for the digital Spherical Puzzle engine. If the
> engine disagrees with this document, the engine is wrong.
>
> It was written after the fact, from the physical product and from the owner's answers of
> 2026-11-25. It describes what the engine currently does so the owner can correct it in one place.
> **Until it is signed, every clause below is a proposal.**

---

## 0. Why this document exists

The digital Spherical Puzzle was built twice before this document existed, and was wrong both
times — first as a rotating-ring puzzle, then with artwork that made every piece identical. Both
failures trace to the same cause: no approved rules to build from.

`content/rules/other-modes.md` had deferred this mode precisely because the rules were not
written. That deferral should have stopped the work. It did not, and this document closes the gap.

---

## 1. The Product Being Modelled

The physical Spherical Puzzle is a **jigsaw on a sphere**: interlocking pieces clip onto a moulded
spherical frame mounted on a stand, assembling a picture — Earth, Galaxy, Lion, Moon or Ocean. A
flat reference map of the finished design is supplied in the box.

The digital version models that, and nothing else. It is **not** a sliding puzzle, **not** a
rotation puzzle, and **not** an abstract pattern game.

## 2. The Board

- The sphere is divided into a **latitude × longitude grid**. Each cell is one **socket**; each
  socket takes exactly one **piece**.
- Longitude wraps (the seam is continuous all the way round). Latitude does not — the top band
  meets the north pole and the bottom band the south pole.
- The frame is visible beneath the sockets, so an unbuilt sphere reads as an empty grid rather
  than a plain ball.

## 3. Sizes

Piece counts mirror the physical SKUs.

| Size | Grid | Pieces | Par time | Free hints |
|---|---|---|---|---|
| Starter | 4 × 6 | 24 | 3:00 | 3 |
| Standard | 6 × 10 | 60 | 8:00 | 2 |
| Royal | 8 × 15 | 120 | 20:00 | 1 |
| Sovereign | 12 × 20 | 240 | 45:00 | 0 |

> **Owner check:** do these four counts match the sizes actually being manufactured? If the retail
> sphere is, say, 100 pieces rather than 120, this table should follow the product.

## 4. Pieces and the Tray

- Every piece is scattered on the table at the start, in a **deterministic order derived from the
  puzzle's seed** — so the same daily puzzle presents the same table to every player worldwide.
- A piece shows its own patch of the picture. Pieces are never blank and never identical; an image
  that repeats would make the puzzle unsolvable by inspection, which is a defect, not a difficulty
  setting.

## 5. Placing a Piece — **owner decision, 2026-11-25**

> **A piece fits only its own socket.** Pressing a piece into any other socket is refused with
> "that piece doesn't belong there", and the piece stays in hand.

This mirrors the physical frame, where each piece sits on its own pegs, and suits the family
audience the product is sold to. Wrong placements are **not** recorded, do not count against the
player, and carry no time penalty beyond the seconds they cost.

*(The alternative — allowing a wrong piece to sit in an empty socket until the player notices —
was considered and declined by the owner. `ALLOW_MISPLACEMENT` in the engine records this as a
single switch should it ever be revisited.)*

## 6. The Clock

- The clock starts on the **first successful placement**, not on page load. A player reading the
  reference picture is not being timed.
- It stops when the final piece lands.
- There is no time limit and no failure state. A puzzle cannot be lost.

## 7. Hints

- A hint selects the next piece and **turns the sphere to bring its socket to the front**, lit.
- Hints are unlimited, but each one is counted, and exceeding the allowance in §3 costs a star.

## 8. Completion and Stars

Three stars for finishing **inside par time and within the hint allowance**; two for one of the
two; one for finishing at all. Every completed sphere scores — there is no way to finish and
receive nothing.

## 9. The Daily Sphere

- One shared puzzle per calendar day (UTC), identical worldwide, rotating through the available
  designs.
- Each player's **first** completion per day per size is the one that scores. Later attempts at the
  same puzzle are practice and are not re-scored.
- Practice mode offers a fresh random puzzle at any size, on any design, and never scores.

## 10. Verification

Every submitted build is replayed on the server before it reaches a leaderboard:

- the seed is one the server issued, and the layout is re-derived from it;
- every piece is accounted for exactly once;
- every piece is in a socket it fits;
- placement times run in order and inside the elapsed total;
- the pace is one a person could physically manage.

A build failing any check is rejected with the reason, and nothing is recorded.

## 11. Designs

- The five product designs — **Earth, Galaxy, Lion, Moon, Ocean** — each need one flat
  equirectangular image, 2:1, the same artwork the manufacturer prints from. See
  `nextjs/public/textures/puzzle/README.md`.
- A design with no artwork file is listed as awaiting artwork and cannot be selected.
- Where no product artwork is installed, the game falls back to a **generated pattern that is
  labelled as such** and never presented as a product design.

## 12. Open Items

1. **Piece counts** — confirm §3 against the manufactured sizes.
2. **Artwork** — the five files in §11.
3. **Custom uploads** — `other-modes.md` slates Custom Sphere Upload™ for "Phase 2+" as part of
   this pipeline. Not in scope here; needs its own section when it is.
4. **Rendering** — this mode uses 3D, which `ADR-0002` defers to Phase 7. A jigsaw on a globe
   cannot be expressed on a flat board, so ADR-0002 needs a line recording the exception.

## 13. Owner Decision Log

| Date | Decision | Who |
|---|---|---|
| 2026-11-25 | A piece fits only its own socket; misplacement is refused, not stored | Owner |
| | *Awaiting: piece counts, artwork, ADR-0002 exception* | |
