# QA — Destinations wipe fix (2026-12-23)

Spec: [2026-12-23-destinations-wipe-fix.md](../superpowers/specs/2026-12-23-destinations-wipe-fix.md).

In plain words: saving a channel's profile in the panel must never erase where that channel also posts
(its Facebook Page and its Threads handle). On 23 Nov three saves did exactly that; this puts the values back
and stops it happening again.

| # | Req | What we check | Type | How | Result |
|---|---|---|---|---|---|
| 1 | R1 | The exact 23 Nov save shape (Neon entry with `destinations: null`) keeps quotequarry's Page id and Threads handle | automated | `node --test tests/destinations-wipe-fix.test.mjs` | pass 23 Dec |
| 2 | R1 | A Neon entry without a `destinations` key keeps them too | automated | same | pass 23 Dec |
| 3 | R2 | An edited destinations block is written | automated | same | pass 23 Dec |
| 4 | R3 | Clearing every field writes `{}` (cleared), not the old block | automated | same | pass 23 Dec |
| 5 | R4 | The DB-down fallback keeps the block; a clear is not overridden; nothing is invented for a new channel | automated | same | pass 23 Dec |
| 6 | R5 | The panel read shows the engine file's block when Neon has none; a Neon value wins; `{}` stays cleared | automated | same | pass 23 Dec |
| 7 | R6 | The engine file carries the 3 restored blocks; every legacy Page id equals the engine's own | automated | same + `tests/destinations-lanes.test.mjs` + `tests/studio-registry-surfaces.test.mjs` | pass 23 Dec |
| 8 | R7 | The daily report lists every active channel in the file's order, the 4 live ones included | automated | `node --test tests/daily-excel-report.test.mjs` | pass 23 Dec |
| 9 | R5 | After the Studio deploy: open Channels → quotequarry → Edit setup → Destinations. The Facebook Page shows 114550268199751 and Threads shows quotequarry8 (not empty) | manual (owner, browser) | panel | pending deploy |
| 10 | R1 | After the deploy: change one harmless profile field of quotequarry (or re-save unchanged) and save. On GitHub, the panel's `studio: profile for quotequarry` commit must NOT touch the `destinations` lines | manual (owner) | GitHub commit diff | pending deploy |
| 11 | R6 | Next daily report (reporting-daily) has a "Quote Quarry · Threads · @quotequarry8" row on the Overview sheet | manual (owner) | report email / artifact | pending |
