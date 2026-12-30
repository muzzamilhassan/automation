# Videos go public only on the chosen days (2026-11-25)

Owner: days and times are set in the panel; "videos just should publish on that day".

## Spec
- **P1** A long video SHALL go public on the next long-video day at its time, whenever it was approved.
- **P2** A Short SHALL go public on a Shorts day; a passed time waits for the next Shorts day.
- **P3** Fresh-made Shorts SHALL not be produced on days that are not Shorts days.
- **P4** A long video already scheduled for a day SHALL count for that day (never two).
- **P5** A channel with no days set SHALL keep the old rule.
- **P6** The panel SHALL show the same day the engine uses.
- **P7** (2026-12-30) The nightly repair job SHALL NOT make a Short on a day that is not a Shorts day.
- **P8** (2026-12-30) WHERE a channel does not publish Shorts every day, IF a Short is already scheduled for the next Shorts slot, THEN no other Short SHALL be made for it.
- **P9** (2026-12-30) IF a new channel has never made a Short and today is not a Shorts day, THEN the upload check SHALL NOT send an alert.

Why P7 and P8: on 30 Dec 2026 (a Wednesday) the repair job made a Behind The AI Bill Short for Friday; it would have made another on Thursday and on Friday for the same time.

## QA

| # | Check | Type |
|---|---|---|
| 1 | tests/publish-days.test.mjs, tests/wizard-times.test.mjs, tests/factory-plan.test.mjs | automated |
| 2 | Next approved long video lands on a chosen day | live |
| 3 | P7, P8: tests/publish-days.test.mjs, and the saved data of yt-bot on 30 Dec 2026 | automated: PASS 30 Dec (its Friday slot counts as taken) |
| 4 | P7, P8: no second Behind The AI Bill Short for Fri 1 Jan 2027 in the nightly runs of 31 Dec and 1 Jan | live: open |
| 5 | P9: tests/publish-days.test.mjs | automated: PASS 30 Dec |
