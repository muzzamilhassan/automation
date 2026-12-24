# Storybook documentary: one footage render instead of two (24 Dec 2026)

*QA: [storybook-single-render-qa.md](../../qa/storybook-single-render-qa.md). Owner approved the work on 24 Dec
("yes start all three agents"). Built OFF by default: production renders exactly as today until the owner flips the
switch.*

**Why:** a storybook documentary on a channel whose Shorts are cut from the documentary (`shortsSource: clips`)
renders the WHOLE episode twice with Remotion (`yt-deepdive.mjs` `renderStorybookVisuals`, "render (SB-9)"):

1. the captioned `demos/deepdive-<slug>/episode.mp4` (DocV2, `--port=3492`, concurrency 2, then a concurrency-1 retry;
   fatal if both fail) — YouTube upload, staged as artifact `lf-<slug>`;
2. the caption-free `episode-clean.mp4` (the same DocV2 props + `captions: false`, `--port=3494`, concurrency 2, no
   retry, never fatal) — staged as `lf-clean-<slug>`; the Shorts/TikTok clips lane cuts from it and burns its own big
   captions (no two subtitle layers).

The two renders differ ONLY in DocV2's `Captions` layer (the word-by-word karaoke strip at the bottom of the frame,
`explainer/remotion/longscenes2.tsx` `Captions`, drawn last in every beat, gated by `showCaptions`). Each pass is
~32 min for 12–13k frames on a 4-vCPU runner: QQ job 155619218317 (19 Dec) was killed at 4500 s in pass 2; job
156051457491 (20 Dec) took 71.5 min. Since 23 Dec Quote Quarry's template is quote-only (no burned captions), so QQ
already renders once; **The Money Rulebook** (red-flags-explained, captions on, clips Shorts) still renders twice
(66–68 min doc jobs). Any other storybook template with captions on a clips channel would too. The editorial-deck /
diagram lane (`lib/diagram-episode.mjs`) renders once and is not touched.

