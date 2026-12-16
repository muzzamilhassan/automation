# Spec + QA — P1: six new DocV2 slide layouts (2026-11-05)

Source: research/fifteen-distinct-templates-2026-11-05.md P1 — the layout axis
of template differentiation. Six self-contained slide compositions added to
the DocV2 dispatcher; beats carry `layout` per beat, so template DATA can
compose visibly different episodes from one maintained engine.

## The six layouts (all theme-styled, safe-zone compliant, default-inert)

| layout | Beat fields used | Composition |
|---|---|---|
| `quote` | headline (quote), sub (attribution) | full-bleed serif quote, ghost quotation mark, spring reveal |
| `process` | steps[] (strings), headline? | numbered step chain, steps appear sequentially |
| `versus` | leftTitle, leftPoints[], rightTitle, rightPoints[] | two columns + VS divider |
| `timeline` | ticks[] ({year, label}), headline? | horizontal era rail, year ticks step in |
| `map` | from, to, headline? | stylized dotted-route card between two point labels |
| `terminal` | lines[] (strings) | dark console window, lines type in on 2s |

## Requirements (EARS)

- R1: WHEN a beat's `layout` names one of the six, THE ENGINE SHALL render
  that composition inside the same Content/theme/safe-zone contract as the
  built-in layouts.
- R2: WHEN a beat uses a built-in layout (or an unknown name), rendering
  SHALL be byte-identical to today (default-inert — the dispatcher only
  ADDS branches).
- R3: WHEN story DATA declares `doc_layouts` (array of layout names), THE
  BEAT BUILDER SHALL rotate the sentence slides through that cycle
  (photo-carrying `split` stays available inside the cycle); absent =
  every sentence slide is a plain split, byte-identical.
- R4: THE NEW LAYOUTS SHALL never enter the top (0–110) or bottom (900+)
  furniture bands.

## QA rows

| # | Req | Check | Type | Result |
|---|---|---|---|---|
| 1 | R1 dispatcher | all six names resolve in DocV2's beat dispatch | A | **PASS** (dispatcher branches added; V2Beat union widened) |
| 2 | R2 default-inert | built-in dispatch branches untouched (source pins) | A | **PASS** |
| 3 | R3 builder cycle | doc_layouts rotates sentence slides; absent = all splits | A | **PASS** (+ docPresentation seam: theme/docLayouts ride through — a step-3 gap found and fixed: theme never reached the lane before) |
| 4 | R4 safe zones | layouts use the Content/top-band contract (source pins) | A | **PASS** |
| 5 | visual | still-render proof: terminal (science) + versus (wisdom) | V | **PASS** — both frames rendered clean |
| 6 | regressions | full suite green | A | **PASS** — 1081/1084 (3 pre-existing network flakes) |

## P2 — motion grammar (2026-11-05)

- R5: THEMES MAY declare `motion: { kind, step }` — spring (default math) /
  stepped (quantized "on Ns") / typewriter (hard ticker). Absent = the
  original spring byte-identically.
- R6: ENTRANCES SHALL read the profile through useMotion; the fallback math
  IS the original spring line (pinned).

| # | Req | Check | Type | Result |
|---|---|---|---|---|
| 7 | R5 profiles | history=typewriter-3, wisdom=stepped-4, science=stepped-2, vox untouched | A | **PASS** (source pins) |
| 8 | R6 fallback | useMotion's no-profile branch IS the original spring line | A | **PASS** (source pin) |
| 9 | live path | stepped render executes (wisdom versus slide at a quantized frame) | V | **PASS** — still render succeeded through the quantized path |
| 10 | regressions | full suite | A | **PASS** — 1083/1086 (3 pre-existing network flakes) |

## P4 — per-template voice + music mood (2026-11-05)

- R7: doc_presentation MAY declare `voice` (Edge-shaped, validated by
  edgeVoiceFor) and `music_mood` (a feel substring). Template wins, channel
  kit falls back, invalid voices fall to Andrew. Absent = today's behavior.
- R8: pickApprovedTrack(titles, mood) prefers tracks whose feel matches the
  mood (substring); no match = the full approved pool (fail-open).

| # | Req | Check | Type | Result |
|---|---|---|---|---|
| 11 | R7 passthrough | docPresentation carries voice/musicMood; absent = undefined | A | **PASS** |
| 12 | R7 precedence | yt-deepdive uses pres.voice || b.voice (SOURCE PIN, SB-7 updated) | A | **PASS** |
| 13 | R8 mood | preferMood filters by feel substring, fail-open (pure pins) | A | **PASS** |
| 14 | DATA | history=en-GB-Ryan/epic, wisdom=Andrew/calming, science=Emma/bright | A | **PASS** (registry pins) |
| 15 | regressions | full suite | A | **PASS** — 1084/1087 (3 pre-existing network flakes) |

