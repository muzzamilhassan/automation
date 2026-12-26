# QA — thumbnails that are never cut, openings that match the video

*Spec: [2026-12-26-thumbnail-and-opening-match.md](../superpowers/specs/2026-12-26-thumbnail-and-opening-match.md). Written before the code.*

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | Quote Quarry's thumbnails use the same design as the other channels (TH1) | Registry test; look at 5 real titles drawn | PASS 26 Dec: registry test; 6 real titles drawn with real photos and viewed |
| 2 | No title is cut, and titles that fit today look the same (TH2) | Unit tests on the 5 cut titles; look at the pictures | PASS 26 Dec: unit tests; whole titles in all 6 pictures |
| 3 | No glow on the highlighted word (TH3) and the small line is all capitals (TH4) | Unit test on the drawing; look at the pictures | PASS 26 Dec: unit test; no glow and "TIMELESS" in the pictures |
| 4 | The opening is split into sentences, no word lost, pauses right (OP1–OP3) | Unit tests | PASS 26 Dec: unit tests |
| 5 | The Money Rulebook opens on its cream page with a photo card (OP4) | Sample render, look at the frames | PASS 26 Dec: 9 sample frames viewed: cream page, title left, photo card right, then the chapter |
| 6 | Quote Quarry's opening changes clip about every 8 s, from the writer's searches (OP5) | Unit test on the shots; sample render | PASS 26 Dec: unit test; sample shots 7, 7, 5, 7, 6 and 9 s, clips from the writer's searches |
| 7 | "Drain" no longer asks for computer clips (OP6); "1890," shows as 1890 (OP7) | Unit tests | PASS 26 Dec: unit tests; the chip reads 1890 in the sample |
| 8 | Other templates are unchanged (OP8) | Snapshot test; full test suite | PASS 26 Dec: snapshot test; full suite 4,445 pass, 0 fail; the 5 that need ffmpeg were skipped there and pass when run with it |
| 9 | The next real video of each channel looks right | Look at the first real video after this ships | OPEN: waits for the first real videos after 26 Dec |
| 10 | Deck thumbnails use a clean photo; no photo = the old way (TH5) | Unit tests; look at 8 real titles drawn | PASS 26 Dec: tests green; 8 real titles drawn and viewed, titles clear, no video words behind them. First try found a food buffet for "Buffett" and a real trading app for "Fake Trading Apps": names are no longer searched and accusing titles never use apps, screens or shops. Same day: the white deck (Behind The AI Bill) switched on too; AI subjects have their own searches after "AI chip" found potato chips; 8 more titles viewed; suite 4,478 pass |
| 11 | Captions are easy to read on cream, and unchanged over film and in other templates (CA1, CA2) | Unit tests; sample render | PASS 26 Dec: full suite 4,476 pass, 0 fail, 0 skipped; sample frames viewed: dark words on cream, white over film |
| 12 | The next real videos of the two deck channels and the cream channel look right | Look at them | OPEN: Money Rulebook and Investor's Compass 27 Dec, Debt-Free Doctrine about 28 Dec |
