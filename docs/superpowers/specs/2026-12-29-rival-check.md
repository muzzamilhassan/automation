# Rival check (daily) — 29 Dec 2026
Why: YouTube Studio's Trends tab (now Insights, Research) has no API. The nearest allowed signal is a video on a similar channel doing far better than that channel's usual video.
- RC1. WHEN the job runs (daily), it SHALL read the newest 50 videos of every channel in `yt-brands/rivals.json` through the official YouTube API.
- RC2. A video SHALL count as a breakout WHEN it is at most 14 days old, has at least 3 times the median views of that channel's other videos of the same kind (Shorts with Shorts, long with long), and has at least 5,000 views.
- RC3. IF fewer than 5 other videos of that kind exist, THEN it SHALL claim nothing for that kind.
- RC4. It SHALL list breakouts per our channel, strongest first, at most 6 each and 2 per rival, and mark the ones not listed in an earlier run as NEW.
- RC5. IF a rival cannot be found or read, THEN it SHALL name it and carry on; IF no rival at all could be read, THEN the job SHALL fail.
- RC6. It SHALL only read: no script, title or setting changes. Titles are ideas for topics, never text to copy.
## The whole of YouTube (owner OK 30 Dec 2026)
- RC7. For each of our channels it SHALL also search all of YouTube with the words in `yt-brands/rivals.json` (most viewed, last 30 days).
- RC8. It SHALL compare only videos with 10,000 views or more whose title is about our subject, in our language, and skip likely paid ads (fewer than 2 likes per 1,000 views), titles that are mostly hashtags, and the subjects in `searchNot`.
- RC9. A video SHALL count WHEN it has at least 3 times its channel's median for the same kind; the median counts as at least 1,000, so a tiny channel cannot fill the list.
- RC10. It SHALL list the strongest 5 per our channel, one per other channel, in their own part of the report.
- RC11. IF a search fails, THEN it SHALL say so and the rest of the report SHALL still come.
Cost: about 3 units per rival, about 45 more per our channel, of the 10,000 a day; 18 of the 100 searches a day.
Limits (3 times, 5,000 views, 14 days) are chosen by hand, to be tuned from the reports.
