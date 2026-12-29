# Rival check: QA
| # | What to check | How | Result |
|---|---|---|---|
| 1 | Finds a young video far above usual, ignores old, small or slightly better ones | `node --test tests/rivals.test.mjs` | PASS 29 Dec 2026 |
| 2 | Shorts are compared with Shorts only; too few videos claims nothing | same tests | PASS 29 Dec 2026 |
| 3 | A real run reads the rivals and prints the report | Actions, "Rival check", Run workflow | PASS run 52518152414 (26 of 28 rivals read, 2 wrong names fixed) |
| 4 | A second run no longer marks the same videos as new | run it again | open |
| 5 | The names in `yt-brands/rivals.json` are the channels we meant | compare the names in the log | open |
| 6 | The daily run starts by itself at about 08:20 PKT | look the next morning | open |
