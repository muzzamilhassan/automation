# M1 — Storyboard envelope (`SceneSpec v1`), shadow (spec, EARS)

*Plan: [script-to-visual storytelling engine](../../research/script-to-visual-storytelling-engine.md) §7.3, §7.6,
§11.2, §13.3, §15, §18 row M1. Inputs from the M0 baseline:
[2026-12-19-visual-baseline-m0.md](../../audits/2026-12-19-visual-baseline-m0.md) §7.
QA: [m1-storyboard-envelope-qa.md](../../qa/m1-storyboard-envelope-qa.md).*

**Why:** today every look has its own scene shape (plan §2.3). Later milestones (M2 visual QC, M3 hook plan, M8
retention per scene) need one record per scene that says what was said, when, what was drawn and from which asset.
M1 adds that record **beside** today's props, for the two live families, and proves it loses nothing: an adapter
rebuilds today's props from it byte for byte. Nothing on screen changes.

**What M1 does not do:** no new planner calls, no purpose/subject/evidence guesses, no QC scores, no new table, no
renderer or template change, no hold or fallback driven by the storyboard.

## The envelope

One storyboard per episode:

```
{ version: 1, family: 'editorial-deck' | 'storybook', mode: 'shadow', slug, render: {…family header…}, scenes: [SceneSpec] }
```

One `SceneSpec` per scene the renderer draws (a deck scene, a DocV2 beat), in order:

| Field | M1 value (only what is known honestly at this point) |
|---|---|
| `id` | `S01`, `S02`, … in order |
| `family` | the family |
| `chapter` | the chapter index (opening = 0, chapters 1…n, closing = n+1) |
| `section` | `hook` (the opening chapter / the opening beat), `body`, or `outro` |
| `lines` | the voiced line indices the scene carries |
| `narration` | the exact words spoken during the scene |
| `purpose` | only where the family states it: a deck `recap` scene → `recap`; a closing scene → `outro`; a chapter divider → `transition`. Otherwise `null` (M3 fills it from the story plan) |
| `visual` | `{ intent: null, kind, fallback_kinds, scene_type, subject: null, must_show: [], composition: null, motion: null, payload }` — `payload` is the renderer's own scene object, unchanged |
| `onscreen_text` | the words shown on screen beyond the payload's diagram, where the family has them (deck title phrase; storybook title / sentence / held line / chapter title / follow line), else `null` |
| `cues` | `[{ on, do, w? }]` — the spoken words elements appear on (deck `cue` fields; storybook word-timed pops) |
| `transition` | deck `{ in: 'cut', ms: 0 }` (cut on the voice); storybook `null` (not recorded in M1) |
| `timing` | `{ est_ms: null, start_ms, end_ms }` — whole milliseconds on the episode timeline |
| `evidence` | `{ fact_ids: [], requires_authentic: false, ai_allowed: false }` (no fact links before M3; no live template uses AI imagery) |
| `asset` | `{ provider, id: null, url: null, file, licence, credit: null, provenance, sha256, phash: null, request }` — deck: drawn by the template; storybook: the clip or photo file actually used, its SHA-256 (asset identity, M0 §7.2) and the search asked for when known |
| `qc` | `{ gates: null, text_match: null, judge: null, novelty: null, score: null, decision: null, fallback_used }` — `fallback_used` names the fallback the family actually took, else `null` |

## Requirements (EARS)

