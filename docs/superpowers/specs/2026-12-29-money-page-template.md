# Money Page: new look and script way for The Money Rulebook (owner request 2026-12-29)

Owner: update the template and the scripts (hooks, questions, best titles) for this channel only, long and Shorts, from eight shared
videos; look like iKykPqDkSW8, animation like idoXUYl1TW8; about ten scripts on planning 2027. Status: look and voice approved by the owner on
29 Dec 2026 ("yes build this look and use the new woman's voice"); built on 29 and 30 Dec as template `money-page`.

## What the eight videos do
Read: the full words of four (iKykPqDkSW8, XOtaNVwMk3k, 0C-N-srLC4Q, d26N8ngha_Y), storyboards of the first two. For the other four
(idoXUYl1TW8, hddyBlZvACg, V4AxiiaXAaA, t4g6OFTyD8c) only title, thumbnail and three frames could be seen. All eight show a real person;
this channel has none, so real film clips take that place.

| Part | What works there | Our version |
|---|---|---|
| Look | cream pages, dark green label with yellow words, framed picture beside a list that builds, orange stripe on the key line | the same grammar, our own page, words and drawings |
| First 30 seconds | the result or the contrast first, then who it is for, then a promise; one item is teased | question by sentence 2, "you are not the problem", promise, one line teased |
| Body | 4 to 8 numbered points; blunt truth, example with small sums, one question to yourself, one action | five lines on one page, same order in each |
| Joins | the last sentence of a point opens the next one | same |
| Title | number or age or "2027" + a clear promise | see MP8 |
| Thumbnail | 2 to 4 words, one word in a box, one picture | same |

## Look
- **MP1** WHERE a template's `doc_presentation.style` is `page`, the system SHALL draw cream pages (#F6F0DC), dark green labels with yellow words, framed or full film clips, and slim sums and lists.
- **MP2** Every word, row and number SHALL appear when the voice says it, and every number shown SHALL be spoken there or be the plain result of the sum on screen.
- **MP3** Each long video SHALL have one paper page with four to seven lines. It appears in the opening and comes back after every chapter with one more line filled in by hand. The last picture is the full page.
- **MP4** No picture SHALL stay without change for more than about four seconds. Film and pages take turns.
- **MP5** Shorts SHALL be upright videos of their own (35 to 60 seconds) in the same look: title on top, one growing picture, spoken words under it, nothing under the app's buttons.
- **MP6** The thumbnail SHALL be cream with a film picture on the right and two to five big words, the key words in the dark box.

## Script way
- **MP7** A script SHALL follow this order: a question the viewer cannot answer yet by sentence 2; one line that takes the blame away; the promise ("by the end you will know…"); one line teased. Each chapter: blunt truth, everyday example, small sum, question to yourself, one thing to do today, then a sentence that opens the next chapter. The end: the full page read back, then one question for the comments.
- **MP8** Titles SHALL be 5 to 11 words with one of: 2027, a number, an age, "you/your", and a promise the video keeps. Never "insane", never a sum nobody can promise, never a shape used in the last five videos.
- **MP9** The voice of the script SHALL be a warm coach: short sentences (8 to 12 words on average), everyday words, no shame.
- **MP10** The script SHALL never pretend to be a person with a life story, clients or interviews. An example is marked "say you…".
- **MP11** Every fact SHALL come from an official page opened by us (`docs/research/2026-12-29-money-facts-2027.md`) and be said with its year. No buying tips, no promised result; "education, not advice" stays in the description.
- **MP12** The finished scripts SHALL be used first, each once, before the AI writes.
- **MP13** All other channels and templates SHALL work exactly as before.

## How it is built (added 29 Dec after the approval)
- **MP14** WHERE `doc_presentation.style` is `page`, the documentary lane SHALL use `lib/page-render.mjs`; WHERE `short_presentation.style` is `page` and the channel makes its own Shorts, the Shorts lane SHALL use it too.
- **MP15** A picture SHALL be written as a scene over whole sentences, with a cue word for each part (`lib/page-plan.mjs`). The same function SHALL read it for the check and for the film. It SHALL refuse a cue that is not spoken there, a number the script never says, and a sum or calculation that is wrong. Every sentence SHALL have exactly one scene.
- **MP16** The voice SHALL be Microsoft's `en-US-AvaNeural` (speed 0.96), tried twice; IF both tries fail THEN a woman's voice on the machine itself (`af_heart`) SHALL read the whole video. No music. The voice is set in the maker, not in the channel's voice setting.
- **MP17** Finished Shorts (`lib/page-short-bank.mjs`) SHALL be used first, each once and never after its `until` date; then the AI writes from a note of lasting facts, and a rate, a year, a name or an amount without "say" SHALL be refused.
- **MP18** After the ten finished long scripts the AI SHALL write (preset `money-page`, two turns) and plan the pictures; IF it is silent or a scene is refused THEN the built-in rules SHALL draw those sentences.
- **MP19** Film SHALL be a Pexels film chosen by eye when the script was written (`pin`); IF it cannot be fetched THEN the search words SHALL find another one. Film reaches the browser as numbered pictures, because a video tag timed out on the runner.
- **MP20** WHEN a picture has nothing on it before its first spoken cue THEN the picture before it SHALL stay until just before that cue, so the screen is never empty paper; IF the wait is over 2 s THEN the check SHALL report it. (Found in the first full film, 29 Dec: empty for up to 3.1 s.)
- **MP24** WHEN an upright film of a person is trimmed to its frame THEN the head SHALL stay in the picture. The trim of the films in the finished Shorts is chosen by eye; other films of people keep a little more of their upper part.
- **MP25** The thumbnails SHALL take turns between three layouts (photo on the right, dark with the photo on the left, whole photo with a band of words), so two weeks in a row never share one.

## Ten first scripts
1. Your 2027 Money Plan Fits on One Page
2. How to Save Your First $1,000 When Money Is Tight
3. 5 Money Dates to Put in Your 2027 Calendar Today
4. The Bills That Break a Budget (and How to Be Ready)
5. What Changes for Your Money in 2027?
6. Which Credit Card Should You Pay Off First in 2027?
7. Over 50, Behind on Savings? What 2027 Still Lets You Do
8. The New $1,000 Savings Match: Do You Qualify in 2027?
9. Is Your Savings Account Losing to Prices?
10. The 10-Minute Money Check for the First of Every Month
