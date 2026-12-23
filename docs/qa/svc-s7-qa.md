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

## Evidence

(filled in after the run)
