# Topics from research, 30 Dec 2026
Owner, 30 Dec: "not just research: all our channels' video topics will be picked from this wide research, the best topic for each channel, and make a video on it."
- TR1. WHEN the daily rival check has searched YouTube, it SHALL keep the strongest finds per channel in `yt-brands/topic-research.json`. Only this job searches: YouTube allows 100 searches a day for everything together. A second run within 18 hours SHALL NOT search again.
- TR2. WHILE a channel's `topicsFrom` in `yt-brands/rivals.json` is `research`, its next long video and its first Short of the day SHALL take their subject from those finds (at most 6 days old). `shorts` = the Shorts only; `bank` = as before.
- TR3. An AI judge SHALL choose the one subject that suits the channel and say it in our own words. The code SHALL refuse an answer that copies four words in a row, repeats one of our titles, holds a year or a link, or does not name the subject of the video it came from. A true story SHALL NOT get a made-up number in its subject.
- TR3b. A find SHALL be used once per channel, by a long or a Short, and a person whose story was told SHALL NOT be told again (kept in `usedTrendSeeds` / `usedLongSeeds` as `research:<video id>[:<person>]`).
- TR4. IF nothing fits, or the script fails (writer, facts, quality review), THEN the video SHALL be made the channel's usual way (finished scripts, own subject list), so a video day is never lost.
- TR5. An owner's topic always wins. Every check of facts and wording stays as it is.
- TR6. Quiet documentary: the judge names a real person with a Wikipedia page whose life shows the subject; the facts still come from the page.
- TR7. Psychology Tested (Urdu) uses finished scripts only; new ones are written by hand from the research.
Undo: `topicsFrom` back to `bank`, or `TOPICS_FROM=bank` for one run.
