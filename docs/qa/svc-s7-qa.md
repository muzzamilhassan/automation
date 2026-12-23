# QA: public service slice S7, the composer, the queue and the publisher (issue #132)

Spec: `docs/superpowers/specs/2026-12-23-quarry-studio-public-service-design.md` (D7, D8, D10, D12; interface contracts for `/api/svc/posts/**`; failure modes; EARS SVC-19, SVC-20 to SVC-32, SVC-35, SVC-39, SVC-40; build slice S7).
Wave-2 notes wired here: `docs/qa/svc-s4-qa.md` (blob kind, recordRead, delete after the last post), `docs/qa/svc-s6-qa.md` ("For S7"), `docs/qa/svc-s8-qa.md` (revoke wiring, suspended creators).
The full service QA file belongs to slice S10. This file holds only S7's evidence.

## What S7 adds

- **Publisher** (`social-publisher.mjs` + new `lib/social/svc-publish.mjs`): TikTok Direct Post for creator rows (`origin='svc'`) through S6's adapter, after an svc preflight. Pipeline rows (`origin='pipeline'`, every Facebook and Instagram row today) take exactly the path they took before.
- **Composer** `/app/compose/[id]` and **new post** `/app/new`, components `Composer`, `TikTokOptions`, `PostList` (mounted on `/app`).
- **Posts API** `GET/POST /api/svc/posts`, `PATCH/DELETE /api/svc/posts/[id]`, with the pure validator `studio/lib/svc/svc-compose.mjs`.
- **S8 wiring**: TikTok revoke in `studio/lib/svc/svc-deletion-wiring.mjs` and `scripts/svc-cleanup.mjs`.
- **Workflow** `social-publish.yml`: env lines only (svc secrets and switches). Schedule and triggers unchanged.

## TikTok docs read (2026-12-23)

| Topic | URL | Last updated |
|---|---|---|
| Content Sharing Guidelines (nickname, privacy with no default, interactions unchecked, commercial disclosure, consent lines, duration, "try again later", processing notice, preview, consent before upload, editable caption) | https://developers.tiktok.com/doc/content-sharing-guidelines | 2026-11-30 |
| Direct Post reference (`post_info` fields, 2,200 UTF-16 title, `brand_content_toggle`/`brand_organic_toggle` required, `is_aigc`, unaudited → `unaudited_client_can_only_post_to_private_accounts`) | https://developers.tiktok.com/doc/content-posting-api-reference-direct-post | 2026-12-22 |
| Music Usage Confirmation (consent link) | https://www.tiktok.com/legal/page/global/music-usage-confirmation/en | — |
| Branded Content Policy (consent link) | https://www.tiktok.com/legal/page/global/bc-policy/en | — |

Exact texts taken from the guidelines and used by the composer:
- nothing selected under commercial content (hover on Post): "You need to indicate if your content promotes yourself, a third party, or both."
- Your brand: "Your photo/video will be labeled as 'Promotional content'"; Branded content (alone or with Your brand): "Your photo/video will be labeled as 'Paid partnership'"
- "only me" with Branded content: "Branded content visibility cannot be set to private."
- consent: "By posting, you agree to TikTok's Music Usage Confirmation" / with Branded content: "By posting, you agree to TikTok's Branded Content Policy and Music Usage Confirmation."

## QA rows

