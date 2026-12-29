# QA: empty a channel before a restart (29 Dec 2026)
| # | Check | How | Result |
|---|---|---|---|
| 1 | Live channels can never be emptied | tests/channel-reset.test.mjs | PASS |
| 2 | Only videos from before 29 Dec 2026 are removed | tests | PASS |
| 3 | The list run deletes nothing | run 52502932480 | PASS: 27 listed, "nothing deleted" |
| 4 | The old videos are gone | run 52503331436 deleted 27 of 27, list run 52503612468 | PASS: 0 left |
