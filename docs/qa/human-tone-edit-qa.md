# QA — Human tone clean-up

*Spec: [2026-12-25-human-tone-edit.md](../superpowers/specs/2026-12-25-human-tone-edit.md).*

**In one line:** a finished script gets one careful edit of its AI-sounding sentences, saved for the owner to compare; the video still uses the original words.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | It finds AI habits and leaves plain sentences alone (T2) | Unit tests | PASS 25 Dec 2026 |
| 2 | It cannot change a fact (T4, T7) | Unit tests, and reading every change on the real scripts | **PARTLY.** Unit tests pass, but on the real scripts one accepted line credits a call for a moratorium to the wrong party |
| 3 | Any failure keeps the original (T6) | Unit tests | PASS 25 Dec 2026 |
| 4 | It never changes what is published (T5, T8) | Unit tests | PASS 25 Dec 2026 |
| 5 | It is off for every channel (T9) | Unit test | PASS 25 Dec 2026 |
| 6 | The scripts really read better | Before and after on 4 published Behind The AI Bill scripts, judged by the owner | Tried 25 Dec 2026, waiting for the owner; must stay off |

Evidence: `node --test tests/` on 25 Dec 2026: 4,393 pass, 0 fail.

**Trial, 25 Dec 2026** (4 published scripts, one Groq call each, nothing stored): the first pass let through a swapped claim, a lost "may", a lost half of "not just A but B" and a lost source. The checks were tightened after each. The 24 and 17 Dec scripts were run before the last two fixes. Accepted lines: 12 of 19, 8 of 13, 12 of 14, 10 of 18.
**Still open:** "The monitor warned..., prompting a call for a moratorium" became "It called for a moratorium". Splitting an "-ing" ending can change who did what or lose the cause, and word checks cannot see that.
Suite after the fixes: 4,400 pass, 0 fail.

**Second trial, 25 Dec 2026, safe habits only** ("-ing" endings and "hidden" left alone): accepted 5 of 8, 0 of 1, 3 of 3, 0 of 1. No wrong fact and no wrong party. Two lines lost a small detail ("the apps you use daily" became "apps"; "isn't just for servers" lost the servers). The gain is small: 0 to 5 lines per script.
