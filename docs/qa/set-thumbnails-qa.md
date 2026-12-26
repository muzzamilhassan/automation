# QA: put thumbnails on videos already uploaded

Tool: workflow "Set thumbnails on uploaded videos" (scripts/set-thumbnails.mjs). By hand only.

| # | What should be true | How to check | Result |
|---|---|---|---|
| 1 | Another channel's video, a missing video, a wrong file name or a picture over 2 MB is skipped with a reason | Unit tests | PASS 26 Dec |
| 2 | With apply off nothing changes; it lists the videos | Run it | PASS 26 Dec, run 51929129489 |
| 3 | With apply on, the pictures show on YouTube | Run it, then download the pictures from YouTube and look | PASS 26 Dec, run 51930638207: 3 thumbnails set, downloaded back from YouTube and viewed (refused before the channel was phone-verified: 51929205655, 51929300369) |
