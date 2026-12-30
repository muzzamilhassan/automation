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
