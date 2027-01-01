# QA: every channel has its own code

Spec: docs/superpowers/specs/2027-01-01-channels-own-code.md. Rows 4 to 12 are filled once per channel.

| # | Spec | Check | Expected | Result |
|---|---|---|---|---|
| 1 | OC6 | All tests and one normal day after step 0 | Nothing changed for any channel | OPEN |
| 2 | OC7 | Switch on, then back | The old code runs again | OPEN |
| 3 | OC2 | Put a forbidden import in a channel file on purpose | The test fails and names the file | OPEN |
| 4 | OC2 | The channel's folder | No code from outside is used | OPEN |
| 5 | OC5 | Same long script through old and own code | Same words, length, sound level, pictures | OPEN |
| 6 | OC5 | Same Short through old and own code | Same | OPEN |
| 7 | OC8 | Break off an upload and start again | One video, one row | OPEN |
| 8 | OC5 | Voice service down; no script left | Same behaviour as the old code | OPEN |
| 9 | OC9 | Calendar, approve, make now | Work as before | OPEN |
| 10 | OC3 | Change a file of this channel | No file and no job of another channel changes | OPEN |
| 11 | OC5 | First real Short, then first real long video | Whole, right, on time, only once | OPEN |
| 12 | OC8 | After the list moved: the next day | No title comes twice, the calendar is right | OPEN |
| 13 | OC10 | FIXES.md after the first general fix | Every channel has an answer | OPEN |
| 14 | OC11 | TikTok and privacy addresses before and after each deploy | 18 of 18 the same | OPEN |
| 15 | OC12 | Before the old code goes | All channels switched, owner said yes | OPEN |
