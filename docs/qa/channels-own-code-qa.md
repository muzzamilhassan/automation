# QA: every channel has its own code

Spec: docs/superpowers/specs/2027-01-01-channels-own-code.md. Rows 4 to 12 are filled once per channel.

| # | Spec | Check | Expected | Result |
|---|---|---|---|---|
| 1 | OC6 | All tests and one normal day after step 0 | Nothing changed for any channel | PASS for tests (4,408, all green after three test files learned the new names, 1 Jan). First real day: OPEN (Sat 2 Jan run) |
| 2 | OC7 | Switch on, then back | The old code runs again | PASS 1 Jan: old, own, old again; other channels stay on old |
| 3 | OC2 | Put a forbidden import in a channel file on purpose | The test fails and names the file | PASS 1 Jan: test failed and named `zz-bad.mjs` |
| 4 | OC2 | The channel's folder | No code from outside is used | PASS 1 Jan: 121 files, 20,466 lines, test green |
| 5 | OC5 | Same long script through old and own code | Same words, length, sound level, pictures | PASS 1 Jan (rehearsal, no upload): 396.0 s both, -14.9 LUFS both, 132 pictures identical; title, text, tags, time, subtitles and thumbnail byte for byte the same |
| 6 | OC5 | Same Short through old and own code | Same | PASS 1 Jan: 55.3 s both, -15.3 LUFS both, 18 pictures alike (worst 0.9994); texts and thumbnail the same |
| 7 | OC8 | Break off an upload and start again | One video, one row | PASS 1 Jan: upload broken off, second run asks how much arrived and never opens a second upload; one row; old and own the same |
| 8 | OC5 | Voice service down; no script left | Same behaviour as the old code | PASS 1 Jan: both rehearsals ran on the backup voice; with no script left both make nothing and end cleanly. Real Achird voice through own code: 2 sample Shorts |
| 9 | OC9 | Calendar, approve, make now | Work as before | OPEN |
| 10 | OC3 | Change a file of this channel | No file and no job of another channel changes | PASS 1 Jan: nothing outside the folder uses `channels/yt-bot/code/` while the switch is old (test) |
| 11 | OC5 | First real Short, then first real long video | Whole, right, on time, only once | OPEN |
| 12 | OC8 | After the list moved: the next day | No title comes twice, the calendar is right | OPEN |
| 13 | OC10 | FIXES.md after the first general fix | Every channel has an answer | OPEN |
| 14 | OC11 | TikTok and privacy addresses before and after each deploy | 18 of 18 the same | OPEN |
| 15 | OC12 | Before the old code goes | All channels switched, owner said yes | OPEN |
