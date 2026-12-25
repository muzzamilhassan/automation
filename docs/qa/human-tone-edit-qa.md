# QA — Human tone clean-up

*Spec: [2026-12-25-human-tone-edit.md](../superpowers/specs/2026-12-25-human-tone-edit.md).*

**In one line:** a finished script gets one careful edit of its AI-sounding sentences, saved for the owner to compare; the video still uses the original words.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | It finds AI habits and leaves plain sentences alone (T2) | Unit tests | PASS 25 Dec 2026 |
| 2 | It cannot change a fact (T4, T7) | Unit tests, and reading every change on the real scripts | Unit tests PASS 25 Dec 2026; real scripts still to read |
| 3 | Any failure keeps the original (T6) | Unit tests | PASS 25 Dec 2026 |
| 4 | It never changes what is published (T5, T8) | Unit tests | PASS 25 Dec 2026 |
| 5 | It is off for every channel (T9) | Unit test | PASS 25 Dec 2026 |
| 6 | The scripts really read better | Before and after on 4 published Behind The AI Bill scripts, judged by the owner | Not tried yet |

Evidence: `node --test tests/` on 25 Dec 2026: 4,393 pass, 0 fail.
