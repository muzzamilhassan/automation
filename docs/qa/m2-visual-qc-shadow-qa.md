# QA — M2: deterministic visual QC, shadow

*Spec: [2026-12-23-m2-visual-qc-shadow.md](../superpowers/specs/2026-12-23-m2-visual-qc-shadow.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** after an episode's pictures are chosen, code checks every picture (off-topic, no
licence record, shown twice, brand name, wrong century, a cut inside a clip, used in the last 30 days) and writes what
it found into the run's storyboard — and the video is made exactly as before.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | The checks never crash, whatever they are given (QC1) | Unit test: rubbish storyboards, missing fields, a source record that throws when read | |
| 2 | The checks never change the scenes the renderer draws (QC2) | Unit test: the input is unchanged and every `visual.payload` is byte-identical | |
| 3 | An off-topic stock picture is flagged; an unknown one is not (QC3) | Unit test: "ocean waves" with words "city traffic" → reject; no words → unknown | |
| 4 | A stock picture with no author, id, page or licence is flagged; a drawn one passes (QC4) | Unit test per missing field and a wrong licence | |
| 5 | The same photo twice in one episode is flagged — by file, by provider id, by bytes, or by a near-identical look — but a clip behind one shot is one use, and a declared callback is allowed (QC5) | Unit tests incl. two real JPEGs of one picture at two sizes (pHash) and the M0 "same snow-hands photo in Parts 03 and 05" pattern | |
| 6 | A brand or watermark word in a clip's tags is flagged, whole words only (QC6) | Unit test: "nike shoes" → reject; "pineapple" not "apple"; "logo" → reject | |
| 7 | A modern car in a caravan scene is flagged (QC7) | Unit test with step 1's own example | |
| 8 | A stock clip with a hard cut inside is reported with its cut times; nothing is trimmed (QC8) | Unit test on the `scdet` parser + a real two-shot clip made with ffmpeg | |
| 9 | A picture the channel used in the last 30 days is reported; one from 31 days ago is not (QC9) | Unit test on the ledger logic | |
| 10 | Each scene's `qc` keeps M1's keys and is filled (QC10); the summary has the exit numbers (QC11) | Unit test; the resolved storyboard still passes M1's validator and still rebuilds the props | |
| 11 | The credits line names each author once per site, and is only logged (QC12, QC13) | Unit test on the line; source check: the description code is unchanged | |
| 12 | The step runs after the doc/props are written and before the render, in a `try`, with one summary line; a failure leaves M1's file and the video as before (QC14, QC16) | Source checks of both lanes + unit test with a failing step | |
| 13 | Slow measurements stop at the time budget and are listed as skipped (QC15) | Unit test with a 0 ms budget | |
| 14 | The fetchers pick exactly as before and only add `source` (QC17) | Unit tests with a fake network; step 1's tests still pass | |
| 15 | The storybook lane remembers where each file came from (QC18) | Source check + offline end to end on a fixture | |
| 16 | A shipped doc's pictures go into the 30-day ledger file the workflow already commits (QC19) | Unit test on the ledger + source checks of the pipeline and the workflow's `git add` | |
| 17 | The report script prints the exit numbers for 1–3 storyboards (QC20) | Run on a fixture; quoted output | |
| 18 | Nothing else broke (QC21) | Related suites + full suite: same failures as `origin/main` | |
| 19 | A real run | Dry run of the editorial deck on the branch (drawn scenes: only planner fallbacks) — the storybook check waits for the next MR/QQ doc after merge | |
