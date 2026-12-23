# Number scale — the editorial deck shows a number at the scale it is spoken (spec, EARS)

*Builds on [T1a motion floor F13–F14](2026-12-20-motion-floor-t1a-editorial.md) (cosmetic repairs, numbers said in
words). QA: [number-scale-hint-qa.md](../../qa/number-scale-hint-qa.md).*

**Why:** the voice says "seven hundred million people" and the planner's AI writes "700" on screen. The facts check
(`lib/editorial-plan.mjs` `sceneProblems`, the E18 loop: "shows 700, which the narration never says") rightly rejects
it — "700" is not what was said — and the chapter is planned again.

**Evidence (23 Dec, before the change):** the `[editorial]` lines of 12 diagram dry runs (50650351333 …
51342608860) and 4 long production runs (channel autopilot 50225846661, 50576416837, 50729154081, 51214952119).
Only the FIRST reason of each failed attempt is logged.
- 133 failed attempts. 9 first reasons were "shows N, which the narration never says".
- 2 of the 9 are scale: "shows 700" for "seven hundred million people" (yt-bot, chapter 3 attempt 1, runs 51239915882
  and 51327186074 — the same script). The other 7: "0.24" said in words (fixed by F14), years never said (1637,
  1650), and "1" ×4.
- So scale is a real but small cause (about 1 in 65 logged first reasons), on scripts that spell big numbers out
  (yt-bot's "seven hundred million", "one hundred thousand households", "two million homes", "one and a half
  percent"). It is cheap to fix and never needs a brain call.
- A second finding: the shared number reader (`lib/shown-numbers.mjs` `numbersIn`) reads "one point two billion
  dollars" as 1.2 — the "billion" after a spoken decimal is lost. So the RIGHT screen ("$1.2B") is rejected and the
  wrong one ("$1.2") passes. `numbersIn` is also used by claim checks, so it is not changed; the planner adds the
  scaled value itself (N3).

All of this is only with `doc_presentation.scene_pacing: 'sentence'` (the mode the editorial deck templates run in).

## Requirements (EARS)

| ID | Requirement |
|---|---|
| N1 | WHEN `scene_pacing` is `'sentence'`, the planner prompt SHALL ask that every number on screen be written at the scale the voice says it, with its unit: "seven hundred million" is "700M" (never "700"), "one point two billion dollars" is "$1.2B", "thirty percent" is "30%", "four thousand" is "4K"; and that the digits be the narration's own (never rounded or changed). WHEN it is absent, the prompt SHALL be byte-identical to today's (hash-pinned). |
| N2 | WHEN `scene_pacing` is `'sentence'`, before a scene is checked, a number written bare in a shown text field (no K/M/B/T, scale word or % after it) SHALL be rescaled when the scene's own narration says that same number with a scale or as a percentage — or, when the scene's own narration does not say that number at all, the rest of its chapter does (the facts check is chapter-wide; *added 23 Dec after CI run 51353019377: "shows 100" in the sentence after "one hundred thousand households"*): "700" + "seven hundred million" → "700M"; "1.2" + "one point two billion dollars" or "$1.2 billion" → "$1.2B"; "30" + "thirty percent" → "30%". Thousand = K, million = M, billion = B, trillion = T. The currency sign the narration uses ($, €, £) SHALL be added when the number has none and no currency word follows it. |
| N3 | WHEN `scene_pacing` is `'sentence'`, the facts check SHALL also count a number said with a scale after a spoken decimal ("one point two billion dollars" = 1.2 billion, as money) as said. A number the narration does not say SHALL still reject the scene. |
| N4 | The rescale SHALL NOT happen — the scene is checked as today — when (in the scene's narration, or in the chapter when that is where the number is found): the narration also says the number bare ("700 servers … seven hundred million users"); the narration says it at two different scales or kinds ("seven hundred thousand … seven hundred million"); the number is not one the narration says at any scale ("750" for "seven hundred million"); the number already has a currency sign other than the narration's; or the number is said as a percentage with a scale. |
| N5 | The rescale SHALL never invent, round or change digits: it only appends the suffix (and the narration's currency sign) to the digits already on screen. It SHALL never change the narration (`line`, `words`), a quote, a news sentence, a title `phrase`, a date or year, or a number field (a bar's or counter's `v`, a dot grid's `count`/`of`): those are checked exactly as today. |
| N6 | Each rescaled scene SHALL be logged (`[editorial] chapter N: S2 number scale 700 → 700M`) and counted with the other repairs ("repaired (scale)"). |
| N7 | WHEN `scene_pacing` is absent, nothing SHALL be rescaled and the check SHALL be as today. Plans with no scale problem SHALL give byte-identical props with the option on (the existing pinned prop tests stay green). |

## Code

- `lib/number-scale.mjs` (new, pure): `scaleReadings(text)` — every number the narration says with its scale,
  percent and currency; `scaledValues(text)` — the values said with a scale (for N3); `rescaleText(text, readings)`.
- `lib/editorial-plan.mjs`: `rescaleScene(sc, line)` (N2, N4, N5), called before `repairScene` in sentence mode;
  `sceneProblems` adds `scaledValues` to the spoken pool when `spelled` (N3); prompt rule (N1); log (N6).
- `longvideo/diagram-episode-dryrun.mjs`: the plan-only check passes the look's `scenePacing`/`sceneBias` to the
  planner, as the doc lane does (`lib/diagram-episode.mjs` planOpts). Before, a `plan_only=1` dry run planned with
  sentence pacing OFF (runs 51352994167 / 51353019377: 6-line scenes, no repairs), so it tested a different planner
  from the one production runs.
- Tests: `tests/number-scale.test.mjs`.

## Not in scope

- A bar's or counter's `v` is a number field: the renderer counts it up and appends the scene's `unit`. It is not
  rescaled (N5). The planner keeps rejecting "700" there, as today.
- `lib/shown-numbers.mjs` `numbersIn` is not changed (claim checks rely on its exact values).
