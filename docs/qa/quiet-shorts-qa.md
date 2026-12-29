# QA: Debt-Free Doctrine Shorts made from scratch (docs/superpowers/specs/2026-12-29-quiet-shorts.md)

| # | What to check | How | Result |
|---|---|---|---|
| 1 | The 28 finished Shorts follow the rules, none repeats, sums are exact | `node --test tests/quiet-shorts.test.mjs` | PASS 29 Dec |
| 2 | The true stories say only what their page says | claim check + person check against the 20 pages, flags read by hand | PASS 29 Dec: flags were wording only ("$7 million" / "seven million"); two additions of ours removed |
| 3 | All 28 last 20 to 60 seconds with the real voice | measured on the voice's own word times | PASS 29 Dec: 31 to 44 s |
| 4 | A sample Short looks right: tall, readable, film fits, words over film only | private render, watched frame by frame | PASS 29 Dec: three stories rendered, four private rounds; clips blocked or swapped |
| 5 | The sound: voice clear, no clipping | ffmpeg loudness | PASS: -17.3 to -16.5 LUFS, peak -2.1 to -1.4 dB |
| 6 | The thumbnail is readable when small | looked at 168 px | PASS |
| 7 | An AI-written one with a number, a name or advice is refused | tests | PASS |
| 8 | Nothing else changed: Dark Speech, clips, the long video | full test suite | PASS: full suite, 0 failures |
| 9 | The panel switch: Shorts "Made fresh each day", nothing else moved | `tests/channel-voice-shorts` rehearsal, then for real | PASS 29 Dec 09:39 PKT: rehearsal, then saved (974b16c8); readiness 7/7, only DFD changed |
| 10 | The first real Short on YouTube before it is public | run log, video, thumbnail, description | PASS 29 Dec for the video, with two gaps: run 52452007727, awMAOszU1TM "The Man In The Old Jacket", 37.9 s, 1080x1920, -15.8 LUFS, peak -1.8 dB, public 30 Dec 02:20 PKT; the uploaded file was watched as frames. Log says the thumbnail was set. NOT looked at: the thumbnail and description on YouTube itself |
