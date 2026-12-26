# QA: Word by Word template

*Spec: [2026-12-26-word-by-word-template.md](../superpowers/specs/2026-12-26-word-by-word-template.md). Written before the code; results filled in as each row is checked.*

**In one line:** a new look where a picture appears or moves on every important word. It is a separate template; the old one stays as it is.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | Old templates are untouched (WW1) | Unit tests: earlier templates, prompts and saved plans are the same as before | |
| 2 | The words are never changed (WW2) | Unit test on real scripts: voiced lines equal the approved sentences | |
| 3 | Every important word starts a change (WW3) | Unit test on real scripts, and a measurement on the finished video | |
| 4 | The picture keeps changing (WW4) | Unit test on shot lengths with real word times | |
| 5 | Nothing invented (WW5, WW6, WW7) | Unit tests: numbers, scale words, up and down, "not", and AI answers that try to add text | |
| 6 | No logos or faces (WW8) | Looked at by eye | |
| 7 | Works when the AI is down (WW9) | Unit test with no AI answer | |
| 8 | Nothing cut off or overlapping (WW10) | Unit test on every shot of 5 real scripts; stills by eye | |
| 9 | One line of captions only (WW11) | Unit test on the clip rule | |
| 10 | Same frame, same picture (WW12) | One frame rendered twice and compared | |
| 11 | The real AI answers correctly | Dry run on GitHub with the live AI, no upload | |
| 12 | A full-length video renders on GitHub in time | Dry run of a whole script, no upload; run time noted | |
| 13 | All tests pass | Full suite | |
| 14 | The template is in the panel and assigned to Behind The AI Bill | Assigned through the panel; read back | |
| 15 | First real video (Thursday 31 Dec) | Watched after it is published | |
