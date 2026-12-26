# QA: upload a lost video again

Tool: workflow "Upload a lost video again" (scripts/upload-again.mjs). By hand only.

| # | What should be true | How to check | Result |
|---|---|---|---|
| 1 | Refused if the old video still exists, the title is already on the channel, or it is over 15 minutes on an unverified channel | Unit tests | PASS 26 Dec |
| 2 | With apply off nothing is uploaded | Run it | PASS 26 Dec, run 51932191075 |
| 3 | With apply on: public, right length, thumbnail, chapters and captions show | Run it, then look at the public page | PASS 26 Dec, run 51932333252: G0yJ9-E1dBg public, 966 s, plays, thumbnail viewed, chapters and English captions on the page |
