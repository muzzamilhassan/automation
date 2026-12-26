# QA: Dark Speech (spec 2026-12-27-dark-speech-template.md)

| # | Check | How | Expected | Result |
|---|---|---|---|---|
| 1 | Other templates unchanged | whole test suite | 0 failures | |
| 2 | Every spoken word shown once, in order | tests | pass | |
| 3 | Cuts about every 2 s, none over 4 s, no quick repeats | tests + real plan | pass | |
| 4 | Shorts writer refuses digits, quotes, names, used titles | tests | pass | |
| 5 | A Short never waits for approval; long script still written; approved long script never becomes a Short | tests | pass | |
| 6 | Voice falls back to Kokoro when Edge fails | tests | pass | |
| 7 | Upload title in his form | tests | "WHEN LIFE GETS HEAVY - Motivational Speech" | |
| 8 | Real Short written and made by the system | local run | 20-60 s, looks like the sample | |
| 9 | Full long video made on GitHub, not uploaded | dry run | about 10 min, under 60 min to make | |
| 10 | Look at frames of both | contact sheets | dark, readable, no logos, nothing unsuitable | |
| 11 | Every listed thumbnail photo | contact sheet | face clear of the words | |
| 12 | Template in the panel and assigned, ready check | browser | all ready | |
| 13 | Shorts source "made fresh" for this channel only | panel + repo | only quotequarry changed | |
| 14 | First real Short and long video | YouTube | looks right | |
