# Visual reverse-engineering: Cloud X Berry — "System Design Architecture Patterns Full Course in 2 Hours [FREE]"

Reference: `https://www.youtube.com/watch?v=TnoW2ZrzUWI` · video id `TnoW2ZrzUWI` · channel
**Cloud X Berry** (@TheCloudXBerry) · 2:05:39 (7,539 s) · 1920×1080 · 42 chapters.
Analysed 2026-12-10. **Research only — no script and no video was produced.**

---

## 0. Method, access, and what I could not do

**Access.** I downloaded the full video at 1080p (236 MB video stream + audio) with `yt-dlp`,
merged the streams with ffmpeg, and worked from the local file. Everything below is measured
from that file, not from memory or from the thumbnail.

**Passes run**

| Pass | What | Result |
|---|---|---|
| Sampling | 1 frame every 3 s across the whole video | **2,513 frames**, full coverage |
| Clustering | perceptual distance between consecutive samples, cut where the picture changes | **137 visual changes** |
| Dense | 10 fps for 0:00–0:07, 5 fps for 0:17–0:35, 5 fps for 0:17–0:19 | word and element timing |
| Full-res crops | headline, body, code, cards | typography identification |
| Colour | per-frame sampling, accents isolated by saturation | PALETTE below |
| Audio | `silencedetect` at −32 dB, 0.45 s minimum, 4-minute window | pacing numbers |

**Honest limits**

- **I cannot hear the audio.** My audio section reports measurements (pause lengths, speech-block
  lengths), not judgements about voice tone, music or sound effects. I make no claim about
  background music.
- **Font identity is inferred**, not proven. I give the closest matches and the evidence.
- **Tool identity is inferred.** Nobody can tell Remotion from After Effects from a screen
  recording of a slide deck. I say what the visuals are consistent with, and what they are not.
- Timings are measured to the nearest 0.1–0.2 s (dense pass) or 3 s (survey pass). Anything
  coarser is labelled an estimate.

**Evidence artifacts** (all local, none committed — the repo is public and these are their frames):

```
C:\Users\hp\Documents\cxb-reference\
  gallery.html       57 key frames, each with timestamp, chapter and a written note
  frames\            2,513 sampled frames (every 3 s)
  dense\             10 fps / 5 fps passes for animation timing
  keys\              57 full-resolution key frames used by the gallery
  sheet-intro.png    first 33 s
  sheet-m1.png       Module 1 survey (24 tiles)
  sheet-m2.png       Modules 2–3 survey (24 tiles)
  sheet-m3.png       Modules 4–5 survey (24 tiles)
  sheet-end.png      ending and recap
  sheet-text.png     headline reveal at 0.2 s steps
  sheet-word.png     word-by-word reveal at 0.1 s steps
  sheet-build.png    diagram build-up at 1 s steps
  sheet-trans.png    a scene transition at 0.2 s steps
  crop-head.png      headline at full resolution
  scenes.json        the 137 detected segments with start/end/duration
```

---

## 1. The finding that matters

**This is not a dark-mode tech video.** It is a **white-background, purple-accented editorial
"whiteboard" motion graphic** — much closer to ByteByteGo or a well-made Notion deck than to
Fireship. 78 % of every frame is pure white. The accent colour is a single violet, and colour is
spent only where it carries meaning (one hue per service, red only for faults).

Motion is **almost entirely fade-in**. There are no camera moves, no zooms, no parallax, no
bounces, no kinetic typography. The video earns its energy from *content appearing in the right
order*, not from movement.

If the English video is to feel like this, the three decisions that matter are: **white paper,
one violet, and build-up by fade**.

---

## 2. Scene grammar — twelve slide types, repeated for 2 hours

Every scene in the course is one of these. The whole 125 minutes is these twelve, in rotation.

| # | Type | What it looks like | Where it appears |
|---|---|---|---|
| 1 | **Opening** | Empty white, then a kicker and a headline assemble word by word | 0:00 |
| 2 | **Section frame** | Kicker top-left (purple, underlined) + a small uppercase label; content below | constant |
| 3 | **Architecture map** | Rounded node pills with colour chips, thin connectors, a legend at the bottom | 0:03, 3:06, 107:00 |
| 4 | **Browser mockup** | Real-looking e-commerce UI with product photos, cart, checkout | 0:09–0:17, 55:47 |
| 5 | **Phone mockup** | Mobile app card floating on white | 28:30, 74:30, 95:53 |
| 6 | **Inbox mockup** | Email client with avatar and message rows | 69:00 |
| 7 | **Code mockup** | Light-theme editor, syntax colours, a highlighted line | 5:00, 92:06, 125:20 |
| 8 | **Build-up tree** | One black pill on the left, trunk line drawn right, child cards landing one at a time | 18:00–33:00 |
| 9 | **Two-card compare** | Left card and right card, connected by an arrow or a bracket | 41:38, 87:00, 103:00 |
| 10 | **State machine** | Closed → Open → Half-open pills with arrows | 83:00 |
| 11 | **Annotated chart** | Bars or a line with red dots, labels, and a caption | 79:00, 59:12, 61:00 |
| 12 | **Recap / divider / quiz / thanks** | Numbered chips in a row; a centred module title; a 4-question quiz; a 4-card grid | 45:19, 71:00, 125:00, 125:35 |

