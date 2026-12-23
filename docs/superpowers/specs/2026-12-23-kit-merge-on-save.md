# Kit merge on save — a panel save never drops a kit setting the engine file holds (spec, EARS)

*QA: [kit-merge-on-save-qa.md](../../qa/kit-merge-on-save-qa.md). Sibling of the
[destinations wipe fix](2026-12-23-destinations-wipe-fix.md) (same day, same code path, `destinations` only).*

**What went wrong:** on 23 Nov the owner saved the profile of three channels in the Studio panel. Each save
rewrote the channel's entry in the engine file `yt-mcp/studio-channels.json`, and each one deleted the
channel's `kit.gateCron` (the daily start time the slot gate falls back to):

| Commit | Channel | Lost on 23 Nov | Back since |
|---|---|---|---|
| `65eea1d1` | quotequarry | `kit.gateCron` `13 2 * * *` | `3bd8a622` (25 Nov, gate-cron backfill) |
| `58881c30` | investors-compass | `kit.gateCron` `47 2 * * *` | `3bd8a622` |
| `85f4aaeb` | debt-free-doctrine | `kit.gateCron` `53 3 * * *` | `3bd8a622` |

The same three saves also nulled `destinations` (fixed and restored separately, `a2c64632`). The top-level
`cron` survived (the 15 Nov sync guard keeps it), so no run time actually moved — but the durable mirror was
gone, and it came back only by luck: the next yt-bot schedule save (`3bd8a622`) back-fills `kit.gateCron` for
every channel that has a plain daily `cron`. That back-fill writes the **engine file only**, not Neon — so
today those three channels still hold `kit.gateCron` only in the file, and the next profile save of any of
them would delete it again.

