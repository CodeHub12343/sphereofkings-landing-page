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
- [ ] Licensed music bed, ~3:25 (or ~2:40 if the runtime is trimmed)
- [ ] VO recording
- [ ] Captions / SRT

**Nice to have:**
- [ ] Physical prototype footage — would replace most 360p clips outright
- [ ] Vertical 9:16 cutdown for social

---

## What the assembled cut actually contains

`nextjs/public/videos/sok-kickstarter-promo-2026.mp4` - **3:25, 1920x1080, 30fps, 77 MB,
-16.3 LUFS, -1.4 dBTP, clean decode.**

**36 shots: 12 Three.js renders, 21 motion-graphic cards, 3 pieces of footage.** No frame of
the old 5-minute catalog video survives, and the three earlier renders are gone from the `SRC`
map in `build.js` along with it.

### The 3D is now the backbone

Nine scenes are built and shot in `video/render/scenes3d.html`: a studio stage, a keyframed
camera rig and, for the burst, real rigid-body physics. **Six of the seven games now have a
render of their own**; only Takeover still runs on a card, for want of a model.

| Render | Carries | What it replaced |
|---|---|---|
| chessHero | 4 shots: the open, the reveal, Imperial Kings, the closing date | the old 12s chess render |
| checkersHero | Royal Checkers | the old checkers render |
| assemble | *"what happens when the board wraps all the way around?"* | the old exploded render |
| burst | *"nowhere to hide"* - **Rapier physics** | the old exploded render |
| risk | Risk It All | frame-escape card |
| strateo | Strateosphere | magazine-cover card |
| maze | Marble Maze | zoom-portal card |
| canvas | Canvas Sphere | paper-cutout card |
| mind | MindSphere Quest - **a new beat** | - |

Only **one new voiceover line** was written (48, MindSphere Quest). The four replaced cards
hand their existing lines straight to the renders, so every claim is identical and only the
picture changed. That is why the cut grew by about seven seconds rather than a minute.

Review reel, each scene labelled on screen: `video/SOK_3D_Scene_Reel.mp4` (66s).

### Which of the five tools in the reference are actually in use

The reference (a TikTok listing five free 3D repos) names Three.js, Blender, a 3D-Animator
skill, Ammo.js and FFmpeg. Three are real here:

| Tool | Status |
|---|---|
| Three.js | **In use** - 0.186.1, the whole scene system |
| FFmpeg | **In use** - 9.1, every encode |
| Ammo.js | **Substituted with Rapier 0.12.** Ammo is a 2015 Emscripten port of Bullet and is not a dependency here; Rapier is current, deterministic and already installed |
| Blender | Not installed - a ~3 GB install against 4.8 GB free |
| 3D-Animator skill | Not present, and it is for humanoid rigs, motion capture and lip sync |

### Runtime is still the open question

At **3:25 this is long for a Kickstarter hero slot**, where 2:00-2:30 converts best. The
fastest 50 seconds to recover, in the order I would cut them:

| Cut | Saves | What is lost |
|---|---|---|
| annotated diagram (0:45, 9.0s) | 9s | the parts breakdown - better on the page than in the film |
| checklist tally (1:07, 10.1s) | 10s | the enumeration; six games now have a render that names them |
| piece sets (2:25, 7.3s) | 7s | a second craft beat after the diagram made the point |
| split compare (1:00, 7.0s) | 7s | restates the hook |
| liquid glass (3:00, 6.8s) | 7s | $750 Imperial; the prompt bar still carries that price |
| the whole range (2:03, 6.2s) | 6s | the boxed sets; the renders now cover the same products |

Cutting all six gives **2:39** without touching a claim made nowhere else.

### The timeline

| # | In | Len | Source | Kind |
|---|---|---|---|---|
| 01 | 0:00 | 3.7s | **render** chessHero | hero orbit |
| 02 | 0:03 | 3.0s | card | statement |
| 03 | 0:06 | 6.9s | attached clip, desaturated, 1.3x | creep |
| 04 | 0:12 | 5.2s | **render** assemble | pieces fly in and seat |
| 05 | 0:17 | 3.4s | card | display smash |
| 06 | 0:21 | 4.1s | card | flat to sphere |
| 07 | 0:24 | 2.7s | **render** chessHero | the reveal |
| 08 | 0:27 | 6.2s | card | kinetic hook |
| 09 | 0:33 | 8.4s | commercial clip | slow push |
| 10 | 0:41 | 4.3s | card | feature checklist |
| 11 | 0:45 | 9.0s | card | annotated diagram |
| 12 | 0:54 | 6.8s | **render** burst - *Rapier physics* | pieces thrown, tumbling, landing |
| 13 | 1:00 | 7.0s | card | split compare |
| 14 | 1:07 | 10.1s | card | checklist tally |
| 15 | 1:17 | 5.5s | **render** chessHero | Imperial Kings |
| 16 | 1:22 | 5.5s | **render** checkersHero | Royal Checkers |
| 17 | 1:27 | 5.1s | **render** risk | Risk It All |
| 18 | 1:32 | 6.2s | card | Takeover - orbit |
| 19 | 1:38 | 6.8s | **render** strateo | Strateosphere |
| 20 | 1:44 | 6.2s | **render** maze | Marble Maze |
| 21 | 1:50 | 7.3s | **render** mind | MindSphere Quest |
| 22 | 1:57 | 5.8s | **render** canvas | Canvas Sphere |
| 23 | 2:03 | 6.2s | card | storyboard deck |
| 24 | 2:09 | 6.6s | card | photo morph |
| 25 | 2:15 | 6.4s | card | digital zoom |
| 26 | 2:21 | 4.5s | card | three-step build |
| 27 | 2:25 | 7.3s | card | piece sets |
| 28 | 2:32 | 4.3s | people playing | creep |
| 29 | 2:37 | 6.8s | card | headline storm |
| 30 | 2:43 | 6.6s | card | growth curve |
| 31 | 2:50 | 7.3s | card | phone mockup |
| 32 | 2:57 | 3.9s | card | price callout |
| 33 | 3:00 | 6.8s | card | liquid glass |
| 34 | 3:07 | 9.0s | card | prompt bar |
| 35 | 3:16 | 6.3s | **render** chessHero | the ask |
| 36 | 3:22 | 3.9s | card | title card |

