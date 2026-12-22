# T1b — Motion floor: slow camera move on Money Rulebook's photo cards (spec, EARS)

*Plan: [templates, niche and plain English](../../research/2026-12-20-templates-niche-and-plain-english.md) §7, Track T.
Sibling of [T1a](2026-12-20-motion-floor-t1a-editorial.md).*

**Why:** Money Rulebook (`red-flags-explained`, DocV2) was still for 57–59% of its running time (M0). Each sentence
shows one photo card that never moves (`longscenes2.tsx` `Photo`, no transform).

## Requirements (EARS)

| ID | Requirement |
|---|---|
| P1 | Four moves (push in, pan left, pull out, pan right) SHALL rotate by slide, so the same move never shows twice in a row. |
| P2 | Each move SHALL run across the whole slide, eased in and out, within a 6% zoom. Pans SHALL stay inside the zoom's overscan, so the photo's edge never shows inside the card. |
| P3 | WHEN the template's `doc_presentation.photo_motion` is `'drift'`, the DocV2 photo cards SHALL move. WHEN it is absent or any other value, the doc props SHALL carry no `photoMotion` key and photos SHALL be still, exactly as before. |
| P4 | Turning it on SHALL be a minor template version bump with a changelog row, after the owner watches a sample. |

Code: `explainer/remotion/photo-motion.mjs` (shared, pure), `longscenes2.tsx` (`Photo`, `SplitLayout`),
`lib/doc-storybook.mjs` (`docPresentation`, `buildStorybookDoc`). Tests: `tests/photo-motion.test.mjs`.
