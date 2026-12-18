# Game coverage — what the shop sells vs what the platform runs

> The answer to the client's brief: *"Can you add all my games to the website for
> digital play for worldwide users?"*
>
> The machine-checked half lives in `nextjs/lib/games/catalog.ts` and is verified by
> `nextjs/lib/games/coverage.test.mjs` (`npm run test:rules`). If a title is sold on
> `/shop` and is missing from the catalog, the suite fails.

---

## 0. The short answer, as of 2026-12-03

**The range is 13 titles. Four are games you can play. Two are creation studios — tools,
not games. Five are sold and not playable. Two are physical by an owner decision.**

The studios were counted as "playable" until 2026-12-03, which is how the collection came
to claim six playable titles while having four. A sphere painter is a good product and
there is nothing in it to win; `PLAYABLE_GAME_TITLES` excludes it and the suite enforces
the split.

MindSphere Quest™ moved from the second group to the first on 2026-12-03 — see §5.

Before today the platform only knew about seven — the original *seven-in-one* lineup —
so the six newer titles the shop has been selling since November were not mentioned on
`/play`, `/play/games` or `/how-to-play` at all. A backer who pledged $179 for SOK
TAKEOVER™ and then opened the play app found no trace of it.

---

## 1. One game, many SKUs

The reward catalog has 33 entries. Most of them are not separate games:

| Game | Reward SKUs that are this game |
|---|---|
| Royal Checkers™ | board · pieces set · DIY paint pieces · 3-pack · 5-pack · 10-pack · 20-pack · 50-pack |
| Imperial Kings™ | board kit · pieces set · DIY paint pieces |
| Spherical Puzzle™ | puzzle board · pre-picks · pick-your-collection · DIY paint pieces · board-only |
| Custom Sphere Upload™ | upload-your-photo board · photo-to-3D puzzle |
| DIY Paintable Experience™ | Canvas Sphere · Canvas Bank Sphere · paint-your-own kit |

Rewards 27–33 are **Game App tiers** — Early Access, Founder's Set, Royal Supporter,
Collector, Patron, Imperial, Sovereign. They buy access to the digital platform. They
are not games and must never be counted as part of the range.

`CatalogGame.rewardSlugs` records this mapping, and the suite proves no shop product is
attributed to two different games.

---

## 2. The thirteen titles

### Games you can play — 4

| Title | Mode | Online | Ranked |
|---|---|---|---|
| Royal Checkers™ | Board | Yes | Yes |
| Imperial Kings™ | Board | Yes | Yes |
| Spherical Puzzle™ | Timed solve | No — daily leaderboard | No |
| MindSphere Quest™ | Board — hot-seat / solo | No | No — rules are a draft |

### Creation studios — 2

DIY Paintable Experience™ and Custom Sphere Upload™. Design a sphere, see it in 3D, save
or order it. Listed under their own heading with the chip **"Tool, not a game"**, because
a visitor who clicks "Play" and gets a paint grid has been misled.

### Sold, not playable yet — 5

| Title | Shop price | What a digital build needs |
|---|---|---|
| SOK STRATEOSPHERE™ | $199 | Stratego on a sphere. Mechanic is described; the **rank ladder and combat table have never been written down**. |
| SOK TAKEOVER™ | $179 | Spiral track, territories, Power Pods → Empire Towers. Mechanics named, **no costs, no movement rule, no win threshold**. |
| SOK MARBLE CONQUEST™ | $229.99 | Six equal territories, marbles jump borders to capture. Needs the board graph and the capture rule. |
| SOK: RISK IT ALL™ | TBC | **Largest build.** Territory map, continent bonuses, dice combat, three card decks, multiple victory conditions. |
| SOK MARBEL MAZE™ | $179.99 | **Weakest digital fit.** A tilt-and-gravity dexterity toy — no turns, no opponent. A digital version is a physics time-trial sharing nothing with the board engines. |

### Physical by decision — 2

Expanded Sphere Challenges™ and Creator's Edition™. `content/rules/other-modes.md`,
owner-approved 2026-10-19 and reaffirmed 2026-11-25.

---

## 3. Why none of the six is built yet