## P6 — dynamic gradient from the background (2026-11-05)

- R7: THE GRADIENT SHALL be solved from the photo's text-region luminance
  (gradientForPhoto: 24×14 greyscale probe, left 55% columns) — bright
  backgrounds get a stronger, longer gradient; dark ones barely a veil
  (gradientForLum: target post-overlay luminance ~0.16, clamped 0.35–0.94,
  fade reach 0.46–0.74).
- R8: ABSENT measurement = the fixed defaults (0.9/0.42/0.62) — the overlay
  interpolates the measured values; both paths pinned.

| # | Req | Check | Type | Result |
|---|---|---|---|---|
| 11 | R7 mapping | bright→strong+long, dark→veil, mid→between, extremes clamp | A | **PASS** (5 pins) |
| 12 | R7 live | bright premium photo measured a0 0.76 / x2 0.66 → left darkened, right vivid | V | **PASS** (local still) |
| 13 | R8 default-inert | overlay interpolates grad; absent = fixed defaults (source pins) | A | **PASS** |
| 14 | regressions | full suite | A | **PASS** — storybook 91/91 |

## P7 — no half sentences on screen (2026-12-16, template audit step 2)

The Money Rulebook's latest video showed slides ending "…it was a…" and "…and…" while the voice
read the whole sentence. `fitText` cut every sentence slide at a fixed length: split 88 chars,
hero 76, process/timeline/map/terminal 70, versus 60. The split column has about 600 px of
height, yet it cut at about 3 lines. Every sentence slide's headline IS the spoken sentence
(`buildStorybookBeats`), so this hit all seven sentence layouts, The Money Rulebook, Quote Quarry
and the 8 unused storybook templates.

- R9. WHEN a sentence slide's text is longer than its layout's old limit, THE SYSTEM SHALL show
  the WHOLE sentence. The font shrinks so the text block keeps the area that limit was designed
  for: size = base × √(limit ÷ length), never below 40 px.
- R10. Only text longer than the floor's capacity (limit × (base ÷ 40)²; about 240 chars on the
  split layout) is still shortened at a word boundary.
- R11. Text within the old limit renders exactly as before (same size, same text).
- R12. The hero slide's subline (the intro's first sentence) may use two lines: about 130 chars at its 34 px. Its old 62-char cut was a one-line style choice that cut real sentences ("…and nobody can…").

| # | Check | Type | Result |
|---|---|---|---|
| 16 | R9–R11: whole sentences, sizes stepping down, the floor and its cap, short text unchanged | A | **PASS** (2026-12-16): 4 tests in `tests/storybook-fit.test.mjs`. fitSentence lives in `explainer/remotion/fit-text.mjs`, shared by the renderer and the tests. All 7 sentence layouts use FitHeadline, and no headline is cut to a fixed length |
| 17 | R9 live: real long sentences from The Money Rulebook's 16 Dec script, rendered on the split and hero layouts — whole and inside the safe zone | V | **PASS** (2026-12-16). That video has 31 sentences over 95 chars, all cut before. DocV2 stills in the vox theme show the 215-, 190- and 158-char sentences whole in the split column, smaller and readable. The hero subline (139 chars) now shows whole on two lines (R12); it used to end "…and nobody can…" |

## P8 — one held line, not a wall of text (2026-12-16, template audit step 4)

Quote Quarry (old-verses-storybook, landscape-quote family) draws every spoken sentence as a big
centred serif quote, and the word-by-word captions under it repeat the same words. Its 16 Dec
long video ("The Hidden Mechanics of Unshakable Respect", 8 min 47 s) has 60 sentences: median
105 characters, 1 in 10 over 217, the longest 248. None of the 60 is an actual quote. The stock
footage is searched from the chapter title plus a niche word, which brought up an HP router and
sneakers. The owner chose: one held line per chapter, footage and captions the rest of the time,
and a better footage search, in this step.

- R13. WHEN a template declares `doc_presentation.on_screen: "held-line"`, THE SYSTEM SHALL ask
  the script writer for two more fields in every chapter:
  - `key_line`: one line of at most 12 words, copied word for word from that chapter's text,
    the one a viewer should remember. Not a question.
  - `footage`: 2 or 3 stock-footage searches of 2–4 words, for things a camera can film that
    match the chapter (places, objects, gestures, nature). Never screens, phones, computers,
    offices, brands or logos.
