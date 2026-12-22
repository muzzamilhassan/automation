# Spec + QA — No double subtitles on clip Shorts (2026-12-22)

## Findings (evidence)

- There is no `lf-clean-debt-free-doctrine` artifact for any DFD doc since 16 Dec.
  Run 50729154081 (21 Dec) has only `lf-`, `lf-srt-` and `lf-meta-`.
- **Cause: the copy is not needed for this render, so nothing is broken.** The
  caption-free copy (`episode-clean.mp4`) is made only by the storybook lane
  (`yt-deepdive.mjs` renderStorybookVisuals: DocV2 with `captions: false`).
  DFD's template `editorial-deck-dark` renders in the diagram lane
  (`doc_render: 'diagram'`, style `editorial` → CxbDeck). The 21 Dec log shows
  `[diagram] ✅ episode rendered`. CxbDeck has no caption layer: there is no
  Captions component in `explainer/remotion/cxb-deck.tsx`. Frames taken at 125 s,
  400 s and 700 s of the 21 Dec render show headlines, cards and the spoken
  phrase, but no subtitle bar.
- So cutting this render with the clip's own captions gives one caption layer,
  not two. The real gap is elsewhere: the clipper could not tell a captioned
  render from a caption-free one. A storybook doc whose clean render failed, or
  a mixed map/images doc (ImageDoc/MixedDoc burn captions when their lines carry
  words), would have got a second layer.

## Requirements (EARS)

- R1: EACH doc lane SHALL report whether its render shows captions
  (`captionsBurnt`):
  - storybook: true
  - diagram, editorial / tile / glow / paper: false
  - diagram, map / images: true only when mixed
  - b-roll lane: false

  yt-deepdive writes this to `demos/deepdive-<slug>/episode-render.json`.
- R2: Staging SHALL copy it into `lf-meta-<slug>.json`. The doc-day feed's
  `meta.json` SHALL say `captionsBurnt: false` when it feeds the caption-free copy.
- R3: THE CLIPPER SHALL burn its own captions only when it cuts from the clean
  copy, when the meta says `captionsBurnt: false`, or, for older metas without
  the flag, when the channel's template renders no captions. WHEN it is not
  known, it SHALL add no clip captions: a Short without captions is better than
  one with two layers.

## QA (plain English)

1. Next DFD run on 23 Dec (~04:05 UTC): the clips log shows
   "captions: clip captions on — the channel's template renders no captions".
   The Short has exactly one caption line, under the picture.
2. Next documentary day for any channel: `lf-meta-<slug>` contains
   `"captionsBurnt": true|false`.
3. A storybook channel whose clean copy failed: the log says "no clip captions —
   the documentary already shows captions", and the Short shows only the
   documentary's own captions.
