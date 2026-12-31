# QA: the simple explainer look (Behind The AI Bill)

What was built: the light, easy-words look the owner approved on 29 Dec 2026, for long videos and Shorts, with the Achird voice.
Spec: docs/superpowers/specs/2026-12-29-simple-explainer-template.md

| # | Spec | Check | Expected | Result |
|---|---|---|---|---|
| 1 | SE1 | Draw one picture per scene of a long video and look at all of them | Light page, big clear picture, one coloured word, arrows not circles | PASS 30 Dec: all 91 pictures of the full 7.6 minute video looked at, made with the real voice |
| 2 | SE8 | Draw pictures of finished Shorts and look at them | Same look as the approved sample | PASS 30 Dec: all 7 scenes of "What Is An AI Token?" looked at with the real voice; two tight number cards fixed after it |
| 3 | SE2 | Read the plan report of the long video | Nothing stands still for more than about 4 seconds | PASS 30 Dec: longest still moment 3.48 seconds; no freeze of 4 seconds or more in the finished file |
| 4 | SE3, SE4 | Automatic tests: words that are not spoken, a silent AI | Thrown away; the rules draw the part | PASS: 21 automatic tests; two more finished long scripts added 30 Dec, all their pictures looked at |
| 5 | SE5, SE6 | Read a real Short with Achird and compare with the script | At most 15% of letters differ | PASS 30 Dec: 0% differs, long and Short |
| 6 | SE5 | GitHub run without voice allowance | One backup voice reads all of it | |
| 7 | SE9 | Automatic tests: finished Shorts, numbers and names not in the note | All 12 pass; the bad ones are refused | |
| 8 | SE9 | Open the source page of every finished Short | The page says it | |
| 9 | SE10 | Draw all 12 thumbnails and look at them small | Words readable, icon fits | 29 Dec: all 12 looked at. 30 Dec: the long video said "Happens Press Send"; it now says "You Ask. Who Pays?" |
| 10 | SE12 | Full test suite | Nothing new fails | |
| 11 | SE1 to SE11 | Private GitHub run with the real voice: long video, Short, thumbnail | All three made, good picture and sound | 29 Dec: private GitHub run with the real voice passed (run 52536867551). 30 Dec: the full 7 chapter video on the PC, 7.6 minutes, sound -16.0 LUFS |
| 12 | all | First real long video and first real Short on the channel | Look and sound like the samples | SHORT PASS with one flaw 30 Dec: `TzVp6i1LUHo` "Why Long Chats Eat Your Limit", 65.0 s, -15.3 LUFS. Flaw: the card "Ten messages, 55 pages" is empty for about 6 s before the first number; fixed (row 14) and swapped the same day for `VXPkmyQeVWs`. LONG: open, Thu 31 Dec |
| 13 | SE3b, SE4b | Automatic tests, then draw every picture of "What Happens When You Press Send" and look at all of them | Each picture shows what the voice says at that moment; no made-up or half-counted number; nothing still for more than about 4 seconds | PASS 30 Dec with the real voice: 91 of 91 written pictures used |
| 14 | SE8b | Automatic test over all finished Shorts, then the corrected Short looked at second by second | No empty card while whole sentences are spoken | Test PASS 30 Dec (5 of 7 pictures of the first Short waited before). Corrected Short PASS 30 Dec: one picture per second looked at, real Achird voice (0% off), 63 s, -16.1 LUFS, no black or frozen part |
| 15 | SE10 | Automatic tests, then draw the thumbnails of all 3 finished long videos, all 12 finished Shorts and one long title, and look at them small | The topic is clear, words readable, nothing covered, no people, no animals | PASS 31 Dec: all 16 looked at (DeepSeek taken out after that, its logo is a whale). Set on `CjkYWZ3-VVs` (run 53000970303) |
| 16 | SE10 (diagram thumbnails) | Automatic tests, then draw the thumbnails of all 3 finished long videos and all 12 finished Shorts, plus 3 titles without their own diagram, and look at them | Topic clear at once, every label true to the script, nothing covered or cut, no people, no animals | PASS 31 Dec: all 18 looked at; found and fixed: dice without dots, two labels the script does not say, a story picture (a baker) for a price title. Replaces row 15 |
