# Social distribution: Phase 2 design (real Facebook posting)

*2026-12-19 · Design only, no code written yet. Owner approval is required before building starts. Tracked in issue #132.*
*Builds on: [Phase 0+1 spec](2026-12-12-social-distribution-phase0-1-design.md) · [research](../../../research/social-distribution-fb-ig-tiktok-2026-12-12.md) §8, §11, §13 · [Meta app runbook](../../runbooks/meta-app-quarry-studio.md).*

## In plain English

Today every new clip gets a "shadow" note saying which Facebook Page it should go to, but nothing is posted. Phase 2 makes those notes real, for one Page first:

1. You click **Connect Facebook** once in Studio. Studio saves a long-lasting key for each of your Pages, locked in the social vault.
2. When a clip goes public on YouTube, the publisher posts the same clip as a Reel on that channel's Facebook Page, at most **one Reel per Page per day**.
3. Documentaries are **not** posted to Facebook; only Shorts and clips are.
4. The clip is posted **as it is** on YouTube, with no intro or end cards and no speed change.
5. The pilot runs on **Reliq North (quotequarry) only** for 7 days. The other 3 Pages keep writing shadow notes until you switch them on.
6. You can stop it at any time with one switch per Page in Studio.

## Owner decisions recorded (2026-12-19)

1. **Shadow week accepted after 5 days.** The switch went live on 2026-12-14T04:24Z. There were 21 uploads from the 4 Facebook channels, which produced 21 records with 0 duplicates and the right Page each time. Of 267 runs, 262 succeeded, 4 were cancelled and 1 failed at Checkout (infrastructure, not distribution). The run logs show 0 "[social] enqueue skipped" warnings. Caveat: the `yt-daily` hook has not run in production, because the Facebook channels now make their Shorts from documentary clips.
2. **Pilot Page:** quotequarry → Reliq North (114550268199751).
3. **Clips and Shorts only.** No documentaries on Facebook: they are too long for Reels, and `/videos` needs `publish_video`, which the app doesn't hold.
4. **Post unedited** (no `fb-variant.mjs` pass). See D9 for the risk and how we measure it.
5. **At most 1 Reel per Page per day.** This follows the 2026-09-20 audit's advice.

---

## Goal

A real Facebook Reel for every eligible clip on the enabled Page(s), posted once and visible to logged-out viewers, without touching how YouTube works.

## Decisions

- **D1: Connect through Studio, and keep the app secret on the server only.** New owner-only routes `GET /api/social/meta/start` and `GET /api/social/meta/callback` follow the YouTube pattern in `studio/app/api/oauth/*`: a random `state` in an HttpOnly cookie, the callback checks the state and the Studio session, and the code is exchanged on the server.
  - The callback swaps the code for a user token, then for a **long-lived user token** (`grant_type=fb_exchange_token`), then calls `GET /me/accounts`. It stores one `social_accounts` row per Page: `platform='facebook'`, `external_id` = Page ID, and `token_enc` = that Page's token, encrypted with `social-vault`.
  - Page tokens made from a long-lived user token don't expire on a timer.
  - It also stores each Page's linked Instagram account as a `platform='instagram'` row, for Phase 3, with nothing posted.
  - Scope: the 5 permissions the app already has. Add `read_insights` and `instagram_manage_insights` only if the owner adds them to the use cases first (setup step 3).
  - `META_APP_ID` and `META_APP_SECRET` live in Vercel and `.env` only. The publisher doesn't need the app secret, so **GitHub gets no new secret.**
- **D2: Link Pages to channels.** After connecting, each `channel_destinations` row whose `account_ref` matches a connected Page ID gets that `social_account_id`. A Page we don't recognise is stored but linked to no channel.
- **D3: A per-Page on/off switch.** `channel_destinations.enabled` (already in the table, default `false`) is the real "post to this Page" switch. Studio shows it on the channel's Distribution card. Only the owner can change it, and each change is written to the audit log. Turning it off stops posting from the next publisher run.
- **D4: A new `SOCIAL_V2=live` mode.** In `live`, enqueue writes a **real** row (`options.shadow=false`) only when all of these hold:
  - the destination is `enabled`;
  - it has a linked account with status `connected`;
  - the video is a `short` or `clip`.

  Every other destination still gets a shadow row, as today. A `doc` row for Facebook is written as `held`, with class `kind_not_published` and the message "Documentaries stay on YouTube". `off` and `shadow` behave exactly as they do now.