A full scan of every commit to the file since 25 Oct (`git log -p`) found no other kit key a save removed.
The other two kit changes are intended: `e8e11d2d` yt-bot `hasChapters` false → null (the owner picked
"Template default", which sets `storyShape: template` + `hasChapters: null`), and `426a40a3`
`autoApproveHours` removed on purpose (back to the 2-hour default, #127). Nothing in today's file is missing
compared with its history, so **no data restore is needed** in this change.

**Root cause (code path):** `POST /api/channels/profile` (`studio/app/api/channels/profile/route.js:96-278`)
reads the channel through `readRegistry()` → `rowToEntry()` (`studio/lib/channels-registry.js:156`,
`kit: r.kit || {}` — the **Neon** kit), edits it, and calls `upsertChannel()`. Neon merges the kit
field by field (`kit = channels.kit || EXCLUDED.kit`, `channels-registry.js:495`), re-reads the row and calls
`syncRegistryRepo()` → `mergeRegistrySync()` (`channels-registry.js:425-427`):
`{ ...existing, ...fromDb, ...engineFlags(...) }`. That spread **replaces the whole `kit` object** with the
Neon kit, so a kit key that only the engine file holds is dropped. `engineFlags()` (`:393`) guards `cron`,
`active`, `tokenSecretSaved`, `tokenSecret` and (since today) `destinations` — not kit keys. The DB-down
fallback in `upsertChannel()` (`:519-521`, `channels.push({ ...repoEntry, kit })`) replaces the kit the same
way; there a `label`/`handle` that is `undefined` would also drop the file's `kit.label` / `kit.handle`.

**Kit keys that can be dropped today** — any key the engine file holds that the Neon row's kit does not:
- `kit.gateCron` back-filled into the file by `applyGateCronToChannels` (`:574`) for channels other than the
  one being scheduled (file only, never Neon). Today: quotequarry, investors-compass, debt-free-doctrine.
- any key written by `setChannelKitFields()` (`:643`) when the Neon update failed or found no row (it then
  patches the file only): `voiceProfile`, `audience`, `plainEnglish`, `plainEnglishRewrite`, `glossary`,
  `topicWords` (Voice / Audience drawers), `templateId` / `templateVersion` / `templateMajor` (template
  assign), the schedule's go-public kit keys.
- any key a developer or script commits straight into the file (e.g. `2e950b61` yt-bot `kit.audience`; that
  commit also wrote Neon, but nothing enforces it).

**Top-level keys a save can blank** (the Neon projection always carries them): `ownerEmail`, `channelId`,
`style`, `voice`, `slots`, `ytDescription`, `ytKeywords`, `subs`, `consentedAt`, `consent`,
`autopilotStartedAt`, `status`, `connectedAt`, `fromRegistry`. Neon is the truth for these columns and the
engine reads every one of them with `||` (an empty value falls through to the kit / legacy kit), so they stay
out of scope. Already guarded: `cron`, `active`, `tokenSecretSaved`, `tokenSecret`, `destinations`
(`engineFlags`); `label` / `handle` (kit mirror, `rowToEntry`).

**How the panel says "clear":** a clear always arrives as a **present** key in the Neon kit:
`''` or `[]` (Edit setup form, `body.clear` + `protectFilledFields`), `null` (`kitFieldPatch`: `audience`,
`plainEnglish`, `hasChapters`, `topicWords`, `glossary`; the SQL `||` keeps JSON null as a value), `[]`
(`thumbTemplates`) and `{}` (`destinations`). A key the panel never sent is **absent** (and `undefined`
never survives the JSON round-trip). Deleting a key (`patchKit`, value `null`) happens in Neon **and** the
file at once, so it can never be undone by this merge.

## Requirements (EARS)

| ID | Requirement |
|---|---|
| K1 | WHEN a panel save syncs a channel into the engine file, THE SYNC SHALL keep every kit key the file holds that the Neon kit does not carry. |
| K2 | WHEN the Neon kit carries a key, THE SYNC SHALL write the Neon value for it (an edit, or freshest from another screen). |
| K3 | WHEN the Neon kit carries a key as an explicit clear (`''`, `[]`, `{}` or `null`), THE SYNC SHALL write the clear — never the file's old value. |
| K4 | WHEN a save syncs `kit.gateCron`, THE SYNC SHALL keep the Neon value if Neon has one, else the file's; the top-level `cron` rule (`engineFlags`) SHALL stay as it is. |
| K5 | WHEN the Neon write fails and the save falls back to writing the engine file directly, THE FALLBACK SHALL merge the kit under the same rule (K1–K3), and a key the save leaves `undefined` (e.g. `label` / `handle` on an OAuth re-connect) SHALL keep the file's value. |
| K6 | WHEN a channel is new to the engine file, THE SYNC SHALL write the Neon kit as it is (nothing invented). |
| K7 | THE destinations wipe fix (R1–R6, `tests/destinations-wipe-fix.test.mjs`) SHALL still hold. |

## Design

- `mergeKit(stored, fromDb)` (exported, `studio/lib/channels-registry.js`): `{ ...stored, ...fromDb }`
  where only keys whose value is not `undefined` count from `fromDb`; non-object inputs read as `{}`. Shallow
  on purpose — nested values (`destinations`, `voiceProfile`, `script`) are replaced whole, the same rule as
  Neon's own `||` merge, so a cleared nested object stays cleared.
- `mergeRegistrySync()` sets `kit: mergeKit(existing.kit, fromDb.kit)` for an existing entry (K1–K4); a new
  entry keeps `fromDb.kit` (K6).
- `upsertChannel()`'s DB-down fallback pushes `kit: mergeKit(stored.kit, kit)` (K5).
- `engineFlags()` and `overlayRepoFlags()` are unchanged (K4, K7).

## Rollout

1. Merge to main. No data changes: today's file already holds every value the 23 Nov saves dropped.
2. **Deploy Studio** (`vercel --prod` from a clean worktree). Until then the deployed panel still replaces
   the kit: one profile save of quotequarry / investors-compass / debt-free-doctrine deletes their
   `kit.gateCron` again (the run time itself stays, the top-level `cron` is guarded).
3. Optional, Neon (not done here): copy `kit.gateCron` for those three into `channels.kit` (values above) so
   the panel's own read of the kit matches the file. With this fix the file keeps them either way.
