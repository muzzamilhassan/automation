# Destinations wipe fix — a profile save never wipes a channel's social destinations (spec, EARS)

*QA: [destinations-wipe-fix-qa.md](../../qa/destinations-wipe-fix-qa.md). Builds on the
[registry sync guard](../../qa/registry-sync-guard-qa.md) (15 Nov) and #106 T4c/T4d (destinations).*

**What went wrong:** on 23 Nov the owner saved the profile of three channels in the Studio panel
(commits `65eea1d1` quotequarry, `58881c30` investors-compass, `85f4aaeb` debt-free-doctrine — the panel
commits the engine file `yt-mcp/studio-channels.json` after each save). Each commit replaced the channel's
`destinations` block with `null`:

| Channel | Lost on 23 Nov |
|---|---|
| quotequarry | `fbPageId` 114550268199751 (Reliq North), `threadsHandle` quotequarry8 |
| investors-compass | `fbPageId` 116157974886564 (Silent Wealth) |
| debt-free-doctrine | `fbPageId` 106473735839651 (The Boundaries Club) |

FB posting kept working because `lib/registry.mjs` resolves the legacy 4 Page ids from its own
`FB_DESTINATIONS` map first. But quotequarry stopped being a Threads target (`threadsTargets` reads only the
feed's `destinations.threadsHandle`), the daily report lost its Threads row, and tests T4c
(`tests/destinations-lanes.test.mjs`) and T4d (`tests/studio-registry-surfaces.test.mjs`) failed in CI.

**Root cause (code path):** `POST /api/channels/profile` (`studio/app/api/channels/profile/route.js`) reads the
channel through `readRegistry()` → `rowToEntry()` (`studio/lib/channels-registry.js:161`):
`destinations: r.kit?.destinations || r.destinations || null`. The legacy Neon rows hold no
`kit.destinations`, so the entry carries `destinations: null`. The route leaves it alone (no `destinations` in
the body), `upsertChannel()` writes Neon, re-reads the row and calls `syncRegistryRepo()` →
`mergeRegistrySync()` (`channels-registry.js:408`): `{ ...existing, ...fromDb, ...engineFlags(...) }`. The
`null` from the DB side overwrote the repo's stored block. `engineFlags` protected `cron`, `active`,
`tokenSecretSaved` and `tokenSecret`, but not `destinations`. The same shape sits in `upsertChannel`'s
DB-down fallback (`Object.assign(repoEntry, engineFlags(...))`).

A second, read-side effect of the same gap: the panel's Edit setup form prefills destinations from the Neon
entry, so it showed **empty** destinations for channels whose block lives only in the engine file. Typing one
field there would have sent the others as blank.

**Where the values live:** the engine (threads-daily, daily-excel-report, ig/fb lanes via
`destinationsFor`) reads only the repo file `yt-mcp/studio-channels.json`. Neon never held these values
(that is why the projection was `null`). So the restore is a repo change, not a Neon write — no e2e restore
spec is needed.

## Requirements (EARS)

| ID | Requirement |
|---|---|
| R1 | WHEN a panel save syncs a channel whose Neon row has no destinations (`null` or absent), THE SYNC SHALL keep the destinations block already stored in the engine feed. |
| R2 | WHEN a panel save carries a destinations object (the owner edited it), THE SYNC SHALL write that object. |
| R3 | WHEN the owner explicitly clears every destination field, THE SYNC SHALL write the cleared (empty `{}`) block — a clear is an object, never `null`. |
| R4 | WHEN the Neon write fails and the save falls back to writing the repo file directly, THE FALLBACK SHALL keep the stored destinations under the same rule (R1–R3). A brand-new channel gets no invented destinations. |
| R5 | WHEN the panel reads a channel whose Neon row has no destinations, IT SHALL show the engine feed's block (edit form prefill, accounts, overview); a Neon object (incl. `{}`) wins. |
| R6 | THE engine feed SHALL again carry the three lost blocks above; every legacy channel's stored `fbPageId` SHALL equal the engine's canonical id (`fbPageId(slug)`). |
| R7 | (stale pin) THE daily report test SHALL pin "every active registry channel, in feed order, the legacy 4 among them" instead of the pre-15 Nov hardcoded 4-slug order. |

## Design

- `keptDestinations(stored, fromDb)` (exported, `studio/lib/channels-registry.js`): returns the stored block
  only when `fromDb.destinations == null` and the stored block is an object. One rule, used twice:
  - `engineFlags()` adds `destinations` (R1, R2, R3 through `mergeRegistrySync`; R4 through the fallback).
  - `overlayRepoFlags()` adds `destinations` from the repo copy on read (R5).
- Data: the three blocks restored in `yt-mcp/studio-channels.json` from the file as it was before each 23 Nov
  commit; all three equal `FB_DESTINATIONS` in `lib/registry.mjs`.
- Out of scope: the 23 Nov saves also dropped `kit.gateCron` (already restored since — all five have it) and
  added empty top-level fields (`ownerEmail`, `style`, …); no behaviour depends on those. Neon gets no write.

## Rollout

1. Merge to main. The restored data is live for the engine at once (it reads the repo file).
2. **Deploy Studio** (`vercel --prod` from a clean worktree). Until then the deployed panel still has the old
   sync: one profile save of quotequarry / investors-compass / debt-free-doctrine would wipe the block again.
3. Optional: `node scripts/export-registry.mjs --seed --apply` copies the committed feed into Neon's
   `feed_entry` mirror so the shadow `--check` stops reporting the three restored blocks as drift.
4. Threads posting itself stays manual: `ig-slot-poster.yml` (which runs `threads-daily.mjs`) has had its
   schedules off since 23 Oct; nothing new posts until it is dispatched.