Every playable title on this platform has a signed rules document in `content/rules/`
first, and an engine second. That order is not ceremony — it is what stops the code
inventing the owner's game. There is no rules document for any of the six.

What exists for them is marketing copy: one paragraph each in
`SPHERE_OF_KINGS_GAME_BOARDS_KICKSTARTER_REWARDS/03_REWARD_CATALOG/Reward_Descriptions.md`.
That copy names the pieces and the goal. It does not give a single number — not a rank,
not a cost, not a dice outcome, not a board size.

So the honest sequence per title is:

1. Draft `content/rules/<title>.md` from the reward copy, marked **awaiting sign-off**,
   with every invented number listed in a "decisions needed" section.
2. Owner signs, corrects, or replaces it.
3. Build the engine against the signed document, with a conformance suite named after
   its sections, exactly as Royal Checkers and Imperial Kings are built.
4. Register `status: "playable"` and add the play route.

Step 1 can start immediately and does not need anybody's permission; steps 3–4 should
not start before step 2, or the first thing the owner sees is a game they have to argue
with.

### Recommended order

~~MindSphere Quest~~ **→ Strateosphere → Marble Conquest → Takeover → Risk It All → Marble Maze.**

Memory match went first because its rules were the most complete and it proved the whole
pipeline — catalog → rules doc → engine → suite → play route → how-to-play — end to end on
the cheapest possible game. **Done 2026-12-03, §5 below.** Risk It All last because it is
three systems (map, combat, cards) rather than one. Marble Maze last or never: it is the
one title where the physical product is the point.

---

## 4. Known gaps

Reported as "open" by `npm run test:rules` rather than hidden:

- **Five titles sold and not playable** — §2 above. No rules document for any.
- **MindSphere Quest's rules are unsigned.** Seven numbers in
  `content/rules/mindsphere-quest.md` §9 are engineering's assumptions, not the owner's.
- **SOK MARBLE CONQUEST™ is not in the shop at all.** It is reward #22 in the brand's
  own catalog at $229.99, and `nextjs/lib/products.ts` has no product for it. It is
  therefore in neither the shop nor the platform. That is a missing *product*, not a
  missing feature, and someone needs to decide whether it ships.
- **The public marketing copy still says "seven games"** — `components/ourstory/OurStory.tsx`,
  `components/Video.tsx`, `app/me/referrals/ShareBox.tsx`, `lib/videos.ts`. The range is
  thirteen. Left alone deliberately: that is brand narrative, and rewriting it is the
  owner's call, not a bug fix.

---

## 5. MindSphere Quest — built 2026-12-03

The first of the six, and the template for the rest.

| Piece | Where |
|---|---|
| Rules (DRAFT) | `content/rules/mindsphere-quest.md` |
| Engine | `nextjs/lib/games/mindsphere-quest/engine.ts` |
| Conformance suite | `nextjs/lib/games/mindsphere-quest/conformance.test.mjs` — 33 checks |
| Play route | `/play/mindsphere-quest` |
| Explainer | `/how-to-play#mindsphere-quest` |

**What it does.** Solo or up to four players hot-seat, on three board sizes (7, 14 or 28
pairs) cut from the same 14×8 sphere the other titles use. Lift two covers: a match is
claimed and the same player goes again; a miss stays visible for four seconds and the turn
passes. The board always empties, most pairs wins, and an exact tie is a shared win.

**The one thing that makes it spherical.** The view shows seven of fourteen columns —
about half the sockets — and rotates freely at no cost. A symbol on the far side has to be
remembered as a place on a globe, and its partner may be across the seam. A flat grid of
all 28 would be a different, easier game, so the engine never offers one.

**What is deliberately absent.** No ranking, no rating, no tournament format, no online
play. `content/rules/mindsphere-quest.md` §8 holds those back until the rules are signed,
because §7's "the engine never reveals a symbol the player has not lifted" is a
client-side courtesy today and would have to become a server-side guarantee the moment
there is an opponent to hide from. `redact()` exists and is tested, so the work is done —
it is simply not relied on yet.

**Seven numbers need the owner**, listed in §9 of the rules: socket count, whether a match
earns another turn, the symbol artwork, the peek window, the player cap, tie handling and
solo scoring. The biggest by far is the second — without the repeat turn, skill barely
pays and the game becomes close to random.
