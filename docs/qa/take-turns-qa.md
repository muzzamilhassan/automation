# QA: titles, openings and endings take turns

Spec: docs/superpowers/specs/2026-12-30-take-turns.md

| # | Spec | Check | Expected | Result |
|---|---|---|---|---|
| 1 | TT1 | Automatic test: a year of video days for channels with 1, 2 and 3 days a week | The number goes up by one each time | PASS 30 Dec: 6 automatic tests |
| 2 | TT2 | Automatic test: the text sent to the AI for three videos in a row | One title shape each, three different ones | PASS 30 Dec: 6 automatic tests |
| 3 | TT3 | Automatic test: a title close to a recent one | Not chosen | PASS 30 Dec: 6 automatic tests |
| 4 | TT4, TT5 | Automatic test: four videos in a row | Openings and endings change; a fixed ending stays | PASS 30 Dec: 6 automatic tests |
| 5 | TT6 | Automatic test: a template without these settings | Same text as before | PASS 30 Dec: 6 automatic tests |
| 6 | all | Full test suite | Nothing new fails | 4,568 of 4,578 pass, 6 skipped; only the 4 known ones that need a package this PC does not have |
| 7 | all | Variety report after four AI-written long videos | Fewer repeats than on 29 Dec | |
