# How tech YouTube videos are actually made — research for the new channel (2026-12-09)

**Read this, then decide.** No code was written for this note. It answers three things: what
the real tech-video looks are, what tools/plugins/skills produce each one, and what we already
have installed in this repo.

> **Honesty about method.** Live web search was erroring out while I wrote this (repeated 502s),
> so the archetypes and tool mapping below come from domain knowledge plus a close read of this
> repo. The project names are the well-known canonical ones. If you want a specific channel
> measured frame-by-frame (like I did for Cloud X Berry), say which one and I will capture it
> with `scripts/style-harvest.mjs`.

---

## 0. The most important finding: we already own most of these looks

`explainer/remotion/Root.tsx` registers **14 compositions**, and there are 3 more entry points.
The ones that are already tech-video looks:

| Composition | What it is | State |
|---|---|---|
| **`TechVideo`** | "Dark Mode Minimalist Tech" — black background, neon cyan/green/purple/yellow, JetBrains Mono, **7 scene types: title · terminal · counter · bars · clash · code · end**. Terminal windows with char-by-char typing, drawn SVG flow lines, growing bars, ticking counters. | registered, wired, unused |
| **`TechExplain`** | the demo version of the same family | registered |
| **`VoxCollage`** | paper-collage / Vox editorial look | registered |
| **`DocV2`** | the vox storybook engine: cream paper, red kicker, ghost numerals, photo cards, karaoke captions | in production for the finance channels |
| `Explainer`, `LongVideo`, `Reel`, `Teacher`, `PsychToon`, `CapShowcase` | other looks | registered |
| `LivingMap` / `MixedDoc` / `LivingDiagram` / `ImageDoc` | the map, diagram and image-led looks I built | separate entry points |

**So "make me a tech template" is mostly a choice among things that exist, not a build from
zero.** What is missing is a *decision* about which look, and then the wiring (a template entry,
a planner prompt, a thumbnail style).

---

## 1. The seven real tech-video archetypes

These are the shapes you actually see on tech YouTube. Every channel is a mix of two or three.

### 1.1 Dark minimalist / "code on black" — Fireship, Theo, Web Dev Simplified

**Looks like:** pure black or near-black, one bright accent, huge type, an editor or terminal
window floating in the middle, very fast cuts (1–3 s), text that pops or types itself, no human
face, no decoration.

**How it is made:** screen capture of a real editor/terminal + a motion layer for the type and
zooms. Editors use After Effects or Premiere; Fireship's own stack has been described as
screen capture plus heavy motion graphics. The newer route is programmatic: **Remotion** or
**Motion Canvas**, where the code itself is a React/TS component and the type/terminal/cursor
animations are code.

**We already have this** — `TechVideo`. Its scene vocabulary (title, terminal, counter, bars,
clash, code, end) is exactly this archetype.

### 1.2 Diagram / system-design animation — ByteByteGo, Exponent, system-design channels

**Looks like:** white or dark canvas, boxes for services, arrows for requests, icons, a packet
that travels along an arrow, one box lighting up at a time. No faces, no stock footage.

**How it is made:** bespoke SVG or shape layers animated step by step. The common tools are
After Effects shape layers, **Excalidraw** drawings animated, or **D2 / Mermaid** rendered to SVG
then animated. Programmatic options: **Motion Canvas** (TypeScript, made for exactly this) and
**Manim** (Python, vector, precise).

**We have the primitives**: `@remotion/paths` (draw-on SVG lines — this is how routes/arrows
animate), `@remotion/rough-notation` (hand-drawn circles/underlines), `d3-geo` for maps.
`LivingDiagram` is already a node-and-edge diagram renderer.

### 1.3 Whiteboard / hand-drawn explainer — CS and math channels

**Looks like:** a hand draws a diagram while a voice explains; imperfect strokes, arrows,
circles, underlines.

**How it is made:** VideoScribe / Doodly (paid, template-driven), or **Excalidraw** + animation,
or programmatically with **rough.js** and a draw-on dash animation.

**We have it cheap**: `@remotion/rough-notation` is installed, and `@remotion/paths` does the
stroke animation. This archetype is nearly free for us.