| # | Req | Check (plain English) | Type | How |
|---|---|---|---|---|
| 1 | SVC-35 | **Pinned before any change**: for the owner's Facebook and Instagram rows the publisher claims the same rows in the same order (Facebook first), picks the same adapter (shadow → dry run, real → Facebook/Instagram), holds a row whose channel switch is off, cancels a row 3 days stale, holds new posts `paused` when SOCIAL_V2 isn't live, keeps one Reel a day, writes the same attempts and the same log lines, and runs the same SQL statements | automated | `tests/social-publisher-pipeline-pin.test.mjs` (passed on the unchanged code first) |
| 2 | SVC-35 | Every existing `social-*` test still passes | automated | `node --test tests/social-*.test.mjs` |
| 3 | SVC-35 | With the svc wiring present but no svc rows, a run sends exactly the same SQL as without it (no svc query at all while `SVC_PUBLISH` is off) | automated | pin test |
| 4 | D8 | A creator row never goes to the dry-run adapter (it has no `shadow` flag), and with no svc wiring at all it is held `paused` and nothing is sent | automated | `tests/svc-publisher.test.mjs` |
| 5 | SVC-31 | While `SVC_PUBLISH` is off (or the TikTok keys or Blob token are missing) new creator posts are held `paused` without using an attempt. When it is on again they go back to the queue and post. The owner's paused rows are released only by SOCIAL_V2, never by the svc switch, and the other way round | automated | svc-publisher test |
| 6 | SVC-26, SVC-39 | A suspended creator's post is held `creator_suspended` (S8's Reactivate releases it); a deleted or waitlisted creator's post is not posted; if the creator can't be read, it waits and nothing is sent | automated | svc-publisher test |
| 7 | SVC-26 | An account owned by another creator → `failed` (`tenant_mismatch`), nothing sent. A removed account → cancelled; a revoked one → held; one that needs reconnecting → held (`auth`) with no owner alert | automated | svc-publisher test |
| 8 | SVC-24, SVC-26 | A post without `consented_at` → `awaiting_confirm`, nothing sent | automated | svc-publisher test |
| 9 | SVC-27 | When TikTok's creator_info no longer offers the chosen privacy at post time, the row becomes `awaiting_confirm` ("TikTok settings changed — open and confirm again") and init is never called | automated | svc-publisher test (real store, fake TikTok) |
| 10 | SVC-29 | At most `SVC_DAILY_LIMIT_TIKTOK` (default 5) posts per TikTok account per UTC day; the next waits until 00:00 UTC without using an attempt. At most 3 creator rows per creator per run, oldest first, so another creator still gets a turn | automated | svc-publisher test |
| 11 | D8 | No 3-day stale cancel for creator rows; a post more than 24 h past its time → `failed` (`too_late`) "not posted within 24 h of the chosen time" | automated | svc-publisher test |
| 12 | SVC-28 | Direct Post end to end through the publisher: `publish_id` saved before the first byte; a run killed after init and re-run makes one TikTok post only | automated | svc-publisher test |
| 13 | S6 | Each adapter outcome lands on the right state: processing (re-checked later), published with link, cancelled, unaudited → failed with "TikTok only allows private accounts until our app's audit is done" (SVC-30), skip (left alone), retryable (backoff), rate_limited and quota (wait, no attempt), auth (needs reconnecting, account's rows held), account_blocked and terminal_* → failed, our keys refused (`config`) → waits | automated | svc-publisher test |
| 14 | SVC-19 | When the last post of a video ends (published, failed or cancelled), the publisher deletes its blob by the stored pathname with the svc token and marks the media deleted. Another post still using the video keeps it. A failed delete leaves the row for S8's cleanup | automated | svc-publisher test |
| 15 | S4 | Blob reads are counted (`recordBlobRead`) before the bytes are taken; a video ffprobe refuses → the media is marked rejected | automated | svc-publisher test |
| 16 | SVC-32, D12 | Log spy over full runs: a creator row logs only `svc <8 chars> → <status>`. No log, warning or attempt holds a token, `upload_url`, blob URL or path, caption, email or open_id | automated | svc-publisher test |
| 17 | harmless while off | With no svc env at all, the real `liveAdapters` maps TikTok to the dry run (no TikTok adapter), creator rows are held `paused`, no TikTok or Blob call happens, and Facebook/Instagram rows still post. The workflow adds env lines only; schedule, triggers and the run command are unchanged | automated | svc-publisher test + workflow scan |
| 18 | S8 wiring | `svc-deletion-wiring.mjs` and `svc-cleanup.mjs` pass S6's `revokeTikTokAccess`; with the keys unset the revoke still reports `revoke_unavailable` (cleanup finishes it) and never calls TikTok | automated | `tests/svc-s7-wiring.test.mjs` |
| 19 | SVC-20 | The composer asks creator-info every time it opens and shows the TikTok nickname and avatar. The privacy dropdown starts with no choice and lists only TikTok's options; before the audit only "Only me", with a plain explanation | automated + manual | `tests/svc-compose.test.mjs` (source + render checks) + Playwright |
| 20 | SVC-21 | Allow comment / Duet / Stitch start unchecked and are disabled when TikTok says so | automated + manual | same |
| 21 | SVC-22 | The commercial content toggle starts off. On with nothing ticked → Post disabled, with TikTok's hover text. Branded content disables "Only me" with TikTok's text. The labels and the consent line (with its links) match the guidelines exactly | automated + manual | same |
| 22 | SVC-23 | A video longer than the account's `max_video_post_duration_sec` is refused on the page and by the server (422 `too_long`) | automated | svc-compose test |
| 23 | D7 | TikTok says the creator can't post now → the composer stops with "try again later"; the server refuses too | automated | svc-compose test |
| 24 | SVC-24 | Nothing goes to TikTok when the composer opens or a draft is made; only Post now / Schedule queues the row, and `consented_at` is set at that moment. Schedule accepts 10 minutes to 30 days ahead | automated | svc-compose + posts route tests |
| 25 | SVC-25 | PATCH re-validates every choice server-side and answers 422 with a plain reason: `privacy_not_offered`, `too_long`, `brand_private`, `consent_required`, `bad_time`, plus `commercial_none`, `interaction_disabled`, `caption_too_long`, `cannot_post` | automated | svc-compose test |
| 26 | Contract | `GET /api/svc/posts` (≤50, plain labels), `POST` (draft; 409 duplicate), `PATCH` (`{ok,status:'queued',scheduledFor}`), `DELETE` (cancels draft/queued/awaiting_confirm with no handle; 409 otherwise). Another creator's id → 404. Signed out → 401; waitlisted or suspended → 403 | automated | `tests/svc-posts-routes.test.mjs` |
| 27 | D8 | Post now dispatches `social-publish.yml` at most once per 2 minutes across everyone (`svc-dispatch`). Without `SVC_DISPATCH_TOKEN` nothing is dispatched and the answer says it goes out within about 20 minutes | automated | posts route test |
| 28 | D7.7 | After Post now / Schedule the page says "Processing can take a few minutes, and the post may take a while to appear on your profile." My posts shows each post's status in plain words | automated + manual | source checks + Playwright |
| 29 | SVC-3, SVC-1 | Every new creator-zone file passes the import boundary; the new routes are in the creator zone (401 without `qs_svc`, a panel cookie doesn't count) | automated | `tests/svc-boundary.test.mjs`, `tests/svc-route-isolation.test.mjs`, posts route test |
| 30 | UI | `/app/new` and `/app/compose/[id]` render at 1280 and 375 px on `next start` with the keys unset, with no page errors | manual (scripted) | Playwright |
| 31 | live DB | Rolled-back Neon rehearsal: claim and preflight queries on a temp creator and svc rows, plus a pipeline dry-run claim showing the owner's rows untouched | manual (scripted) | scratchpad rehearsal |
| 32 | SVC-40 | Full `npm test`: no new failures against `origin/main`; `npx next build` passes | automated | Evidence below |

## Evidence (2026-12-23, branch `svc-s7`)

**S7 test files** (`node --test <file>`):

| File | Result |
|---|---|
| `tests/social-publisher-pipeline-pin.test.mjs` | pass 6, fail 0 (the first 4 written and passed on the unchanged publisher, commit 395849ee; 2 added with S7) |
| `tests/svc-publisher.test.mjs` | pass 19, fail 0 |
| `tests/svc-s7-wiring.test.mjs` | pass 3, fail 0 |
| `tests/svc-compose.test.mjs` | pass 12, fail 0 |
| `tests/svc-posts-routes.test.mjs` | pass 9, fail 0 |
| every `social-*`, `tiktok-*`, `svc-*` test together | 555 → all pass (before the composer files were added); after: see row 32 |

**Rows:**

| # | Result | Evidence |
|---|---|---|
| 1 | PASS | pin test "a mixed live run": 9 rows in, the exact end state of each (status, class, attempts, next try, handle, published_at), adapters reached in order `facebook:fb1, dryrun:sh1, instagram:ig1`, the 9 exact log lines, the 8 attempt rows, and the 26 SQL statement heads in order. Plus: SOCIAL_V2 not live → `held/paused` and the release on the next live run; a stuck upload older than 3 days → the exact Facebook and Instagram wording; auth → one alert with the exact Meta text. Run green on origin/main 4b1f5f0e **before** any publisher change, and still green after |
| 2 | PASS | `node --test tests/social-*.test.mjs` → 297/297 before S7's publisher change; after it, still every one green (full suite below) |
| 3 | PASS | pin tests "with the svc wiring present (SVC_PUBLISH off)…": the same 26 SQL heads, logs and rows, and the svc helpers are never called; with SVC_PUBLISH on and no creator rows the only addition is `releasePaused` (creator rows only) |
| 4 | PASS | svc-publisher "row 4": a dry-run adapter that throws on any call is never reached; `held/paused`, `attempts 0`, 0 TikTok calls, 0 Blob reads |
| 5 | PASS | "row 5 (SVC-31)": svc off → creator row `held/paused`; SOCIAL_V2 live does not release it (`releasePaused` never called); SVC_PUBLISH on releases it and it posts (1 post at the fake TikTok); the owner's paused Facebook row stays `held/paused` |
| 6 | PASS | "row 6": suspended → `held/creator_suspended` (the class S8's Reactivate releases); waitlisted → `held/creator_not_active`; creator read fails → `queued/retryable` later; creator row gone → `cancelled`; 0 TikTok calls, 0 Blob reads |
| 7 | PASS | "row 7": a row naming another creator's account → `failed/tenant_mismatch` with 0 TikTok calls; revoked → `held/account_disconnected`; needs_relogin → `held/auth`, 0 owner alerts; account deleted → `cancelled/account_disconnected` |
| 8 | PASS | "row 8": no `consented_at` → `awaiting_confirm/consent_required`, attempts 0, 0 TikTok calls; the draft was not claimed (claimed 1 of 2) |
| 9 | PASS | "row 9" ×2 (real adapter + fake TikTok): privacy no longer offered → `awaiting_confirm/settings_changed` "TikTok settings changed — open and confirm again", `inits 0`, blob kept; too long (45 s vs max 20 s) → `awaiting_confirm`, `inits 0` |
| 10 | PASS | "row 10" ×2: with the limit at 2, posts 1–2 published, the 3rd `queued/daily_limit` until `2026-12-25T00:00:00Z` with attempts 0, then posted the next day; default 5. Fairness: 5 rows from C1 + 1 from C2 with `--limit 4` → C1's 3 oldest and C2's 1 posted, C1's last 2 wait |
| 11 | PASS | "row 11": 24 h + 1 min late → `failed/too_late` "not posted within 24 h of the chosen time"; 23 h late → published |
| 12 | PASS | "row 12": the run killed at the first PUT left `external_handle` saved (before any byte) and 0 posts; the next run → published, fake TikTok `posts = 1`, `inits = 2` (one re-init only because the first upload never completed) |
| 13 | PASS | "row 13" ×2: unaudited → `failed` with "TikTok only allows private accounts until our app's audit is done"; `spam_risk_too_many_posts` → `queued/quota` until 00:00 UTC, attempts 0; 429 → `queued/rate_limited`, attempts 0; banned → `failed/account_blocked`; 500 → `queued/retryable` after 5 min, attempt 1; dead token + refused refresh → account `needs_relogin`, both of its rows held, 0 alerts; `config` → wait 1 h, no attempt; still processing → `processing` with a later re-check, blob kept; another run owns the row → `svc <8> → skipped` |
| 14 | PASS | "row 14" ×2: published → one delete of exactly `svc/<creator>/<media>.mp4`, media `deleted`; a too-late failure frees its blob too; another queued post of the same video → no delete, media `ready`; Blob delete fails → media stays `ready` for svc-cleanup; a row whose `source_asset` names another path → never deleted (`path_mismatch`) |
| 15 | PASS | "row 15": one `recordBlobRead(2060)` (the file size) before the bytes, stored in `svc_blob_reads`; Blob `get` with the svc token, `access:'private'`, the stored path; a 100×100 video → `failed/terminal_media`, media `rejected` ("…360…"), `inits 0`; no read counter → `retryable` |
| 16 | PASS | "row 16": every creator log line matches `^[social-publisher] svc [0-9a-f]{8} → [a-z_]+# QA: public service slice S7, the composer, the queue and the publisher (issue #132)

Spec: `docs/superpowers/specs/2026-12-23-quarry-studio-public-service-design.md` (D7, D8, D10, D12; interface contracts for `/api/svc/posts/**`; failure modes; EARS SVC-19, SVC-20 to SVC-32, SVC-35, SVC-39, SVC-40; build slice S7).
Wave-2 notes wired here: `docs/qa/svc-s4-qa.md` (blob kind, recordRead, delete after the last post), `docs/qa/svc-s6-qa.md` ("For S7"), `docs/qa/svc-s8-qa.md` (revoke wiring, suspended creators).
The full service QA file belongs to slice S10. This file holds only S7's evidence.

## What S7 adds

- **Publisher** (`social-publisher.mjs` + new `lib/social/svc-publish.mjs`): TikTok Direct Post for creator rows (`origin='svc'`) through S6's adapter, after an svc preflight. Pipeline rows (`origin='pipeline'`, every Facebook and Instagram row today) take exactly the path they took before.
- **Composer** `/app/compose/[id]` and **new post** `/app/new`, components `Composer`, `TikTokOptions`, `PostList` (mounted on `/app`).
- **Posts API** `GET/POST /api/svc/posts`, `PATCH/DELETE /api/svc/posts/[id]`, with the pure validator `studio/lib/svc/svc-compose.mjs`.
- **S8 wiring**: TikTok revoke in `studio/lib/svc/svc-deletion-wiring.mjs` and `scripts/svc-cleanup.mjs`.
- **Workflow** `social-publish.yml`: env lines only (svc secrets and switches). Schedule and triggers unchanged.

## TikTok docs read (2026-12-23)

| Topic | URL | Last updated |
|---|---|---|
| Content Sharing Guidelines (nickname, privacy with no default, interactions unchecked, commercial disclosure, consent lines, duration, "try again later", processing notice, preview, consent before upload, editable caption) | https://developers.tiktok.com/doc/content-sharing-guidelines | 2026-11-30 |
| Direct Post reference (`post_info` fields, 2,200 UTF-16 title, `brand_content_toggle`/`brand_organic_toggle` required, `is_aigc`, unaudited → `unaudited_client_can_only_post_to_private_accounts`) | https://developers.tiktok.com/doc/content-posting-api-reference-direct-post | 2026-12-22 |
| Music Usage Confirmation (consent link) | https://www.tiktok.com/legal/page/global/music-usage-confirmation/en | — |
| Branded Content Policy (consent link) | https://www.tiktok.com/legal/page/global/bc-policy/en | — |

Exact texts taken from the guidelines and used by the composer:
- nothing selected under commercial content (hover on Post): "You need to indicate if your content promotes yourself, a third party, or both."
- Your brand: "Your photo/video will be labeled as 'Promotional content'"; Branded content (alone or with Your brand): "Your photo/video will be labeled as 'Paid partnership'"
- "only me" with Branded content: "Branded content visibility cannot be set to private."
- consent: "By posting, you agree to TikTok's Music Usage Confirmation" / with Branded content: "By posting, you agree to TikTok's Branded Content Policy and Music Usage Confirmation."

## QA rows

| # | Req | Check (plain English) | Type | How |
|---|---|---|---|---|
| 1 | SVC-35 | **Pinned before any change**: for the owner's Facebook and Instagram rows the publisher claims the same rows in the same order (Facebook first), picks the same adapter (shadow → dry run, real → Facebook/Instagram), holds a row whose channel switch is off, cancels a row 3 days stale, holds new posts `paused` when SOCIAL_V2 isn't live, keeps one Reel a day, writes the same attempts and the same log lines, and runs the same SQL statements | automated | `tests/social-publisher-pipeline-pin.test.mjs` (passed on the unchanged code first) |
| 2 | SVC-35 | Every existing `social-*` test still passes | automated | `node --test tests/social-*.test.mjs` |
| 3 | SVC-35 | With the svc wiring present but no svc rows, a run sends exactly the same SQL as without it (no svc query at all while `SVC_PUBLISH` is off) | automated | pin test |
| 4 | D8 | A creator row never goes to the dry-run adapter (it has no `shadow` flag), and with no svc wiring at all it is held `paused` and nothing is sent | automated | `tests/svc-publisher.test.mjs` |
| 5 | SVC-31 | While `SVC_PUBLISH` is off (or the TikTok keys or Blob token are missing) new creator posts are held `paused` without using an attempt. When it is on again they go back to the queue and post. The owner's paused rows are released only by SOCIAL_V2, never by the svc switch, and the other way round | automated | svc-publisher test |
| 6 | SVC-26, SVC-39 | A suspended creator's post is held `creator_suspended` (S8's Reactivate releases it); a deleted or waitlisted creator's post is not posted; if the creator can't be read, it waits and nothing is sent | automated | svc-publisher test |
| 7 | SVC-26 | An account owned by another creator → `failed` (`tenant_mismatch`), nothing sent. A removed account → cancelled; a revoked one → held; one that needs reconnecting → held (`auth`) with no owner alert | automated | svc-publisher test |
| 8 | SVC-24, SVC-26 | A post without `consented_at` → `awaiting_confirm`, nothing sent | automated | svc-publisher test |
| 9 | SVC-27 | When TikTok's creator_info no longer offers the chosen privacy at post time, the row becomes `awaiting_confirm` ("TikTok settings changed — open and confirm again") and init is never called | automated | svc-publisher test (real store, fake TikTok) |
| 10 | SVC-29 | At most `SVC_DAILY_LIMIT_TIKTOK` (default 5) posts per TikTok account per UTC day; the next waits until 00:00 UTC without using an attempt. At most 3 creator rows per creator per run, oldest first, so another creator still gets a turn | automated | svc-publisher test |
| 11 | D8 | No 3-day stale cancel for creator rows; a post more than 24 h past its time → `failed` (`too_late`) "not posted within 24 h of the chosen time" | automated | svc-publisher test |
| 12 | SVC-28 | Direct Post end to end through the publisher: `publish_id` saved before the first byte; a run killed after init and re-run makes one TikTok post only | automated | svc-publisher test |
| 13 | S6 | Each adapter outcome lands on the right state: processing (re-checked later), published with link, cancelled, unaudited → failed with "TikTok only allows private accounts until our app's audit is done" (SVC-30), skip (left alone), retryable (backoff), rate_limited and quota (wait, no attempt), auth (needs reconnecting, account's rows held), account_blocked and terminal_* → failed, our keys refused (`config`) → waits | automated | svc-publisher test |
| 14 | SVC-19 | When the last post of a video ends (published, failed or cancelled), the publisher deletes its blob by the stored pathname with the svc token and marks the media deleted. Another post still using the video keeps it. A failed delete leaves the row for S8's cleanup | automated | svc-publisher test |
| 15 | S4 | Blob reads are counted (`recordBlobRead`) before the bytes are taken; a video ffprobe refuses → the media is marked rejected | automated | svc-publisher test |
| 16 | SVC-32, D12 | Log spy over full runs: a creator row logs only `svc <8 chars> → <status>`. No log, warning or attempt holds a token, `upload_url`, blob URL or path, caption, email or open_id | automated | svc-publisher test |
| 17 | harmless while off | With no svc env at all, the real `liveAdapters` maps TikTok to the dry run (no TikTok adapter), creator rows are held `paused`, no TikTok or Blob call happens, and Facebook/Instagram rows still post. The workflow adds env lines only; schedule, triggers and the run command are unchanged | automated | svc-publisher test + workflow scan |
| 18 | S8 wiring | `svc-deletion-wiring.mjs` and `svc-cleanup.mjs` pass S6's `revokeTikTokAccess`; with the keys unset the revoke still reports `revoke_unavailable` (cleanup finishes it) and never calls TikTok | automated | `tests/svc-s7-wiring.test.mjs` |
| 19 | SVC-20 | The composer asks creator-info every time it opens and shows the TikTok nickname and avatar. The privacy dropdown starts with no choice and lists only TikTok's options; before the audit only "Only me", with a plain explanation | automated + manual | `tests/svc-compose.test.mjs` (source + render checks) + Playwright |
| 20 | SVC-21 | Allow comment / Duet / Stitch start unchecked and are disabled when TikTok says so | automated + manual | same |
| 21 | SVC-22 | The commercial content toggle starts off. On with nothing ticked → Post disabled, with TikTok's hover text. Branded content disables "Only me" with TikTok's text. The labels and the consent line (with its links) match the guidelines exactly | automated + manual | same |
| 22 | SVC-23 | A video longer than the account's `max_video_post_duration_sec` is refused on the page and by the server (422 `too_long`) | automated | svc-compose test |
| 23 | D7 | TikTok says the creator can't post now → the composer stops with "try again later"; the server refuses too | automated | svc-compose test |
| 24 | SVC-24 | Nothing goes to TikTok when the composer opens or a draft is made; only Post now / Schedule queues the row, and `consented_at` is set at that moment. Schedule accepts 10 minutes to 30 days ahead | automated | svc-compose + posts route tests |
| 25 | SVC-25 | PATCH re-validates every choice server-side and answers 422 with a plain reason: `privacy_not_offered`, `too_long`, `brand_private`, `consent_required`, `bad_time`, plus `commercial_none`, `interaction_disabled`, `caption_too_long`, `cannot_post` | automated | svc-compose test |
| 26 | Contract | `GET /api/svc/posts` (≤50, plain labels), `POST` (draft; 409 duplicate), `PATCH` (`{ok,status:'queued',scheduledFor}`), `DELETE` (cancels draft/queued/awaiting_confirm with no handle; 409 otherwise). Another creator's id → 404. Signed out → 401; waitlisted or suspended → 403 | automated | `tests/svc-posts-routes.test.mjs` |
| 27 | D8 | Post now dispatches `social-publish.yml` at most once per 2 minutes across everyone (`svc-dispatch`). Without `SVC_DISPATCH_TOKEN` nothing is dispatched and the answer says it goes out within about 20 minutes | automated | posts route test |
| 28 | D7.7 | After Post now / Schedule the page says "Processing can take a few minutes, and the post may take a while to appear on your profile." My posts shows each post's status in plain words | automated + manual | source checks + Playwright |
| 29 | SVC-3, SVC-1 | Every new creator-zone file passes the import boundary; the new routes are in the creator zone (401 without `qs_svc`, a panel cookie doesn't count) | automated | `tests/svc-boundary.test.mjs`, `tests/svc-route-isolation.test.mjs`, posts route test |
| 30 | UI | `/app/new` and `/app/compose/[id]` render at 1280 and 375 px on `next start` with the keys unset, with no page errors | manual (scripted) | Playwright |
| 31 | live DB | Rolled-back Neon rehearsal: claim and preflight queries on a temp creator and svc rows, plus a pipeline dry-run claim showing the owner's rows untouched | manual (scripted) | scratchpad rehearsal |
| 32 | SVC-40 | Full `npm test`: no new failures against `origin/main`; `npx next build` passes | automated | Evidence below |

; captured console, warnings, attempts and `last_error` hold none of: caption, email, both open_ids, `svc/<creator>`, the Blob token, the upload host, `upload_token`, `blob.vercel-storage.com`, access/refresh tokens, client secret; no full publication id in any log |
| 17 | PASS | "row 17" ×2: `svcConfig({})` → not live; no Blob token → not live; `liveAdapters(store, {env:{}})` → `tiktok === dryrun`; with keys → the TikTok adapter; a creator row with the production map and keys unset → `held/paused`, 0 TikTok and 0 Blob calls. Workflow scan: schedule `'10,30,50 * * * *'`, `workflow_dispatch`, `permissions: contents: read` and the run command unchanged; new lines only read `secrets.SVC_BLOB_READ_WRITE_TOKEN`, `secrets.SVC_TIKTOK_CLIENT_KEY`, `secrets.SVC_TIKTOK_CLIENT_SECRET`, `vars.SVC_PUBLISH || 'off'`, `vars.SVC_TIKTOK_AUDITED || 'off'`, `vars.SVC_DAILY_LIMIT_TIKTOK || '5'` |
| 18 | PASS | svc-s7-wiring ×3: `tiktokRevokeFor` gives `revokeTikTokAccess` only with both keys (not with one, a blank one, or the rejected app's `TIKTOK_CLIENT_*`); the cleanup script passes it under the same condition; no `revoke: undefined` left; `revokeTikTokAccess` with no keys makes 0 fetches. S8's own tests (svc-deletion, svc-cleanup) still pass, including the `revoke_unavailable` path |
| 19 | PASS | svc-compose source checks (creator-info URL with `cache: 'no-store'`, nickname/avatar, nothing in storage) + Playwright at 1280 and 375: creator-info asked once per open, nickname and avatar shown, dropdown value `''`, options exactly `Choose… / Only me`, the unaudited explanation shown |
| 20 | PASS | Playwright: comment/duet/stitch unchecked; Duet disabled when `duetDisabled`; comment enabled |
| 21 | PASS | svc-compose (TikTok's sentences word for word; consent and label for every combination; consent parts rejoin to the exact sentence) + Playwright: commercial off; on with nothing → Post disabled, `title` = "You need to indicate if your content promotes yourself, a third party, or both."; Your brand → 'Promotional content'; Branded → "Only me" option disabled, "Branded content visibility cannot be set to private.", 'Paid partnership', consent = the branded sentence with both links |
| 22 | PASS | svc-compose `composeState` (61 s vs 60 s) and `validateCompose` → `too_long`; posts route → 422 `too_long` (45 s vs 20 s); Playwright: 42 s vs 30 s → Post disabled with the length sentence |
| 23 | PASS | `canPost:false` → `cannot_post` on the server; Playwright: Post disabled and "…Try again later." shown |
| 24 | PASS | posts route: POST makes a draft with `consented_at` null and 0 creator-info calls; PATCH sets `consented_at` = the press time and queues; Playwright: 0 PATCH before the press, exactly 1 after, with `consent:true`; Schedule shows the date picker and starts disabled; the composer makes no call to any TikTok host |
| 25 | PASS | svc-compose: 15 refusals, each with its reason and a plain-English message; posts route: 422 `too_long`, `consent_required`, `privacy_not_offered`, `brand_private`, `bad_time`, and the row stays `draft` with no consent; creator-info 409 `needs_relogin` / 503 pass through unchanged |
| 26 | PASS | posts route: draft / 409 duplicate with the id / 404 another creator's video or account / 422 bad ids; GET one hides the blob path and open_id, 404 for another creator; DELETE: draft and queued → cancelled, with a TikTok handle → 409, another creator → 404; GET list → own posts only with plain labels; 429 at the per-creator limit |
| 27 | PASS | posts route: no `SVC_DISPATCH_TOKEN` → `dispatched:false`, 0 fetches, no `svc-dispatch` limiter call, notice "It goes out within about 20 minutes. Processing can take…"; with a token → exactly one POST to `…/actions/workflows/social-publish.yml/dispatches` (`ref: main`, inputs `limit 20, probe none`), the second Post now inside the window → not dispatched; `{bucket:'svc-dispatch', key:'global', limit:1, windowSec:120}`; Schedule never dispatches |
| 28 | PASS | Playwright: after Post now the processing sentence shows; `/app` lists Draft / On hold (with the paused reason) / Posted, Continue and Cancel only where allowed |
| 29 | PASS | `svc-boundary` and `svc-route-isolation` pass with the new files; the real route files answer 401 with no cookie and with only a panel `qs_session`; bad JSON → 422 `private, no-store` without reaching the API |
| 30 | PASS | `next build` + `next start` (MASTER_KEY throwaway, no database, TikTok keys unset), Playwright 1280 and 375 px: 50 checks pass, no page errors, no horizontal scroll. Real server answers first: signed out `/app/compose/<id>` and `/app/new` → 307 to sign-in; `/api/svc/posts` and `/api/svc/posts/<id>` → 401; signed in with no database → 503 (fails closed). The creator APIs were then answered by Playwright (the server has no database) |
| 31 | PASS | rolled-back rehearsal below: 24 pass, 0 fail |
| 32 | PASS | branch and main both 9 failures, the same 9 names; `next build` exit 0 (see "Full suite") |

### Neon rehearsal (row 31): one transaction on live Neon, rolled back

Script `s7-rehearsal.mjs` in the session scratchpad. `DATABASE_URL` from `.env` (never printed), `statement_timeout` 15 s, `lock_timeout` 5 s, run at 16:33 UTC (away from the publisher's :10/:30/:50). Fake TikTok and fake Blob delete; a throwaway `MASTER_KEY` in that process only. The real publisher (`runPublisher`) ran on the transaction only because the owner had **0 due pipeline rows** (checked first, read-only; with any due row the script skips the real claim so it never locks an owner row).

```
before: pipeline publications=41 panel accounts=9 pipeline due now=0 origin column=true svc tables={"c":false,"m":false,"s":false,"b":false}
PASS social ensureSchema
PASS svc ensureSchema
PASS media ensureSchema
PASS pipeline dry-run claim (no lock) sees the same due rows as before — 0 due pipeline row(s)
PASS temp creators + TikTok accounts (vault v2) — A=6f0ff9dc B=df111f4f (suspended) C=839c8644
PASS svc rows created (A×4 queued + draft, B×1 suspended, C late + paused)
PASS fairness count on real Postgres: 3 of A's 4 due rows are claimable
PASS runPublisher on live Postgres ran — claimed 6
PASS A: the 3 oldest posted (fake TikTok), the 4th waits for the next run (fairness) — published,published,published,queued
PASS B (suspended): held creator_suspended, nothing sent
PASS C late (>24 h): failed too_late
PASS C paused: released by releasePaused and posted — published/null
PASS A draft: never claimed
PASS fake TikTok got exactly 4 posts
PASS SVC-19: blobs freed by stored path for every finished post (A×3, C late, C paused) — 5 delete(s)
PASS media: finished → deleted; still queued / held → kept
PASS Blob reads counted on the real svc_blob_reads table
PASS public log lines: only "svc <8 hex> → <status>" — [social-publisher] svc c2a1ac46 → failed | … svc 8cb374be → published | … (6 lines)
PASS the release line counts only creator rows
PASS no pipeline row was claimed
PASS inside the transaction: pipeline publications and panel accounts unchanged (count + digest)
PASS no store warnings
PASS after rollback: pipeline publications and panel accounts unchanged — publications=41 accounts=9
PASS after rollback: svc table presence as before — {"c":false,"m":false,"s":false,"b":false}
24 pass, 0 fail
```

Note: on live Neon the svc tables do not exist yet. The publisher never needs them while there are no creator rows: with `SVC_PUBLISH` off it runs no svc SQL at all (row 3), and with it on the only svc statement touches `publications` (which has the tenancy columns since S3).

### Full suite (row 32)

After rebasing on `origin/main` 290ff657: `npm test` on the branch → tests 4213, pass 4199, **fail 9**, skipped 5. `npm test` on `origin/main` 290ff657 (clean worktree) → tests 4164, pass 4150, **fail 9**, skipped 5. The 9 failing test names are identical (diffed): the factory-documentary / factory-env EARS tests (5), "both routes re-check owner in-route", the plan-time "slotPublishISO" test, "every channel's long-video prompt asks for a storyteller", and "real checkout: bundled ffprobe resolves on this Windows machine". None is in an S7 file. (A first branch run before the rebase showed one extra failure, the kit sentinel in `tests/nav-ia.test.mjs`, for the composer's preview tile; fixed by marking it `data-kit="tile"`, the sentinel's own exemption.)

Smoke: `node social-publisher.mjs --limit 1` with no `DATABASE_URL` → "no database configured — nothing to do", exit 0 (unchanged).

`next build` in `studio/`: exit 0; new routes `ƒ /api/svc/posts`, `ƒ /api/svc/posts/[id]`, `ƒ /app/compose/[id]`, `○ /app/new`. `npx eslint` on every new or changed studio file: clean. `yt-mcp/schedule-state.json` was changed by the suite and restored, never committed.

## Not tested here (and why)

- A real TikTok post: no live TikTok calls are allowed; the first is rollout step B (owner, sandbox keys).
- A real Blob download or delete in the publisher: the svc Blob token is a GitHub secret the owner adds; the fake proves the exact path, token and counter.
- A real `workflow_dispatch` from Post now: needs `SVC_DISPATCH_TOKEN` in Vercel (owner).
- The composer against the real creator-info route with a connected account: needs T0/T1 (portal, sandbox keys).
