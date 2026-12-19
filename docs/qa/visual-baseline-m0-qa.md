# QA — Visual storytelling M0 baseline

*Spec: [2026-12-19-visual-storytelling-m0-baseline.md](../superpowers/specs/2026-12-19-visual-storytelling-m0-baseline.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** we measure how well today's videos match pictures to words, and the owner labels
about 100 shots so later automatic checks can be tuned to the owner's own eye.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | Each video is cut into shots, and each shot carries the words spoken during it (B1) | Unit test of the shot/narration overlap; spot-check 5 shots by eye against the video || PASS — unit tests (B1, 9 cases incl. deck cuts at 0.04–0.11 score and fades); stills checked by eye against narration on yt-bot 14 Dec (e.g. 3:41 "Biden signed an executive order" over an empty "Why government gets involved" page) |
| 2 | The sample is the hook shots plus 8 later shots, and running twice gives the same sample (B2) | Unit test: same input twice → same sample; hook shots capped at 8 || PASS — unit test (same seed → same sample; hook capped at 8; later shots ≥ 1 s); 109 shots sampled across 10 videos |
| 3 | Shot count, shot length, static stretches and repeats are computed for every shot (B3) | Manifest has these numbers for all 10 videos || PASS — manifest from CI run 50516824179 has shots, median shot, static time, longest static and repeats for all 10 videos. Caveat found: whole-frame repeats over-count on templated pages (chapter cards match each other) — repeats are reported as examples, not a rate |
| 4 | The labelling page shows 3 stills and the narration per shot, with the four answers and a note (B4) | Open the page in a browser and look || PASS — Playwright on the live page: 109 cards, 10 videos, 0 broken stills, 0 HTTP or console errors; middle still large, click to zoom |
| 5 | Each video's first 30 seconds plays, with the two opening questions (B5) | Open the page in a browser and play a clip || PASS — 30-s clips served with byte ranges (HTTP 206); player and both opening questions on every video |
| 6 | Saved labels land in a file straight away (B6) | Save one label, read the file, reload the page and see it kept || PASS — a click wrote labels.json at once (read back); bad answers refused (HTTP 400 "bad answer" / "bad score"); reload shows the saved state |
| 7 | The perceptual hash finds the same picture resized, and tells different pictures apart (B7) | Unit tests on synthetic images || PASS — unit tests: brightened +15 → ≤ 2 bits, re-encode noise ±4 → ≤ 4, 1-px shift → ≤ 8, different pictures > 16 |
| 8 | Nothing is uploaded or written to Neon, and no frames go into git (B8) | `git status` shows only code/docs; DB access is SELECT only || PASS — DB access through a read-only session (default_transaction_read_only) and SELECT-only guard; frames live in C:\Users\hp\Documents\visual-baseline-2026-12 and the scratchpad, never in git; the CI job has `actions: read`, `contents: read` only and runs only on the visual-m0 branch |
| 9 | The report gives every number per channel, or says "no data" (B9) | Read the report || PASS — `docs/audits/2026-12-19-visual-baseline-m0.md` §3 gives every measured number per video/channel; relevance rate and repeat rate are stated as **not established** (labels uniform per channel: 0 Fits / 22 Partly / 0 Doesn't fit / 87 Can't tell; frame-hash repeats over-count), retention as "no curves stored" — nothing estimated |
| 10 | The report says what could not be measured and how it will be (B10) | Read the report || PASS — report §4 (assumptions) and §5 (U1–U11): Kokoro timing not measured, Money Rulebook timing run failed (Edge refusals, then IndexError, not investigated), outlier words not recorded, retention not fetched (no channel tokens on the laptop), doc-child time not separated |