- **D5: Shadow rows can never post.** The publisher sends any row with `options.shadow=true` to the dry-run adapter, whatever its platform. That includes the 21 shadow rows queued today.
- **D6: When to post.** `scheduled_for` = the video's YouTube go-public time.
  - The lanes already hold it as `publishAt` and pass it in the existing `enqueueSafe` call, one added field per call, still inside the try/catch. Without it, `scheduled_for` = now.
  - The publisher posts on its first run after that time, using `video_state=PUBLISHED`. Facebook's own scheduling isn't used, so there's no second schedule to keep in step.
  - The workflow runs **every 20 minutes**. The repo is public, so Actions minutes are free.
- **D7: Daily limit, about 1 per Page.** Before posting, the publisher counts that Page's `published` rows for the same UTC day. If there is already one, the row stays `queued` until the start of the next UTC day (`next_attempt_at` = 00:00 UTC), so the oldest waiting clip takes the next slot. *(Changed after code review: waiting until "the same time tomorrow" let newer clips overtake older ones every day.)*
  - Oldest first: each claimed batch is sorted by its time in code, because Postgres doesn't keep a subquery's order in `UPDATE … RETURNING`.
  - Rows Facebook already has but hasn't confirmed (in flight, waiting to retry, or failed or cancelled after the upload started) also count, for 24 hours.
  - A row that still hasn't posted 3 days after its `scheduled_for` becomes `cancelled`, with class `stale_backlog`, so a backlog can never flood a Page.
  - Two posts in one day are still possible, in rare cases: if a run dies after Facebook received the upload but before the row was saved, an older row can still be `processing` when a newer one posts. This is accepted for the pilot.
- **D8: One row, at most one Facebook video (no double posts).** The Facebook adapter follows the three-call `video_reels` flow from the runbook (§4):
  1. Download the archive asset (`source_asset`: release `archive-YYYY-MM`, `<videoId>.mp4`) with `GITHUB_TOKEN`, and save its sha256 in `content_hash`, together with the handle. A resume with a different file is refused (`terminal_media`).
  2. `upload_phase=start`. **Save the returned `video_id` in `external_handle` and set the status to `uploading` before sending any bytes.**
  3. Upload to rupload with `offset` and `file_size`.
  4. `upload_phase=finish`, with `video_state=PUBLISHED` and the caption.
  5. Check `GET /{video_id}?fields=status,permalink_url` (up to about 5 minutes). Once `status.publishing_phase.publish_status` is `published`, set `published` and save the `permalink`. If it's still processing, set `processing`, and the next run checks again. A `video_status` of `error`, `expired` or `upload_failed` is `terminal_media`.

  **A row that already has an `external_handle` never calls `start` again.** The next run reads that video's status. If the upload is unfinished, it resumes with an `offset` equal to `status.uploading_phase.bytes_transfered`, which Meta supports for the same `video_id`. If the upload is complete but not published, it calls `finish` again. It never starts a new video.

  Before `start`, the adapter checks the file locally with ffprobe against Meta's Reels rules: 3–90 seconds, vertical, at least 540×960. A file that fails is `terminal_media`, and nothing is sent. Our clips are 20–60 seconds. Meta also allows at most 30 API-published Reels per Page in a rolling 24 hours; our daily limit of 1 keeps far below that. `claimDue` is extended to pick up `processing` rows that are due, and `uploading` rows that have been stuck for more than 30 minutes.
