# Thumbnails that are never cut, openings that match the video (spec, EARS)

*Owner request, 26 Dec 2026: "the QQ channel thumbnails are not good looking, very cheap; first remove the blur from the
highlighted word, and thumbnails should be like other channels' thumbnails" and "on mostly channels the first 15 sec video
is looking very cheap and also not matching with the whole video design". QA: [thumbnail-and-opening-match-qa.md](../../qa/thumbnail-and-opening-match-qa.md).*

**Seen on the live videos (26 Dec):**
- Quote Quarry thumbnails use the old centred design: the highlighted word has a yellow glow, long titles are cut
  ("WHEN LOVE TURNS TO DOUBT: THE"), the small line reads "TIMELess".
- The Money Rulebook opens on dark film clips with a dark title nobody can read, then jumps to the cream book look.
- Quote Quarry holds the title and one date chip for about 20 s over one unrelated clip. Cause of the unrelated clip: the
  opening search tests `/ai|tech/` without word edges, so "dr**ai**n" asked for data-centre footage.

## Requirements

| ID | Requirement |
|---|---|
| TH1 | The template of Quote Quarry's long videos SHALL declare the left-stack thumbnail design the other channels use (photo in its own colours, left fade, last word in the accent, brand mark). |
| TH2 | A thumbnail SHALL never show a title cut in the middle: a title that does not fit SHALL use its part before the colon when that has 3+ words, else smaller letters on up to 4 lines. A title that fits today SHALL keep today's lines and size. |
| TH3 | The blurred shadow layer SHALL never carry the accent colour (no glow), in either design. |
| TH4 | The small line above the title SHALL be upper case. |
| OP1 | WHEN a template declares `doc_presentation.opening: "match"`, `docPresentation` SHALL carry `opening: 'match'`; absent or any other value = no key. |
| OP2 | WHILE it is on, the intro SHALL be split into one beat per sentence: the first with the title, the rest as ordinary sentence slides (quiet on a held-line template). Every spoken word SHALL stay, in order. |
| OP3 | WHILE it is on, the pause after the title beat SHALL be a sentence pause, and the longer chapter pause SHALL come after the last intro sentence. |
| OP4 | WHILE it is on, a paper look (no footage background) SHALL open on its own page: the title beside a photo card, never full-screen film. |
| OP5 | WHILE it is on, a footage look SHALL change the clip about every 8 s during the opening, using the writer's own footage searches. |
| OP6 | The keyword test for the opening clip SHALL match whole words ("ai" never matches "drain"). |
| OP7 | A number chip SHALL not carry the sentence's closing punctuation ("1890", not "1890,"). |
| OP8 | WHEN the option is absent, beats, timing, shots and props SHALL be exactly as before (OP6 and OP7 are bug fixes for every template). |

## Second request, same day: "fix both"

- **TH5** Where a template says `thumb_design.photo: 'stock'` and the video brings no photos of its own, the thumbnail shall use a clean photo found from the title (then the channel's theme), never a frame of the video. If no photo is found, then the frame is used as before. A named person shall never be searched, and an accusing title (fake, scam, fraud…) shall never use a picture of an app, screen, shop or bank.
- **CA1** Where a template says `doc_presentation.caption_style: 'ink'`, word captions shall be dark ink on the page without a shadow, the spoken word keeping its coloured box.
- **CA2** While a full-screen picture or clip is behind the words, the captions shall CONTINUE TO be white with a shadow.
- Templates without these fields shall CONTINUE TO look exactly the same.
