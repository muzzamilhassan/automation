# D4 — Quote Quarry: only the quote or one key line on screen (spec, EARS)

*Plan: [templates, niche and plain English](../../research/2026-12-20-templates-niche-and-plain-english.md) §6 D4,
§7 T2. Builds on [doc-layouts-qa P8](../../qa/doc-layouts-qa.md) (one held line per chapter, 16 Dec).
QA: [qq-quote-only-qa.md](../../qa/qq-quote-only-qa.md).*

**Why:** the research (§3, §4) says do not print the whole narration on screen: viewers follow a picture and a
voice better than a picture, a voice and the same words written out (Mayer's redundancy principle), and a wall of
text over a dark sky is the look copycat channels use.

**Where the narration is on screen today (`origin/main`, 23 Dec):**
- Before 16 Dec, every spoken sentence was a big serif card (e.g. the 16 Dec video, run 49707075872). The 16 Dec
  held-line change (P8, `doc_presentation.on_screen: "held-line"`) stopped that: sentence slides are quiet and only
  one held line per chapter is shown large.
- But the **whole narration is still burned into the picture** as word-by-word karaoke captions: DocV2's
  `Captions` (`explainer/remotion/longscenes2.tsx`) draws every spoken word of the intro, every quiet sentence slide
  and the outro at the bottom of the frame. Only the held slide hides them.
- YouTube's own caption track (`episode.srt`, uploaded with the video) is separate and viewers can turn it on/off.

**What D4 changes:** a template option `doc_presentation.text_cards: "quote_only"`. With it, the picture shows the
footage, the title at the start, one held line per chapter (a real quote when the chapter has one, with who said it),
and the follow line at the end. No running narration text is burned in. The YouTube caption track is untouched.

## Requirements (EARS)

| ID | Requirement |
|---|---|
| Q1 | WHEN a template declares `doc_presentation.text_cards: "quote_only"`, `docPresentation` SHALL carry `textCards: 'quote_only'` and `onScreen: 'held-line'` (quote-only builds on the held line, so the writer is asked for `key_line` and sentence slides are quiet). WHEN the field is absent or any other value, neither key SHALL be added by it. |
| Q2 | WHILE quote-only is on, no sentence slide SHALL show its sentence as text: each is quiet, except one held slide per chapter that shows only the held line (P8 R14–R15). The opening slide SHALL show the title only (P8 R16). |
| Q3 | WHILE quote-only is on, the writer prompt SHALL add one line: when a chapter quotes a person's words, its `key_line` should be those quoted words (still at most 12 words, word for word). A held-line template without quote-only SHALL get exactly today's prompt. |
| Q4 | WHILE quote-only is on, WHEN the held line lies inside a quotation in its sentence AND the same sentence names who said it — a capitalised name of 1–4 words right before a speech verb (wrote, said, warned, taught, observed, noted, asked, advised, argued, insisted, remarked, declared, believed, put it), or "As Name put it" — the held slide SHALL show `— NAME` (upper case) under the line. Otherwise there SHALL be no attribution (no guessing: pronouns, lower-case words and held lines outside quotation marks give none). Without quote-only the held slide SHALL carry no attribution. |
| Q5 | WHILE quote-only is on, the DocV2 props SHALL carry `captions: false`, so DocV2 burns no word-by-word captions anywhere in the video. |
| Q6 | The YouTube caption track (`episode.srt`, built by `srtFromBeats` from every spoken beat's words) SHALL be exactly the same with quote-only on or off. |
| Q7 | WHILE quote-only is on, the render SHALL report `captionsBurnt: false`, `templateBurnsCaptions` SHALL answer `false` for the template, and the caption-free second render for Shorts SHALL be skipped (the video already has no captions). The clips lane then burns its own captions on Shorts, as it does for every caption-free documentary. |
| Q8 | WHEN `text_cards` is absent, the presentation, beats, timing, writer prompt, DocV2 props and `captionsBurnt` SHALL be byte-identical to before for every template, including a held-line template (pinned by tests). |
| Q9 | Turning quote-only on for a template SHALL be a minor version bump with a changelog row that names no channel, and only after: the tests pass, the off case is byte-identical, and a sample render shows quote / key-line cards with no lost content and no empty screen. |

## Code

- `lib/doc-storybook.mjs`: `docPresentation` (Q1), `heldLinePrompt` (Q3), `heldAttribution` + `buildStorybookBeats`
  `opts.quoteOnly` (Q4), `buildStorybookDoc` (Q5).
- `lib/clipper.mjs`: `docBurnsCaptions({ lane, captions })`, `templateBurnsCaptions` (Q7).
- `yt-deepdive.mjs` `renderStorybookVisuals`: passes `quoteOnly`, reports `captionsBurnt` from the props, skips the
  caption-free copy when the props have no captions (Q7).
- No change to `longscenes2.tsx` or the landscape-quote family: DocV2 already honours `captions: false`, and the
  family already draws a held slide's `sub` under its line.

Tests: `tests/qq-quote-only.test.mjs`.

## Out of scope

- Shorts: their captions are the clips lane's own (big captions on a vertical clip are expected there).
- Other templates: none is switched on here except by Q9.
