# QA — deck fallback guard

Spec: docs/superpowers/specs/2026-12-24-deck-fallback-guard.md

| # | Check (plain English) | How | Result |
|---|---|---|---|
| 1 | A deck plan like 23 Dec's (104 of 130 fallbacks) is held; one like 24 Dec's yt-bot (1 of 64) is not (FG1, FG3). | `node --test tests/deck-fallback-guard.test.mjs` | PASS 24 Dec (8/8) |
| 2 | A short sample with only a few fallbacks is never held, even above 30% (FG1: at least 5). | same | PASS 24 Dec |
| 3 | `DECK_FALLBACK_MAX` changes the limit, `DECK_FALLBACK_GUARD=off` turns it off, a bad value means the default (FG4). | same | PASS 24 Dec |
| 4 | The check runs right after planning and before the voice, only for the editorial deck, and its error carries `DECK_PLAN_FALLBACKS` (FG1, FG5, FG6). | same (source check of lib/diagram-episode.mjs) | PASS 24 Dec |
| 5 | The doc lane does NOT switch to the storybook look for this error; it records a `deck_plan_held` warning and fails the run, so nothing is published (FG2). | same (source check of yt-deepdive.mjs) | PASS 24 Dec |
| 6 | Everything else is unchanged: the full test suite shows only main's known failures (FG3). | `node --test tests/` | PASS 24 Dec: 4310 tests, 9 fail = main's known set (factory-api 1, factory-pipeline 5, factory-plan 1, ffmpeg-resolve 1, storybook-flow 1) |
| 7 | On a real run, a normal day logs `[fallback-guard] … ok` and the video ships as before. | next deck video's run log (DFD Fri 25 Dec) | |
