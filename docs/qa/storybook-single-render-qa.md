# QA — Storybook documentary: one footage render instead of two

*Spec: [2026-12-24-storybook-single-render.md](../superpowers/specs/2026-12-24-storybook-single-render.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** The Money Rulebook's long video is drawn twice today (once with subtitles for
YouTube, once without for the Shorts). With the new switch on, it is drawn once without subtitles, and only the
subtitle strip is drawn on its own and laid on top — the YouTube video looks the same, and the run is shorter.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | The switch is off unless set; `1`/`on`/`true`/`all` turn it on for every channel, a list of channel names turns it on for those only (SR1) | Unit tests on the switch | |
| 2 | Switch off: the render runs exactly today's commands in today's order (SR2) | Unit test records every command and compares with today's list; source check of yt-deepdive | |
| 3 | Switch on: one full render (the caption-free one), one subtitle-strip render, one ffmpeg composite (SR3) | Unit test records the commands | |
| 4 | The subtitle strip is drawn by the same code as today's subtitles, on a see-through background, with the same length (SR4) | Source checks of the new composition; local render of the strip | |
| 5 | Any failure in the new way falls back to today's render, and the Shorts copy is never drawn twice (SR5) | Unit tests: strip fails, composite fails, wrong length, clean render fails | |
| 6 | Quote-only videos, channels without clip Shorts, and odd sizes stay exactly as today (SR6) | Unit tests | |
| 7 | One log line says which way ran and how long it took (SR7) | Unit tests on the line; local run log | |
| 8 | The same files come out, with the same names, and the Shorts/upload steps need no change (SR8) | Unit test on files; source check that staging still reads the same names | |
| 9 | The finished video matches today's video frame by frame (SR9) | Local sample render both ways, ffmpeg SSIM/PSNR on the whole frame and the subtitle strip; clean copy compared too | |
| 10 | The time saved is measured on a real GitHub runner, without calling any AI service (SR10) | Proof workflow run on the branch: timings + SSIM in the log | |
| 11 | Nothing else broke | Full test suite against the known baseline failures | |
| 12 | On the first real Money Rulebook video with the switch on: the log says `render path: single`, the YouTube video shows subtitles as before, the Shorts show only their own big subtitles | Owner/next session checks the job log + video | |
