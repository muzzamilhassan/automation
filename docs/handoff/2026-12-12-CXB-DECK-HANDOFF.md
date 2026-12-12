# Handoff — "CxbDeck": the white editorial video template (2026-12-12)

Everything a fresh agent needs to continue without re-deriving anything. Read §2 first: there is
uncommitted work on disk.

---

## 0. TL;DR

We reverse-engineered Cloud X Berry's "System Design Architecture Patterns Full Course in 2 Hours"
(`youtube.com/watch?v=TnoW2ZrzUWI`) and built a matching white-background, violet-accented video
style as a **Remotion composition driven by a JSON plan**. A 49-second English demo renders in
about 70 seconds. The style is close; the remaining gap to "premium" is listed in §5.

- Composition: `explainer/remotion/cxb-deck.tsx` → `CxbDeck`
- Deck data: `longvideo/demo/plan.json`
- Validator: `lib/cxb-plan.mjs`
- Builder: `longvideo/demo/build-cxb-demo.mjs`
- Output: `longvideo/out/cxb-demo/cxb-style-demo.mp4` (gitignored)
- Owner's copy: `C:\Users\hp\Documents\cxb-style\white-editorial-demo.mp4`

---

## 1. What exists now

| Piece | Path | State |
|---|---|---|
| Deck composition | `explainer/remotion/cxb-deck.tsx` | 9 scene types, ~630 lines |
| Registration | `explainer/remotion/Root.tsx` | `<Composition id="CxbDeck">` with `calculateMetadata` |
| Deck data (the template's input) | `longvideo/demo/plan.json` | 9 scenes, hand-written |
| Plan validator | `lib/cxb-plan.mjs` | required fields, colour names, icon names, link targets |
| Builder | `longvideo/demo/build-cxb-demo.mjs` | validate → voice → time → render |
| Display font | `explainer/public/fonts/manrope-var.ttf` | Manrope variable 200–800 |
| Icons | inside `cxb-deck.tsx` | 15 inline Lucide-derived paths |
| Reference research | `research/cxb-reference-blueprint-2026-12-10.md` | committed |
| Reference evidence | `C:\Users\hp\Documents\cxb-reference\` | 2,513 frames + `gallery.html` (NOT in repo — public repo) |

Last code commit: `b0e5d42 feat(video): white editorial deck — real fonts, icon system, Three.js layer, plan-driven (#128)`.
This handoff document sits on top of it; the five files in §2 are still uncommitted.

Scene types the renderer understands:
`title | map | tree | mockup | compare | bars | recap | three | stack | end`

---

## 2. Uncommitted work — commit this first

Five files are modified on disk and **not committed**:

```
M explainer/remotion/cxb-deck.tsx
M lib/cxb-plan.mjs
M longvideo/demo/plan.json
M package.json
M package-lock.json
```

What is in them: the premium card rebuild (tinted bands + solid orbs + real data), the new
`stack` scene (CSS 3D), HyperFrames added as a devDependency, and the `stack` type added to the
validator.

```
git add explainer/remotion/cxb-deck.tsx lib/cxb-plan.mjs longvideo/demo/plan.json package.json package-lock.json
git commit -F - <<'EOF'
feat(video): premium card language — tinted bands, solid orbs, real data, CSS-3D stack (#128)

Measured from the reference at 1080p: their cards are not bordered white boxes. They are soft
TINTED BANDS (no border), a large SOLID CIRCULAR orb with a coloured glow, a heavy title with a
small tracked label under it, and a white data panel carrying real values plus a status pill.

- Band component: background colour+0D, radius 24, orb 76px with shadow 0 12px 26px colour33
- tree/compare/recap rebuilt on bands; map chips are pills with solid orbs
- new `stack` scene: CSS-3D isometric plates (translateZ inside rotateX/rotateZ + preserve-3d)
- plan.json kids now carry real fields (bcrypt, sess_8f21, HS256, httpOnly) and statuses
- hyperframes added as a devDependency (448 registry blocks available)

Co-authored-by: CommandCodeBot <noreply@commandcode.ai>
EOF
```

**Do not commit** `docs/handoff/2026-12-08-NEW-LAPTOP-HANDOFF.md`,
`docs/superpowers/specs/2026-12-12-social-distribution-phase0-1-design.md` or
`research/social-distribution-fb-ig-tiktok-2026-12-12.md` — those are from another session, not
this work.

---

## 3. The reference: measured facts (do not re-derive)

Video `TnoW2ZrzUWI`, 2:05:39, 1920×1080, 42 chapters. 2,513 frames sampled every 3 s; 137 visual
changes detected; dense 10 fps passes used for animation timing.

> **CORRECTIONS — re-check of `ref.mp4` on 2026-12-12 (24 frames across all 2 h + 5 fps and 2 fps
> passes at 46:29–46:45). Where this box disagrees with §3/§4 below, this box wins.**
>
> 1. **Font is Montserrat ExtraBold/Black**, not Manrope (geometric `k`/`t`/`e` at full res).
>    Data, keys, code and counters are a **JetBrains Mono–style monospace**.
> 2. **No kicker above the headline.** Every scene: headline top-left (sentence case, ONE key term
>    violet — can be first word, e.g. "**429**, too many requests") + a short violet underline
>    (~170×7 px, rounded) **on every scene**, not only the title.
> 3. **The top-left headline never animates.** It swaps whole on the cut. A new scene (new headline)
>    every **~4–5 s**, i.e. one per spoken sentence.
> 4. **Word-by-word is for a large spoken phrase in the body**, e.g. the intro's
>    "System → Design → Architecture": each word fades in from a pale tint (~0.3 s), ~0.4–0.5 s apart,
>    on the spoken word, *while* the diagram builds under it.
> 5. **Cards are white boxes, not tinted bands.** 3–4 px slate border (`#94A3B8`), radius ~16, and a
>    **solid offset shadow ~12 px down-right, no blur**: violet `#7C3AED` = normal, red = error/fault,
>    slate = actors ("A client"). The tinted-band look (§4) is only one scene type, not the language.
> 6. **Content is live, not static.** Cards enter as a ghost (≈30 % opacity) then go solid within
>    ~0.5 s; then values count and fill on the voice (`0 / 100 → 10 → 51 → 93 → 100`, grid squares
>    filling, a progress bar growing, rows appearing one per beat, "429" → "Too Many Requests" →
>    `Retry-After: 30`). Arrows draw between cards after both exist.
> 7. **One running example across the whole course** ("CxB Shop": orders, payments, stock, real
>    product photos — backpack, mug, running shoes). Imagery comes from that through-line.
> 8. Top-right: the channel's own logo tile (dark rounded square). Use OUR mark, never theirs.
>
> **Status 2026-12-13:** points 1–6 are implemented in `cxb-deck.tsx`. Elements land on the spoken
> word via `cueTimes()`, which uses the TTS word timings the builder now passes as `scenes[i].words`.
> Plan fields: `accent`, `phrase`/`phraseAccent` (title), `panel`, `unit`, and `cue` on any list
> element. Video: `C:\Users\hp\Documents\cxb-style\white-editorial-demo-v2.mp4`.
> Still open: point 7 (running example + photos) and pacing (our tree scene runs 10 s; theirs change
> every 4–5 s).
>
> Evidence (not in repo): `C:\Users\hp\AppData\Local\Temp\claude\s\532125873633\scratchpad\recheck\`
> (`ref-sheet.png`, `word-build.png`, `word-headline.png`, `z-cqrs.png`).

**It is NOT dark-mode tech content.** 78 % of every frame is pure white.

| Token | Value | Source |
|---|---|---|
| Paper | `#FFFFFF` | 78 % of pixels |
| Ink | `#0F172A` (sampled `#10182C`) | text |
| Brand violet | `#7C3AED` (samples `#7030E0`–`#8040F0`) | kickers, underline, final clause |
| Blue / Green / Orange / Fuchsia | `#2563EB` / `#16A34A` / `#EA580C` / `#C026D3` | one hue per entity |
| Red | `#EF4444` | faults only |
| Hairline | `#E5E7EB` | card edges |

**Typography.** Heavy geometric grotesque; closest free matches Satoshi Bold → General Sans →
Inter 800 → Manrope 800. Headline ≈ 88 px (8 % of height), sentence case, final clause violet.
Kicker 18 px uppercase, tracked ≈ 0.18 em, violet. Body 18–20 px. Card title 28–34 px.

**Motion.**
- Headline words arrive one at a time, **0.4–0.6 s apart**, each a **0.3 s opacity fade**. Nothing
  slides, scales, rotates or bounces.
- Diagram build order: **nodes (0.2–0.3 s apart) → connectors → labels → legend**.
- Tree children land **one per 1.5–2.0 s**, i.e. one per spoken clause.
- Scene changes are **hard cuts on white**. No transition effects at all.
- No camera moves, no parallax, no zoom, no typewriter.

**Pacing.** Speech blocks 4–5 s; pauses 0.45–0.88 s (median 0.55), roughly one pause every 5 s.
Text appears with or just after the spoken word, never before.

Evidence: `C:\Users\hp\Documents\cxb-reference\gallery.html` (57 key frames with notes),
`sheet-word.png` (0.1 s word timing), `sheet-build.png`, `sheet-trans.png`, `crop-head.png`,
`scenes.json`.

---

## 4. What makes it premium (the discovery this session)

A full-resolution crop of the reference (`C:\Users\hp\Documents\cxb-reference\c1.png`) showed the
card recipe. This is the single most important finding — it is why the first demo looked cheap:

- **Not a bordered white box.** A soft **tinted band**: `background: colour + 0D` (5 % tint), no
  border, radius 24 px.
- **A large solid circular orb**, ~76–90 px, in the full accent colour, with the glyph in white
  and a coloured drop shadow (`0 12px 26px colour33`).
- **Heavy title (32–34 px) + a small uppercase label under it** in the accent colour, tracked
  0.16 em (`ORDERS`, `STOCK`, `EMAIL`).
- **A white data panel on the right** with tiny uppercase keys (`ORDER`, `ITEM`, `TOTAL`) over
  bold values, plus a **status pill** (`SAVED`, `SENT`) in a tinted rounded-full.
- **Real content**: `CXB-1042`, `Sneakers`, `$89.00`, `To: alex@mail.com` — specific, not generic.
- Generous padding, lots of air.

That recipe is implemented as `Band` / `Orb` in `cxb-deck.tsx`.

---

## 5. Honest assessment of the current demo

Good: white/violet identity, word-by-word headlines, tinted bands with orbs and real data, hard
cuts, the CSS-3D stack.

Still below the reference:

1. **The mockup scene is the weakest.** Theirs is a full, realistic e-commerce checkout with a
   product photo, cart, delivery options and a state change to "Thank you". Ours is a plain login
   form. This is the biggest visual gap.
2. **No photography.** The reference uses real product shots and stock images inside mockups;
   ours has none. This is what makes theirs feel expensive.
3. **The map is sparse.** Theirs fills the frame with a legend and denser nodes; ours leaves a lot
   of white at the bottom.
4. **Diagram scale.** Their node cards are larger and carry more information per node.
5. **Motion is uniformly 0.45 s per word.** Theirs varies — slower on the important word.

---

## 6. How to run it

```bash
# props only (voices the lines, writes explainer/public/lf-cxb-demo.json)
node longvideo/demo/build-cxb-demo.mjs --props

# full render -> longvideo/out/cxb-demo/cxb-style-demo.mp4
node longvideo/demo/build-cxb-demo.mjs

# a custom plan
node longvideo/demo/build-cxb-demo.mjs --plan=path/to/plan.json

# one still of a single frame (fast way to check a scene)
cd explainer && npx remotion still remotion/index.ts CxbDeck ../../shot.png --frame=870 --props=public/lf-cxb-demo.json
```

Voice: `en-US-AndrewNeural` via Edge TTS, driven by `longvideo/urdu-demo/urdu-tts.py`
(`URDU_VOICE`, `URDU_DIR` env vars — the same script serves English and Urdu).
No on-screen captions: the reference has none.

Render time: ~70 s for 49 s at `--concurrency=2`. A plan containing a `three` scene switches to
`--concurrency=1` automatically.

---

## 7. Next steps, in order

1. **Commit the five modified files** (commands in §2).
2. **Fix the mockup scene** — rebuild it as a realistic checkout: product thumbnail, order
   summary rows, a violet "Place order" button, then a state change to a "Thank you" card. This
   is the highest-value visual change.
3. **Add imagery** — the pipeline already has `lib/scene-media.mjs` (Agnes AI drawings, Pixabay
   clips, Wikimedia). Use it for product shots inside mockups. Note the owner's standing rule:
   **images must actually match the words being spoken.**
4. **Register the template** — add `cxb-deck` to the template registry (`lib/registry` /
   templates catalog) so the pipeline can select it like the other compositions.
5. **Wire the planner** — an LLM writes `plan.json` from a script. `validatePlan()` is the guard;
   it already rejects unknown types, missing fields, bad colours, missing icons and dangling map
   links. Do not bypass it.
6. **Long form** — the demo is 49 s. A 10–16 min episode is the same scene types with more
   chapters; Shorts come from `longvideo/shorts-clips.mjs` on the finished long video.

Open decisions the owner has not made: whether the 3D scene belongs at all (they asked for
Three.js, but the reference has no 3D and it costs 20+ minutes to render), and whether captions
should ever appear.

---

## 8. Gotchas learned the hard way

- **A `Fade` wrapper flattens `preserve-3d`.** Wrapping each 3D plate in an opacity div collapsed
  the whole stack into one plate. Opacity must live on the same element as the transform
  (`Plate` component).
- **The WebGL scene hung a render for 20+ minutes.** If `new THREE.WebGLRenderer` throws, the
  `delayRender` handle never resolves. It is now wrapped in `try/finally`, and plans with a
  `three` scene render at `--concurrency=1`. Even so, 140 WebGL frames cost many minutes under
  software rendering — prefer the `stack` scene.
- **Never pipe `remotion render` through `findstr`/`more`.** The pipe buffers and the log stays
  empty until exit, so you cannot see progress. Redirect to a file instead.
- **Headline auto-fit** is `1728 / (characters * 0.56)`; pass a larger `size` and it shrinks to
  fit rather than wrapping. Wrapping used to put the underline between two lines.
- **`explainer` needed `@types/react`** — without it the IDE reports 166 phantom errors. The
  renderer uses esbuild so it never blocked the build, but the tree was unreadable.
- **`yt-dlp` cannot merge** without ffmpeg on PATH; merge manually with the portable ffmpeg in
  `ffmpeg-bin/`.
- **The repo is public.** The reference's frames and the downloaded video stay in
  `Documents`, never in the repo. Only written analysis is committed.
- **Grep is unreliable in this repo** (ignore rules). Read files directly or use `findstr`.
- Semicolons and `&&` chaining in cmd.exe behave oddly; run commands separately.

---

## 9. File map

```
explainer/remotion/cxb-deck.tsx      the composition: Fade, Icon/ICONS, Headline, Chip, Card,
                                      Orb, Band, Plate, and one component per scene type
explainer/remotion/Root.tsx           registers CxbDeck, duration from props
longvideo/demo/plan.json              the deck (title, kicker, headline, line, scene fields)
longvideo/demo/build-cxb-demo.mjs     validate → voice → timing → render
lib/cxb-plan.mjs                      SCENE_TYPES, COLOUR_NAMES, ICON_NAMES, validatePlan,
                                      normalisePlan
longvideo/urdu-demo/urdu-tts.py       Edge TTS helper (Urdu or English), word timings
tools/ref-*.mjs                       reference capture toolkit: scenes, sheets, palette,
                                      crop, gallery
research/cxb-reference-blueprint-*.md the written analysis of the reference
```

### HyperFrames

Installed as a devDependency: **v0.10.39**, `npx hyperframes catalog` lists **448 blocks and
components** (e.g. `terminal-simulator`, `three-orbiting-cards`, `state-chip-rail`,
`split-tilt-cards`, `vox-annotate`, `titlecard-calm`). It is **not used in the render path** —
the deck renders in Remotion, which is what the rest of this project uses. If a HyperFrames path
is wanted later, `hyperframes add <name>` installs a block into a HyperFrames project; it does
not drop into Remotion.
