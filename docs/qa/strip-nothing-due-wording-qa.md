# Today strip: say "nothing due" instead of "Run is on hold" (2026-12-24)

Owner, 24 Dec: three channels showed **"Run is on hold"** on Today. It looked like a fault, but each run had
simply found no long video due that day (`jobs.error` = `nothing due: no long video is due today (long-video days:
Sat/Wed) — no script written`). The Shorts and clips still posted. The owner asked for wording that says so, with
the next long-video day.

**Cause:** `studio/lib/station-read.mjs` `summarize()` shows every `held` job as "Run is on hold", whatever the
reason. `channel-pipeline.mjs` writes the reason into `jobs.error` as `nothing due: …` (see `holdNote`, and
`lib/doc-script-due.mjs` `notDueText()`).

## Spec (EARS)

- **W1** WHEN the latest job is `held` AND its error says `nothing due: no long video is due today (long-video
  days: <days>)`, THE strip summary SHALL read `Nothing due today — next long video <Day DD Mon>`. The next day is
  the first of `<days>` strictly after the job's start date (UTC, the same clock as `lib/doc-days.mjs`).
- **W2** WHEN the error says `nothing due: today's video is already published`, the summary SHALL read
  `Today's video is already out`.
- **W3** WHEN the error says `nothing due: a script is already waiting for review`, the summary SHALL read
  `Nothing new today — a script is already waiting for review`.
- **W4** WHEN the error says `nothing due: no long-video days are set`, the summary SHALL read
  `Nothing due today — no long-video days are set`.
- **W5** IF the days in the error cannot be read, THEN the summary SHALL read `Nothing due today`.
- **W6** Every other summary SHALL stay exactly as before: a held job without a `nothing due:` error
  (e.g. `review hold: …`) still reads `Run is on hold`; failures, "Waiting for your OK", running, uploaded and
  "Approved — waiting for the video build" all take precedence as today.

## QA

| # | Check | Type | Result |
|---|---|---|---|
| 1 | W1: QQ-style error (Sat/Wed) on Thu 24 Dec → `Nothing due today — next long video Sat 26 Dec` | automated | PASS (tests/station-nothing-due.test.mjs) |
| 2 | W1: today is itself a long-video day already covered (MR Thu/Sun on Thu) → next is Sun 27 Dec, never today | automated | PASS |
| 3 | W1: one-day list wraps a week (Wed only, job on Wed) → next Wed 30 Dec | automated | PASS |
| 4 | W2, W3, W4, W5 wordings | automated | PASS |
| 5 | W6: `review hold: …` held job still reads `Run is on hold`; an uploaded / failed / needs-you strip is unchanged | automated | PASS |
| 6 | Existing `tests/station-read.test.mjs` and the other station tests stay green; full suite shows only main's known failures | automated | PASS: station tests 174/174; full npm test 4321 tests, 4307 pass, 9 fail = main's known 9 by name (5 factory EARS, owner-route re-check, slotPublishISO, storyteller prompt, bundled ffprobe) |
| 7 | After a deploy: Today shows the new wording for the channels with nothing due (live, read-only) | live | PENDING deploy. Read-only preview on live Neon jobs (24 Dec): QQ → next long video Sat 26 Dec, IC → Sun 27 Dec, DFD → Fri 25 Dec, MR → Sun 27 Dec (its strip still shows Uploaded, W6), yt-bot → Today's video is already out (its strip still shows Approved, W6) |
