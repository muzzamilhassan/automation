# QA: the Money Page look (The Money Rulebook)

What was built: the cream look with one page that fills up line by line, the Ava voice, ten finished long scripts and the finished Shorts.
The owner approved the look and the voice on 29 Dec 2026. Spec: docs/superpowers/specs/2026-12-29-money-page-template.md

| # | Spec | Check | Expected | Result |
|---|---|---|---|---|
| 1 | MP1 to MP4 | Draw one picture per scene of all ten long scripts with the real voice and look at every one | Same look as the approved sample; each picture shows what is said at that moment | |
| 2 | MP5 | Draw one picture per scene of every finished Short and look at every one | Same look; nothing cut off, nothing under the app's buttons | |
| 3 | MP6 | Draw all thumbnails and look at them small | Words readable, photo fits | |
| 4 | MP15 | Automatic tests: a word or number that is not said, a wrong sum | Refused | |
| 5 | MP12 | Automatic tests: every sentence of every finished script and Short has one picture; all sums worked out again | No fault | |
| 6 | MP16 | Make a long video and a Short with the real voice; measure loudness and still moments | About -14.5 LUFS, no still moment over 5 s | |
| 7 | MP17, MP18 | Automatic tests: silent AI, bad Shorts, short chapters | Rules draw; refused; asked again | |
| 8 | MP11 | The five facts marked "still to confirm" opened at their official page | The page says it | 29 Dec: PASS, with two notes. All five hold; six sentences made more exact. ssa.gov refused automated reading, so that fact rests on usa.gov and opm.gov. No FDIC page we opened says the search is "free". |
| 9 | MP13 | Full test suite | Nothing new fails | |
| 10 | MP14 to MP19 | Private GitHub run: long video, Short, thumbnail | All made, nothing uploaded, good picture and sound | |
| 11 | MP14 | The panel shows the template on The Money Rulebook and Shorts set to "own" | Saved, and the old settings noted for going back | |
| 12 | all | First real Short, first real long video (7 Jan 2027) | Look and sound like the sample | |

Going back: template `red-flags-explained`, Shorts source `clips` (voice setting bm_daniel is untouched).
