# M2 — deterministic visual QC, shadow (spec, EARS)

*Plan: [script-to-visual-storytelling-engine.md](../../research/script-to-visual-storytelling-engine.md) §8.1 (T0/T1),
§8.2, §11.2, §15, §18 row M2 · Builds on: [M1 storyboard envelope](2026-12-23-m1-storyboard-envelope.md),
[M2 step 1 relevance floor](2026-12-22-m2-step1-relevance-floor.md) · Baseline:
[M0](../../audits/2026-12-19-visual-baseline-m0.md) · QA: [m2-visual-qc-shadow-qa.md](../../qa/m2-visual-qc-shadow-qa.md).*

**What this is:** after the pictures of an episode are chosen, a set of code checks (no model, no paid call) looks at
every scene's picture and writes down what is wrong with it: off-topic, no licence record, shown twice, a brand name in
its tags, the wrong century, a stock clip with a hard cut inside it, or already used by the channel in the last 30 days.
It also builds the credits line (who made each photo and clip). **In this step it only writes it down.** Nothing it
finds changes the picture, the render or the upload. The owner reads the report of 3 real videos and then decides
whether to switch it to enforce (a later step).

## Words used
- **Storyboard:** M1's `storyboard.json` (SceneSpec v1, one record per scene). The **resolved storyboard** is the same
  file with each scene's `asset` (where the picture came from) and `qc` (what the checks found) filled in, and a
  top-level `qc` block (the summary and the credits). It replaces M1's file in place, so the artifacts that already
  carry `storyboard.json` (`lf-storyboard-<slug>`, `diagram-dryrun-*`) carry it with no workflow change.
- **Stock asset:** a scene picture from Pexels or Pixabay (a photo or a clip). A picture drawn by the template is
  `provider: template`, licence `own`, and passes every check by definition.
- **Source record:** what the fetcher knew when it picked the asset: provider, the provider's id, author, author page,
  the asset's page URL, licence, the asset's own words (Pexels: photo `alt` / clip page slug; Pixabay: `tags`), the
  search it answered, its relevance and the clip's source length. The fetchers return it as a new `source` field; no
  caller reads it except the QC.
- **Placement:** a run of consecutive scenes showing the same file (a storybook shot shares one clip across its beats).
  Repeats are judged per placement, so a clip that runs behind three beats of one shot is one use, not three.
- **Asset key:** `provider:id` when known, else the file's SHA-256 (M1's `asset.sha256`), else the file path.
- **pHash:** a 64-bit perceptual hash (DCT of a 32×32 grey image; 16 hex characters) of a photo, or of one frame 1 s
  into a clip. Two pictures are "the same" at Hamming distance ≤ 8 (§8.1).
- **Fallback:** the scene does not show the picture it asked for. **Applied** = M1 already recorded one
  (`qc.fallback_used`). **Would apply** = a check rejected the scene's picture, so in enforce mode the scene would take
  its next option.

## The checks (each one pure: storyboard + source records + measurements in, findings out)

| Check | Rejects (would fall back) when | Notes |
|---|---|---|
| `relevance` | the stock asset's own words share fewer search words than the floor (step 1's `queryWords` + `effectiveFloor`) | Floor = `STOCK_RELEVANCE_FLOOR` if on, else 1. Unknown search or words = `unknown`, not a reject. |
| `provenance` | provider, id, author, page URL or licence is missing, or the licence is not on the allow-list (`Pexels License`, `Pixabay Content License`) | §8.1 T0 gate. |
| `duplicate` | a later placement in the same episode has the same asset key, the same SHA-256, or a pHash within 8 bits of an earlier one | A scene whose `purpose` is `callback` is exempt (§8.1). |
| `brand` | the asset's own words name a trademark or say logo/watermark/trademark (whole words) | Pixabay's licence restricts trademark use [P4]. Ambiguous words (apple, amazon, windows) are left out on purpose. |
| `anachronism` | `anachronisticClip(search, words)` from `lib/scene-media.mjs` says yes (modern vehicle in a caravan/steppe scene) | Step 1's check, reused, not copied. |
| `single_shot` | never rejects: a clip with a scene cut inside the time it is on screen is **reported** with its cut times and the longest single-shot window | ffmpeg `scdet` (threshold 10) on the downloaded clip, up to its source length (the display copy is looped, so its loop point is not a cut). No trimming in this step. |
| `repeat_30d` | never rejects per scene: a placement whose key, SHA-256 or pHash matches the channel's ledger within 30 days is reported with the date and video | §8.2 makes cross-video reuse an episode gate (≤ 10% of assets), not a per-scene reject. |