- R14. The held line: the writer's `key_line` is used only if it has 3–12 words and is found,
  ignoring case and punctuation, inside one of that chapter's spoken sentences. Otherwise THE
  SYSTEM SHALL use the chapter's last sentence of 4–12 words that is not a question, has no
  digits, and does not open on "Imagine" or "Picture". A chapter with neither has no held line.
- R15. Sentence slides: every sentence slide is quiet (footage and captions, no big text), except
  the one whose sentence holds the held line. That slide shows the held line large, hides its
  captions (the words are already on screen), and holds 2.4 s after the voice ends. At a chapter
  end, the longer of the two pauses wins; they don't add up.
- R16. The opening slide shows the title only. The intro is still spoken, with captions.
- R17. Footage search: WHEN a chapter has valid `footage` searches, its shots try them first
  (rotating, so shots in one chapter start on different searches), then today's searches. A
  search is valid when it has 2–5 words, only letters and spaces, at most 40 characters, and no
  word from R18's list.
- R18. WHEN a template declares `doc_presentation.footage_avoid` (a word list), THE SYSTEM SHALL
  skip every stock clip whose title or tags contain one of those words as a whole word. A clip
  with no title or tags is kept. If every clip is skipped, that search counts as a miss and the
  next search is tried.
- R19. Templates without `on_screen` or `footage_avoid` plan, time, render and search exactly as
  before.

| # | Check | Type | Result |
|---|---|---|---|
| 18 | R13–R14: the prompt asks for key_line and footage only on a held-line template; the picker accepts a real key line, rejects an invented or too-long one, falls back to the last short sentence, and gives none when nothing fits | A | **PASS** (2026-12-16): 6 tests in `tests/storybook-held-line.test.mjs`. The prompt line appears only when `on_screen` is "held-line". A spoken key line is matched inside its sentence, ignoring case and punctuation. An invented, over-12-word or under-3-word line falls back to the last short sentence. A chapter of dates, questions and "Imagine" lines gets no held line |
| 19 | R15–R16: quiet slides, one held slide per chapter with no captions and a 2.4 s hold, the longer pause wins at a chapter end, title-only opening | A | **PASS** (2026-12-16): 3 tests. One held slide per chapter, every other sentence slide quiet, title-only opening. The held slide holds 2.4 s after the voice; at a chapter end the 2.4 s replaces the 0.9 s chapter pause, never adding to it. The family draws nothing on a quiet slide, and the engine skips captions on a held slide |
| 20 | R17–R18: chapter footage searches come first and rotate; invalid ones are dropped; avoided words skip clips by title or tags, untagged clips are kept | A | **PASS** (2026-12-16): 4 tests, plus a live query of Pexels and Pixabay (30 clips per search). The chapter searches come first and rotate between the chapter's shots, including a shot made only of the chapter divider. "respect human psychology" returned a psychiatrist's office and hands, and 5 clips were skipped (cyborg/AI, wireframe heads). "ancient palace gate" returned the Forbidden City gates and Gyeongbokgung; "temple bow ceremony" returned temple rituals, with nothing skipped |
| 21 | Live: Quote Quarry's 16 Dec script rebuilt in held-line mode and rendered: quiet slides show only footage and captions, each chapter's held line reads large inside the letterbox | V | **PASS** (2026-12-16) on stills, with two limits. The 60 real sentences of the 16 Dec video, 7 per chapter (its script JSON was not kept, only the subtitles), were planned in held-line mode and rendered in the landscape-quote family with the letterpress theme. Quiet slides show only the background and the word-by-word captions. Held slides show "If you surrender your posture in daily life, people assume weakness." and "He did not beg for acceptance from closed circles." large in the letterbox, with no captions. The title slide has no subline. Limits: these held lines come from the fallback rule (the old script has no key_line), and the stills use the gradient fallback instead of clips. The first real episode checks both |
| 22 | R19: other templates byte-identical (beats, timing, prompt); full suite against the baseline | A | **PASS** (2026-12-16): without the flag, the beats are deep-equal and carry none of the new fields, and the prompt join adds nothing. Two source pins were updated for the new call shape, the prompt join and the caption gate (doc-template, storybook-flow), with comments explaining why the old output is unchanged. Full suite: 3120 tests, the same 17 failures as the baseline, compared by name |

