# Stronger By Morning is locked

Owner, 2 Jan 2027: the videos, scripts and Shorts are very strong, so "make a hard rule no further changes in its videos, scripts, hook, title; if I told you so you will warn me".

- **CL1** The speech code, the `dark-speech` template, the channel's voice, texts and topic search SHALL stay as they are on 2 Jan 2027 (`yt-mcp/channel-locks/quotequarry.json`).
- **CL2** IF a locked part changes, THEN a test SHALL fail and name the part.
- **CL3** WHEN anybody, the owner too, asks for a change, THE session SHALL warn first and go on only after a new clear yes.
- **CL4** A repair of a broken video is allowed when the style stays the same; the owner is told.

Not locked: upload days and times, the daily topics. Step 3 of the five steps (new long titles, long topics from YouTube) stays OFF for good unless the owner asks.
Limits: `youtube-engine.mjs`, `yt-daily.mjs`, `yt-deepdive.mjs` and `lib/google-voice.mjs` are shared with other channels and are not fingerprinted; the written rule covers them.

QA: tests/channel-lock.test.mjs; a change made on purpose must be caught (done 2 Jan 2027, see docs/qa/week-rules-qa.md row 7).
