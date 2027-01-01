# QA: the Urdu psychology template (Psychology Tested)

Spec: docs/superpowers/specs/2026-12-29-urdu-psychology-template.md

| # | Spec | Check | Expected | Result |
|---|---|---|---|---|
| 1 | UP1 | Draw the same moments of the approved video 001 with the old folder and with the repo | The pictures are the same | PASS 29 Dec: 001 and 002 with their real recordings, 9 and 7 moments, average colour difference 1.5 to 3.2 of 255 (video compression); lengths 103.2 s and 77.9 s |
| 2 | UP2, UP6 | Automatic tests: missing cue, unknown scene, no source, "I am a doctor" | Each is refused, with the reason | PASS: tests/urdu-psychology.test.mjs |
| 3 | UP4 | Automatic test: the voice says something else | The take is refused | PASS: a wrong take is read again, three at most (made-up voice and listener) |
| 4 | UP5 | Automatic test: used titles, empty bank | Each script once; then nothing, never an AI script | PASS |
| 5 | UP5 | Open the source of every finished script and compare the numbers | Every number is on the page | PASS with two limits: the 1968 paper itself could not be opened (its result is told without numbers, from a summary page); for the T-shirt Short only the abstract was open, the "about half, about a quarter" is from a secondary page |
| 6 | UP7 | Automatic test over all long scripts in order | None too similar | PASS for long scripts and Shorts (six Shorts were changed because their scene order was too alike) |
| 7 | UP1, UP8 | Draw one picture for every scene of all long videos and Shorts and look at them | Text fits, nothing covers anything, Urdu letters joined | PASS after fixes 29 Dec: a title and a closing line ran off the screen, hands were behind the captions, some labels touched. With made-up word times, not the real voice |
| 8 | UP9 | Draw all thumbnails and look at them small | Readable, one message | PASS: all 6, two of them at 320 pixels wide |
| 9 | UP10 | Automatic tests for language, titles without Latin letters, comment | Urdu everywhere | PASS 29 Dec; since 31 Dec the titles are English by the owner's order, see `urdu-channel-texts-qa.md` |
| 10 | UP11 | Automatic test: the maker fails | The run stops, no English look | PASS, by reading the code order in a test; not run live |
| 11 | UP12 | Full test suite | Nothing new fails | PASS: 339 test files in 4 parts; the only failures are the 5 files that need packages missing on this PC (breadcrumbs, nav-ia, palette-rank, pipeline-jobstore, wave-c1). One own failure (factory-pipeline) was fixed; the 802 tests that touch the long-video lane were run again, 0 failed |
| 12 | UP1, UP14 | Make one whole video on this PC without a voice (made-up word times) | A finished mp4 | PASS: 006 (92.3 s, 1920x1080, 5.3 min) and Short s01 (45.6 s, 1080x1920, 2.4 min), sound at -14.7 LUFS, music and effects only |
| 13 | UP3, UP13 | Private GitHub run with the real voice: long video, Short, thumbnail | All made, good sound, nothing uploaded | PASS 30 Dec: long video "10% of the brain" 100.6 s, -14.3 LUFS, words 2.2% off the script; Short "spotlight" 39.4 s, -14.5 LUFS; nothing uploaded |
| 14 | UP3 | An Urdu speaker listens to the new scripts | Right words, natural sound | PARTLY: the owner listened to the two test videos on 30 Dec and approved the voice; the other scripts are heard when they are made |
| 15 | UP5 | Channel switched on (owner, 30 Dec): long videos Sunday, Shorts Tuesday and Friday, all public 20:00 in Pakistan, start 14:10 | Ready 7/7, the daily job picks it up, next scripts are 003 and s01 | PASS 30 Dec, read back from the panel and the engine files |
| 16 | UP3, UP10 | First real Short, Fri 1 Jan 2027, and first real long video, Sun 3 Jan 2027 | Made, Urdu voice and screen, English title, right sound, public at 20:00 | SHORT made 1 Jan 2027, `Ap3j48v_YKA`: 41.8 s, sound counted whole (the spoken words not checked by speech recognition), -14.9 LUFS, Urdu on the screen, English title, figures match the source (about half guessed, about a quarter noticed), planned for 20:00 PKT. Weak: no picture for 6 seconds (0:27 to 0:33), only the title and the words. Long video 3 Jan: OPEN |
