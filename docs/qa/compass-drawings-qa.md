# QA: Compass Drawings (Investor's Compass)

What is being built: long videos and Shorts for Investor's Compass, drawn by Manim on a navy ground with gold lines, one man's voice and quiet music.
The owner approved the look on 29 Dec 2026. Spec: docs/superpowers/specs/2026-12-29-compass-drawings-template.md

No channel uses this template yet. The owner has not watched the private test yet. An empty result means: not proven yet.

| # | Spec | Check | Expected | Result |
|---|---|---|---|---|
| 1 | CD1 | Automatic tests: the template picks this maker; every other template keeps its own | Only `compass-drawings` uses it, no channel is switched | PASS 30 Dec 2026: tests/compass-drawings.test.mjs, 21 pass |
| 2 | CD2 | Look at one picture per scene of a full-size long video and a Short | Navy, gold, red for loss, cream words, gold frame, gold dust; no film, no photo, no real person | PASS 30 Dec: pictures of the whole long video and Short of run 52590979951 looked at |
| 3 | CD3 | Automatic tests on every finished script | Every sentence has exactly one scene, in order | PASS 30 Dec 2026: tests/compass-drawings.test.mjs, 21 pass |
| 4 | CD4 | Automatic tests with a cue that is not said, a number that is not said, a wrong percent, a wrong gain, a long text | Each one is refused with its reason | PASS 30 Dec 2026: tests/compass-drawings.test.mjs, 21 pass |
| 5 | CD5 | Make a long video with the real voice; read the planner's "to improve" lines and the drawing program's `LATE` lines | No part over 0.35 s late, no scene empty for over 1 s, nothing still for over 4.5 s | PARTLY 30 Dec, run 52590979951: no LATE line; three scenes stay still a little too long (4.56, 4.64 and 4.71 s, limit 4.5 s) |
| 6 | CD6 | Look at a price line, a drawn newspaper or letter, and a quote | "a sketch, not the exact price", "a drawing", and the source are readable; the quote matches its source word for word | PASS 30 Dec: notes and sources seen in the pictures; quotes checked against docs/research/2026-12-30-compass-facts.md |
| 7 | CD7 | Listen to the start, the middle and the end | Brian's voice; the music is soft and goes down while he talks; the credit is in the description | PARTLY 30 Dec: Brian's voice used, sound levels measured; a person still has to listen |
| 8 | CD7 | Switch Brian's voice off in a test run | The channel's own voice reads the whole video | |
| 9 | CD8 | Measure a finished full-size video | -16 to -14 LUFS, true peak under -1 dBTP, 1920x1080 (Short 1080x1920), 30 pictures a second | PASS 30 Dec, run 52590979951: long -15.0 LUFS, -3.9 dBTP, 1920x1080, 30 a second; Short -15.0 LUFS, -3.7 dBTP, 1080x1920, 30 a second |
| 10 | CD9 | Automatic tests: a part that fails twice; a missing Manim | A clear message, nothing uploaded, no other look is used instead | PASS 30 Dec 2026: tests/compass-drawings.test.mjs, 21 pass |
| 11 | CD10 | Private GitHub run with this template, and one with another template | Manim 0.22.1 is installed in the first run only | |
| 12 | CD11 | Automatic tests: finished scripts first, each once; silent AI; a refused scene | The next unused script is taken; the built-in rules draw the rest | PASS 30 Dec 2026: tests/compass-drawings.test.mjs, 21 pass |
| 13 | CD12 | Read every finished script and open its sources | 750 to 950 words, six chapters, easy words, every fact found in its source, no buying advice, "for learning, not financial advice" at the end, one question | |
| 14 | CD13 | Automatic tests, then a private run with Shorts set to "own" | The Short is drawn from scratch, not cut from a long video | |
| 15 | CD14 | Watch every finished Short once | 30 to 55 seconds, one idea, a question or surprise in the first 2 seconds, the end leads back to the start, no title card | |
| 16 | CD15 | Look at a Short on a phone | Title on top, drawing in the middle, the spoken word in gold; nothing under the app's buttons | |
| 17 | CD16 | Automatic tests: a rate, a year, a name, an amount without "say", buying advice | Each one is refused; a finished Short is used only once | PASS 30 Dec 2026: tests/compass-drawings.test.mjs, 21 pass |
| 18 | CD2, CD16 | Look at the thumbnails small, as on a phone | 2 to 5 big words readable, one line that falls or climbs, gold frame | PASS 30 Dec: first look found a rising arrow over "10 years for nothing" and cut words; fixed, all six looked at again, now covered by a test |
| 19 | all | Private GitHub run: long video, Short and thumbnail; note the time it takes | All made inside the time limit, nothing uploaded | PASS 30 Dec, run 52590979951: long 5:30, Short 41.9 s and thumbnail in 9 min 46 s; nothing uploaded |
| 20 | all | First real long video and first real Short after the owner's OK | Look and sound like the approved film | SHORT PASS 30 Dec: run 52668072197, `41CdkDirSs8` "The Worst Day in Stocks Had a Strange Ending", look compass, 41.9 s, -15.0 LUFS, peak -3.8, no black, no still over 4 s, public 30 Dec 23:35Z, one picture per second looked at. Small: the label "57% won back" touches the line. LONG: open, Sun 3 Jan |

Going back: the channel's template before this one is `editorial-deck-ledger`; its Shorts are cut from its long videos (`clips`).