**Pacing.** Total dead air 33% of runtime, longest single gap 1.77s. Every gap is a narration
breath; there are no holes. The music bed will fill them.

**One knowing compromise:** chessHero carries four shots (01, 07, 15, 35). It is rendered at
14s rather than its authored 8s so the slices stop colliding, but shots 01 and 35 still draw on
overlapping stretches of it. They sit more than three minutes apart, so the repeat is not
visible in play - but if you re-cut, do not move them closer together.

### Price claims are tied to what is visible

Every price on screen appears on a card that states what it buys, and the card art corroborates
it: the prompt bar shows $10 Early Access, $79 Game Board, $300 Patron and $750 Imperial, each
above its own product still; the Patron card reads $300, the Imperial card reads $750 and
"limited to only 10 backers". A price caption over the wrong product is the kind of error
backers screenshot into the comments - two earlier cuts had exactly that fault ("$179 complete
set" over the 20-Pack, which is $1,719) and were corrected. **If you re-order shots, re-check
this.**

### To finish it

1. **Decide the runtime.** See the cut list above. This is the biggest open item.
2. **Record a human voiceover** - ideally the founder's. The current track is a good neural
   voice, but a real person is still the stronger choice for a crowdfunding page.
3. **Add a licensed music bed** and duck it ~8dB under the VO.
4. **Add the founder beat.** The cut still has no human voice of ownership; nothing in the
   asset set substitutes for it. Around 2:32, next to the table shot, is where it belongs.
5. Burn in captions.

### Rebuilding it

```
python gen_vo_new.py en-US-AndrewNeural -4% -2Hz   # generates ONLY lines not already on disk
bash proc_vo.sh <ffmpeg>                           # broadcast VO chain -> vo_proc/
SCENE_FILE=scenes3d.html node render/capture3d.js [a,comma,list]   # the Three.js scenes
SCENE_FILE=scenes3.html node scenes/capture_scenes.js [a,comma,list] # the cards
node build.js                                      # re-times every shot, applies motion + text
node assemble.js                                   # transitions, VO placement, master encode
```

**Everything re-times itself.** `build.js` sets each shot to `its voiceover line + 0.8s`, pulls
the in-point earlier when a source is too short, and scales the on-screen text cues to match.
Cards and renders alike are pure functions of time, so a durations file gives each a target
runtime and the capture script time-scales the whole animation to fit rather than trimming it.

Two scenes are deliberately stretched past the usual clamp because their lines earn the length:
the **checklist tally** at 10.10s names all seven games, and the **prompt bar** at 9.00s names
all four tiers. Stretching was the right call; trimming the claim was not.

Four renders are **sliced** rather than fitted - chessHero, checkersHero, burst and assemble
are rendered long and cut into shots, so they are listed in `render/scene3d_durs.json` at
14 / 11 / 11 / 9 seconds. The other five are fitted to their own line.

**Use `gen_vo_new.py`, not `gen_vo.py`, for an incremental change.** Regenerating an unchanged
line produces audio of a slightly different length, which shifts that shot's fitted runtime and
forces a pointless re-render. The incremental script leaves existing lines byte-for-byte alone.

### Notes on the render pipeline

- **Frames are piped straight into ffmpeg and never written to disk.** The earlier version wrote
  1080p PNGs at ~1.8 MB a frame, cost ~300 MB a scene and **filled the drive twice mid-render.**
  If you change the capture scripts, keep the pipe.
- **A render already contains its own camera move.** Shots that use one are marked `r3d` in the
  shot table, which skips the zoompan; without it the motion doubles.
- Headless WebGL needs `--use-gl=angle --use-angle=d3d11 --enable-unsafe-swiftshader`.

Other voices worth trying (all verified working): `en-US-GuyNeural` (trailer), 
`en-US-ChristopherNeural` (documentary), `en-US-BrianNeural` (casual), `en-GB-OliverNeural`.

Edit the `T` table in `build.js` to change any shot. Line text lives in `vo_lines.json`; card
layout in the three `scenes*.html` files; the 3D scenes in `render/scenes3d.html`.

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
