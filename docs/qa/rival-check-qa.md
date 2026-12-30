# Rival check: QA
| # | What to check | How | Result |
|---|---|---|---|
| 1 | Finds a young video far above usual, ignores old, small or slightly better ones | `node --test tests/rivals.test.mjs` | PASS 29 Dec 2026 |
| 2 | Shorts are compared with Shorts only; too few videos claims nothing | same tests | PASS 29 Dec 2026 |
| 3 | A real run reads the rivals and prints the report | Actions, "Rival check", Run workflow | PASS run 52518152414 (26 of 28 read, 2 wrong names fixed), then 52518720605 (28 of 28) |
| 4 | A second run no longer marks the same videos as new | run it again | PASS run 52518720605 (no video marked new again) |
| 5 | The names in `yt-brands/rivals.json` are the channels we meant | compare the names in the log | PASS 29 Dec 2026, all 28 names seen in the logs of both runs |
| 6 | The daily run starts by itself at about 08:20 PKT | look the next morning | PASS 30 Dec, run 52735398543 started by itself, but at 15:56 PKT: GitHub can be hours late |
| 7 | The YouTube-wide search: on-topic, our language, no tiny-channel numbers, no likely ads (RC8 to RC10) | `node --test tests/rivals.test.mjs` | PASS 30 Dec 2026 |
| 8 | A real run prints both parts for all six channels, and the titles fit the channel | Actions, "Rival check", Run workflow | open |
