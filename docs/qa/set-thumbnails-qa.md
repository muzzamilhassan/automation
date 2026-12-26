# QA: put thumbnails on videos already uploaded

Tool: workflow "Set thumbnails on uploaded videos" (scripts/set-thumbnails.mjs). By hand only.

| # | What should be true | How to check | Result |
|---|---|---|---|
| 1 | Another channel's video, a missing video, a wrong file name or a picture over 2 MB is skipped with a reason | Unit tests | PASS 26 Dec |
| 2 | With apply off nothing changes; it lists the videos | Run it | |
| 3 | With apply on, the pictures show on YouTube | Run it, then download the pictures from YouTube and look | |
