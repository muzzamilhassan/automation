# QA: the Money Page look (The Money Rulebook)

What was built: the cream look with one page that fills up line by line, the Ava voice, ten finished long scripts and the finished Shorts.
The owner approved the look and the voice on 29 Dec 2026. Spec: docs/superpowers/specs/2026-12-29-money-page-template.md

| # | Spec | Check | Expected | Result |
|---|---|---|---|---|
| 1 | MP1 to MP4 | Draw one picture per scene of all ten long scripts with the real voice and look at every one | Same look as the approved sample; each picture shows what is said at that moment | 30 Dec: PASS. All ten looked at, with the real voice. Three clips with an old year on them (2020, 2021) replaced afterwards; the new clip was looked at in script 3, the ones in scripts 5 and 10 only as single clips. |
| 2 | MP5 | Draw one picture per scene of every finished Short and look at every one | Same look; nothing cut off, nothing under the app's buttons | 30 Dec: PASS. All 24 looked at. Fixed on the way: cut heads, tiny words in two-box cards, sums touching the header, a long web address at the edge. |
| 3 | MP6 | Draw all thumbnails and look at them small | Words readable, photo fits | 30 Dec: PASS. All ten drawn and looked at small. Three layouts take turns (MP25); weak photos replaced by hand (a tire, a calendar that said 2021). |
| 4 | MP15 | Automatic tests: a word or number that is not said, a wrong sum | Refused | 30 Dec: PASS, tests/money-page.test.mjs 16 of 16. |
| 5 | MP12 | Automatic tests: every sentence of every finished script and Short has one picture; all sums worked out again | No fault | 30 Dec: PASS, same test file. |
| 6 | MP16 | Make a long video and a Short with the real voice; measure loudness and still moments | About -14.5 LUFS, no still moment over 5 s | 30 Dec: PASS on GitHub (run 52605657802): long 6.2 min, -14.7 LUFS, peak -1.4 dBTP, 1% still, longest 4.6 s, no black; Short 41.8 s, -14.7 LUFS, peak -1.5 dBTP. |
| 7 | MP17, MP18 | Automatic tests: silent AI, bad Shorts, short chapters | Rules draw; refused; asked again | 30 Dec: PASS, same test file. |
| 8 | MP11 | The five facts marked "still to confirm" opened at their official page | The page says it | 29 Dec: PASS, with two notes. All five hold; six sentences made more exact. ssa.gov refused automated reading, so that fact rests on usa.gov and opm.gov. No FDIC page we opened says the search is "free". |
| 9 | MP13 | Full test suite | Nothing new fails | 30 Dec: PASS. 4,581 tests; only the 4 known local ones fail (a package that is not on this PC; they pass on GitHub). |
| 10 | MP14 to MP19 | Private GitHub run: long video, Short, thumbnail | All made, nothing uploaded, good picture and sound | 30 Dec: PASS, run 52605657802: long video, Short and thumbnail made, nothing uploaded; one picture per second of the long one looked at. |
| 11 | MP14 | The panel shows the template on The Money Rulebook and Shorts set to "own" | Saved, and the old settings noted for going back | 31 Dec 20:50 PKT: PASS. Panel shows Money Page and Shorts "generated", readiness 7/7. Going back: `red-flags-explained`, Shorts `clips` |
| 12 | all | First real Short, first real long video (7 Jan 2027) | Look and sound like the sample | SHORT PASS 1 Jan 2027: `4qnkR0dBZvo` "Pay This Person First", 41.8 s, sound whole (41.8 s counted, every word heard), -14.7 LUFS, sum right ($25 x 52 = $1,300), no empty picture, film and lists fit the words, public 2 Jan 05:05 PKT. The long video (public 4 Jan 03:30 PKT) still OPEN |

Going back: template `red-flags-explained`, Shorts source `clips` (voice setting bm_daniel is untouched).
