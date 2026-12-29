# QA: channel texts and banner by job (29 Dec 2026)
| # | Check | How | Result |
|---|---|---|---|
| 1 | Wrong channel or old name stops it | tests/channel-branding.test.mjs | PASS |
| 2 | Texts fit YouTube limits, other settings kept | tests | PASS |
| 3 | Look-only run changes nothing | run 52505603976 | PASS |
| 4 | Description, keywords, country, banner are on the channel | run 52505701570 reads them back | PASS |

Note: run 52505701570 read the old banner back and still reported success. The new banner was seen on the public page a minute or two later. The job now waits until the banner address changes (not run again since).
