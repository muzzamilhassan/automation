# M0 — Visual storytelling baseline (spec, EARS)

*Plan: [script-to-visual-storytelling-engine.md](../../research/script-to-visual-storytelling-engine.md) §18 M0.
Owner approval: 2026-12-19 ("yes start it with M0").*

**What M0 is:** a read-only measurement of how well today's videos match their pictures to their words, plus a
set of the owner's own judgements to calibrate later checks against. **Nothing in production changes.** No workflow,
template, prompt, database row or upload is touched.

## Inputs
- The 2 most recent long videos per live channel (yt-bot, debt-free-doctrine, investors-compass, money-rulebook,
  quotequarry), taken from the autopilot run artifacts (`lf-<slug>` or `lf-clean-<slug>`, plus `lf-srt-<slug>` and
  `lf-meta-<slug>`; kept 30 days by GitHub).
- Neon, read-only: `video_performance`, `upload_intents`, `usage_events`.
- GitHub Actions run timings, read-only.

## Words used
- **Shot:** a stretch of video between two visual cuts, found by ffmpeg scene detection.
- **Hook window:** the first 30 seconds.
- **Static stretch:** 4 s or more with no visible change (ffmpeg `freezedetect`).
- **Repeat:** two non-adjacent shots whose middle frames have a 64-bit perceptual hash within Hamming distance 8.

## Requirements (EARS)
| ID | Requirement |
|---|---|
| B1 | The baseline tool SHALL split each video into shots and attach to each shot the narration spoken during it (from the SRT). |
| B2 | The tool SHALL pick a labelling sample per video: every shot in the hook window (at most 8) plus 6 later shots chosen by a fixed seed, so the same inputs always give the same sample. |
| B3 | The tool SHALL compute, for every shot (not only the sample): shot count, median shot length, static stretches, and repeats within a video and across the channel's two videos. |
| B4 | The labelling page SHALL show each sampled shot as 3 stills (start, middle, end) beside its narration, and ask one question: "Does the picture fit what is being said?" with answers Fits / Partly / Doesn't fit / Can't tell, plus an optional note. |
| B5 | The labelling page SHALL show each video's first 30 seconds as a playable clip and ask: "Would this opening make a new viewer keep watching?" (1–5) and "Do the pictures and the words tell the same story here?" (Yes / Partly / No). |
| B6 | WHEN the owner saves, the labels SHALL be written to a JSON file on this laptop at once; closing the page loses nothing that was saved. |
| B7 | The perceptual hash and the shot/narration maths SHALL be pure functions with unit tests. |
| B8 | The tool SHALL NOT upload, publish, write to Neon, or change any production file; video frames SHALL stay outside git. |
| B9 | The baseline report SHALL state for each channel: relevance rate (owner labels), hook scores, repeat rate, static seconds, median shot length, the doc-lane run time of those runs, and 30-second retention where YouTube has data — and say "no data" rather than estimate. |
| B10 | The report SHALL state which measurements could not be made locally (e.g. alignment error without faster-whisper) and how they will be made. |
