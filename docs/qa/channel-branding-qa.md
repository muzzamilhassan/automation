# QA: channel texts and banner by job (29 Dec 2026)
| # | Check | How | Result |
|---|---|---|---|
| 1 | Wrong channel or old name stops it | tests/channel-branding.test.mjs | PASS |
| 2 | Texts fit YouTube limits, other settings kept | tests | PASS |
| 3 | Look-only run changes nothing | run on GitHub | |
| 4 | Description, keywords, country, banner are on the channel | apply run reads them back | |
