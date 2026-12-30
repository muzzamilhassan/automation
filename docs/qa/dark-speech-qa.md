# QA: Dark Speech (spec 2026-12-27-dark-speech-template.md)

| # | Check | How | Expected | Result |
|---|---|---|---|---|
| 1 | Other templates unchanged | whole test suite | 0 failures | PASS: 4,530 tests, 0 failures (27 Dec, on the live settings) |
| 2 | Every spoken word shown once, in order | tests | pass | PASS |
| 3 | Cuts about every 2 s, none over 4 s, no quick repeats | tests + real plan | pass | PASS: private video 206 cuts, one every 2.0 s, longest 3.2 s |
| 4 | Shorts writer refuses digits, quotes, names, used titles | tests | pass | PASS; 28 finished speeches pass the same rules and are used first until 10 Feb 2027 |
| 5 | A Short never waits for approval; long script still written; approved long script never becomes a Short | tests | pass | PASS: two tests run the real pipeline with this template |
| 6 | Voice falls back to Kokoro when Edge fails | tests | pass | PASS (test); not yet heard live |
| 7 | Upload title in his form | tests | "WHEN LIFE GETS HEAVY - Motivational Speech" | PASS |
| 8 | Real Short written and made by the system | local run | 20-60 s, looks like the sample | PASS: "Get Up Anyway", 30.7 s, 19 cuts, made in 1.2 min |
| 9 | Full long video made on GitHub, not uploaded | dry run | about 10 min, under 60 min to make | PASS: run 52002259623, 16 min to make, nothing uploaded. Length was 6.9 min for 1,145 words, so the plan was raised to 8 parts of 175 to 210 words with longer breaths; the new length is not measured yet |
| 10 | Look at frames of both | contact sheets | dark, readable, no logos, nothing unsuitable | PASS after fixes: hotel, microphone and social-app clips blocked, darker edge behind the words |
| 11 | Every listed thumbnail photo | contact sheet | face clear of the words | PASS: 47 photos (one with lettering on a cap removed) |
| 12 | Template in the panel and assigned, ready check | browser | all ready | PASS 27 Dec 01:44 PKT, ready 7 of 7 |
| 13 | Shorts source "made fresh" for this channel only | panel + repo | only quotequarry changed | PASS: only quotequarry changed (ba008f26, 7d810179, 21c87ec0) |
| 14 | First real Short and long video | YouTube | looks right | SHORT PASS 27 Dec: run 52045213866, "LET THEM LEAVE - Motivational Speech" (GrT5qqL1HHk), Christopher voice, 28.4 s, 17 cuts, 17 different clips, no black, -15.3 LUFS, own thumbnail on YouTube, public 23:35 PKT 27 Dec. LONG OPEN: first long video Wed 30 Dec |
| 15 | Harder coach voice (DS14) | tests + real local Short | 28 new speeches pass the rules; Short about 12-30 s; looks right | PASS: 4,531 tests, 0 failures; "Do It Tired" 21.0 s, 10 cuts, viewed; hospital and massage clips then blocked, more training film added |
| 16 | First live Short and long video in the new voice, under the new channel name | YouTube | sounds and looks right | SHORT PASS 28 Dec: run 52217964802, `6QTdubA4sSs` "GO AND EARN IT", 18.3 s, 10 cuts, new name in the video and thumbnail, hashtags once, set for 21:05Z, Facebook and Instagram copies queued (not yet seen as posted). The first two tries were refused by an old 20 s floor; fixed in 6e2459a1. Weak spots: a blurry close-up on "You want respect?", a phone on "like who you see". LONG OPEN: Wed 30 Dec LONG PASS 30 Dec: run 52655837129, `wqYJIPzRLQI` "STOP WAITING FOR TOMORROW", 8.7 min, -15.3 LUFS, no black, no still over 5 s, a picture every 4 s looked at. Small: some clips come back two or three times |