- **D9: Unedited posting, and how we'll know if it hurts.** `fb-variant.mjs` exists because the 2026-09-20 audit blamed "unoriginal content" demotion for near-zero views. Phase 0 later found the real cause of the zero views: the old app was in Development mode, so nobody but app roles could see the posts. The pilot posts unedited and records each Reel's plays after 48 hours, read by hand from the Page in the pilot. If reach is still close to zero while posts are visible logged-out, a small follow-up adds `channel_destinations.config.variant='fb'` to switch `fb-variant.mjs` on for that Page. It is not built in Phase 2.
- **D10: Caption.** The caption is built from the stored title and description:
  - the title once (it's often repeated today);
  - the description, minus lines that only make sense on YouTube: links to youtube.com or youtu.be, "subscribe" calls, and `#shorts`;
  - cut to at most 2,000 characters at a line break.

  It is built when the row is posted, so later caption fixes apply.
- **D11: Error handling.** This follows research §8.4. Each error is sorted into a class:

  | Class | When | What happens |
  |---|---|---|
  | `retryable` | 5xx, network errors, `ProcessingFailedError`, unknown 4xx | Retried at 5 min, 30 min, then 2 h: 4 tries in all, then `failed` |
  | `rate_limited` | 4 / 17 / 32 / 613 / 80001, HTTP 429 | Retried at the time Meta gives, without using up an attempt |
  | `auth` | 190 / 102 / 10 / 200–299 (permission errors, which a reconnect fixes), or a token that won't decrypt | The account becomes `needs_relogin` and its rows `held`; one Studio warning and one phone alert (ntfy) |
  | `account_disconnected` | the account was disconnected in Studio | Rows `held`; no status change, no alert |
  | `terminal_media` | 1363xxx, or a missing archive asset | `failed`, with the reason shown in Studio |

  No token, upload URL or raw Meta response is ever logged or saved. This matters more now, because **this repo's workflow logs are public**.
- **D12: Studio controls on the Distribution card.**
  - Status labels: Queued (with the time), Posting, Posted (link to the Reel), Held (reason), Failed (reason), Cancelled.
  - **Cancel** on queued rows: owner or staff.
  - **Retry** on failed rows: owner or staff.
  - The **Post to Facebook** on/off switch: owner only.
  - A **Facebook connection** block, owner only: connected Pages and their status, plus Connect / Reconnect / Disconnect. Disconnect calls `DELETE /me/permissions`, wipes `token_enc`, and sets the status to `revoked`.

  Every action is written to `audit_log`. Client-role users see their own channels' rows, without the controls.

## Owner setup (once, about 10 minutes, before step C of the rollout)

Claude can drive the browser with Playwright; the owner types the Facebook password whenever Meta asks.

1. In the Meta dashboard, go to **App settings → Basic**. Add `quarry-studio.vercel.app` to App domains and copy the **App secret**.
2. Go to **Facebook Login for Business → Settings**. Add `https://quarry-studio.vercel.app/api/social/meta/callback` to Valid OAuth Redirect URIs. Keep the GitHub Pages one.
3. *(Recommended, saves a reconnect in Phase 4.)* Add `read_insights` to the Page use case and `instagram_manage_insights` to the Instagram use case. These add permissions inside the existing use cases; **don't add a new use case.**
4. Put `META_APP_ID=1146131941522176` and `META_APP_SECRET` into Vercel (Production) and the local `.env`. Never paste them into chat, issues or commits.
5. In Studio, click **Connect Facebook** and choose "all current and future Pages" and "all current and future Instagram accounts".

## Rollout

| Step | What | Posts anything? |
|---|---|---|
| A | Build, test, deploy Studio, push to main. `SOCIAL_V2` stays `shadow`, so the new code does nothing yet | No |
| B | Owner setup 1–5. Studio shows 4 connected Pages | No |
| C | Owner go: set the repo variable **`SOCIAL_V2=live`** (read by both `channel-autopilot.yml` and `social-publish.yml`), plus the publisher cron. Owner switches **Post to Facebook** on for quotequarry only | Reliq North only |
| D | First Reel: opened in a logged-out browser on desktop and mobile; the row shows Posted with a link | — |
| E | 7-day pilot (exit gate below) | Reliq North only |
| F | Owner go: switch on Silent Wealth, Eon Ventures and The Boundaries Club | All 4 Pages |
| G | Separate, reviewed slice: retire the old Reels path (`fb-crosspost.mjs` Reels, the `fb-now.yml` reels job, `fb-outbox` caches) and the old "autopost" values in `.env` | — |

**Ways to stop it, fastest first:** turn the Page's switch off in Studio (from the next run); set the repo variable `SOCIAL_V2` to `shadow` (no new real rows; new posts are held "paused", while uploads already at Meta finish, and the paused posts go back in the queue when it's `live` again); disable the `social-publish.yml` workflow.

