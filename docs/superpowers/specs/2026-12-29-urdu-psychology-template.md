# Urdu Psychology template: long videos and Shorts for "Psychology Tested" (2026-12-29)

The channel (slug `fajrofquran`) has two finished videos, public 30 and 31 Dec 2026, and nothing after them. The look, the Lahore
voice and the Urdu text were approved on 29 Dec 2026 in a local studio folder. This moves that scene kit into the repo, so GitHub
Actions can make the next videos. Template id `urdu-psychology`, style `urdu`. **Built switched off; switched on for Psychology Tested on 30 Dec 2026, after the owner approved the voice.**

- **UP1** WHERE a template's `doc_presentation.style` is `urdu`, the system SHALL make the long video with the approved scene kit: same colours, same Nastaliq text, same drawing code, right to left.
- **UP2** WHEN a word in a script has a cue mark such as `{stamp}غلط`, the picture for that cue SHALL appear when that word is spoken.
- **UP3** The voice SHALL be Google's `ur-pk-tutor-1`, the whole script in one take (one request for each video). IF no take can be made, THEN the video is not made that day. There is no backup voice.
- **UP4** IF the recorded voice differs from the script by more than 12%, THEN the take SHALL be thrown away and recorded again, at most three takes; after that the video is not made.
- **UP5** The system SHALL only use finished, source-checked scripts from `lib/urdu-bank.mjs` and `lib/urdu-short-bank.mjs`, each once. IF none is left, THEN the slot is skipped and the owner gets one message. No AI writes Urdu scripts.
- **UP6** IF a script misses a cue, uses an unknown scene, has no source, has fewer than 5 kinds of scene, or has a narrator who claims to be a doctor, THEN the tests SHALL fail and the maker SHALL stop before it asks for a voice.
- **UP7** IF a long script is too similar to one of the 5 before it (same opening kind or same colours as the one before, scene order over 60% alike, over 8% shared five-word phrases), THEN the tests SHALL fail.
- **UP8** WHERE `short_presentation.style` is `urdu`, each Short SHALL be its own upright video of 30 to 75 seconds with its own scenes, never cut from a long video.
- **UP9** A thumbnail SHALL carry one message of at most 6 words. The same kind of thumbnail SHALL NOT come twice in a row.
- **UP10** Title, description and tags SHALL come from the bank, in Urdu, with a link to every source. The upload SHALL be marked as Urdu (video, sound and captions), and the pinned comment SHALL be Urdu.
- **UP11** IF the Urdu maker fails, THEN the run SHALL stop. It SHALL NOT fall back to another look, because those speak with English voices.
- **UP12** All other templates SHALL work exactly as before.
- **UP13** A private test run SHALL make the video, a Short and the thumbnail as a download, and SHALL NOT upload anything.
- **UP14** IF a render hangs, THEN it SHALL be stopped after a time limit and tried once more.

Reading speed measured in the two approved videos: about 2.4 to 2.8 words a second.