**Every pattern in the course gets the same treatment:** name the problem at the top of the
frame, show a concrete scene, then build the diagram in front of the viewer.

---

## 3. Layout system (measured on 1920×1080)

| Element | Position | Size |
|---|---|---|
| Headline baseline block | x ≈ 96 px, y ≈ 60–200 px | cap height ≈ 62 px → **font ≈ 88 px** (≈ 8 % of frame height) |
| Purple underline | starts at headline x, ~24 px below baseline | **~10 px tall**, rounded ends, width = first word or clause |
| Kicker (uppercase) | above the headline, same left edge | **≈ 18 px**, letter-spacing ≈ 0.18 em, violet |
| Logo | top-right | **≈ 72 × 72 px**, violet rounded square |
| Main diagram | optically centred, roughly x 380–1450, y 300–820 | fills ≈ 55 % of width |
| Safe margin | **≈ 96 px** on all sides; nothing within 60 px of an edge | — |
| Negative space | **60–90 % of the frame is empty white** in most scenes | — |

**Composition is left-weighted at the top, centred at the bottom.** The headline anchors the
eye top-left; the diagram sits low-centre; the right side is often deliberately empty so that
incoming elements have somewhere to land. Nothing is ever centred as a whole frame except the
module dividers and the "thank you" grid.

**Hierarchy is carried by scale, not by weight or colour.** Three sizes do all the work:
headline (~88 px) → card title (~28 px) → label (~18 px). There is no mid-size noise.

---

## 4. Typography

**Family.** A heavy geometric grotesque. Evidence from the full-resolution crop: circular `O`,
flat horizontal terminals on `s` and `e`, double-storey `a` with a small bowl, an angled cut on
the top of `t`, tight sidebearings. That is the signature of **Satoshi Bold**, **General Sans**,
**Inter ExtraBold** or **Manrope ExtraBold** — in that order of similarity. It is not Helvetica,
not Roboto, not Poppins (Poppins is single-storey `a`).

*Closest free alternatives:* **Satoshi Bold** (Fontshare, free), **Inter 800**, **Manrope 800**.

**Scale.**

| Role | Size | Weight | Case | Colour |
|---|---|---|---|---|
| Headline | 88–96 px | 800 | Sentence case | Ink, final clause violet |
| Sub-headline / statement | 44–52 px | 700 | Sentence case | Ink |
| Card title | 26–30 px | 700 | Sentence case | Ink |
| Body / card row | 18–20 px | 500 | Sentence case | Ink 80 % |
| Kicker / badge | 14–18 px | 700 | UPPERCASE, tracked +0.16–0.2 em | Violet or grey |
| Code | 18–22 px | 400–500 | as written | syntax colours |

**The two-tone headline is the single strongest typographic device.** The sentence begins in
near-black and the **final clause turns violet** — "One simple step, **a lot happens**",
"Different machines, **different teams**", "Most courses **teach a list**". It does the work a
highlight animation would do, without any movement.

**Line length is short** — headlines never exceed about 45 characters, which is why they can sit
at 88 px without wrapping.

---

## 5. Colour palette (sampled, not guessed)

Values are the modal quantised colour of that hue family across frames. Treat as ±3 per channel.

| Role | HEX | Usage | Frequency | Confidence |
|---|---|---|---|---|
| Paper | `#FFFFFF` | entire background | **78 % of all pixels** | exact |
| Paper shade | `#F8F8FC` / `#F4F0FF` | card fills, mockup chrome | ~3 % | high |
| Ink | `#0F172A` → sampled `#10182C` | all text, black pills | ~3 % | high |
| **Brand violet** | **`#7C3AED`** (samples `#7030E0`–`#8040F0`) | kickers, underline, headlines' final clause, core nodes | the dominant accent | high |
| Blue | `#2563EB` (sampled `#3060E0`) | Orders service, "A call" card | medium | high |
| Green | `#16A34A` (sampled `#20B050`) | success, Payments, checkmarks, callouts | medium | high |
| Orange | `#EA580C` (sampled `#D07010`) | Inventory, warnings, "Pack the box" | medium | high |
| Fuchsia | `#C026D3` (sampled `#A020B0`) | "Send an email", "An event" | low-medium | high |
| Red | `#EF4444` | **only faults**: charged twice, failed call, timeout, error badge | low, deliberate | high |
| Border | `#E5E7EB` | 1 px card hairlines | constant | high |

