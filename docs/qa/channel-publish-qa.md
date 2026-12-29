# QA: schedule finished videos and set the watermark (29 Dec 2026)
| # | Check | How | Result |
|---|---|---|---|
| 1 | Wrong channel, missing file or past time stops it | tests/channel-publish.test.mjs | PASS |
| 2 | A second run uploads nothing | tests, then a second run | |
| 3 | Both videos private with the right publish time | first apply run read them back | PASS: see the kit times |
| 4 | Watermark is the new logo | owner looks at a video | |
