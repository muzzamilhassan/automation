# QA — D4: Quote Quarry shows only the quote or one key line

*Spec: [2026-12-23-qq-quote-only.md](../superpowers/specs/2026-12-23-qq-quote-only.md).
Written before the code. Results are filled in as each row is checked.*

**What this is, in one line:** Quote Quarry's long videos stop writing the whole narration on the screen. The viewer
sees the footage, the title at the start, one line per chapter (a real quote with who said it, when there is one),
and the follow line at the end. YouTube's CC button still gives the full subtitles.

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | The new template option turns quote-only on, and only the exact value `quote_only` does (Q1) | Unit tests on `docPresentation` | |
| 2 | With quote-only on, no sentence is written out: every sentence slide is quiet except one held line per chapter; the opening shows only the title (Q2) | Unit test on the beats of a three-chapter script | |
| 3 | The writer is asked to use a quoted person's words as the key line; a held-line-only template gets today's prompt (Q3) | Unit tests on the prompt | |
| 4 | A held quote shows who said it ("— SENECA") only when the sentence clearly says so; no guessing (Q4) | Unit tests: name before and after the quote, "As … put it", a pronoun, a line outside quotes, lower-case words | |
| 5 | No word-by-word captions are burned into the video (Q5) | Unit test on the DocV2 props; frames of the sample render | |
| 6 | The YouTube subtitle file is the same with the option on or off (Q6) | Unit test: same SRT text | |
| 7 | Shorts still get captions: the video says it has none, so the clips lane adds its own; no wasted second render (Q7) | Unit tests on the captions flag + source check of the render step | |
| 8 | With the option off, everything is exactly as before for every template (Q8) | Unit tests: deep-equal presentation, beats, props, prompt; full test suite against the known baseline | |
| 9 | Sample render, option off and on (60–90 s, offline): the on version shows only the title, the held lines and the follow line over the footage; nothing spoken is lost from the subtitle file; no empty or black screen (Q9) | Look at frames of both samples; blackdetect | |
| 10 | Switched on for the template with a minor version bump and a changelog row naming no channel (Q9) | Registry test | |
