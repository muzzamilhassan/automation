# QA: the simple explainer look (Behind The AI Bill)

What was built: the light, easy-words look the owner approved on 29 Dec 2026, for long videos and Shorts, with the Achird voice.
Spec: docs/superpowers/specs/2026-12-29-simple-explainer-template.md

| # | Spec | Check | Expected | Result |
|---|---|---|---|---|
| 1 | SE1 | Draw one picture per scene of a long video and look at all of them | Light page, big clear picture, one coloured word, arrows not circles | |
| 2 | SE8 | Draw pictures of finished Shorts and look at them | Same look as the approved sample | |
| 3 | SE2 | Read the plan report of the long video | Nothing stands still for more than about 4 seconds | |
| 4 | SE3, SE4 | Automatic tests: words that are not spoken, a silent AI | Thrown away; the rules draw the part | |
| 5 | SE5, SE6 | Read a real Short with Achird and compare with the script | At most 15% of letters differ | |
| 6 | SE5 | GitHub run without voice allowance | One backup voice reads all of it | |
| 7 | SE9 | Automatic tests: finished Shorts, numbers and names not in the note | All 12 pass; the bad ones are refused | |
| 8 | SE9 | Open the source page of every finished Short | The page says it | |
| 9 | SE10 | Draw all 12 thumbnails and look at them small | Words readable, icon fits | |
| 10 | SE12 | Full test suite | Nothing new fails | |
| 11 | SE1 to SE11 | Private GitHub run with the real voice: long video, Short, thumbnail | All three made, good picture and sound | |
| 12 | all | First real long video and first real Short on the channel | Look and sound like the samples | |
| 13 | SE3b, SE4b | Automatic tests, then draw every picture of "What Happens When You Press Send" and look at all of them | Each picture shows what the voice says at that moment; no made-up or half-counted number; nothing still for more than about 4 seconds | 29 Dec: tests pass; 91 pictures drawn with made-up word times and looked at; longest still moment 3.4 s. Not yet checked with the real voice |
