# M2 step 1 — stock-footage relevance floor + anachronism fix (spec, EARS)

*Plan: [script-to-visual-storytelling-engine.md](../../research/script-to-visual-storytelling-engine.md) §8.1
(tier T0/T1), §18 M2, Appendix C items 2 and 3 ·
Baseline: [2026-12-19-visual-baseline-m0.md](../../audits/2026-12-19-visual-baseline-m0.md) ·
QA: [m2-step1-qa.md](../../qa/m2-step1-qa.md).*

**What step 1 is:** the two cheapest deterministic checks from M2, shipped **off**.
- **Relevance floor (T1):** a stock video clip whose text shares too few words with its search is refused,
  instead of being used anyway.
- **Anachronism fix (Appendix C.2):** the Pixabay clip fetcher hands back the clip's own tags, so the existing
  "modern car in a caravan scene" check can finally run.

**Nothing changes while the switch is off.** No workflow sets the switch in this step.

## Words used
- **Relevance:** the number the fetchers already compute today — how many words of the search (words longer than
  2 letters) appear in the clip's text (Pexels: the clip's page slug; Pixabay: the clip's tags).
- **Floor:** the smallest relevance a clip must have to be used.
- **"No clip":** the `null` that `fetchBestBroll` and `fetchBroll` already return on any failure. Every caller
  already handles it:
  - `lib/doc-storybook.mjs` `assignShotClips` tries the next query, then the photo/gradient fallback;
  - the storybook hero clip (`yt-deepdive.mjs`) falls back to a hero photo;
  - `longvideo/storyboard.mjs` leaves that chapter without a clip;
  - `scripts/render-template-preview.mjs` shows "broll: none";
  - `explainer/build-reel.mjs` renders the beat without b-roll;
  - `lib/scene-media.mjs` `findStockClip` returns `null`, and the beat takes a still.

## The switch
- **Name:** `STOCK_RELEVANCE_FLOOR` (environment variable). Each fetcher also takes a `minRelevance` argument that
  overrides it (used by the tests).
- **Values:** a whole number 1 or more turns it on and is the floor. Anything else is **off**: not set, empty, `0`,
  negative numbers, decimals, words.
- **Default:** off.
- **Why an environment variable:** the six callers above would otherwise each need new plumbing, and two of them
  (`lib/doc-storybook.mjs`, `lib/diagram-episode.mjs` through `scene-media`) are being edited by another task.
  Both fetchers are called with keys that come from `process.env` already, so the switch is read at the same place,
  at call time.
- **One switch for both checks.** The anachronism fix changes behaviour (the check starts refusing clips), so it
  rides the same switch: it is off when the floor is off.

## Requirements (EARS)

| ID | Requirement |
|---|---|
| R1 | WHEN the switch is off, `fetchBestBroll` SHALL choose exactly the clip it chooses today, for any set of candidates, including clips with relevance 0. |
| R2 | WHEN the switch is off, `fetchBroll` SHALL choose exactly the clip it chooses today and SHALL return an object with exactly today's keys (`file`, `width`, `height`, `duration`) — no `tags`. |
| R3 | WHEN the switch is on with floor N, `fetchBestBroll` and `fetchBroll` SHALL refuse every candidate whose relevance is below N, and choose among the rest with today's ordering. |
| R4 | WHEN the switch is on and every candidate is below the floor, `fetchBestBroll` and `fetchBroll` SHALL return `null` (today's "no clip") and SHALL log one `[broll] SKIP (<query>): …below the relevance floor…` line. They SHALL NOT download anything. |
| R5 | WHEN the search itself has fewer scorable words than N, the floor SHALL be the number of scorable words, so a floor never asks for more words than the search has. WHEN the search has no scorable word (for example "AI"), the floor SHALL be 0, and the clip SHALL be chosen as today. |
| R6 | The switch value SHALL be read by one shared function. Only whole numbers ≥ 1 turn it on. |
| R7 | WHEN the switch is on, `fetchBroll` SHALL return the chosen Pixabay hit's `tags` text as `tags`, on both the fresh-download path and the cached-file path. |
| R8 | WHEN the switch is on and `findStockClip` gets a clip whose tags name a modern vehicle for a caravan/steppe search, `findStockClip` SHALL return `null` and log "shows a modern vehicle" (the existing check, now fed). WHEN the switch is off, that same clip SHALL be used, as today. |
| R9 | `pickPremium` (photos) SHALL NOT change in this step. *Reason:* its contract has no search text, and its only caller line in `fetchPhoto` is pinned by `tests/storybook-photo-match.test.mjs`. Adding a floor there means changing the caller's contract. This is the next step. |
| R10 | Unit tests SHALL prove R1–R8 with injected fake search results: no network, no stock-media API, no database, no AI call. |

## Out of step 1 (later M2 steps)
- Turning the switch on in any workflow (needs the owner's OK; shadow first, per §18).
- A shadow mode that logs what the floor *would* refuse without refusing it.
- A floor for photos (`pickPremium`, R9), licence/provenance, credits, pHash repeats, brand words, `scdet` trims.
