# QA — The review step keeps each chapter's held line, footage and photos

The bug: every documentary is saved for review, then approved, then rendered from the saved copy.
The writer gives each chapter extra fields — `key_line` (the one line Quote Quarry holds on screen),
`footage` (camera-friendly video searches) and `photos` (Money Rulebook's `{for, search}` photo items).
The save kept only `{title, line}` per chapter and the resume rebuilt only `{title, text}`, so the
held line fell back to "the chapter's last short sentence" and the photos fell back to title + niche
searches. The 16 Dec template fixes never reached a real video.

Consumers (read in `lib/doc-storybook.mjs`, not changed here):
- `pickHeldLine(ch)` reads `ch.key_line` (a string).
- `validFootage(ch.footage)` reads `ch.footage` (a list of strings).
- `validPhotoItems(ch.photos)` reads `ch.photos` (a list of `{for, search}` items, or plain strings).

## Requirements (EARS)

- R1. WHEN a chapter carries `key_line`, `footage` or `photos`, the review save SHALL store them on that
  chapter's point, and the approved resume SHALL give them back on the chapter, unchanged.
- R2. WHEN a chapter carries none of them, the stored point SHALL be `{title, line}` exactly as today and the
  rebuilt chapter SHALL be `{title, text}` exactly as today (the existing record pins keep passing).
- R3. WHEN an extra has the wrong type (number, object for a string, string for a list, null), the save and
  the resume SHALL drop it and never fail.
- R4. WHEN an extra is huge (a very long string, a very long list), the save and the resume SHALL drop the
  over-long strings and keep at most 12 list items, and never fail.
- R5. WHEN a photo item has extra keys, the save SHALL keep only `for` and `search`.
- R6. WHILE a channel is not held for review (the direct path), the script SHALL reach the render exactly as
  before (this path is not touched).

## Checks

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | A chapter with a held line, footage and photos keeps all three through save and approve, word for word | tests/review-keeps-chapters.test.mjs — round trip save -> stored record -> resume rebuild | PASS 2026-12-22 — tests/review-keeps-chapters.test.mjs 10/10; full suite 3381 pass, 22 fail — the same 22 fail on untouched origin/main |
| 2 | The held line the video shows is the writer's line, not the fallback sentence, after the round trip | tests/review-keeps-chapters.test.mjs — `pickHeldLine` on the rebuilt chapter | PASS 2026-12-22 — tests/review-keeps-chapters.test.mjs 10/10; full suite 3381 pass, 22 fail — the same 22 fail on untouched origin/main |
| 3 | The photo searches the video uses are the writer's, after the round trip | tests/review-keeps-chapters.test.mjs — `buildStorybookBeats` photoQuery on the rebuilt chapters | PASS 2026-12-22 — tests/review-keeps-chapters.test.mjs 10/10; full suite 3381 pass, 22 fail — the same 22 fail on untouched origin/main |
| 4 | A chapter with no extras is saved and rebuilt exactly as before — no new keys | tests/review-keeps-chapters.test.mjs + the existing pins in tests/review-seams.test.mjs (unchanged) | PASS 2026-12-22 — tests/review-keeps-chapters.test.mjs 10/10 + tests/review-seams.test.mjs 57/57 (old pins unchanged); full suite 3381 pass, 22 fail — the same 22 fail on untouched origin/main |
| 5 | Wrong-type extras are dropped, the save does not crash | tests/review-keeps-chapters.test.mjs | PASS 2026-12-22 — tests/review-keeps-chapters.test.mjs 10/10; full suite 3381 pass, 22 fail — the same 22 fail on untouched origin/main |
| 6 | Huge strings are dropped and huge lists cut to 12, the save does not crash | tests/review-keeps-chapters.test.mjs | PASS 2026-12-22 — tests/review-keeps-chapters.test.mjs 10/10; full suite 3381 pass, 22 fail — the same 22 fail on untouched origin/main |
| 7 | The real generate-only run saves the extras into the stored record | tests/review-seams.test.mjs — real yt-deepdive spawn with a writer reply that has extras | PASS 2026-12-22 — tests/review-seams.test.mjs 57/57; full suite 3381 pass, 22 fail — the same 22 fail on untouched origin/main |
| 8 | The real resume run with extras in the stored record still renders the approved words, byte for byte | tests/review-seams.test.mjs — real yt-deepdive resume spawn with extras stored | PASS 2026-12-22 — tests/review-seams.test.mjs 57/57; full suite 3381 pass, 22 fail — the same 22 fail on untouched origin/main |
| 9 | The direct (no review) path is unchanged | code read: the direct path passes `script` straight to `renderAndShipEpisode`; no line on it changed | PASS 2026-12-22 — code read: the direct path (`renderAndShipEpisode(script, …)`) has no changed line |
