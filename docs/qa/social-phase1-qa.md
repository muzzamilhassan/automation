# QA — Social distribution Phase 1: shadow-mode foundation (issue #132)

Spec: `docs/superpowers/specs/2026-12-12-social-distribution-phase0-1-design.md` (Phase 1, EARS S1-1..S1-10).
Goal: Neon-backed social accounts / destinations / publications, a fail-open enqueue after each YouTube upload, and a publisher that runs a dry-run adapter only. **Nothing is posted to any platform in Phase 1.**

## QA rows

| # | Req | Check (plain English) | Type | How |
|---|---|---|---|---|
| 1 | S1-1 | A recorded Short for a channel with a Facebook Page and an Instagram handle creates exactly one queued, shadow-flagged row per platform, carrying the YouTube video id, the archive asset (when archived) and the dedupe key `platform:account:videoId:variant` | automated | `node --test tests/social-enqueue.test.mjs` |
| 2 | S1-1 | A channel with no destinations creates no rows; a doc (not archived) gets `source_asset = null` | automated | same |
| 3 | S1-2 | Enqueueing the same video twice keeps one row per destination and reports the existing row (no error) | automated | `tests/social-store.test.mjs` + enqueue test |
| 4 | S1-3 | With a dead database, a throwing store, or a store that never answers, the enqueue returns normally (bounded wait) and warns once per error class | automated | enqueue test |
| 5 | S1-4 | With `SOCIAL_V2` unset or `off`, enqueue makes zero database calls | automated | enqueue test (call spy) |
| 6 | S1-5 | The publisher's adapter map contains only the dry-run adapter; no Phase 1 social module contains a Meta/TikTok publishing endpoint | automated | `tests/social-publisher.test.mjs` (source scan) |
| 7 | S1-6 | The publisher claims only queued + due rows, with an atomic claim (`FOR UPDATE SKIP LOCKED` + status change), writes one attempt row per processed publication and moves shadow rows to `held` / `shadow` | automated | publisher + store tests |
| 8 | S1-7 | The social vault round-trips a token object; wrong or missing `MASTER_KEY` → decrypt `null`, encrypt refuses; its ciphertext does not decrypt under the BYOK or YouTube-token derivations, and vice versa | automated | `tests/social-vault.test.mjs` |
| 9 | S1-8 | Tokens, `access_token=` query strings, Bearer/OAuth headers and upload URLs are redacted from every attempt detail, error and warning (log spy) | automated | store + publisher tests |
| 10 | S1-9 | `/api/social/publications?slug=` → 401 signed out, 403 for a channel the user can't access, rows (no secrets) for owner/staff and for a client's own channel | automated (pure view) + manual | `tests/social-publications-view.test.mjs`; route reviewed |
| 11 | S1-9 | The channel page shows a read-only "Distribution" card with the latest rows, and an honest empty state when there are none | manual | `next build` + code review (screenshot when deployed) |
| 12 | S1-10 | Full `npm test`: no new failures vs the baseline; `next build` in `studio/` succeeds | automated | `npm test`, `npx next build` |
| 13 | — | Lanes: `yt-daily.mjs` (fresh + resumed-review paths), `yt-deepdive.mjs`, `longvideo/shorts-clips.mjs` each gain exactly one guarded enqueue call after the upload is recorded; nothing else in those files changes except an `archivedOk` flag | manual | `git diff` review |
| 14 | — | Exit gate (after merge, owner go to set `SOCIAL_V2: shadow`): 7 days of production runs with one shadow row per mapped destination per verified upload, zero lane failures from distribution | manual, later | Neon query + run logs |

## Evidence (2026-12-14, worktree `worktree-social-distribution`)

