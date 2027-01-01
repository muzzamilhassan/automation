# QA: calendar with plan and readiness

Spec: docs/superpowers/specs/2027-01-01-calendar-ready.md

| # | Spec | Check | Expected | Result |
|---|---|---|---|---|
| 1 | CR2 | Automatic test: run the calendar's pick beside the makers' own pick, every channel with finished scripts | Same scripts, same order | PASS 1 Jan |
| 2 | CR2, CR4 | Real data: plan from our records against plan from the titles on YouTube, 406 coming slots | No difference | PASS 1 Jan: 0 differences |
| 3 | CR3, CR4 | Automatic tests: empty stock, topic of the day, clips, nobody knows the used titles | The right words, never a guessed title | PASS 1 Jan |
| 4 | CR5, CR6 | Look at January and February with real data | Counted from today, "to" dates shown, warning under 14 days | PASS 1 Jan |
| 5 | CR7 | Open an English and an Urdu script | Whole text and sources; Urdu right to left | PASS 1 Jan |
| 6 | CR8 | Automatic test: live steps with the right and with another script | Only the right one shows them | PASS 1 Jan; not seen yet on a running job |
| 7 | CR9 | Automatic test: files against the scripts; the daily job writes them | Equal | PASS 1 Jan; first daily run OPEN |
| 8 | CR10 | Script address: signed out, strange channel, unknown script | 401, 400, 404 | PASS 1 Jan on the PC |
| 9 | CR1 | Pictures at 1440, 768, 375, light and dark | Nothing cut, no sideways scroll | PASS 1 Jan after fixes: the dots ran out of the day box |
| 10 | all | Owner said yes, then live: panel checks, TikTok addresses the same as before | All good | PASS 1 Jan: 10 of 10 checks, 18 of 18 addresses the same |
| 11 | CR2 | The next day: the videos made are the ones planned | Same titles | PASS 1 Jan 2027: `Ap3j48v_YKA`, `NmFwDYvDQ5o`, `gfWhad3mHBw`, `4qnkR0dBZvo`, `aE3AZlsLF3s` have the planned titles and times. Found: the first opening after a quiet time shows older data (five public videos shown as private), the second opening is right |
| 12 | CR11 | Automatic test: two openings inside 10 minutes, and one after it | One question to YouTube, then a new one | PASS 1 Jan |
| 13 | CR11 | Live panel: first opening after a quiet time, compared with the second | The same states | PASS 1 Jan: after 13 quiet minutes all 38 videos the same in both openings |
