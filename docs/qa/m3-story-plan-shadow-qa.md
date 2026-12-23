# QA — M3: Story Plan + Hook Intelligence, shadow

*Spec: [2026-12-23-m3-story-plan-shadow.md](../superpowers/specs/2026-12-23-m3-story-plan-shadow.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** after a documentary script is written, one model call designs 4 hook ideas (words +
picture + on-screen text + promise + payoff + title angle + thumbnail words), code checks them, a second model ranks
the good ones, code picks one — and all of it is only saved with the script; the video is made exactly as before.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | With the switch off (every channel today), nothing runs, nothing is logged, the saved script record has no new key (SP1, SP2) | Unit test on the switch + the save; offline run with the switch off | |
| 2 | "on" runs as shadow and says so; `STORY_PLAN=off` stops it for every channel with one line (SP3, SP4) | Unit tests | |
| 3 | It runs only in the review (generate-only) run, after the plain-English step, before the save, inside a `try`; never in the resume or the direct path (SP5) | Source checks of `yt-deepdive.mjs` | |
| 4 | With shadow on, the script, the writer prompt, the packaging and every other saved key are byte-identical to the same run with it off (SP6) | Offline end-to-end test with a mocked model: two runs, deep-equal everything except `story_plan` | |
| 5 | The plan prompt carries the facts, the brief, the template's scene types and kinds, the chapter count and the hook length, and asks for 4 different techniques + beats as JSON (SP7) | Unit test on the prompt | |
| 6 | A broken reply never crashes: not JSON → `failed`, no repair; half-filled or unknown-technique concepts are kept as invalid and never pass; too much text is cut (SP8, SP25) | Unit tests with rubbish replies | |
| 7 | A concept with a number or a name that is not in the facts fails "grounded" (SP9) | Unit test | |
| 8 | On-screen words the narrator never says, bait words, "Imagine…", "in this video", "I once…", and "secret"/"never" without a fact saying it fail "honest" (SP10) | Unit tests, one per rule | |
| 9 | A promise with no sourced answer, or an answer after chapter 3, or an answer fact no beat carries fails "payoff" (SP11) | Unit tests | |
| 10 | A scene type the template cannot draw fails "feasible"; a real screen recording passes only through a fallback the template has; AI images never pass (SP12) | Unit tests per family | |
| 11 | Too long / too short audio, more than 5 on-screen words, more than 4 thumbnail words fail "fits" (SP13) | Unit tests | |
| 12 | A title angle about something else than the hook fails "coherent" (the §A.1 h1 example) (SP14) | Unit test with the plan's own example | |
| 13 | A title too close to a recent one, a repeated technique, or the technique of the last 2 episodes fails "fresh" — unless it is the only good concept (SP15) | Unit tests | |
| 14 | The gates are pure and fast: 4 concepts in < 50 ms; each concept stores its 7 gates, pass and reasons (SP16) | Unit test with a timer | |
| 15 | No concept passes → one repair call (only when the day is not tight and time is left); still none → stored with no choice and the reason (SP17) | Unit tests with a stubbed call | |
| 16 | The judge runs only when 2+ pass, on another provider first, sees a fixed shuffled order, must quote, answers yes/no; a broken judge reply is "not run", never a ranking; a wrong quote is flagged; a failed concept is never rescued (SP18, SP19) | Unit tests with a stubbed call and a recorded routing order | |
| 17 | The chooser picks the best-ranked passing concept; with no ranking or a tie, the technique the channel used least; same input, same choice (SP20) | Unit tests | |
| 18 | The step stops at its time budget (and at the time left in the 15-minute child), stores what it has, and never delays the save beyond the budget (SP21) | Unit tests with a hanging model call and a fake clock | |
| 19 | When other channels' calls are being refused it skips itself; when the day is tight it does not repair (SP22) | Unit tests with a stubbed ledger | |
| 20 | It never throws, and logs exactly one line (SP23) | Unit tests: throwing call, throwing log, rubbish inputs | |
| 21 | The plan is saved in `full_render_input.story_plan`, survives approval and the resume, and the resume writes `story-plan.json` beside the storyboard; the rendered chapters are unchanged (SP24) | Unit tests on the save/resume seams + the review-seams resume spawn | |
| 22 | The weekly report lists the plans of the week and the totals (SP26) | Unit test on the report builder; sample output quoted | |
| 23 | The owner can rate 15–20 concept sets on a local page or as plain text (SP27) | Run on a fixture; quoted output; unit test on the label writer | |
| 24 | Nothing else broke | Related suites + full suite: same failures as `origin/main` | |
| 25 | A real model | One offline run with the real call path on a demo script (if cheap and safe) | |
