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
| 7 | The CI test renders (before/after) meet the target: static ≤ 30%, longest still ≤ 8 s (F6) | M0 tool on both renders | **FAIL (21 Dec)** — IC 20 Dec script, 2 chapters, CI runs 50650351333 / 50650369594: today 53.6% still, longest 12.9 s, 23 shots; sentence pacing 49.7%, longest 14.9 s, 24 shots. Cause seen in the frames: scene types with few reveal events (e.g. `compare` = 2 cards, each card's rows arrive with it) hold still once built; spreading only moves items the voice never names. Next: rows revealed one per beat (CxB CORRECTIONS point 6). **22 Dec, fair A/B** (run 51114048054: SAME plan and voice rendered twice, `ab_spread=1`): without the in-scene timing 58.1% still, longest 20.8 s; with it 54.5%, longest 20.8 s — one still stretch removed, all big ones identical. Separate runs (53.6 / 49.7 / 57.4%) are not comparable: the AI re-plans the scenes each run. Big stills have other causes, seen in frames: (a) one scene covering ~4 sentences despite sentence pacing (log: 21 scenes, median 9.1 s, longest 24.9 s, 13 over 8 s); (b) a `web` scene whose boxes stay faint for its whole 13 s. Not yet diagnosed: the run does not save the props file. **23 Dec, after fit-to-size (F9, run 51125731637):** 0 scenes merged (was 6 + 2 text fallbacks), 26 one-sentence scenes, longest scene 13.3 s (was 29.9 s); still time 35.5% with the in-scene timing / 37.6% without; longest still 8.4 s (was 20.8 s). Close to the target (≤ 30%, ≤ 8 s) but not yet met. Remaining: long sentences in this pre-plain-English script (24–25 words), and 3 of 26 title cards |
| 9 | Compare-card rows appear one per beat on the voice; never before their card; old timer exact when off (F8) | `tests/cue-times.test.mjs` rows tests (4) | PASS — 15/15 cue-time tests, deck suites 65/65 (commit 08bff2c9) |
| 10 | Slightly long labels are kept and shrunk instead of rejecting the scene; strict fields stay strict; within-limit text unchanged (F9) | `tests/editorial-plan-t1a.test.mjs` fit tests (6) + a local CxbDeck still (28-char step fits its card) | PASS — 12/12 |
| 11 | No empty dark page at a scene start: waiting cards and title words show as ghosts (30% on dark, 18% on white) and go solid on their word (F10) | Dark stills at 1.5 s into a stack and a title scene; ffmpeg blackdetect (d=0.3, pix_th 0.10, pic_th 0.98) on the same IC plan rendered before and after | PASS (23 Dec) — before: 8 black stretches (6.3, 3.7, 3.5, 3.2, 1.8, 1.6, 0.5, 0.4 s); after: 1 (the last 0.37 s, past the final scene, unchanged from before). Stills show the stack cards and the grey title phrase from the cut. Deck tests 31/31 + 10/10 |
| 8 | The owner watched both and said yes before any version bump (F6, F7) | Owner's answer | PASS (23 Dec) — owner: "yes switch it on for the three editorial channels", on condition the black screens are fixed (row 11) |