### 1.4 Manim / mathematical — 3Blue1Brown lineage, algorithm and ML explainers

**Looks like:** precise vector animation, equations, transforms, a graph mutating as it is
explained.

**How it is made:** **Manim** (Python). Very high quality ceiling, but it is its own language,
and on Windows it needs Cairo/Pango/LaTeX — a heavy install. It cannot read our JSON props
without a bridge.

**Not installed here.** Worth it only if we commit to math-heavy topics.

### 1.5 Terminal / CLI demo — dev-tool and DevOps channels

**Looks like:** a terminal typing a command, output appearing, a TUI, a spinner.

**How it is made:** **asciinema** (record a real TTY, replay as a cast), **Charm VHS** (write a
`.tape` script, render a clean GIF/MP4 — the most "designed-looking" option), or
**terminalizer**. Inside Remotion you re-create the look with the mono font you already ship.

**We already fake this well**: `TechVideo`'s `terminal` scene types the characters itself, so it
needs no external recorder.

### 1.6 Code presentation — snappify, Carbon, ray.so, Shiki Magic Move

**Looks like:** a pretty code card, syntax highlighted, then the code **morphs** — lines move,
a line is highlighted, code diffs itself.

**How it is made:** **Shiki** for highlighting (works in React), **Shiki Magic Move** or
**Code Hike** for the animated transition, snappify for a hosted editor. Static images from
Carbon/ray.so are common but look static.

**We have nothing for code morphing yet.** This is the one genuinely missing capability, and it
is the signature move of the best code-explainer channels.

### 1.7 Paper collage / editorial — Vox, Johnny Harris

**Looks like:** torn paper, tape, photographs, highlighter labels, arrows drawn over evidence.

**How it is made:** After Effects + paper textures and stock packs; or programmatically.

**We have it**: `VoxCollage` composition, plus the Vox layer I built (`scene-vox.mjs`:
highlight labels, annotations, stepped 12 fps motion).

---

## 2. The tool / plugin / skill inventory

### Already installed and proven in this repo

| Tool | Used for | Notes |
|---|---|---|
| **Remotion 4.0.524** + `@remotion/cli` | all rendering | proven locally (52 s Urdu demo rendered on this laptop) |
| `@remotion/paths` | draw-on SVG lines, arrows, routes | installed |
| `@remotion/rough-notation` | hand-drawn circles/underlines | installed |
| **d3-geo**, topojson-client, world-atlas | maps, geo projection | installed |
| **sharp** | image compositing, contact sheets | installed |
| **opentype.js**, pdfkit | text-on-path, vector text | installed |
| **ffmpeg** (portable, in `ffmpeg-bin/`) | encode, frames, audio | installed & tested |
| **playwright-core + puppeteer-core** | browser capture (the style-harvest tool) | installed |
| Inter / JetBrains Mono / Playfair / Anton / Archivo / Oswald / Caveat / PatrickHand | type | in `explainer/public/fonts` |
| **Noto Nastaliq Urdu, Naskh Arabic, Devanagari** | Urdu/Hindi text | added yesterday |

### Skills available to the agent right now (in `~/.agents/skills`)

Ten HyperFrames skills plus design/media skills. Most relevant:

- `hyperframes`, `hyperframes-core` — HTML-based composition authoring
- `hyperframes-registry` — **~400 installable blocks and components**; the naming in its own
  description includes *code window, terminal window, data chart, map, grain, glitch, CRT
  scanlines, chromatic aberration, shimmer sweep, confetti*. Search ranks all of them with
  nothing installed.
- `hyperframes-animation`, `hyperframes-keyframes` — timeline and keyframe work
- `hyperframes-audio`, `media-use` — BGM, SFX, images, icons, logos, TTS voiceover, captions,
  background removal, LUTs
- `hyperframes-cli`, `hyperframes-studio`, `hyperframes-creative`
- `create-viz`, `data-visualization` — charts and data stories
- `design-system`, `design-tokens`, `design-component`, `design-critique`, `design-review`,
  `frontend-design`, `image-to-code`, `image-logo-icons`, `redesign`, `prototype`

