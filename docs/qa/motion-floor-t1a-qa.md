# QA — T1a motion floor (editorial deck)

*Spec: [2026-12-20-motion-floor-t1a-editorial.md](../superpowers/specs/2026-12-20-motion-floor-t1a-editorial.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** the white and dark editorial videos stop holding a still picture for long stretches,
by doing what the Cloud X Berry reference does: one sentence per scene, and the picture keeps building while the voice
talks. No camera moves.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | Today's cue timing is pinned before any change (F4) | Unit tests on the shared cue-time module, with today's inputs and outputs | |
| 2 | With the option off, scenes and cue times are exactly as today (F2, F3) | Unit tests: same grouping, byte-identical cue times | |
| 3 | With the option on, each sentence gets its own scene; only two very short sentences (≤ 12 words together) share one (F2) | Unit test on a chapter of mixed sentences | |
| 4 | With the option on, items without a heard cue word are spread to the end of the speech, not bunched at the start (F3) | Unit test: a 5-s sentence with 4 unmatched items | |
| 5 | The still-stretch check reports per scene and for the episode (F1) | Unit test with known timings; the dry-run log shows it | |
| 6 | No camera move, headline unchanged (F5) | Code read: no transform added to the headline or the page | |
| 7 | The CI test renders (before/after) meet the target: static ≤ 30%, longest still ≤ 8 s (F6) | M0 tool on both renders | **FAIL (21 Dec)** — IC 20 Dec script, 2 chapters, CI runs 50650351333 / 50650369594: today 53.6% still, longest 12.9 s, 23 shots; sentence pacing 49.7%, longest 14.9 s, 24 shots. Cause seen in the frames: scene types with few reveal events (e.g. `compare` = 2 cards, each card's rows arrive with it) hold still once built; spreading only moves items the voice never names. Next: rows revealed one per beat (CxB CORRECTIONS point 6) |
| 9 | Compare-card rows appear one per beat on the voice; never before their card; old timer exact when off (F8) | `tests/cue-times.test.mjs` rows tests (4) | PASS — 15/15 cue-time tests, deck suites 65/65 (commit 08bff2c9) |
| 8 | The owner watched both and said yes before any version bump (F6, F7) | Owner's answer | |
