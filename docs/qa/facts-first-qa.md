# Facts first, then 2-hour auto-approve — QA (2026-11-25)

Owner decision 2026-11-25: write scripts only from real sources; if the owner does not answer in
2 hours AND every checked claim has a source, approve it; otherwise wait and alert the phone.

## Facts (F) — `lib/fact-pack.mjs`, `lib/claim-check.mjs`, `lib/grounded-script.mjs`

| # | WHEN … THE SYSTEM SHALL … | Type | Evidence |
|---|---|---|---|
| F1 | a script is written → first collect facts word for word from Wikipedia + news (dead sources skipped) | automated | `tests/facts-first.test.mjs` buildFactPack |
| F2 | a sentence has a number (digits or words), money, percent or year not in a source → refuse it | automated | "invented numbers", "spelled-out" |
| F2a | (#127) each number of a sentence is found in a different related fact, or a fact states it with another unit (`15%` vs "15 countries", `$420,000` vs "420,000 people") → refuse it: ONE related fact must state every number with its unit, or the facts the sentence cite must | automated | `tests/claim-check-claims.test.mjs` |
| F2b | (#127) a sentence cites a study, survey, audit or experiment but no supporting fact is one → refuse it | automated | same |
| F3 | a sentence has a name or quote not in the sources → refuse it | automated | "invented names and quotes" |
| F4 | a sentence gives advice or predicts a market → refuse it, also in the title | automated | "advice and market predictions" |
| F4a | (#127) the advice is an allocation directive ("allocating 7% of your portfolio … now", "7% of your portfolio", "position yourself") or a conditional price prediction ("could push gold up") → refuse it | automated | `tests/claim-check-claims.test.mjs` |
| F5 | problems are found → ask the writer again with the named sentences (3 tries), then drop bad sentences only if enough text is left | automated | "repair", "groundedScript" |
| F6 | a channel without review has a failed check → stop, no video | automated | `yt-deepdive.mjs` |
| F7 | a script is saved → its sources, claims and verdict are saved with it | automated | `tests/review-seams.test.mjs` |
| F8 | (2026-12-16, template audit) facts are picked → keep a sentence only if it names at least one word of the episode's SUBJECT (the quoted video title, the owner's chosen topic, or else the channel's niche, never the theme's instruction words) and at least two topic words in all. A number only breaks ties; it never lets a sentence in on its own. Why: one shared word plus any number used to pass, which put a 1783 psychology professor into a Stoic video on respect and EU debt facilities into a personal-habits video | automated + live | PASS (2026-12-16). 4 tests in `tests/facts-first.test.mjs` "F8". Live: the same Wikipedia and news pages were compared under the old and new rule for 3 real episode titles, with each channel's real niches. Quote Quarry went 34 to 15 facts, dropping the psychology-history trivia seen on screen (Ueberwasser 1783, Wundt, psychology in Russia and the UK). Debt-Free Doctrine went 24 to 20, dropping "The Old Vic theatre", the likely source of the theatre-actor storyline. The Money Rulebook went 34 to 22, keeping its budgeting facts. Rule: a fact names the episode's own title words, or TWO niche words of 4+ letters; one broad niche word such as psychology does not count |
| F9 | (2026-12-16) the writer gets the facts → it is told to use a fact ONLY if it is about this episode's subject, and to skip the rest (an unrelated fact is worse than none) | automated | PASS (2026-12-16). `tests/facts-first.test.mjs` "F9" |

## Numbers on screen (S) — `lib/shown-numbers.mjs`

| # | WHEN … THE SYSTEM SHALL … | Type | Evidence |
|---|---|---|---|
| S1 | a diagram shows a number the narration does not say → remove it | automated | `tests/shown-numbers.test.mjs` |
| S2 | a counter shows 0.24 → show 0.24, not 0 | automated | `LivingDiagram.tsx` |

## Auto-approve (A) — `studio/lib/auto-approve.mjs`, `scripts/auto-approve.mjs`

| # | WHEN … THE SYSTEM SHALL … | Type | Evidence |
|---|---|---|---|
| A1 | a checked long-video script is unanswered for 2 h → approve it with the same action as the button | automated | `tests/auto-approve.test.mjs` |
| A2 | facts failed, no sources, or the script is older than the check → never approve; failed/no sources sends one alert | automated | same |
| A3 | the channel is paused, off, or set to "Wait for me" → never approve | automated | same |
| A4 | the script is older than 48 h → never approve | automated | same |
| A5 | an approved video of the channel is still being made → wait | automated | same |
| A6 | the Review page opens a script → say what happens if it is not answered | manual | live page |
| A7 | the Schedule drawer's choice is saved → stored in the channel kit | automated + manual | parse test + live page |
| A9 | staff (not the owner) tries to change the setting -> refuse (403), nothing is saved | automated | `tests/auto-approve.test.mjs` |
| A8 | a manual run → approve nothing (scheduler ticks only) | automated | workflow test |

## BC and AD (26 Dec 2026, owner OK, all channels)

**Why:** "In 121 BC, Marcus Aurelius was born" was published (Q10Vn2K6TDQ). He was born in 121 AD: the number was in his fact, the "BC" in another man's.

| # | When this happens → the check must | How | Result |
|---|---|---|---|
| E1 | a date says BC or AD and the fact about the same subject says the other → refuse | `tests/claim-check-eras.test.mjs` | PASS |
| E2 | the source gives the date with no era → accept AD, refuse BC | same | PASS |
| E3 | a BC date is told without "BC" ("In 44, Caesar was killed") → refuse | same | PASS |
| E4 | BC/BCE/B.C., AD/CE/A.D., ranges, centuries in digits or words → mean the same | same | PASS |
| E5 | ordinary years, amounts, "ad", "BC Partners" → not touched | same | PASS |
| E6 | the other BC dates already published → still accepted | same; 67 stored scripts read, no other wrong era | PASS |

## Known limits (honest)
- A source that gives a BC date without saying BC makes the check refuse a right "BC" (the sentence is rewritten or cut).

- A false statement with no number, name or quote can still pass.
- Sources are Wikipedia and news pages; a wrong source gives a wrong fact.
- The paper (Lecture Notes) planner does not have the on-screen number check yet.
- Disclosure answers are "no" for the doc lane (drawn diagrams, stock footage, synthetic voice; no AI images). If a doc template ever uses AI images, this must change.