## P9 — photos that match the sentence (2026-12-16, template audit step 5)

The Money Rulebook (red-flags-explained) is the strongest channel (median 202 views), so this
step changes only how its photos are found. In its 16 Dec video many sentence photos had nothing
to do with the sentence: a knotted rope for "the European Financial Stability Facility", a fence
for "a facility you've never heard of", hands in snow for "physical cash tracking", a "Do Not
Enter" sign, a lake pier for "a diversified basket of assets", a "do not trust banks" bitcoin note.
Three causes, all in code:
- every sentence slide in a chapter is searched with the same words (chapter title + the niche
  phrase "Personal finance rules & money habits");
- `pickPremium` re-sorts the top 8 results by resolution and picks at random from the top 3,
  throwing away the photo site's own relevance order;
- nothing stops the same photo appearing twice in one episode.

- R20. WHEN a template declares `doc_presentation.photo_searches: true`, THE SYSTEM SHALL ask the
  script writer for a `photos` field in every chapter: 4 to 6 items, each
  `{"for": "2-5 words copied from the sentence it illustrates", "search": "2-5 word photo search"}`.
  A search is a thing a camera can photograph that shows that sentence (people, hands, objects,
  places: "woman returning item to shelf"). Never signs, symbols, logos, crypto, maps or ideas.
  (A first version asked for plain per-chapter searches. The live check (row 25) showed that real
  sentences rarely share words with them, so the slide fell back to taking the next search in
  turn: "pause a purchase" got a wallet in a gift box.)
- R21. Each sentence slide's search is the item whose `for` words (counted twice) and search words
  share the most words with that sentence. Ties go to the next item in turn, so neighbouring
  slides differ. A plain string item counts as a search with no `for`. A search is valid as in
  R17 (2–5 words, letters and spaces, at most 40 characters, no avoided word). With no valid item,
  the slide keeps today's search.
- R22. WHEN the template declares photo searches, THE SYSTEM SHALL pick, from the photo site's
  results, the photo whose description (Pexels alt text, Pixabay tags) shares the most words with
  the search; ties keep the site's own order. It skips photos already used in this episode and
  photos whose description has a word from `doc_presentation.photo_avoid`.
- R23. Templates without `photo_searches` search and pick exactly as before.

| # | Check | Type | Result |
|---|---|---|---|
| 23 | R20–R21: the prompt asks for photos only when declared; each slide gets the chapter search closest to its sentence; ties rotate; invalid searches fall back to today's | A | **PASS** (2026-12-16): 6 tests in `tests/storybook-photo-match.test.mjs`. The prompt line appears only when `photo_searches` is true. A `{for, search}` item matches its sentence by the quoted words even when the search shares none. "counted" matches "counting". A sentence with no match takes the next item in turn, so neighbouring slides differ. An avoided or invalid search is dropped, and a chapter without items keeps today's search |
| 24 | R22: the closest description wins, the site's order breaks ties, used and avoided photos are skipped, Pixabay tags are read the same way | A | **PASS** (2026-12-16): 4 tests. The closest Pexels alt text or Pixabay tags win; ties keep the site's order; resolution no longer decides. Used and avoided photos are skipped, and with nothing left the fetch reports a miss so the existing fallbacks run. Without `match` both fetchers pick exactly as before |
| 25 | Live: real sentences from the 16 Dec video, today's search vs the new one, against the real Pexels API — what each returns | V | **PASS** (2026-12-16), against the real Pexels API (portrait), with searches written as the prompt asks; the real writer will write its own. 4 sentences whose photos in the 16 Dec video were off: "pause a purchase" (coins on a table) now gets a shopper reaching for an item on a shelf; "quiet engine of wealth" (gold bars) gets a child's hand gathering coins into a glass jar; "diversified basket of assets" (a lake pier) gets a basket of mixed fruit; "European Financial Stability Facility" (a knotted rope) gets an EU flag in Brussels. The first design (plain per-chapter searches) failed this check: no sentence shared words with them, so "pause a purchase" got a wallet in a gift box. That is why R20 asks for `{for, search}` |
| 26 | R23: other templates byte-identical; full suite against the baseline | A | **PASS** (2026-12-16): without the flag the beats are deep-equal and the fetchers keep pickPremium and the random top-6. Three pins were updated on purpose for 1.3.0 (red-flags-explained's presentation block in doc-storybook, and the auto-adopted version in template-names N6), plus the prompt join pin. Full suite: 3131 tests, the same 17 failures as the baseline, compared by name |
