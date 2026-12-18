# Sphere of Kings — Kickstarter Pitch Video Package

**Target length:** 2:20 · **Format:** 1920×1080, 24fps, H.264 · **Campaign launch:** January 19, 2027

> ## ▶ An assembled cut now exists
>
> **`nextjs/public/videos/sok-kickstarter-promo-2026.mp4`** — 1920×1080, 30fps, with
> voiceover, **word-synced karaoke captions**, kinetic headlines, camera moves and animated
> transitions already cut together. 29 shots, one per voiceover line: 21 of live/rendered
> footage with karaoke captions, and **8 motion-graphic cards** that carry their own
> typography.
>
> **The eight cards** (`scratchpad/scenes/scenes.html`, rendered via Playwright):
> statement · display smash · feature checklist · price callout · split compare ·
> mode strip · stat counter · reward ladder. Each is a pure function of time, so it can be
> re-worded, re-coloured or re-timed in one line. `scene_durs.json` gives each card a target
> runtime and the renderer **time-scales the whole animation to fit**, which is what keeps the
> cards locked to the length of their voiceover line instead of leaving silence behind them.
>
> Cards take harder, shorter cuts (0.22s) than the footage shots (0.45s), and their voiceover
> starts 0.70s in rather than 0.45s, so the graphic builds before the words land.
>
> **Captions are word-accurate, not estimated.** `edge-tts` is run with `boundary="WordBoundary"`,
> which returns the exact start and duration of every spoken word; `build.js` groups those into
> 1–2 word chunks and draws each one in sync. No Whisper pass, no manual alignment — and because
> the timings come from the same request that produced the audio, they cannot drift.
>
> It was built from this script by an automated pipeline (`scratchpad/build/`), using the three
> 3D renders, the 720p catalog video, the 1080p reward cards and the attached clips. Every shot is
> cut to the length of its own voiceover line.
>
> **Voiceover:** Microsoft Azure neural voice `en-US-AndrewNeural` (warm / confident / authentic),
> generated via `edge-tts`, at −6% rate and −2Hz pitch, then processed with a broadcast VO chain
> (85Hz high-pass, 250Hz mud cut, 4kHz presence lift, de-esser, compressor) and mixed to −16 LUFS.
> This is a natural-sounding read, not the earlier robotic SAPI track.
>
> It is still synthetic. For the final campaign the strongest option remains a **human recording —
> ideally the founder's own voice**, since Kickstarter backers fund people. The edit re-times
> itself automatically around any new read (see "Rebuilding it").
>
> There is **no music bed yet** — see the licensing note below.
>
> See "What the assembled cut actually contains" at the end of this document for the shot list.

> This is the **pitch** video — the one that autoplays at the top of the campaign page and decides
> whether a visitor scrolls or leaves. It is a different film from
> [SOK_Voiceover_Script.md](SOK_Voiceover_Script.md), which is the 3:56 **reward-catalog walkthrough**.
> Keep both. The pitch converts; the catalog is what backers watch *after* they've decided to care.
>
> Kickstarter's own data: most backers who watch at all decide inside the first 30 seconds, and
> completion falls off hard past 2:30. Everything below is built around that.

---

## Read this before you cut anything

