# QA: the panel keeps four things only

Spec: `docs/superpowers/specs/2026-12-31-panel-core.md`. Checked on 31 Dec 2026 on this computer, with recorded answers and hand-made samples for private videos and Gmails.

| # | What to check | Expected | Result |
|---|---|---|---|
| 1 | Open the first page | One month, all channels, today's videos beside it | PASS (pictures, computer and phone, dark and light) |
| 2 | Press a day | Its videos with picture, state, date and time, Watch and YouTube Studio links | PASS |
| 3 | Press Private | Only private and unlisted videos stay | PASS (sample data) |
| 4 | YouTube doesn't answer for one channel | Our own records show and the channel is named | PASS (tests) |
| 5 | Open a channel, press Upload times | The scheduler of that channel opens with its saved days and times | PASS |
| 6 | Press Pause uploads | It asks first; nothing is sent before the OK | PASS (0 writes) |
| 7 | Platform numbers | YouTube, Facebook, Instagram, Threads, TikTok; not linked is said in words, unread numbers are a dash | PASS |
| 8 | Add a Gmail with full access | It asks first | PASS |
| 9 | Connect a channel that already works | Settings and automatic videos stay as they were | PASS (tests); real check: first sign-in after going live |
| 10 | Old addresses | One step to a page that stayed | PASS (tests, 18 opened by hand) |
| 11 | Public and TikTok pages | Exactly as before | PASS (16 pictures, 0 pixels different) |
| 12 | Private videos from the real YouTube accounts | Every channel answers | PASS live, 31 Dec: 6 of 6 channels answered; December shows 112 published and 34 private videos |

Tests: all panel tests pass, `next build` passes.
