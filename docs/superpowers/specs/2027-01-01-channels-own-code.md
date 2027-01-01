# Every channel has its own code (owner order 2027-01-01)

"I don't want shared code between channels; each channel has its own." Replaces the shared parts of `2026-12-29-channel-folders-plan.md` and `2026-12-31-channel-folders-yt-bot.md`. STATUS 1 Jan 2027: steps 0, 1 and 2 done for Behind The AI Bill (`channels/yt-bot/code/`), switch on "old". Step 3 waits for the 7 Jan long video and the owner's yes.

## Rules
- OC1: `channels/<slug>/` SHALL hold all code that turns this channel's script into an uploaded video: writing, checks, voice, drawing, Shorts, thumbnail, upload, "already posted" list, tests.
- OC2: A file in `channels/<slug>/` SHALL NOT import, start or read a code file outside its own folder. Downloaded packages (`node_modules`, Manim, ffmpeg) are not our code. A test SHALL fail when this is broken.
- OC3: WHEN a file in one channel's folder changes, the files and the daily job of every other channel SHALL be unchanged.
- OC4: Only code the channel really runs SHALL be copied, not the whole old system.
- OC5: WHEN a channel is switched to its own code, its videos SHALL have the same words, voice, look, length, title, text, time and thumbnail rules as before.
- OC6: WHILE a channel is not switched, it SHALL run on the old code exactly as today.
- OC7: One setting per channel SHALL choose old or own code, and turning it back SHALL be enough to undo the switch.
- OC8: No video SHALL be uploaded twice: both old and own code SHALL write the same database row (`upload_intents`, one per slot) before an upload.
- OC9: The panel calendar, the approve and "make now" buttons and the daily check SHALL work the same for old and own code.
- OC10: WHEN a general fix is made for one channel, `channels/FIXES.md` SHALL name the fix and say for each channel: done, not needed or open.
- OC11: Nothing for the TikTok approval SHALL be changed or moved.
- OC12: The old shared video code SHALL be deleted only after all channels are switched and the owner says yes.

## What was measured (1 Jan 2027, commit e6bcc8a9, by following imports)
Today one daily job (`channel-autopilot.yml`, 430 lines) makes all channels. It reaches 236 code files, about 50,000 lines. Much of it belongs to looks no live channel uses.

| Channel | Look | Files its look needs | Lines |
|---|---|---|---|
| Behind The AI Bill (`yt-bot`) | simple-explainer | 30 | 5,768 |
| Stronger By Morning (`quotequarry`) | dark-speech | 20 | 3,609 |
| Investor's Compass | compass-drawings (Manim) | 44 | 8,174 |
| Money Rulebook | money-page | 45 | 7,375 |
| Psychology Tested (`fajrofquran`) | urdu-psychology | 40 | 6,997 |

- 17 files are used by all five looks (the largest: `lib/doc-storybook.mjs`, `explainer/voice_lines.py`, `lib/speech-reel.mjs`, `lib/speech-render.mjs`, `lib/google-voice.mjs`, `lib/fact-pack.mjs`, `lib/dup-gate.mjs`), 5 more by three looks, 1 by two. Each channel gets its own copy.
- The four big shared makers branch by look and must be split: `yt-deepdive.mjs` (1,896 lines), `youtube-engine.mjs` (1,748), `channel-pipeline.mjs` (1,339), `yt-daily.mjs` (917).
- All five channels make their own Shorts now, so the clip maker (`longvideo/shorts-clips.mjs`) is not copied.
- The counts follow file names, so a few files may be missing or too many. Step 1 measures again with a real run.

## A channel folder when it is finished
| Part | Holds |
|---|---|
| `channel.json`, `README.md`, `rivals.json`, `branding/`, `samples/` | as now |
| `scripts/`, `thumbnails.mjs` | finished scripts and their thumbnails |
| `code/run.mjs` | the day's work from start to end: long video, Short, records |
| `code/write/`, `code/checks/` | script writer, fact and sound checks |
| `code/voice/`, `code/look/` | voice and drawing (Remotion or Manim) |
| `code/upload/` | upload, title and text, captions, no-double guard |
| `state/` | the "already posted" list |
| `tests/` | this channel's own tests |

The daily job must be at `.github/workflows/channel-<slug>.yml`, GitHub allows no other place.

## What stays one, and why
- Admin panel, database, sign-ins and keys: they show and store all channels, they make no video.
- The clock: it only starts a channel's job at its time.
- Facebook, Instagram and TikTok posting (`social-publisher.mjs`, `lib/social/`): part of the app TikTok is checking. Looked at again after TikTok's answer.
- Backups, reports, statistics and the daily rival check: they read, they make no video. The 100 YouTube searches a day are for all channels together.

## Steps
0. **Safety first.** Tag `before-own-code-2027-01`. The switch (OC7) with "old" for everybody, the import test (OC2) and `channels/FIXES.md`. All tests the same as before.
1. **Behind The AI Bill, built beside the live code.** Record which files a real dry run loads, copy them to `channels/yt-bot/code/`, cut away branches of other looks. Not switched on.
2. **Compare.** The same finished script through old and own code, one long video and one Short, without upload: same words, length, sound level, and frames every 3 seconds. Every difference is explained or fixed.
3. **Switch** after the long video of Thu 7 Jan is checked. Watch the next Short (Fri 8 Jan) and the next long video (Thu 14 Jan).
4. **Move its "already posted" list** when no job runs. First add `channels/*/state` to the four saving steps: channel-autopilot, daily-sweeper, fb-now, ig-slot-poster; and to the 17 files that read state (count by name).
5. **The next channel, same steps 1 to 4, one at a time,** each only after a long video and a Short of the one before were good: Money Rulebook, Psychology Tested, Stronger By Morning, Investor's Compass.
   - Stronger By Morning waits until the work on it in the other chat is finished.
   - Investor's Compass is last: on 31 Jan the owner decides if it stays.
6. **Clean up** (OC12): own daily job per channel, the panel's buttons point to it, then the old shared video code goes, after the owner's yes.

## Risks
| Risk | Guard |
|---|---|
| A video goes up twice | OC8; the list moves last, when no job runs |
| A general fault must be fixed five times | OC10 |
| The own code misses a file that is needed only sometimes (backup voice, no script left) | step 2 also runs these cases on purpose: voice service down, no script left, upload broken off |
| Two chats change the same files | one channel at a time; say it in the other chat before starting |
| The panel finds no run after the split | the old job stays the door until step 6 |