The existing clip library is **almost all 640×360**. Of 45 SOK clips in `C:\Users\HP\Documents\`:

| Resolution | Count | Usable for Kickstarter? |
|---|---|---|
| 1920×1080 | 1 (`SOK_New16_16x9.mp4`, 65s, silent) | Yes |
| 1280×720 | 2 (`sok-kickstarter-video.mp4` 5:00, `Commercial_for_spherical_chess…`) | Acceptable |
| 640×360 | 42 | **No — upscaling 360p to 1080p looks visibly soft** |

**This is the single biggest blocker on the whole project.** A 360p source stretched to fill a
1080p frame reads as low-effort on a crowdfunding page where production value is a trust signal.

Three ways out, in order of preference:

1. **Re-generate the hero clips at 1080p** in whatever tool produced them. Only ~8 shots actually
   need to be full-screen; the rest can live in a split-screen or picture-in-frame treatment.
2. **Use 360p shots small** — inside a device mockup, a phone frame, or a 3-up grid — where the
   pixel dimensions are never tested.
3. **Shoot the physical product.** Once you have prototypes, 90 seconds of phone footage on a
   table in good light will outperform every AI clip here.

A fourth option now exists for product shots specifically: the 3D render pipeline, below.

---

## The 3D renders (built and working — three hero shots)

All true 1920×1080, 30fps, H.264, every frame decode-verified. In `nextjs/public/videos/`:

| File | Shot | Length | Size |
|---|---|---|---|
| `sok-sphere-render-1080p.mp4` | Imperial Kings — 360° orbit with push-in | 12s | 5.1 MB |
| `sok-royal-checkers-render-1080p.mp4` | Royal Checkers — red/black, same orbit | 12s | 4.6 MB |
| `sok-sphere-exploded-1080p.mp4` | Exploded — parts fly out, hold, reassemble | 14s | 5.1 MB |

Rendered from real geometry, not photos with motion applied: warm key, coloured rim, soft contact
shadow, pedestal and top cap framed throughout. The Royal Checkers build uses draught-style pieces
with steel centre studs and the red top cap over the black base, matching the product photography.
The exploded shot runs assembled → apart → held open → reassembled → settled, so it can be cut at
any point or reversed.

Source: `scratchpad/render/scene.html` + `capture.js` (Three.js → Playwright → ffmpeg).
Parameterised — `node capture.js <chess|checkers> <orbit|explode>`.

**Still re-renderable on request, for free:**
- Earth / ocean / galaxy puzzle skins, blank DIY white
- Slow top-down reveal, macro detail on a single peg, logo-arc outro
- 4K, or vertical 1080×1920 for the Instagram/TikTok campaign cuts
- Any length, any camera path, any colourway

This is your reliable source of clean product footage. Use it for every beat where the product
is the subject and no human hands are needed.

---

## Beat structure

| Beat | Time | Runtime | Job |
|---|---|---|---|
| 1. Hook | 0:00–0:14 | 14s | Earn the next 10 seconds |
| 2. Problem | 0:14–0:30 | 16s | Name the gap this fills |
| 3. Product reveal | 0:30–0:50 | 20s | What it actually is |
| 4. 7-in-1 demo | 0:50–1:18 | 28s | Prove the range |
| 5. Creator story | 1:18–1:40 | 22s | Why trust you |
| 6. Traction | 1:40–1:52 | 12s | De-risk the pledge |
| 7. Rewards | 1:52–2:10 | 18s | Show the ladder |
| 8. The ask | 2:10–2:20 | 10s | One clear action |

---

## Shot-by-shot script

Timecodes are cut points. Start each VO line **0.3–0.5s after** the visual cut — never on it.

### Beat 1 — Hook (0:00–0:14)

| TC | Shot | Source | On-screen text | VO |
|---|---|---|---|---|
| 0:00 | Black. A single gold light sweeps across an unseen object. | Render (re-cut, 0–2s) | — | *(silence — 1.5s)* |
| 0:02 | Sphere rotates into the light, pieces catching highlights | `sok-sphere-render-1080p.mp4` 2:00–7:00 | — | "Every board game you have ever played has had an edge." |
| 0:08 | Push in — the sphere fills frame, still turning | Render 7:00–11:00 | **A board with no edges.** | "This one doesn't." |

**Direction:** Do not put a logo here. Do not put a title card here. The first frame must be the
object, because the object is the idea. Hold the silence at 0:00 — it buys attention.

---

### Beat 2 — Problem (0:14–0:30)

| TC | Shot | Source | On-screen text | VO |
|---|---|---|---|---|
| 0:14 | Flat chessboard on a table, static, slightly desaturated | Needs shooting, or stock | — | "Chess has looked the same for fifteen hundred years." |
| 0:19 | Family around a table, mid-game, engaged | `Family_playing_Sphere_of_Kings_4b452be9.mp4` *(360p — use in 3-up grid)* | — | "Flat. Two-sided. Finite." |
| 0:24 | Hard cut — parts fly outward off the sphere | `sok-sphere-exploded-1080p.mp4` 3:00–6:00 | **What if it wrapped?** | "We asked what happens when the board wraps all the way around." |

**Direction:** The desaturate-then-saturate contrast does the argument for you. Beat 2 is the only
place in the film where the energy drops — it has to, so the reveal lands.

---

### Beat 3 — Product reveal (0:30–0:50)

| TC | Shot | Source | On-screen text | VO |
|---|---|---|---|---|
| 0:30 | Hero orbit, full product, pedestal visible | `sok-sphere-render-1080p.mp4` full | **SPHERE OF KINGS** | "This is Sphere of Kings." |
| 0:36 | Hands placing a piece onto a peg, macro | `Commercial_for_spherical_chess…_0298c82d.mp4` *(720p — best live clip you have)* | — | "A spherical game board. Magnetic pegs. Weighted pieces." |
| 0:42 | Parts reassemble onto the sphere, locking into place | `sok-sphere-exploded-1080p.mp4` 9:00–13:00 | **No edges. No corners. No safe squares.** | "Play from every angle. Attack from any direction. There is nowhere on this board to hide." |

---

### Beat 4 — 7-in-1 demo (0:50–1:18)

The single most important beat. You are not selling one game — you are selling seven, and that is
what justifies the pledge. **Fast cuts, 3–4s each, name each game on screen as it appears.**

| TC | Game | Source | On-screen text | VO |
|---|---|---|---|---|
| 0:50 | Imperial Kings | `Imperial_Kings_gameplay_showcase_3488bb17.mp4` | **IMPERIAL KINGS** | "Imperial Kings — spherical chess, for players who want the deep game." |
| 0:56 | Royal Checkers | `sok-royal-checkers-render-1080p.mp4` 4:00–8:00 **(1080p)** | **ROYAL CHECKERS** | "Royal Checkers — fast, bold, built for family night." |
| 1:01 | Risk It All | `sok-kickstarter-video.mp4` (locate section) | **RISK IT ALL** | "Risk It All — conquer a world that actually *is* a globe." |
| 1:05 | Marble Maze / Marble Conquest | `sok-kickstarter-video.mp4` | **MARBLE MAZE · MARBLE CONQUEST** | "Marble Maze. Marble Conquest." |
| 1:09 | MindSphere Quest | `MindSphere_Quest_product_adverti…_be967c3f.mp4` | **MINDSPHERE QUEST** | "MindSphere Quest — memory, in three dimensions." |
| 1:12 | Canvas Sphere being painted | `Customizing_Canvas_Sphere_3d1cb2ce.mp4` | **CANVAS SPHERE** | "Or leave it blank, and paint your own." |
| 1:15 | Grid: all seven snap into place at once | Render + stills composite | **SEVEN GAMES. ONE SPHERE.** | "Seven games. One sphere." |

**Direction:** Cut this beat to the music, not to the VO. The VO should feel like it is keeping up
with the edit. Land "Seven games. One sphere." exactly on a musical downbeat.

---

### Beat 5 — Creator story (1:18–1:40)

> **This beat does not exist in any footage you currently have, and it is the one beat you cannot
> fake.** Kickstarter backers fund people, not products. It must be you, on camera, talking.

| TC | Shot | Source | On-screen text | VO |
|---|---|---|---|---|
| 1:18 | Founder to camera, mid-shot, prototype on table beside them | **TO SHOOT** | *name* · *Founder, Sphere of Kings* | "I'm [name]. I've spent [N] years getting this sphere right." |
| 1:26 | Cutaway: hands turning an early prototype | **TO SHOOT** | — | "The pegs had to hold a piece upside down. The seams had to disappear. It took [N] prototypes." |
| 1:34 | Back to founder, direct address | **TO SHOOT** | — | "It's ready. What it needs now is a first run." |

**How to shoot it in an hour:** phone on a tripod at eye height, window light to one side, plain
wall behind, phone's own mic within 60cm or a £20 lavalier. Three takes. That's it. Do not script
it word-for-word — know the three points and say them.

---

### Beat 6 — Traction (1:40–1:52)

De-risking. Replace every bracket with a real number or **cut the line entirely** — an unverifiable
claim here costs you more than silence.

| TC | Shot | Source | On-screen text | VO |
|---|---|---|---|---|
| 1:40 | Product range laid out | `Creating_luxury_product_showcase_be454a38.mp4` | **[N] PROTOTYPES · [N] PLAYTESTERS** | "Design is finished. Tooling is quoted. Manufacturing partner is signed." |
| 1:46 | Co-branded tournament card | `sok-kickstarter-video.mp4` (tournament section) | **TOURNAMENT SERIES** | "And a digital app, so the kingdom keeps playing after the box is closed." |

---

### Beat 7 — Rewards (1:52–2:10)

| TC | Shot | Source | On-screen text | VO |
|---|---|---|---|---|
| 1:52 | Reward cards animating in | `SOK_New16_16x9.mp4` **(your only true 1080p asset — lean on it)** | **$10 — EARLY ACCESS** | "Back at ten dollars for early access to the app." |
| 1:57 | — | `SOK_New16_16x9.mp4` | **$79 — A GAME BOARD** | "Seventy-nine for a full spherical board, Imperial Kings or Royal Checkers." |
| 2:02 | — | `SOK_New16_16x9.mp4` | **$179 — THE COMPLETE SET** | "A hundred and seventy-nine for the complete set." |
| 2:06 | Tier ladder, founder tiers glinting gold | `SOK_New16_16x9.mp4` | **FOUNDER TIERS FROM $25** | "Or take a founder's place in the kingdom, and have your name live in the game." |

*(Prices verified against `nextjs/lib/products.ts`. If the campaign tiers change, change them here.)*

---

### Beat 8 — The ask (2:10–2:20)

| TC | Shot | Source | On-screen text | VO |
|---|---|---|---|---|
| 2:10 | Slow push on hero sphere, gold light arc rising | Render, final 3s + light-arc overlay | — | "Sphere of Kings launches on Kickstarter January nineteenth." |
| 2:15 | Logo lands, sphere settles behind it | `video/SOK_Video_NewLogo_v2.mp4` | **BACK US — JANUARY 19, 2027** | "Back us, and help bring it to the table." |
| 2:18 | Hold logo, fade | — | **sphereofkings.com** | *(music resolves)* |

**One call to action only.** No website *and* newsletter *and* social handles. Pick the pledge.

---

## Music and pacing

| Beat | Time | Music | Cut rhythm |
|---|---|---|---|
| Hook | 0:00–0:14 | Silence → single low drone, one hit at 0:08 | 2 cuts |
| Problem | 0:14–0:30 | Sparse, minor, unresolved | 3 cuts, slow |
| Reveal | 0:30–0:50 | Theme enters, warm, strings + low percussion | 3 cuts, medium |
| 7-in-1 | 0:50–1:18 | **Tempo up. Percussion drives.** | 7 cuts, fast — the energy peak |
| Story | 1:18–1:40 | Drop to piano/pad. Nearly bare. | 3 cuts, slow |
| Traction | 1:40–1:52 | Build returns underneath | 2 cuts |
| Rewards | 1:52–2:10 | Full arrangement, confident | 4 cuts, metered |
| Ask | 2:10–2:20 | Resolve, final sustained chord | 2 cuts |

**The shape is: quiet → tense → warm → fast → intimate → building → full → resolve.**
A flat-energy video is the most common reason a good product underperforms on Kickstarter.

**Licensing:** the music must be commercially licensed. Artlist, Musicbed or Epidemic Sound.
A copyright claim on a live campaign video is unrecoverable — Kickstarter will not swap the file
for you mid-campaign without resetting the embed.

**VO:** ~135 wpm, same pace as the existing catalog script. Warm, not announcer-y. If you narrate
it yourself and the founder beat is also you, that consistency is worth more than a hired voice.

**Accessibility:** burn in open captions or ship an SRT. A large share of autoplay views are muted,
and Kickstarter's player does not caption by default. Every on-screen text cue above should also
be legible at phone size — minimum 42px at 1080p.

---

## Asset checklist

**Have:**
- [x] **Three 1080p product renders** — Imperial Kings orbit, Royal Checkers orbit, exploded view (`nextjs/public/videos/`), re-renderable in any colourway
- [x] **18 motion-graphic cards**, 1080p — `scenes/scenes.html` + `scenes2.html`, re-timeable
- [x] 25 product stills and campaign cards, durable copies — `video/assets/`
- [ ] ~~Reward-card animation~~ `Documents/SOK_New16_16x9.mp4` — *cut, reused material*
- [ ] ~~5-minute catalog video~~ `Documents/sok-kickstarter-video.mp4` — *cut, reused material*
- [x] 42 supporting clips at 360p — usable small only
- [x] Logo animation — `video/SOK_Video_NewLogo_v2.mp4`
- [x] 78 product stills — `nextjs/public/images/products/`

**Need:**
- [ ] **Founder piece to camera** (beat 5) — blocking, nothing else substitutes
- [ ] **Real numbers** for beat 6 — prototypes, playtesters, manufacturing status
- [ ] Licensed music bed, ~3:20 (or ~2:35 if the runtime is trimmed)
- [ ] VO recording
- [ ] Captions / SRT

**Nice to have:**
- [ ] Physical prototype footage — would replace most 360p clips outright
- [ ] Vertical 9:16 cutdown for social

---

## What the assembled cut actually contains

`nextjs/public/videos/sok-kickstarter-promo-2026.mp4` - **3:20, 1920x1080, 30fps, 58 MB,
-16.3 LUFS, -1.4 dBTP, clean decode.**

**35 shots: 25 motion-graphic cards and 10 footage or render shots.** No frame of the old
5-minute catalog video survives; `KS5` and `CARDS` are gone from the `SRC` map in `build.js`
so a later edit cannot reintroduce them.

### Runtime is the open question

At **3:20 this is long for a Kickstarter hero slot**, where 2:00-2:30 converts best. Every
shot earns its place on its own, but the cut as a whole now says more than a first-time
visitor will sit through. The fastest 50 seconds to recover, in the order I would cut them:

| Cut | Saves | What is lost |
|---|---|---|
| annotated diagram (0:44, 9.0s) | 9s | the parts breakdown - better on the campaign page than in the film |
| checklist tally (1:06, 10.1s) | 10s | the enumeration; the mode names still appear on five other cards |
| piece sets (2:20, 7.3s) | 7s | a second craft beat after the diagram already made the point |
| magazine cover (1:38, 7.1s) | 7s | Strateosphere's own beat; it survives on the deck card |
| split compare (1:00, 7.0s) | 7s | restates the hook |
| liquid glass (2:55, 6.8s) | 7s | $750 Imperial; the prompt bar still carries that price |

Cutting all six gives **2:33** without touching a claim that is not made somewhere else.
I have left them in because you asked for all fifteen, but this is the decision to make
before the campaign goes live.

### The three scene sets

| Set | File | Cards | Reference effects |
|---|---|---|---|
| I | `scenes/scenes.html` | 8 | house style: statement, smash, checklist, price, compare, modes, counter, tiers |
| II | `scenes/scenes2.html` | 10 | image-composited: wall, morph, diagram, carousel, pieces, roadmap, masked type, fan, sweep, build |
| III | `scenes/scenes3.html` | 15 | the named effects from your three TikTok references |

Review reels, each labelled on screen: `video/SOK_Scene_Style_Reel.mp4` (set I),
`SOK_Scene_Style_Reel_II.mp4` (set II), `SOK_Scene_Style_Reel_III.mp4` (set III).

### Set III and the reference effects

Your three references are effect catalogues from three creators - @tenfoldmarc (19 effects),
@jesseeisenbart (18) and @justyn.ai (18), all vertical TikTok. Between them they name the
vocabulary. Twenty of those effects are carried across the fifteen set-III cards:

| Card | Effects | Images used |
|---|---|---|
| kinetic hook | kinetic hook, giant captions | type only |
| checklist tally | checklist tally, checklist pop | type only |
| frame escape | frame escape, frame break | Risk It All set, earth sphere |
| zoom portal | zoom portal, zoom through cut | Marble Maze set and sphere |
| phone mockup | phone mockup, video card | app founder card |
| magazine cover | magazine cover | Strateosphere set |
| headline storm | headline storm | chess sphere inset |
| paper cutout | paper cutout, word pile | Canvas Sphere set |
| orbit | orbit, icon strike | Takeover set |
| growth curve | growth curve | type only |
| storyboard deck | storyboard deck, gravity drop | all five boxed sets |
| liquid glass | liquid glass | Imperial $750 card |
| prompt bar | prompt bar, chat takeover | Patron and Imperial cards |
| digital zoom | digital zoom, snap zoom | earth puzzle sphere |
| title card | blackout, title card, film look | Tournament Series card |

**Tournament Series is back.** It was the one claim dropped from the previous cut for lack of
an asset; `card-tournament.webp` restores it, and it opens the closing title card.

### Eight earlier cards retired

Each is superseded by a set-III card that makes the same claim better, so nothing is said twice:

| Retired | Superseded by |
|---|---|
| stat counter, mode strip | checklist tally (counts *and* names all seven) |
| product wall, orbit carousel | storyboard deck |
| campaign roadmap | growth curve |
| pledge fan, tier ladder | prompt bar |
| image-filled type | title card |

### The timeline

| # | In | Len | Source | Kind |
|---|---|---|---|---|
| 01 | 0:00 | 3.7s | 3D render (chess) | slow push |
| 02 | 0:03 | 3.0s | card | statement |
| 03 | 0:06 | 6.9s | attached clip, desaturated, 1.3x | creep |
| 04 | 0:12 | 5.2s | 3D exploded | pull-out |
| 05 | 0:17 | 3.4s | card | display smash |
| 06 | 0:21 | 4.1s | card | flat to sphere |
| 07 | 0:24 | 2.7s | 3D render (chess) | fast push |
| 08 | 0:27 | 6.2s | card | **kinetic hook** |
| 09 | 0:33 | 7.5s | commercial clip | slow push |
| 10 | 0:40 | 4.3s | card | feature checklist |
| 11 | 0:44 | 9.0s | card | annotated diagram |
| 12 | 0:53 | 6.8s | 3D exploded | slow push |
| 13 | 1:00 | 7.0s | card | split compare |
| 14 | 1:06 | 10.1s | card | **checklist tally** |
| 15 | 1:16 | 5.5s | 3D render (chess) | drift up |
| 16 | 1:21 | 5.5s | 3D render (checkers) | slow push |
| 17 | 1:27 | 5.5s | card | **frame escape** |
| 18 | 1:32 | 6.2s | card | **orbit** |
| 19 | 1:38 | 7.1s | card | **magazine cover** |
| 20 | 1:45 | 6.6s | card | **zoom portal** |
| 21 | 1:51 | 6.2s | card | **paper cutout** |
| 22 | 1:57 | 6.2s | card | **storyboard deck** |
| 23 | 2:03 | 6.6s | card | photo morph |
| 24 | 2:09 | 6.4s | card | **digital zoom** |
| 25 | 2:15 | 4.5s | card | three-step build |
| 26 | 2:20 | 7.3s | card | piece sets |
| 27 | 2:27 | 4.3s | people playing | creep |
| 28 | 2:31 | 6.8s | card | **headline storm** |
| 29 | 2:38 | 6.6s | card | **growth curve** |
| 30 | 2:44 | 7.3s | card | **phone mockup** |
| 31 | 2:51 | 3.9s | card | price callout |
| 32 | 2:55 | 6.8s | card | **liquid glass** |
| 33 | 3:01 | 9.0s | card | **prompt bar** |
| 34 | 3:10 | 6.3s | 3D render (chess) | slow push |
| 35 | 3:16 | 3.9s | card | **title card** |

**Pacing.** Total dead air 34% of runtime, longest single gap 1.77s. Every gap is a narration
breath; there are no holes. The music bed will fill them.

### Price claims are tied to what is visible

Every price on screen appears on a card that states what it buys, and the card art itself
corroborates it: the prompt bar shows $10 Early Access, $79 Game Board, $300 Patron and $750
Imperial, each above its own product still; the Patron card reads $300, the Imperial card reads
$750 and "limited to only 10 backers", and the liquid-glass card states the same. A price
caption over the wrong product is the kind of error backers screenshot and post in comments -
two earlier cuts had exactly that fault ("$179 complete set" over the 20-Pack, which is $1,719)
and were corrected. **If you re-order shots, re-check this.**

### To finish it

1. **Decide the runtime.** See the cut list above. This is the biggest open item.
2. **Record a human voiceover** - ideally the founder's. The current track is a good neural
   voice, but a real person is still the stronger choice for a crowdfunding page.
3. **Add a licensed music bed** and duck it ~8dB under the VO.
4. **Add the founder beat.** The cut still has no human voice of ownership; nothing in the
   asset set substitutes for it. Around 2:27, next to the table shot, is where it belongs.
5. Burn in captions.

### Rebuilding it

```
python gen_vo_new.py en-US-AndrewNeural -4% -2Hz   # generates ONLY lines not already on disk
bash proc_vo.sh <ffmpeg>                           # broadcast VO chain -> vo_proc/
SCENE_FILE=scenes3.html node ../scenes/capture_scenes.js [a,comma,list]
node build.js                                      # re-times every shot, applies motion + text
node assemble.js                                   # transitions, VO placement, master encode
```

**Everything re-times itself.** `build.js` sets each shot to `its voiceover line + 0.8s`, pulls
the in-point earlier when a source clip is too short, and scales the on-screen text cues to
match. Each card is a pure function of time, so `scenes/scene_durs.json` gives it a target
runtime and `capture_scenes.js` time-scales the whole animation to fit rather than trimming it.
Current scales run 0.69x to 1.55x.

Two cards are deliberately stretched past the usual clamp because their lines earn the length:
the **checklist tally** at 10.10s (0.69x) names all seven games, and the **prompt bar** at 9.00s
(0.78x) names all four tiers. Stretching the card was the right call; trimming the claim was not.

**Use `gen_vo_new.py`, not `gen_vo.py`, for an incremental change.** Regenerating an unchanged
line produces audio of a slightly different length, which shifts that card's fitted runtime and
forces a pointless re-render. The incremental script leaves existing lines byte-for-byte alone
and merges only the new word timings.

### A note on the render pipeline

`capture_scenes.js` pipes frames straight from the browser into ffmpeg; they are never written
to disk. The earlier version wrote 1080p PNGs at ~1.8 MB a frame, which cost ~300 MB a scene and
**filled the drive twice mid-render**. If you change it, keep the pipe.

Other voices worth trying (all verified working): `en-US-GuyNeural` (passion, trailer-style),
`en-US-ChristopherNeural` (authority, documentary), `en-US-BrianNeural` (casual, sincere),
`en-GB-OliverNeural` (British). Pass one as the first argument.

Edit the `T` table in `build.js` to change any shot's source, in-point, camera move or text.
Line text lives in `vo_lines.json`; card layout lives in the three `scenes*.html` files.

---

## A note on the clip filenames

Several files in `Documents/` contain a Unicode ellipsis (`…`) in the name, e.g.
`Commercial_for_spherical_chess_b…_0298c82d.mp4`. Most NLEs handle this, but command-line tools
and some upload forms do not. **Rename before editing** — flat ASCII, no spaces:

```
commercial_spherical_chess.mp4
family_playing_sok.mp4
imperial_kings_gameplay.mp4
```