**What changes (switch on):** render the clean video once (the exact command of today's pass 2), then render ONLY
the caption strip as a small transparent video (a new `DocV2Captions` composition: the same `Captions` component,
same props, same timing, nothing else drawn, 1920×280 strip with alpha), and lay it onto the clean video with ffmpeg
to make `episode.mp4`. The caption pixels are drawn by the same browser code as today, so their look is unchanged.

## Requirements (EARS)

| ID | Requirement |
|---|---|
| SR1 | The switch SHALL be the env var `STORYBOOK_SINGLE_RENDER` (repo variable of the same name, passed by `channel-autopilot.yml`). `1`, `on`, `true` or `all` SHALL turn it on for every channel; a comma list of channel slugs (e.g. `money-rulebook`) SHALL turn it on for those channels only. Unset, empty or any other value SHALL mean off. |
| SR2 | WHILE the switch is off, the storybook render SHALL run exactly today's commands, in today's order, with today's arguments and props files (pinned by a test that records the invocations). |
| SR3 | WHILE the switch is on, WHEN the episode needs a caption-free copy (`shortsSource: clips` AND the props do not say `captions: false`) AND the doc is 1920×1080, the render SHALL: (a) render `episode-clean.mp4` with today's caption-free command (byte-identical arguments and props); (b) render the caption strip with composition `DocV2Captions` from today's captioned props file `lf-<slug>.json` as ProRes 4444 with alpha (`--codec=prores --prores-profile=4444 --pixel-format=yuva444p10le --image-format=png --muted`, `--concurrency=4` (the page has no footage), `--port=3495`); (c) composite the strip onto the clean video at y=720 with ffmpeg into `episode.mp4` (libx264 CRF 18, yuv420p, the clean video's audio copied, the same encoder settings Remotion uses by default). |
| SR4 | `DocV2Captions` SHALL draw only the `Captions` layer of DocV2 — the same component, the same theme colours, the same fonts, the same beat timing and the same `captions !== false` / `hold` gates — on a transparent background, with the same frame count and fps as `DocV2` for the same props. The existing `DocV2` composition SHALL be unchanged. |
| SR5 | WHEN any step of the single path fails (clean render, strip render, composite, or the check that `episode.mp4` exists, is non-trivial in size and matches the clean video's duration within 0.25 s), the render SHALL fall back to today's captioned render for that episode (concurrency 2, then 1, fatal if both fail) and SHALL keep the caption-free copy only when its render succeeded — never re-rendering the same clean video a second time. A partial `episode.mp4` SHALL be deleted before the fallback. The video SHALL never be lost because of the new path. |
| SR6 | WHEN the switch is on but the episode needs no caption-free copy (quote-only props, non-clips channel) or the doc is not 1920×1080, the render SHALL be exactly today's (one pass). |
| SR7 | The render SHALL log exactly one line naming the path and its time: `[storybook] render path: single (clean + caption strip + composite) in M.M min (clean A, strip B, composite C)`, `[storybook] render path: two-pass (switch off) in M.M min` (or `two-pass (not 1920x1080)` with the switch on), `[storybook] render path: one-pass (no caption-free copy needed) in M.M min`, or `[storybook] render path: two-pass fallback (<reason>) in M.M min`. |
| SR8 | The single path SHALL print the same `[storybook] caption-free copy for Shorts -> <file>` line as today, write the same files (`episode.mp4`, `episode-clean.mp4`, `episode.srt`, `episode-render.json`) and report the same `captionsBurnt` (true), so the staging step, the clips lane, YouTube upload, CC upload and FB/IG are unchanged. The strip file SHALL be deleted after the composite. |
| SR9 | A frame compare on a local sample SHALL show the composited `episode.mp4` matches today's captioned render (SSIM ≥ 0.99 on the whole frame, and on the caption strip alone), and the clean copy SHALL be byte-identical in pixels to today's clean copy (same command). |
| SR10 | A manual proof workflow (`storybook-single-render-proof.yml`) SHALL render a generated fixture (no AI provider, no stock API, no upload) both ways on a GitHub runner and print timings and SSIM/PSNR, so the saving is measured on the real runner type. It SHALL run on manual dispatch or a push to branch `qq-single-render` that touches its own files. |

## Code

- `lib/storybook-single-render.mjs` — the switch (SR1), the argument builders (today's DocV2 args, the strip args,
  the composite args) and `renderStorybookPair` (SR2–SR3, SR5–SR8), all with injected `run`/`probe`/`fs` so tests
  record the invocations.
- `explainer/remotion/longscenes2.tsx` — `DocV2Captions` (SR4), additive. `explainer/remotion/Root.tsx` — the new
  composition, additive.
- `yt-deepdive.mjs` `renderStorybookVisuals` "render (SB-9)" — calls `renderStorybookPair`; nothing else in the file.
- `.github/workflows/channel-autopilot.yml` — `STORYBOOK_SINGLE_RENDER: ${{ vars.STORYBOOK_SINGLE_RENDER }}` in the
  produce step env (unset = empty = off).
- `scripts/storybook-single-render-proof.mjs` + `.github/workflows/storybook-single-render-proof.yml` (SR9, SR10).

## Out of scope

- Burning the captions with ffmpeg (ASS): it cannot reproduce DocV2's look exactly — the per-word spring "pop"
  scale, the rounded highlight pill that moves word to word, the soft text shadow and the Inter 900 metrics would
  all be approximations. Rejected.
- Changing the caption look, dropping captions, or the deck/diagram lane.

## Measured (24 Dec)

- GitHub runner (proof runs 51627251582, 51630629187; 4 vCPU; 1440 frames of an MR-look fixture): today's two passes 322 s; single path 271 s with
  the strip at concurrency 2, ≈ 250 s with 4 (strip 85 s → 64 s; composite 31 s). Per 12.5k-frame episode: strip ≈ 9 min + composite ≈ 4.5 min
  instead of a ~32 min second footage pass ⇒ **≈ 18 min saved per Money Rulebook documentary** (66–68 min → ≈ 48–50 min).
- Frame compare vs today's captioned render: SSIM 0.997 / PSNR 49.9 dB (whole frame), the same inside the caption strip and above it — the
  only difference is the composite's re-encode (CRF 18). Today's captioned vs clean inside the strip: 0.969 / 26.9 dB (the metric sees captions).
  The clean copy is the same command: 1440/1440 decoded frames identical.
- Not built, measured only: rendering the strip at the same time as the footage pass (194 s wall vs 240 s back to back) — a possible later
  step (two browsers at once on the runner; memory to check on a real episode first).
