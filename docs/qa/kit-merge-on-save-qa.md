# QA — Kit merge on save (2026-12-23)

Spec: [2026-12-23-kit-merge-on-save.md](../superpowers/specs/2026-12-23-kit-merge-on-save.md).

In plain words: when you save a channel in the panel, the panel copies the channel into the file the
pipeline runs on. It used to throw away any channel setting that only that file knew about — on 23 Nov that
erased the daily start time mirror of three channels. Now a save only changes the settings it actually
carries; a setting you clear on purpose still gets cleared.

| # | Req | What we check | Type | How | Result |
|---|---|---|---|---|---|
| 1 | K1 | The exact 23 Nov quotequarry save (Neon kit without `gateCron`) keeps `kit.gateCron` `13 2 * * *` in the engine file, and the edited profile still lands | automated | `node --test tests/kit-merge-on-save.test.mjs` | pass 23 Dec |
| 2 | K1 | The same for investors-compass (`47 2 * * *`) and debt-free-doctrine (`53 3 * * *`), plus a file-only `audience` / `templateId` | automated | same | pass 23 Dec |
| 3 | K2 | A kit key Neon carries (edited tags, a new `thumbTemplates`) overwrites the file's value | automated | same | pass 23 Dec |
| 4 | K3 | Clears from the form win: `''` tagline, `[]` tags, `null` audience, `null` hasChapters, `{}` destinations | automated | same | pass 23 Dec |
| 5 | K4 | Neon's `kit.gateCron` wins over the file's; with none in Neon the file's stays; the top-level `cron` is untouched | automated | same | pass 23 Dec |
| 6 | K5 | The DB-down fallback keeps file-only kit keys, keeps `kit.label` when the save's label is `undefined`, and still writes a clear | automated | same (source wiring + `mergeKit`) | pass 23 Dec |
| 7 | K6 | A brand-new channel gets exactly its Neon kit | automated | same | pass 23 Dec |
| 8 | K7 | Today's destinations fix still passes; the other registry suites are green | automated | `node --test tests/destinations-wipe-fix.test.mjs tests/channels-registry.test.mjs tests/channel-kit-fields.test.mjs tests/readiness-registry-writes.test.mjs tests/registry-overlay-degraded.test.mjs` | pass 23 Dec |
| 9 | — | Full suite: same failures as main, nothing new | automated | `node --test tests/` | pass 23 Dec — 3816 tests, 9 fail = the same 9 as main (factory-api/-pipeline/-plan, ffmpeg-resolve, storybook-flow) |
| 10 | K1 | After the Studio deploy: change one harmless profile field of quotequarry (or re-save unchanged) and save. On GitHub, the panel's `studio: profile for quotequarry` commit must NOT remove the `"gateCron"` line inside `kit` | manual (owner) | GitHub commit diff | pending deploy |
