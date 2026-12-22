# QA — M2 step 1: stock-footage relevance floor + anachronism fix

*Spec: [2026-12-22-m2-step1-relevance-floor.md](../superpowers/specs/2026-12-22-m2-step1-relevance-floor.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** when the owner turns the switch on, a stock video clip that does not share enough
words with its search is not used, and a modern car is no longer shown in a caravan scene; while the switch is off,
nothing changes.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | With the switch off, the multi-provider fetcher picks exactly the clip it picks today, even a clip that matches no search word (R1) | Unit test: many fake candidate lists; the new chooser and a copy of today's code pick the same clip every time | |
| 2 | With the switch off, the Pixabay fetcher picks the same clip and hands back the same fields as today, with no tags (R2) | Unit test with a fake Pixabay answer: the result has exactly `file`, `width`, `height`, `duration` | |
| 3 | With the switch on, clips below the floor are refused and the best of the rest is chosen (R3) | Unit tests on both fetchers with fake candidates of relevance 0, 1 and 2 | |
| 4 | With the switch on and every clip below the floor, both fetchers give "no clip", log one SKIP line and download nothing (R4) | Unit tests with a fake network that records every URL asked for | |
| 5 | A short search ("AI") or a search with fewer words than the floor is not punished (R5) | Unit test on the floor rule | |
| 6 | Only whole numbers 1 or more turn the switch on; empty, 0, words and decimals keep it off (R6) | Unit test on the switch reader | |
| 7 | With the switch on, the Pixabay fetcher hands back the clip's tags, fresh or cached (R7) | Unit test with a fake Pixabay answer | |
| 8 | With the switch on, a "car on a dirt road" clip for "silk caravans on the steppe" is refused; with it off, the clip is used as today (R8) | Unit test through `findStockClip` with the real Pixabay fetcher and a fake network | |
| 9 | The photo picker is untouched (R9) | `git diff` shows no change to `explainer/assets-photos.mjs`; its pin test still passes | |
| 10 | Nothing else broke | Related suites and the full suite; every failure also checked on untouched `origin/main` | |
