# QA: English titles, texts in both languages, more scripts (Psychology Tested)

Spec: docs/superpowers/specs/2026-12-31-urdu-channel-texts.md

| # | Spec | Check | Expected | Result |
|---|---|---|---|---|
| 1 | UT1, UT2, UT3 | Automatic tests over all 10 long scripts and 14 Shorts | English title with the ending, description English then Urdu then sources, tags in both languages | PASS 31 Dec: tests/urdu-psychology.test.mjs |
| 2 | UT4 | Automatic test: look a script up by its new and by its old title | The same script both times; used ones are not picked again | PASS 31 Dec |
| 3 | UT5 | Automatic test of the plan: right texts, old texts, a strange video | Only the video with old texts is changed | PASS 31 Dec |
| 4 | UT6 | Compare every number in the 4 new long scripts and 8 new Shorts with its source | The numbers are in the study or its summary | PASS 31 Dec, mostly from the published summaries, not the whole papers |
| 5 | UT6 | Draw every scene and thumbnail of the new scripts and look at them | Text fits, nothing covers anything | PASS 31 Dec after fixes: "!" stood on the wrong side, a bar number ran into a note, one line almost touched the edges. With made-up word times, not the real voice |
| 6 | UT5 | Run the text job on GitHub, first only looking, then changing | The two uploaded videos have the new texts, nothing else is touched | PASS 31 Dec: look-only run 53019613839, change run 53019766203; read back by the job, and both titles seen on the public pages |
| 7 | UT1 | First new Short, Fri 1 Jan 2027 | English title, both languages below | Made 1 Jan 2027: `Ap3j48v_YKA`, title "Is Everyone Really Looking at You? \| Urdu" on YouTube in English; the description the maker sends has English first, then Urdu, with the source. Public 20:00 PKT. PASS: the look-only run 53167904126 compared the text on YouTube with the script: title, English + Urdu description and tags are the same |
