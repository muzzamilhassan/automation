# QA — M1 storyboard envelope (shadow)

*Spec: [2026-12-23-m1-storyboard-envelope.md](../superpowers/specs/2026-12-23-m1-storyboard-envelope.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** every long video now also gets a small file that lists its scenes — what is said,
when, and what is shown — while the video itself is made exactly as before.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | The checker finds broken scene lists and never crashes (SB1) | Unit tests: a good list has no problems; each kind of mistake is named; rubbish input (null, a number, a string, a loop) gives problems, not a crash | |
| 2 | Every deck scene becomes one entry with its words, timing, type and kind (SB2) | Unit test on fixture scripts: scene count, words in order, hook marked, recap and closing purposes, safe-title fallback named | |
| 3 | The deck video's settings can be rebuilt from the scene list with not one byte different (SB3) | Unit test: light and dark deck, with and without in-scene timing and music, after saving and reloading the list; also on a trimmed real dry-run props file | |
| 4 | Every storybook beat becomes one entry with its clip or photo, timing and fallback (SB4) | Unit test on fixture scripts: one entry per beat, kinds, file hash, photo search, pool reuse and missing clip named | |
| 5 | The storybook video's settings can be rebuilt from the scene list with not one byte different (SB5) | Unit test: default, held line, quote only, photo motion and footage background, with and without music, after saving and reloading | |
| 6 | One log line, one file, and a broken step never stops the video (SB6) | Unit tests: the log line text; the file written; a failing build, adapter or write logs "skipped", leaves no file and does not throw | |
| 7 | Both live looks write the file right after the video settings, and the render is untouched (SB7) | Source checks on the two render functions; offline end-to-end test of the storybook path on a fixture | |
| 8 | The file is kept with the run (SB8) | Source checks on the dry-run workflow, the staging step and the channel workflow; a real dry run's artifact contains `storyboard.json` | |
| 9 | The deck planner marks replaced scenes, and the deck settings are unchanged (SB9) | Unit test: a scene the brain got wrong is marked; existing editorial-plan tests still pass | |
| 10 | No extra AI calls, no database writes, no channel names (SB10, SB11) | Source checks: the module imports no network or DB code and names no channel; `git diff` shows no change under `explainer/` or the registry | |
| 11 | Real run, deck look: the storyboard from a real dry run checks clean and rebuilds the real props | Dispatch `diagram-dryrun.yml` on the branch (debt-free-doctrine, editorial-deck-dark, 2 chapters); read the log line; validate the downloaded `storyboard.json` and rebuild `props.json` from it | |
| 12 | Real run, storybook look | Waits for the next Money Rulebook / Quote Quarry video after merge (no dry-run workflow for storybook): its `lf-storyboard-<slug>` artifact checks clean and the log line shows 0 problems | |
