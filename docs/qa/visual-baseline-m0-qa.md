# QA — Visual storytelling M0 baseline

*Spec: [2026-12-19-visual-storytelling-m0-baseline.md](../superpowers/specs/2026-12-19-visual-storytelling-m0-baseline.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** we measure how well today's videos match pictures to words, and the owner labels
about 100 shots so later automatic checks can be tuned to the owner's own eye.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | Each video is cut into shots, and each shot carries the words spoken during it (B1) | Unit test of the shot/narration overlap; spot-check 5 shots by eye against the video | |
| 2 | The sample is the hook shots plus 8 later shots, and running twice gives the same sample (B2) | Unit test: same input twice → same sample; hook shots capped at 8 | |
| 3 | Shot count, shot length, static stretches and repeats are computed for every shot (B3) | Manifest has these numbers for all 10 videos | |
| 4 | The labelling page shows 3 stills and the narration per shot, with the four answers and a note (B4) | Open the page in a browser and look | |
| 5 | Each video's first 30 seconds plays, with the two opening questions (B5) | Open the page in a browser and play a clip | |
| 6 | Saved labels land in a file straight away (B6) | Save one label, read the file, reload the page and see it kept | |
| 7 | The perceptual hash finds the same picture resized, and tells different pictures apart (B7) | Unit tests on synthetic images | |
| 8 | Nothing is uploaded or written to Neon, and no frames go into git (B8) | `git status` shows only code/docs; DB access is SELECT only | |
| 9 | The report gives every number per channel, or says "no data" (B9) | Read the report | |
| 10 | The report says what could not be measured and how it will be (B10) | Read the report | |