**How colour is used — the rules**

1. **One hue per entity, forever.** Orders is always blue, Payments always green, Inventory
   always orange, Email always fuchsia. The viewer learns the legend once and it never changes.
2. **Red is a verdict, not a decoration.** It appears only where something is wrong. When red
   appears, the sentence is about a failure.
3. **Violet is the voice of the narrator,** not of any entity — it marks headings and the point
   being made.
4. **No gradients.** Flat fills, 1 px borders, one soft shadow. No glow, no bevel, no texture.

---

## 6. Word-by-word animation — measured at 0.1 s

This is the section that matters most, so here is the raw evidence rather than a description.

**Headline reveal, 0:00–0:03** (10 fps pass)

| Time | State |
|---|---|
| 0.0 | blank white |
| 0.2 | kicker "Welcome to this course" appears, violet, underlined |
| 1.3 | headline still absent |
| 1.4 | **"System"** at low opacity |
| 1.5 | "System" at full opacity |
| 1.6 | "System" solid; **"Design"** at low opacity |
| 1.7 | "System Design", Design still light |
| 1.8 | "System Design" solid |
| 2.1 | **"Architecture"** at low opacity, in violet |
| 2.2 | "Architecture" at full violet |
| 2.3 | full headline settled |

**Read the grammar:**
- **One word at a time**, roughly every **0.4–0.6 s**.
- Each word **fades in over ≈ 0.3 s** — low opacity to full opacity.
- **Nothing moves.** No slide, no scale, no rotation, no bounce, no mask. The word appears where
  it will stay.
- Words **do not disappear**; the sentence accumulates.
- The **final clause is violet from the moment it appears** — the colour is not animated on
  afterwards.

**Diagram build, same window**

| Time | What appears |
|---|---|
| 1.4 | "Web shop" and "Call app" pills at low opacity |
| 1.5 | "API gateway" pill, orange |
| 1.6 | "Orders" pill + "Orders DB" |
| 1.7 | "Payments" + "Payments DB"; "Inventory" faint |
| 1.8 | "Inventory" + "Stock DB" |
| 2.0 | **connector lines draw in** |
| 3.0–3.2 | legend chips at the bottom |

**Node cadence ≈ 1 node per 0.2–0.3 s while the headline is still assembling**, then the
**connectors land after the nodes**, then the legend. That order is consistent all through the
course: **nodes → lines → labels → legend.**

**Build-up tree, 0:18–0:33** (5 fps pass)

| Time | Event |
|---|---|
| 18.0 | black pill "Place order" alone, centred-left |
| 21–23 | trunk line drawn to the right, then down |
| 24 | child 1 "Check stock" lands (green) |
| 26 | child 2 "Charge the card" (blue) |
| 28 | child 3 "Save the order" (violet) |
| 30 | child 4 "Send an email" (fuchsia) |
| 31 | child 5 "Pack the box" (orange) |
| 33 | all five settled, hold |

**Child cadence = 1 every 1.5–2.0 s.** That is roughly **one child per spoken clause** — the
cards land as he says them, not on a fixed timer. Each card fades in with a very slight upward
shift (≈ 8–12 px) over ≈ 0.25 s; it is subtle enough to read as a settle rather than a slide.

**What never happens** (checked across all 137 scenes and the dense passes):
no typewriter effect, no per-character animation, no text that moves after landing, no text that
scales, no bounce or overshoot, no motion blur, no rotation, no parallax, no camera push or pull,
no zoom transitions, no wipes, no shapes that morph.

---

## 7. Transitions

**Hard cuts, on white, with no transition effect.** Verified at 0.2 s granularity across
17.0 → 18.0: the browser mockup is gone in one frame and the new scene's elements begin fading
within ~0.2 s.

Why it works: because the background is the same white in every scene, a cut has nothing to
hide. There is no flash, no dip, no slide.

Three exceptions that are *internal* to a scene rather than cuts:
1. A mockup **changes state** in place — product page → checkout → "Thank you!" (0:09–0:17).
2. A **module divider** resets the whole frame to a centred title (73:14, 98:07).
3. A **recap chip row** assembles one chip at a time (71:00).