| # | Result | Evidence |
|---|---|---|
| 1 | ✅ PASS | `tests/social-enqueue.test.mjs` "S1-1: a recorded Short → one queued shadow row per destination…" — 2 rows (facebook + instagram), status queued, `options.shadow=true`, `source_asset {archive-2026-12, <id>.mp4}`, dedupe keys `facebook:114550268199751:mmuXdgKKxi0:default` / `instagram:quotequarry8:…` |
| 2 | ✅ PASS | same file: no destinations → `no_destinations`, zero DB calls; doc not archived → `source_asset null`, `source_kind doc` |
| 3 | ✅ PASS | `social-store` "S1-2…" + enqueue "S1-2…" — second enqueue `created:false`, `existing.id` = first id, 1 row per destination |
| 4 | ✅ PASS | enqueue "S1-3…" — dead DB / throwing store / no store / hung DB (200 ms timeout) all return normally; one `[social-store]` warn for the connection class |
| 5 | ✅ PASS | enqueue "S1-4…" — `SOCIAL_V2` unset / `off` / invalid → `skipped:'off'`, store never requested |
| 6 | ✅ PASS | `social-publisher` "S1-5…" — `ADAPTERS` = dryrun for facebook/instagram/tiktok; source scan of the 5 Phase 1 modules finds no Graph/rupload/TikTok/`video_reels`/`media_publish`/`fetch(` |
| 7 | ✅ PASS | store "S1-6…" (claim SQL contains `FOR UPDATE SKIP LOCKED`; future-scheduled row not due; second claim empty) + publisher "S1-6…" (2 attempts, both `dryrun`/`shadow`, rows `held`, re-run claims 0). Extra: crashing adapter → re-queued with delay, `failed` after `MAX_ATTEMPTS = 3` |
| 8 | ✅ PASS | `tests/social-vault.test.mjs` 5/5 — round-trip, wrong/missing key null, encrypt refuses without `MASTER_KEY`, BYOK + YouTube-token keys cannot read social ciphertext and vice versa |
| 9 | ✅ PASS | store "attempts + finish…" + "S1-8: redactSecrets…" + publisher crash test — no `EAA…`, `act./rft.` tokens, `access_token=`, Bearer/OAuth values or upload URLs in stored detail / last_error |
| 10 | ✅ PASS | `tests/social-publications-view.test.mjs` 5/5 — 401 signed out, 400 bad slug, 403 other client's channel, owner/client see only that channel's rows, dead DB → honest "Can't read…" (200), whitelisted fields only, https permalinks only. Route `studio/app/api/social/publications/route.js` is a thin wrapper (same `canAccessChannelSlug` rule as other channel routes; route-roles map: unlisted → any signed-in role, route enforces ownership — the readiness-route model) |
| 11 | ✅ PASS (build) / ⏳ screenshot | `studio/components/DistributionPanel.js` + card after "Recent uploads" in `studio/app/channels/[slug]/page.js`; `next build` OK, `/api/social/publications` compiled. Screenshot after deploy (Studio deploys are manual) |
| 12 | ✅ PASS | Full `npm test`: 3027 tests, **3008 pass, 17 fail — all 17 in the baseline list, 0 new**. `npx next build` exit 0 |
| 13 | ✅ PASS | `git diff --stat`: `yt-daily.mjs` +8 (two paths: `archivedOk` flag + one guarded `enqueueSafe` line each), `longvideo/shorts-clips.mjs` +4, `yt-deepdive.mjs` +2 — additions only, every call inside `try { … } catch { }` |
| 14 | ⏳ later | Needs merge + owner go to add `SOCIAL_V2: shadow` to the produce job of `channel-autopilot.yml` (deliberately NOT added in this change) |

**Real-database check (beyond the fake):** the store ran against the production Neon inside ONE transaction that was always rolled back (`neon-smoke`): enqueue → duplicate → seed destination → claim (`processing`, attempts 1) → attempt → finish (`held`) → list, attempt detail redacted; table absent before and after → nothing persisted. It caught one real bug the fake could not: `jsonb` params passed as JSON strings were double-encoded by postgres.js — fixed (objects passed), the fake now rejects string jsonb params, re-check shows `source_asset`/`options` come back as objects.

**Deviations from the spec text (recorded, not hidden):**
- One store module `studio/lib/social/social-store.mjs` (+ root shim) instead of separate `accounts-store` / `publications-store` files — same tables and contract, canonical inside `studio/` so the Studio route can import it.
- D7 (record a `distribute` job step): not done — the enqueue runs inside the lane child processes, which have no job controller; rows carry `job_id` (`PIPELINE_JOB_ID`) for traceability instead. Revisit in Phase 2.
- Registry data today has Facebook Page IDs only (no Instagram handles), so shadow rows will be Facebook-only until the Instagram phase records handles.