## Touch list

| File | Change |
|---|---|
| `lib/social/adapters/facebook.mjs` | new: download, start → upload → finish → status check, error classes, never throws |
| `lib/social/caption.mjs` | new: D10 caption builder |
| `lib/social/enqueue.mjs` | `live` mode (D4), `scheduled_for` from `publishAt` (D6) |
| `studio/lib/social/social-store.mjs` | account upsert/link, destination switch, daily-limit count, `claimDue` picks up `processing`/stuck `uploading` rows, cancel/retry |
| `social-publisher.mjs` | adapter map `facebook → facebook.mjs`, shadow → dry run (D5), daily limit (D7), backoff (D11) |
| `.github/workflows/social-publish.yml` | cron every 20 min (added in step C), `GITHUB_TOKEN` to download archive assets |
| `yt-daily.mjs` (2 calls), `longvideo/shorts-clips.mjs` (1 call) | **add `publishAt` to the existing `enqueueSafe` call**, nothing else |
| `.github/workflows/channel-autopilot.yml` | `SOCIAL_V2: shadow` → `live` (step C, owner go) |
| `studio/app/api/social/meta/start/route.js`, `…/callback/route.js` | new: D1 |
| `studio/app/api/social/destinations/route.js` | new: switch on/off (owner only), audit log |
| `studio/app/api/social/publications/route.js` | add cancel/retry (owner/staff), audit log |
| `studio/components/DistributionPanel.js` | D12 labels, buttons, switch, connection block |
| tests | `tests/social-facebook-adapter.test.mjs`, `social-caption`, `social-meta-connect`, plus extensions of the existing `social-*` tests |

`yt-deepdive.mjs` is not touched: documentaries are not posted.

**Operating rule until step G:** don't run the old manual `fb-now.yml` Reels job for a Page that is switched on here. It would post the same clip a second time.

## Out of scope

Instagram posting (Phase 3); analytics and `social_metrics` (Phase 4); TikTok (Phase 5); documentaries on Facebook; `fb-variant` (D9 follow-up only if needed); Meta webhooks (deauthorize/data deletion); Meta's "AI info" label (not set through the API here); checking that the YouTube video is still up before posting (use **Cancel**); retiring the old scripts (step G).

---

## EARS acceptance criteria

### Connect
- **S2-1**: WHEN the owner starts Connect Facebook, Studio SHALL redirect to Meta's login dialog with the app ID, the Studio callback URL, a random `state` and only the configured permissions. IF the user isn't the owner, THEN the route SHALL return 401/403 and redirect nowhere.
- **S2-2**: WHEN Meta calls back with a `state` that doesn't match the cookie, or with no Studio session, THE callback SHALL exchange nothing and SHALL show "start the connect again".
- **S2-3**: WHEN the callback succeeds, THE SYSTEM SHALL store one `social_accounts` row per Page (and per linked Instagram account) with the token encrypted under the social key domain, SHALL link each matching `channel_destinations` row, and SHALL return only names, IDs, status and scopes to the browser. Connecting a second time SHALL update rows, never duplicate them.
- **S2-4**: WHEN the owner disconnects, THE SYSTEM SHALL call Meta's permission revoke, wipe `token_enc`, set the status to `revoked`, and hold that account's queued rows.

### Enqueue
- **S2-5**: WHILE `SOCIAL_V2=live`, WHEN a lane records a verified upload of a `short` or `clip`, THE SYSTEM SHALL write a real row (`options.shadow=false`, `scheduled_for`=`publishAt`, or now if missing) for each destination that is enabled and linked to a `connected` account, and a shadow row for every other destination.
- **S2-6**: WHILE `SOCIAL_V2=live`, WHEN the video is a `doc`, THE SYSTEM SHALL NOT write a postable Facebook row (`held`, `kind_not_published`).
- **S2-7**: WHILE `SOCIAL_V2` is `off` or `shadow`, behaviour SHALL be identical to Phase 1 (existing tests unchanged and green).
- **S2-8**: The lane edits SHALL be limited to adding `publishAt` inside the existing guarded calls, and every Phase 1 fail-open guarantee (S1-3) SHALL still hold.

