# QA — Small fixes, 22 Dec 2026 ("payoff" lint + stale comments)

*Plain-English QA, written before the code. The "Result" column is filled after the tests run.*

## What changed, in one line each

- **Fix 1**: The script checker now flags narrated story-structure words: "the payoff", "here's the payoff", "Payoff:" and "the tension builds". On 15 Dec the editorial-deck template (v1.3.0) told the writer never to say these aloud, but on 22 Dec "payoff" was still in 3 of the 10 latest long scripts.
- **Fix 2**: Three code comments that said the opposite of what the code does were corrected. Only comments changed.

## Why this is a "block" (AI_PHRASES) and not a "note" (AI_TICS)

The checker has two lists of stock phrases:

- **AI_PHRASES → block**: phrases that should never be spoken. This list already holds the other "talking about the video instead of the subject" phrases: "in conclusion", "in summary", "to sum up", "in this video", "welcome back", "without further ado", "stay tuned".
- **AI_TICS → note**: phrases that are fine once and only tire when repeated ("here's the thing", "the truth is").

"The payoff" and "the tension builds" are the script describing its own structure. The template says *never* say them. That matches the block list, not "fine once". A block does **not** hold the script on its own (`lint_blocks_hold: false` stays as it is). A block makes the section a target for the one rewrite, and the critic sees it.

## Legit uses we do not flag (and the trade-off)

- "the payoff period / amount / date / schedule / balance / quote / letter / figure / term" (a loan being paid off) is **not** flagged.
- Trade-off: other plain-English uses like "the payoff of saving early" or "the payoff is huge" **are** flagged. A simple pattern can't tell "here is the reward" from "here is the structure beat". The cost is small: the section may get one rewrite, and the rewrite is thrown away if it scores lower. Nothing is held.
- "payoff" on its own ("a big payoff") is not flagged. Only "the payoff", "here's the payoff" and "Payoff:" are.

## Checks

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | "the payoff", "here's the payoff", "Payoff:" and "the tension builds" in a script are each flagged as a block | Test `narrated structure: "the payoff", "here's the payoff", "Payoff:" and "the tension builds" are blocked` in `tests/script-lint.test.mjs` | Pass — red first (1 of 23 failed), green after the pattern was added (23/23) |
| 2 | Capital letters and a curly apostrophe ("Here’s The Payoff") are still caught | Same test uses mixed case and a curly apostrophe | Pass |
| 3 | "The payoff:" counts once, not twice | Same test counts the issues for that sentence | Pass — exactly 1 ai_phrase issue |
| 4 | A loan's "payoff period" / "payoff amount" and "a big payoff" are not flagged | Test `narrated structure: a loan's payoff period or amount is not flagged` | Pass |
| 5 | A clean script still has no blocks, and every other lint test still passes | `node --test tests/script-lint.test.mjs` all green | Pass — 23/23; all script-* suites 94/94 |
| 6 | Templates still say "hold only on score" | `lint_blocks_hold: false` untouched in `studio/lib/template-registry.data.js`; template tests pass | Pass — `lint_blocks_hold: false` untouched |
| 7 | The editorial-deck comment no longer says "shadow mode" when the mode is enforce | Read the line next to `quality: { mode: 'enforce' ... }`; only that line changed, its line ending kept (`git diff` shows one line) | Pass — one line changed, its CRLF ending kept |
| 8 | The analytics comment no longer says the workflow doesn't set ANALYTICS_PER_VIDEO | `.github/workflows/analytics-nightly.yml` sets `ANALYTICS_PER_VIDEO: '1'`; the comment now says so | Pass |
| 9 | The yt-deepdive comment no longer says "no template does today" | Most templates set `quality.mode: 'enforce'` (16 of 23 on 22 Dec); 7 older ones set none and stay off. The comment now says that | Pass — checked against the registry: 16 enforce, 7 none |
| 10 | No template version was bumped for the comment change | `git diff` shows no `version:` change in the registry; registry tests pass | Pass — no version line in the diff; editorial-deck/template registry suites pass |
| 11 | Nothing else broke | Full suite `node --test "tests/**/*.test.mjs"`; every failure also fails on untouched origin/main | Pass — 3393 tests, 3368 pass, 22 fail, 3 skipped; the same 22 fail on untouched origin/main (2496593c) |