## Requirements (EARS)

| ID | Requirement |
|---|---|
| QC1 | `runVisualQc(storyboard, context)` SHALL return `{ storyboard, summary, findings, credits }` for any input and SHALL NEVER throw; a check that fails on one scene SHALL record a `qc_error` finding for that scene and go on. |
| QC2 | `runVisualQc` SHALL NOT change its input: the storyboard it returns is a copy, and `visual.payload` of every scene is byte-identical to the input's. |
| QC3 | WHEN a stock asset's own words share fewer search words than the floor, the scene SHALL get a `relevance` reject. WHEN the search or the words are unknown, the gate SHALL be `unknown` and nothing is rejected. |
| QC4 | WHEN a stock asset lacks provider, id, author, page URL or licence, or its licence is not allowed, the scene SHALL get a `provenance` reject naming the missing fields. A template-drawn picture SHALL pass. |
| QC5 | WHEN two placements of one episode share an asset key, a SHA-256, or a pHash within 8 bits, every placement after the first SHALL get a `duplicate` reject naming the earlier scene, unless the later scene's purpose is `callback`. Consecutive scenes with the same file SHALL count as one placement. |
| QC6 | WHEN a stock asset's own words contain a brand or watermark word (whole word, any case), the scene SHALL get a `brand` reject naming the word. |
| QC7 | WHEN `anachronisticClip(search, words)` is true for a stock clip, the scene SHALL get an `anachronism` reject. |
| QC8 | WHEN a clip has a scene cut inside the time its placement is on screen, the scene SHALL get a `single_shot` warning with the cut times and the longest single-shot window; nothing is rejected and nothing is trimmed. `parseScdet` SHALL read ffmpeg's `lavfi.scd.time` lines. |
| QC9 | WHEN a placement's key, SHA-256 or pHash (≤ 8 bits) matches a ledger entry of the same channel from the last 30 days, the scene SHALL get a `repeat_30d` warning naming the date and video; older entries SHALL be ignored. |
| QC10 | Each scene's `qc` SHALL keep M1's keys and fill `gates` (per check: `pass`, `fail`, `warn`, `unknown`, `n/a`), `text_match` (share of search words found, 0–1, or null), `novelty` (0 for a duplicate or 30-day repeat, else 1; null for template pictures), `decision` (`accept` / `reject` / null for template pictures) and `findings`. `fallback_used` from M1 is kept. |
| QC11 | The summary SHALL count scenes, stock scenes, fallbacks applied, fallbacks that would apply, the fallback share of all scenes (applied ∪ would apply, in %), duplicates, 30-day repeats, and each check's rejects, and SHALL state the M2 exit numbers (fallbacks ≤ 10%, duplicates 0) as pass or fail. |
| QC12 | `creditsFor(storyboard)` SHALL list every distinct author per provider of the stock assets on screen, and build one line, e.g. `Footage and photos: Ana Lee, Bo Chen (Pexels); Cy Day (Pixabay).` (capped at 500 characters, "and N more"). Assets with no author SHALL be counted, not invented. |
| QC13 | In this step the credits SHALL only be logged and stored in the storyboard. The video description SHALL NOT change. |
| QC14 | `shadowVisualQc` SHALL run after the props/doc file is written and before the render, inside a `try`, load its module dynamically, log exactly ONE line `[visual-qc] shadow: N scenes, F fallbacks would apply (P%), D duplicates, …`, log ONE credits line when there are credits, and write the resolved storyboard over M1's `storyboard.json`. On any failure it SHALL log `[visual-qc] skipped: …`, leave M1's file as it was, and the video SHALL render exactly as today. |
| QC15 | The media measurements (pHash, `scdet`) SHALL share one time budget (`VISUAL_QC_BUDGET_MS`, default 90 000 ms; each ffmpeg call ≤ 20 s). A measurement that is skipped or fails SHALL leave that value null and be listed in `qc.skipped`. |
| QC16 | `VISUAL_QC=off` SHALL turn the whole step off (one `[visual-qc] off` line). Every other value is shadow; there is no enforce mode in this step. |
| QC17 | The fetchers `fetchBestBroll`, `fetchPhoto` and `fetchPhotoPixabay` SHALL return the same pick and the same existing fields as today, plus a `source` record. `fetchBroll` (`explainer/broll-pixabay.mjs`) SHALL NOT change (step 1's R2 pins its keys). |
| QC18 | The storybook lane SHALL keep a source record per public file it fetched (photos, the opening clip or photo, shot clips; a pool reuse points at the original's record) and hand them to the QC. The editorial deck lane SHALL run the same QC (its scenes are drawn, so only the planner's fallbacks count). |
| QC19 | WHEN a doc shipped this run (the existing staging branch of `channel-pipeline.mjs`), its stock placements SHALL be appended to `yt-mcp/state/asset-usage/<slug>.json` (date, video id, title, scene, key, SHA-256, pHash, kind), entries older than 30 days SHALL be dropped, and the file SHALL be committed by the existing "Commit publishing state" step (`git add yt-mcp/state/`). A failure SHALL be logged and never fail the job. No database table is created. |
| QC20 | `scripts/visual-qc-report.mjs <storyboard.json …>` SHALL print, per video and in total, scenes, stock scenes, fallbacks (applied, would apply, %), duplicates, 30-day repeats and the per-check rejects, and PASS/FAIL against the exit criteria (fallbacks ≤ 10%, 0 duplicates). It SHALL read M1 storyboards that have no `qc` block by running the pure checks on them. |
| QC21 | Tests SHALL prove QC1–QC20 offline: no network, no stock API, no database, no model call. |

## The 30-day store (why a repo file, not a table)
- The plan's `asset_usage` table (§15) is for later; "M1–M5 need no new tables".
- `job_artifacts` and run artifacts expire (artifacts after 30 days) and are not read back by a run.
- The channel jobs already commit `yt-mcp/state/` after every run, one file per channel, so no two jobs write the same
  file. `lib/state.mjs` and `scripts/performance-report.mjs` read only `*.json` directly inside `yt-mcp/state/`, so a
  sub-folder is not mistaken for a channel.
- Size: ~40 scenes × ≤ 4 docs a week × 30 days ≈ 700 small rows per channel at most.

## STOCK_RELEVANCE_FLOOR in the workflows
Step 1 has no report-only mode: when on, the fetchers refuse clips, which changes picks. So it stays **off** in every
workflow. The QC's `relevance` check is the report-only view (it scores the clip that was picked against floor 1).
What it cannot tell is which clip the floor *would* have picked instead.

## Out of this step (left for later M2 steps)
- Enforce: refusing a rejected picture and taking the next one (the §8.2 ladder), per template, on the owner's word.
- Trimming a multi-shot clip to its single-shot window (cut points are recorded now).
- Writing the credits into the description (behind a switch, after the owner approves the wording).
- Technical quality (resolution, aspect, black/freeze), grounded on-screen text, the photo relevance floor in
  `pickPremium` (step 1 R9), and the mixed/map/images looks (`resolveSceneMedia`), which have no storyboard yet.
- The `asset_usage` table, if a database store is wanted later (design in §15; not created).