### Installable, costs and risks

| Option | What it buys | Install cost | Runtime risk |
|---|---|---|---|
| **`@remotion/three`** | real 3D (Three.js inside Remotion) | one npm package | medium — 3D is slow to render |
| **Shiki + `shiki-magic-move`** | proper code highlighting + **animated code morph** | two npm packages | low |
| **`@remotion/lottie` / Rive** | designer-made vector loops | npm + asset | low |
| **HyperFrames CLI** (`npx hyperframes`) | the ~400 registry blocks | CLI + project scaffold | medium — new runtime, we have no project yet |
| **Manim** | math/algorithm animation | Python + Cairo/Pango/LaTeX | high on Windows |
| **asciinema / Charm VHS** | real terminal recordings | external binaries | low, but only for terminal scenes |
| **Motion Canvas** | TypeScript animation, made for dev explainers | npm + build chain | medium — second animation runtime |

Note: this repo already has `hyperframes/render-hybrid.mjs`, which wires **Motion Canvas +
Theatre.js + Remotion** into one HyperFrames timeline. So the machinery for mixing engines
exists as a prototype.

---

## 3. Five template directions, ready for you to choose

Each one is a *look*, not a topic. I would build whichever you pick as one composition + one
template entry, then reuse it for every video.

### A. "Dark Tech" — the Fireship archetype
Black, neon accent, huge type, terminal windows, counters, clash-of-two-things, no faces.
**Stack:** `TechVideo` (already exists) + a better planner vocabulary.
**Effort:** small — polish what exists. **Risk:** low.
**Best for:** news, tools, comparisons, "X vs Y", short punchy videos (6–12 min).

### B. "System Diagram" — the ByteByteGo archetype
Boxes, arrows, a request travelling, one box lighting at a time. White or dark.
**Stack:** Remotion + `@remotion/paths` + a diagram planner (extend `LivingDiagram`).
**Effort:** medium. **Risk:** low — we have the drawing primitives.
**Best for:** architecture, networking, "how X works under the hood".

### C. "Code Morph" — the code-explainer archetype
A code card that highlights lines and **morphs** as the explanation progresses.
**Stack:** Shiki + `shiki-magic-move` inside Remotion (new dependencies).
**Effort:** medium. **Risk:** low-medium.
**Best for:** language concepts, OOP, APIs, refactoring. *This is the one capability we truly
lack, and it is what makes code channels feel expensive.*

### D. "Editorial Vox" — paper, highlighter labels, drawn annotations
Torn paper, photos, yellow highlight labels, circles and arrows over evidence.
**Stack:** `VoxCollage` + the `scene-vox.mjs` layer I built (labels, annotations, stepped motion).
**Effort:** small — exists. **Risk:** low.
**Best for:** story-driven explainers, "the history of X".

### E. "Whiteboard" — hand-drawn on cream
Drawn strokes, rough circles, arrows, handwritten type.
**Stack:** `@remotion/rough-notation` + `@remotion/paths` + PatrickHand/Caveat fonts (installed).
**Effort:** small. **Risk:** low.
**Best for:** fundamentals taught to beginners.

**My recommendation:** **A + B + C as one system.** Dark Tech for the shell and the labels,
System Diagram for "how it works", Code Morph for code. That combination is what the strongest
dev channels use, and A and B are mostly already in the repo — so the only genuine new build is
C (code morphing). D and E are cheap add-ons we can switch on per video.

---

## 4. What I need from you

1. **Which of A–E?** (my pick: A + B + C; say if you want D or E instead)
2. **Vertical or long-form?** Shorts (9:16, 40–60 s) or 10–16 min long-form? The same look is
   set up differently.
3. **Faces or faceless?** All of the above are faceless. If you want a presenter or avatar, that
   is a different stack (avatar video), and worth saying now.
4. **One sample topic to render**, in Urdu, so the sample is real and not a placeholder.
5. **Palette:** keep the neon-on-black, or a different brand colour set?

Once you answer, I will build exactly one template, render one 3-minute Urdu sample, and stop
for your review before any channel wiring.
