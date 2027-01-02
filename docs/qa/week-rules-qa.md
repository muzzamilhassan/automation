# QA: two long videos a week, one Short a day

| # | Check | How | Result |
|---|---|---|---|
| 1 | Every channel has two long days and a Short every day (WR1) | tests/week-rules.test.mjs | PASS 2 Jan (tests; whole suite 4,413 tests, 0 failures) |
| 2 | The week starts on Monday in Pakistan time (WR2) | test | PASS 2 Jan (tests; whole suite 4,413 tests, 0 failures) |
| 3 | A full week is called FULL; private videos do not count (WR3, WR4) | test + `node scripts/week.mjs` with the real channels | PASS 2 Jan (tests; whole suite 4,413 tests, 0 failures) |
| 4 | The panel calendar shows the new days | look at the live calendar | open |
| 5 | First extra days really make a video: AI Bill long Mon 4 Jan, its Short Mon 4 Jan; Psychology Short Mon 4 Jan, long Thu 7 Jan | look at the runs and YouTube | open |
| 6 | The voice allowance is enough on long days | the run's voice lines, no "allowance" message | open |
| 7 | Stronger By Morning is locked: a change is caught (CL1 to CL3) | tests/channel-lock.test.mjs; one line added to `lib/speech-titles.mjs`, then taken out | PASS 2 Jan: the test failed and named the file |