### Publish
- **S2-9**: THE publisher SHALL send every row with `options.shadow=true` to the dry-run adapter, whatever its platform.
- **S2-10**: WHEN a real Facebook row is due, THE adapter SHALL save Meta's `video_id` in `external_handle` before uploading any bytes. WHEN a row already has an `external_handle`, THE adapter SHALL NOT call `upload_phase=start` again.
- **S2-11**: IF a run dies at any point (after start, mid-upload, after finish), THEN the next run SHALL finish the same Facebook video, and the Page SHALL end with exactly one Reel for that row (test: kill after each phase, re-run, count `start` calls = 1).
- **S2-12**: WHEN Meta reports `publishing_phase.publish_status = published`, THE row SHALL become `published` with a `https://www.facebook.com/...` permalink. IF the file is under 3 or over 90 seconds, not vertical, or under 540×960, THEN THE adapter SHALL fail the row (`terminal_media`) without calling Meta.
- **S2-13**: WHEN the Page already has a `published` row on the same UTC day, THE publisher SHALL NOT post, and SHALL move the row to the start of the next UTC day. WHEN a row is still unposted 3 days after `scheduled_for`, it SHALL become `cancelled` (`stale_backlog`).
- **S2-14**: WHEN Meta returns a `retryable` error, THE row SHALL retry at 5 min, 30 min, then 2 h, and SHALL become `failed` after the 4th try. A `rate_limited` error SHALL defer the row without using up an attempt. A `terminal_media` error SHALL fail the row at once, with the reason.
- **S2-15**: WHEN Meta returns an `auth` error (190) or a token won't decrypt, THE SYSTEM SHALL mark the account `needs_relogin`, hold its queued rows, and raise one Studio warning and one phone alert (not one per row).
- **S2-16**: THE caption SHALL contain the title once, SHALL contain no youtube.com or youtu.be link, "subscribe" line or `#shorts`, and SHALL be at most 2,000 characters.
- **S2-17**: No log line, attempt row, warning or API response SHALL contain a token, an upload URL, the app secret or a raw Meta response body (log-spy test, as in S1-8).

### Studio
- **S2-18**: Only the owner SHALL change the Post to Facebook switch or connect/disconnect; owner and staff SHALL cancel queued and retry failed rows; a client SHALL see only their own channels' rows, without controls. Every change SHALL be written to `audit_log`.
- **S2-19**: THE Distribution card SHALL show each row's status in plain words, the posted Reel's link, and the reason for held, failed and cancelled rows.

### Whole change
- **S2-20**: The full `npm test` SHALL show no new failures against main, and `next build` SHALL succeed.

## Phase 2 exit (pilot gate, step E)
Seven consecutive days on Reliq North:
- every eligible clip has exactly one Reel, and 0 duplicates appear on the Page;
- each Reel plays in a logged-out browser;
- there's never more than one per UTC day, apart from the rare crash case in D7;
- no failure stays unexplained;
- YouTube runs are unaffected (same success rate, no `[social]` warnings that change a run);
- each Reel's plays after 48 hours are recorded, as input to the D9 decision.

## Honest limits
- **Unedited posts may get less reach.** D9 measures this; it doesn't prevent it.
- **A Reel can go out after the YouTube video was deleted.** If a YouTube video is taken down after upload but before its go-public time, the Reel still posts unless someone presses Cancel.
- **Tokens can stop working.** Meta can invalidate Page tokens (password change, lost Page role, 90-day data-access expiry). S2-15 turns that into one warning and a one-click Reconnect, not silent failure.
- **Reels can be up to 20 minutes late.** With a 20-minute cron, a Reel goes up 0–20 minutes after the YouTube video goes public.

## Rollback
- Turn the Page's switch off in Studio, or set the repo variable `SOCIAL_V2` to `shadow`. Both take effect on the next run and leave Reels already posted in place.
- Reverting the code is safe: the new columns' values are additive, and shadow behaviour is unchanged.

## Next after approval
Plain-English QA file `docs/qa/social-phase2-qa.md` (one row per S2 criterion), then an implementation plan, then the build test-first in the `social-distribution` worktree, then rollout step A.
