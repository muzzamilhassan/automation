# QA: Quiet Documentary (spec 2026-12-28-quiet-documentary-template.md)

| # | Check | How | Expected | Result |
|---|---|---|---|---|
| 1 | Other templates unchanged | whole test suite | 0 failures | PASS 28 Dec: whole suite, 0 failures |
| 2 | Pictures cover the whole video without a gap, cards and film take turns | tests + real plan | pass | PASS: tests; real video 150 pictures, one every 4.1 s, no black or frozen stretch |
| 3 | Words and numbers on cards come from the spoken sentence only | tests | pass | PASS: tests; every number card read against its sentence on the contact sheets |
| 4 | Works without any AI answer | tests | pass | PASS: tests |
| 5 | Voice falls back to the local British voice | tests | pass | PASS: tests only (the backup voice was not needed in a real run) |
| 6 | The writer makes a true-story script with checked facts | one real run | facts passed | PARTLY: one real AI run gave a shorter script (about 1,400 words) and invented lines, now rewritten or dropped by keepToFacts. The first 7 videos use finished scripts checked against their source pages; check the first AI-written one (about 25 Jan 2027) |
| 7 | One full private video on GitHub, not uploaded | dry run | 10 to 14 min, made in under 60 min | PASS: run 52343339552, 10.3 min, made in 26 min, not uploaded (first try 52336211937: 9.9 min, voice too quick) |
| 8 | Look at frames of the whole video | contact sheets | calm, readable, film fits the words, nothing unsuitable | PASS after fixes: clips must show what the search is about; the few odd clips seen are blocked. Film fits the words in most places, not all: stock film |
| 9 | Thumbnail | look at it at phone size | readable, photo not covered | PASS at 168 px wide |
| 10 | Shorts cut from it | one local clip | readable in the tall format | PASS: 20 s clip cut locally, readable, lime accent. The clip font can only be judged on GitHub |
| 11 | Template in the panel, assigned to Debt-Free Doctrine only | browser | ready 7 of 7 | PASS 28 Dec: 7 of 7; only templateId of debt-free-doctrine changed (75e0a6aa) |
| 12 | First real video | YouTube | looks and sounds right | PASS with weak clips, 1 Jan 2027: run 53070134552 (32 min), `NmFwDYvDQ5o` "The Janitor Nobody Noticed", finished script, en-GB-RyanNeural, 11.1 min, public 01:20 PKT 2 Jan. Sound whole: 663.6 of 663.6 s counted, 1,753 of 1,753 words heard by speech recognition, -16.2 LUFS, peak -3.5 dB. Frames every 3.5 s looked at, figures match the source page. Thumbnail (candidate 1) good. Description: source link there; both disclaimers are in the approved record, but the text was not read on YouTube itself. Weak: opens on an empty card; rainbow and "love" pins for the safety pin (0:05 and again at about 8:55), a VOTE badge, a woman talking to the camera, a graffiti wall. No Shorts are cut from it any more (own Shorts since 29 Dec); today's own Short `gfWhad3mHBw`: 43.9 of 43.9 s, 109 of 109 words, lime accent; weak: a skateboard in the shopping cart, a Bitcoin for a dime |
