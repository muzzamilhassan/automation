# QA: swap a waiting video for a corrected one (30 Dec 2026)

WHEN a corrected file is given for a video that is still waiting for its publish time, the system SHALL upload it with the same title, text, tags, AI label and time, and SHALL delete the old one only after YouTube has processed the new one.
IF the old video is public, goes public within 30 minutes, or belongs to another channel, THEN nothing SHALL change.

| # | Check | How | Result |
|---|---|---|---|
| 1 | Wrong channel, public video, too late, a second video with the title: nothing starts | tests/replace-video.test.mjs | PASS 30 Dec |
| 2 | The old one stays when the new one is not right | tests/replace-video.test.mjs | PASS 30 Dec |
| 3 | Look-only run | workflow with apply off | PASS 30 Dec, run 52792790849: right video, nothing changed |
| 4 | Real swap: Behind The AI Bill Short "Why Long Chats Eat Your Limit" | workflow with apply on, then read YouTube | PASS 30 Dec, run 52792930598: new `VXPkmyQeVWs` 63 s, public 1 Jan 2027 16:35Z (21:35 PKT), `TzVp6i1LUHo` deleted and gone |
| 5 | Real swap with a new text: Stronger By Morning Short "When You Feel Behind" | workflow with apply on, then a look-only run on the old id | PASS 30 Dec, runs 52799664881 and 52800120533: new `yEuz4hufSeA` 23 s, public 30 Dec 21:05Z, old `Le20cMlFzf8` gone; FB and IG copies point to the new file |
| 6 | Captions (`captions.srt`) go up with a long video; a caption error never undoes the swap | real swap of the Stronger By Morning long | PASS 30 Dec, run 52803444864: new `V54nNazPS2E` 10:23, public 30 Dec 19:00Z, captions added; old `wqYJIPzRLQI` gone (run 52803857214) |
| 7 | Debt Free Doctrine Short "A Bank On Two Barrels" swapped (owner yes, 30 Dec) | workflow with apply on | PASS, run 52806058509: new `vXotDjnBCiY`, 39.3 of 39.3 s with sound, 110 of 110 words, public 30 Dec 21:20Z; old `a11dtx1h9yQ` deleted |
| 8 | A PUBLIC video with `publish_at`: the corrected copy waits for its time, the old one is made private only after the copy is processed, never deleted | tests/replace-video.test.mjs; real run | PASS 30 Dec: `DO_R4uUMqYo` to `uQPG8EJ9dkM` (run 52807743052, public 31 Dec 14:00Z), `6QTdubA4sSs` to `Ti0VzpXscss` (run 52807995497, 1 Jan 14:00Z), `awMAOszU1TM` to `G_eA737WtoA` (run 52808191115, 31 Dec 14:00Z); all words and sound there, old ones private |
| 9 | A big video may be sent in parts; it is used only when the joined file is byte for byte the same | tests/replace-video.test.mjs; real run | test PASS 1 Jan 2027; real run OPEN |
