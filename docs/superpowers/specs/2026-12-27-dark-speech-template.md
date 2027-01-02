# Dark Speech: a black-and-white speech look for long videos and Shorts

Owner request 27 Dec 2026: Quote Quarry takes the style of a big motivational-speech channel (look, script idea,
storytelling, titles, thumbnails with their background photo), long and short, Shorts made from scratch. Owner OK on
the samples the same day: "yes build it and switch QQ, use the deep voice". Copied: the method. Not copied: his words,
speakers' voices, music, film clips, actors' faces.

Template id `dark-speech`. Data only, no channel name in code. No other template or channel changes.

## Requirements (EARS)
- DS1 WHEN a long video's template has `doc_presentation.style = 'speech'`, THE doc lane SHALL render it with the speech renderer; every other style SHALL render as before.
- DS2 THE picture SHALL be free stock clips in black and white, darkened to one level, with a new clip about every 2 seconds (never over 4 s), and no clip repeated within the last 12 cuts.
- DS3 THE screen SHALL show only the spoken phrase, small, white, centred, from the moment it is spoken, plus a faint channel name. Every spoken word SHALL appear once, in order.
- DS4 THE voice SHALL be the channel's Edge voice when it has one, else the template's (`en-US-ChristopherNeural`, slower and deeper). IF Edge fails twice THEN a deep Kokoro voice SHALL read the same words.
- DS4b (owner, 30 Dec: the voice was cutting; use Google's voice, one that fits motivation: Algenib, the deepest of five tried) WHERE the template's voice is `google:<name>`, that Google voice SHALL read the whole speech in one style; IF Google gives no usable voice THEN DS4 applies.
- DS4c IF a voice gives back only a part of a line THEN the line SHALL be asked for again, and a reading with more than five script words missing in a row SHALL be refused.
- DS5 THE clip for a phrase SHALL come from a fixed word-to-search list; IF no word matches THEN a neutral mood search SHALL be used. Clips whose description has a banned word SHALL be skipped.
- DS6 IF Pexels gives nothing THEN Pixabay SHALL be tried; IF fewer than half the cuts get a clip THEN the render SHALL fail (long: today's storybook fallback; Short: slot fails loudly).
- DS7 THE long script SHALL follow: name the pain, why it is normal, the turn, what you control, the work, a closing command; 8 parts, about 10 minutes, spoken to "you", short sentences. Facts and quotes stay under the existing facts check.
- DS8 THE long title SHALL be 2-6 words and be uploaded in capitals with " - Motivational Speech"; duplicate checks use the plain title.
- DS9 WHEN the channel's Shorts are made from scratch and its template has `short_presentation.style = 'speech'`, THE Shorts writer SHALL write 6-12 short lines (28-85 words). THE code SHALL refuse digits, quotation marks, named people, hashtags and a title already used. A finished speech from `lib/speech-bank.mjs` SHALL be used first, each once, until 10 Feb 2027; the writer gets three of them as examples.
- DS10 THE Short SHALL be about 12-30 s, vertical, same look and voice. The upload check accepts 10-60 s for a speech Short (every other Short: 20 s or more).
- DS11 THE Short SHALL NOT wait for approval and SHALL NOT stop or replace the long-video script: a Short has no facts to check (DS9), so it runs beside the long lane exactly as clip Shorts do. An approved long script SHALL never be rendered as a Short.
- DS12 THE thumbnail SHALL be one close free-licence HUMAN face (people only, no animals: owner, 30 Dec 2026) on the right half, 2-6 white capitals on the dark left, the strongest line biggest, small channel name. The photo comes from a checked list and does not repeat until the list is used up. No tear, wound or expression is ever added to a person.
- DS13 Clip and music credits: music credit in the description as today.

- DS14 (owner, 27 Dec: "same scripts, same language, same style") THE words, long and Short, SHALL sound like a coach: spoken English with short forms, the hard truth in the first line, one idea, stacked line starts, a short command to end. Voice a little faster (1.07), shorter breaths. Never a real speaker's words.
- DS15 (owner, 30 Dec: the voice is cutting) THE sound SHALL be made in its own steps before it is joined to the picture, and the seconds of sound in every step and in the finished file SHALL be counted. IF sound is missing THEN the video SHALL be refused, never uploaded.

Owner, 1 Jan 2027 ("start all five steps, fix the wrong sources first"):
- DS16 A long speech's description SHALL list a source only when a checked sentence of the finished script uses it and names what the page is about; none = no source block. THE facts of a speech SHALL come from a fixed list of pages about the mind, by theme, never from a search for words like "waiting" or "tonight".
- DS17 THE Short SHALL NOT have the theme of the Short before it (discipline, quitting, restart, doubt, burnout, pain, alone), whether its subject comes from research, the own list or a finished speech. The last writing try may break this rather than leave the day empty.
- DS18 THE Short SHALL open in one of three ways, in turn by day: a hard truth, a challenge, the exact moment the listener is in. Every chapter of a long speech SHALL ask at least one question; the work is two or three small things.
- DS19 WHERE the channel's row in yt-brands/rivals.json has `longTitles: "patterns"`, long titles SHALL take four forms in turn: "will find you", the short command, "the N minutes", the change. No speaker's name, no promise. N is the finished video's real length. No usable title = the short command. Off until the owner has seen a private test. `SCRIPT_TRY_FILE=<file>` writes one script and stops: nothing saved, made or uploaded.
- DS20 WHERE a line has no picture of its own, THE clip SHALL follow the speech's mood: still and closed for pain, moving for work.
- DS21 (2 Jan 2027: 5 clips of one Short were in the next one too) THE system SHALL write down the clips of every finished speech video of the channel (the last 14) and SHALL use a clip of these only when a search has no other one, the longest-unused first. IF the list is missing or broken THEN the video SHALL be made as before.

## Not included
Real speakers' voices, film clips, a second voice in one video, automatic face finding.
