# QA — Test suite green (Windows laptop and Linux CI)

Goal: `node --test "tests/**/*.test.mjs"` has 0 failures on the Windows laptop (worktree checkout,
`core.autocrlf=true`) and on the Linux CI runner (`.github/workflows/tests.yml`), so a real break is
never hidden behind "same 9 failures as main".

Baseline 2026-12-24 (origin/main 9ba0e23f): laptop 4310 tests, 4296 pass, **9 fail**, 5 skipped.
CI (Linux) has none of those 9; it went red on 23 Dec (run 51384561514) and 24 Dec (run 51618196855)
from the flaky SVC-29 test only.

Cause classes: (a) stale test, (b) platform-only, (c) real product bug, (d) flaky / isolation.

| # | Failing test | Class | Cause (plain English) | Fix | Result |
|---|---|---|---|---|---|
| 1 | factory-api.test.mjs:25 — routes re-check the owner | (b) | The test reads the route source and matches `\n`; on Windows git checks the file out with `\r\n`, so the line-by-line pattern never matches | Read the source with `\r\n` turned into `\n` (the same helper 50 other tests use) | PASS — 8c604ce3; factory-api 1/1 row green |
| 2 | factory-pipeline.test.mjs:61 — doc run skips Shorts | (b) | Same CRLF source match (channel-pipeline.mjs) | Normalise line endings when the test reads the sources | PASS — 8c604ce3 |
| 3 | factory-pipeline.test.mjs:72 — gated doc saves the doc script | (b) | Same CRLF source match (channel-pipeline.mjs) | as row 2 | PASS — 8c604ce3 |
| 4 | factory-pipeline.test.mjs:98 — pipeline touches the factory module only with a factory env | (b) | Same CRLF source match (channel-pipeline.mjs) | as row 2 | PASS — 8c604ce3 |
| 5 | factory-pipeline.test.mjs:108 — yt-daily still researches topics | (b) | Same CRLF source match (yt-daily.mjs) | as row 2 | PASS — 8c604ce3 |
| 6 | factory-pipeline.test.mjs:121 — yt-deepdive researches as before | (b) | Same CRLF source match (yt-deepdive.mjs) | as row 2 | PASS — 8c604ce3 (the four CRLF files: 71/71) |
| 7 | factory-plan.test.mjs:158 — plan time = engine time | (b) | The test cuts the `nextSlotISO` body out of two files at `\n}\n`; with `\r\n` the cut fails and it compares half a file | Normalise line endings before cutting | PASS — 8c604ce3 |
| 8 | ffmpeg-resolve.test.mjs:37 — bundled ffprobe resolves | (b) | The test assumes this laptop's untracked `ffmpeg-bin/` folder; it exists only in the main checkout, so every worktree fails | Check the rule instead of the laptop: bundled path when this checkout has the binary, else the env override, else the bare name — runs on Windows and Linux | PASS — 31f6490f; 5/5 in a worktree (bare name) and 5/5 in the main checkout (bundled .exe); no skip on Linux |
| 9 | storybook-flow.test.mjs:295 — long-video prompt asks for a storyteller | (b) | Same CRLF source match (yt-deepdive.mjs) | Normalise line endings when the test reads the source | PASS — 8c604ce3 |
| 10 | social-store-tenancy.test.mjs:250 — SVC-29 claimDue fairness (flaky; red on Linux CI twice) | (d) | The pipeline row gets a random UUID id; the test picks creator C1's rows with `id.startsWith('a')`, so whenever the UUID starts with `a` (1 run in 16) it is counted as a C1 row | Pick C1's rows by `creator_id`, not by the id's first letter; the assertion itself is unchanged | PASS — 8e86fba1; forced an `a…` UUID locally: old test fails, new test passes |
| 11 | Whole suite, 3 full runs in a row on the laptop | — | flake check | — | PASS 2026-12-24 — 3 full runs: 4310 tests / 4305 pass / 0 fail / 5 skipped each time (the 5 skips are the existing "no ffmpeg here" real-media tests in media-qc and visual-qc-shadow: a worktree has no ffmpeg-bin and no ffmpeg on PATH) |