| ID | Requirement |
|---|---|
| SB1 | `lib/storyboard.mjs` SHALL export `validateStoryboard(sb)` that returns a list of problems (empty = valid) and never throws, for any input. It SHALL report: not an object; version ≠ 1; unknown family; no scenes; a scene id that is not `S` + its 2-digit position; a family that differs from the storyboard's; an unknown `section`; `lines` that are not whole numbers ≥ 0; `narration` not a string; a `purpose` outside the plan's enum (§13.3; `null` allowed in M1); `visual.kind` or a `fallback_kinds` entry outside the kind list (§7.4); a missing `visual.payload`; `timing.start_ms`/`end_ms` that are not whole numbers, an end before its start, a scene starting before the previous one, or a gap or overlap between one scene's end and the next scene's start (both families lay scenes end to end); `evidence.ai_allowed` true while `fact_ids` is non-empty, or an `ai_*` kind with fact ids; `qc.fallback_used` not `null` or a string; cues without `on`/`do`. a `sha256` that is not null or a SHA-256 hex string. For the editorial deck it SHALL also report the deck validator's (`cxb-plan.mjs` `validatePlan`) errors for each payload; for the storybook, a payload whose beat index `i` is not its position. |
| SB2 | `storyboardFromDeck(plan, props, opts)` SHALL return one SceneSpec per deck scene, in plan order, whose `narration` is the scene's spoken sentences joined, `lines` their voiced line indices, `chapter` the plan's chapter index, `section` `hook` for the opening (`intro`) chapter and `outro` for the closing one, `visual.payload` the props scene exactly, `visual.scene_type` its `t`, `visual.kind` from the deck type (diagram types → `diagram`; number types `bars`/`dots`/`split`/`receipt`/`meter` → `data_viz`; text types `title`/`recap`/`quote`/`news`/`end` → `text_card`), `timing` from the props' starts and durations, and `qc.fallback_used` set when the planner replaced the scene with its safe title. |
| SB3 | `toDeckProps(storyboard)` SHALL return props that, through `JSON.stringify`, are byte-identical to the `editorialDeckProps` props the storyboard was built from — also after the storyboard itself went through `JSON.stringify`/`JSON.parse` — for the light and dark deck, with and without in-scene timing (`spread`), with and without music. |
| SB4 | `storyboardFromStorybook(doc, opts)` SHALL return one SceneSpec per DocV2 beat, in order, whose `visual.payload` is the beat exactly, `visual.scene_type` its `layout`, `visual.kind` `stock_video` when the beat has a clip, `stock_photo` when it has a photo, else `text_card`; `timing` the beat's `startMs` and `startMs + ms`; `asset.file` the clip or photo, `asset.sha256` from the injected hasher (null when absent), `asset.request` the beat's photo search / footage searches when present; `qc.fallback_used` naming a missing hero clip, a missing shot clip on a footage template, a photo reused from the episode pool, or a slide left as text. |
| SB5 | `toStorybookDoc(storyboard)` SHALL return the DocV2 doc through the existing `buildStorybookDoc`, byte-identical (`JSON.stringify(…, null, 2)`, the lane's own format) to the doc the storyboard was built from, also after a JSON round trip, for the default, held-line, quote-only, photo-motion and footage-background presentations, with and without music. |
| SB6 | `shadowStoryboard(build, { props, toProps, file, log })` SHALL: remove any old `file`; build; validate; check that `toProps(JSON round trip of the storyboard)` reproduces `props` (a mismatch counts as one problem); log exactly ONE line `[storyboard] v1: N scenes, K problems` (with the first problem appended when K > 0); write the storyboard to `file`; and return it. WHEN anything in it throws (build, validate, adapter, write), it SHALL log one line `[storyboard] skipped: <reason>`, leave no file, and return `null` — never throw. |
| SB7 | WHEN the doc lane renders an editorial-deck episode (`renderDiagramEpisode`, style `editorial`), it SHALL run SB6 right after writing the CxbDeck props, writing `storyboard.json` in the episode work dir. WHEN it renders a storybook episode (`renderStorybookVisuals`), it SHALL run SB6 right after writing the DocV2 doc, with asset hashes from the files in `explainer/public`, writing `storyboard.json` in the episode work dir. The storyboard module SHALL be loaded with a dynamic `import()` inside a `try`, so even a broken module cannot stop the render. The props written, the render call and the returned values SHALL be unchanged. |
| SB8 | The diagram dry-run workflow SHALL attach `storyboard.json` to its artifact. WHEN a doc episode shipped this run, the channel pipeline's staging step SHALL copy `demos/deepdive-<slug>/storyboard.json` (when present) to `tt-lf/lf-storyboard-<slug>.json`, and the channel workflow SHALL upload it as artifact `lf-storyboard-<slug>` only when the file exists (a missing file never fails the job). |
| SB9 | The editorial planner SHALL mark each scene it replaced with its safe title scene as `fallback: true` in the plan (never read by the props builder). `editorialDeckProps` output SHALL be byte-identical to before for the same plan and lines. |
| SB10 | M1 SHALL make no LLM or network calls and no database writes: there is no write path to `scripts.full_render_input` or `job_artifacts` at render time today (the script row is written before the render; `job_artifacts` kinds are a closed list read by the panel's Library). The storyboard is a log line plus a run artifact only. Storage in the database is left to the milestone that first reads it. |
| SB11 | `lib/storyboard.mjs` SHALL name no channel. Renderers (`explainer/`), templates and the template registry SHALL be unchanged. |

## Code

- `lib/storyboard.mjs` (new): `STORYBOARD_VERSION`, `PURPOSES`, `VISUAL_KINDS`, `validateStoryboard`,
  `storyboardFromDeck`, `toDeckProps`, `storyboardFromStorybook`, `toStorybookDoc`, `shadowStoryboard`,
  `assetHasher`.
- `lib/editorial-plan.mjs`: `fallback: true` on planner-replaced scenes (SB9).
- `lib/diagram-episode.mjs`: SB7 (editorial branch only).
- `yt-deepdive.mjs` `renderStorybookVisuals`: SB7.
- `channel-pipeline.mjs` staging + `.github/workflows/channel-autopilot.yml` + `.github/workflows/diagram-dryrun.yml`: SB8.

Tests: `tests/storyboard.test.mjs`.

## Out of scope

- The other Living Diagram looks (images / map / paper / tile): unassigned; same wrap later (§7.6).
- Purpose, subject, must-show and evidence links (M3), asset provenance and QC (M2, M5), per-line timing quality
  (M0 §7.4, optional; the aligner is not touched).
