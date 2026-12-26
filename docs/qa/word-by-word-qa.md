# QA: Word by Word template

*Spec: [2026-12-26-word-by-word-template.md](../superpowers/specs/2026-12-26-word-by-word-template.md). Written before the code; results filled in as each row is checked.*

**In one line:** a new look where a picture appears or moves on every important word. It is a separate template; the old one stays as it is.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | Old templates are untouched (WW1) | Unit tests: earlier templates, prompts and saved plans are the same as before | PASS. 24 of 24 template tests; editorial-deck still 1.20.0 |
| 2 | The words are never changed (WW2) | Unit test on real scripts: voiced lines equal the approved sentences | PASS. 68 of 68 sentences match on the 24 Dec video |
| 3 | Every important word starts a change (WW3) | Unit test on real scripts, and a measurement on the finished video | PASS. First 44 s of the 24 Dec script with its real voice: 74 of 74 important words change the picture (the old look: about half) |
| 4 | The picture keeps changing (WW4) | Unit test on shot lengths with real word times | PASS. A new picture about every 2.9 s, longest 4.7 s; longest in the 17-minute test 6.2 s |
| 5 | Nothing invented (WW5, WW6, WW7) | Unit tests: numbers, scale words, up and down, "not", and AI answers that try to add text | PASS. Found and fixed: "S&P 100" was drawn as a count of 100 |
| 6 | No logos or faces (WW8) | Looked at by eye | PASS. Icons, flat people and names as text only |
| 7 | Works when the AI is down (WW9) | Unit test with no AI answer | PASS. Unit test, and a whole 17-minute video made with the AI blocked (run 51941337459) |
| 8 | Nothing cut off or overlapping (WW10) | Unit test on every shot of 5 real scripts; stills by eye | PASS. 0 overlaps in 7 full plans. Found and fixed: a label slid onto the captions on "down" words |
| 9 | One line of captions only (WW11) | Unit test on the clip rule | PASS. Unit test |
| 10 | Same frame, same picture (WW12) | One frame rendered twice and compared | PASS. 8 of 9 frames identical; the ninth differed by one pixel, one shade |
| 11 | The real AI answers correctly | Dry run on GitHub with the live AI, no upload | PASS. Run 51941333325: all 14 chapters answered, 89 pictures chosen, word cards down from 55 to 8 |
| 12 | A full-length video renders on GitHub in time | Dry run of a whole script, no upload; run time noted | PASS. 8.2 min of video in 54 min; 17.0 min of video in 61 min (no AI time). AI time is now limited, because a long video with a slow AI came near the 100-minute limit |
| 13 | All tests pass | Full suite | PASS. Whole suite 0 failures here and on GitHub |
| 14 | The template is in the panel and assigned to Behind The AI Bill | Assigned through the panel; read back | PASS. 26 Dec, through the panel; read back as word-by-word, ready 7 of 7. Undo: assign Editorial Deck again |
| 15 | First real video (Thursday 31 Dec) | Watched after it is published | Waiting: Thursday 31 Dec |