---

## 8. Pacing and audio (measured)

`silencedetect` over 300–540 s, −32 dB, 0.45 s minimum:

- **Speech blocks ≈ 4–5 s**, **pauses ≈ 0.45–0.88 s** (median ≈ 0.55 s), roughly **one pause every
  5 s**.
- That is a **calm, deliberate, teacher pace** — about 140–155 words per minute if read as
  continuous speech, but delivered with a clean breath at every sentence boundary.
- **Narration is continuous**; there are no long dead-air gaps.

**Synchronisation:** text does **not** appear before the voice. From the dense pass, the headline
word and its diagram nodes appear **simultaneously with, or immediately after, the spoken word**
(within ~0.2–0.4 s). The visual is a *transcript of the sentence as it is being said*, not a
preview of it.

I cannot verify music or sound effects by listening. By measurement alone there is continuous
vocal-band energy with short pauses; I would not claim a music bed either way.

---

## 9. How this was probably produced (clearly labelled as inference)

**What the visuals are consistent with:** a **browser-rendered deck** — HTML/CSS/SVG with a
timeline — captured or rendered frame by frame. Evidence:

- Rounded corners, 1 px hairlines and soft shadows are identical across scenes — the signature of
  CSS components, not hand-drawn AE shape layers.
- Mockups are *real UI*, not illustrations: consistent product photography, real form controls,
  realistic email clients.
- Every animation is an opacity/position change on a DOM-like element; there are no AE-style
  effects (no blurs, glows, particles, 3D layers, expressions).
- The same twelve components repeat for two hours — a component library, not bespoke scenes.

**What it is less consistent with:** pure After Effects (the UI fidelity and the identical
component chrome would be enormous manual work), and pure Manim (no mathematical vector style).

**If I were to reproduce it,** the shortest path on our stack is **Remotion**: one React
component per slide type, a shared `fadeIn(delay)` helper, sequencing driven by word timings, and
real UI mockups built as HTML. That is a component-library job, not an animation job.

I cannot name the tool they used, and I will not pretend to.

---

## 10. What makes this video visually distinctive

Ranked by how much each decision contributes to the identity:

1. **White paper, not dark.** It reads as a document, which is why it feels authoritative and
   calm rather than hype.
2. **The violet underline.** A thick rounded bar under the first clause — it appears in almost
   every frame and is the closest thing to a logo the style has.
3. **The two-tone headline.** Ink for the setup, violet for the payoff.
4. **Colour as a permanent label.** Each service keeps its hue for two hours. This is what makes
   a 2-hour diagram course readable.
5. **Extreme negative space.** One idea per frame, 60–90 % empty.
6. **Fade-only motion.** Nothing moves; things arrive. The restraint is the style.
7. **Real UI mockups instead of abstract boxes.** You recognise the checkout page, so the
   abstraction lands.

---

## 11. Recreation blueprint (style tokens, for the English video)

**Canvas** 1920×1080 · white `#FFFFFF` · safe margin 96 px.

**Type** Satoshi Bold / Inter 800. Headline 88 px sentence case; final clause `#7C3AED`.
Kicker 18 px uppercase, tracked, violet. Card title 28 px. Body 18 px. Code 20 px.

**Signature elements**
- Violet underline: 10 px, rounded, under the first clause, 24 px below baseline.
- Entity chips: 1 px border, 8 px radius, coloured icon square + label, one hue per entity.
- Cards: white, `#E5E7EB` hairline, radius 14 px, shadow `0 1px 2px rgba(16,24,40,.06)`.
- Legend row at the bottom when a diagram has more than three entity colours.

**Motion rules**
- Entrance = opacity 0 → 1 over 0.3 s. Nothing else.
- Words: one per 0.4–0.6 s. Nodes: 0.2–0.3 s apart. Children of a tree: 1.5–2.0 s apart.
- Order: nodes → connectors → labels → legend.
- Scene change: hard cut. No transition effect.
- Never: typewriter, bounce, zoom, parallax, rotation, morph, glow.

**Structure rules**
- One idea per frame. Headline states the idea; the diagram is the evidence.
- At least 60 % empty white in every frame.
- Every scene ends on a settled, complete picture and holds for ~0.5–1 s before the cut.

---

## 12. One thing I need from you

Your brief ended mid-sentence:

> "The English video should follow the"

I have the analysis and the recreation blueprint ready, but I do not know what constraint you were
about to add — for example: *the same visual language but a different topic*, *the same pacing but
shorter*, or *the same style in English for a specific audience*. Tell me that line and I will
turn this into the production blueprint before anything is built.
