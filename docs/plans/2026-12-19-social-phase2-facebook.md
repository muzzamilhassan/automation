# Plan: Social distribution Phase 2 (Facebook)

Spec: `docs/superpowers/specs/2026-12-19-social-distribution-phase2-facebook-design.md`. QA: `docs/qa/social-phase2-qa.md`.
Branch `social-phase2` in worktree `.claude/worktrees/social-distribution`. Test-first, one commit per green task.

## Tasks

| # | Task | Files | Tests (QA rows) |
|---|---|---|---|
| T1 | Caption builder: title once, strip YouTube-only lines and `#shorts`, ≤ 2,000 chars at a line break | `lib/social/caption.mjs` | `tests/social-caption.test.mjs` (16) |
| T2 | Store: `published_at` column; `upsertAccount`, `listAccounts`, `getAccount`, `setAccountStatus`, `revokeAccounts`; `linkDestinations`, `destinationsWithAccounts`, `setDestinationEnabled`; `markUploading` (only when there is no handle yet); `countPostedOnDay`; `claimDue` picks up stuck and waiting rows and clears `next_attempt_at`; `holdAccountRows`, `releaseAuthHolds`; `cancelPublication`, `retryPublication`, `getPublication`; `enqueuePublication` accepts `status` and `lastErrorClass`; `finishPublication` takes `attemptsDelta` and sets `published_at` | `studio/lib/social/social-store.mjs`, `tests/fixtures/social-fake-db.mjs` | `tests/social-store.test.mjs` (3, 10, 13) |
| T3 | Enqueue `live` mode plus `publishAt` → `scheduled_for`; held doc rows | `lib/social/enqueue.mjs` | `tests/social-enqueue.test.mjs` (5, 6, 7) |
| T4 | Lanes pass `publishAt` | `yt-daily.mjs` ×2, `longvideo/shorts-clips.mjs` ×1 | lane source test (8) |
| T5 | Archive download (release tag → asset → temp file + sha256) and ffprobe check | `lib/social/media.mjs` (download + ffprobe; the Reels rules live in `adapters/facebook.mjs` `checkReelSpec`) | adapter tests (12) |
| T6 | Facebook adapter: start → `markUploading` → rupload (resume from `bytes_transfered`) → finish → status check; error classes | `lib/social/adapters/facebook.mjs` | `tests/social-facebook-adapter.test.mjs` (10, 11, 12, 14, 17) |
| T7 | Publisher: shadow → dry run, adapter selection, stale and daily limit, backoff 5m/30m/2h, rate-limit refund, auth → needs_relogin + hold + one warning per account | `social-publisher.mjs` | `tests/social-publisher.test.mjs` (9, 13, 14, 15) |
| T8 | Meta connect: pure handlers (start URL, callback exchange, disconnect) and routes | `studio/lib/social/meta-connect.mjs`, `studio/app/api/social/meta/{start,callback}/route.js`, `studio/app/api/social/accounts/route.js` | `tests/social-meta-connect.test.mjs` (1–4, 17, 18) |
| T9 | Destination switch and Cancel/Retry routes; the view returns destinations, accounts and permissions | `studio/lib/social/publications-view.mjs`, `studio/app/api/social/destinations/route.js`, `studio/app/api/social/publications/route.js`, `studio/lib/route-roles.js` | `tests/social-publications-view.test.mjs` (18, 19) |
| T10 | Distribution card UI: labels, reasons, Cancel/Retry, switch, connection block | `studio/components/DistributionPanel.js` | build + screenshot (19) |
| T11 | Workflow: ffmpeg setup + `GITHUB_TOKEN` for the archive; cron stays **off** until step C | `.github/workflows/social-publish.yml` | YAML parse |
| T12 | Full suite against the main baseline, `next build`, code review, QA evidence | — | 20 |

## Fixed interfaces

- Adapter: `process(pub) → { phase, status, errorClass?, detail?, externalHandle?, permalink?, retryInMs?, httpStatus?, errorCode? }`. It never throws in normal use; the publisher still catches.
- Error classes: `retryable`, `rate_limited`, `auth`, `terminal_media`. The publisher maps them to statuses (spec D11).
- The rupload URL is built from the handle (`https://rupload.facebook.com/video-upload/<ver>/<video_id>`), so it is never stored.
- A row's day for the daily limit is the UTC day of the publisher's clock. Rows that count are `published_at` in that day, plus rows in flight on Meta's side (`external_handle` set and status `uploading` or `processing`).

## Not in this build

Turning on the cron, setting `SOCIAL_V2: live`, and switching on Reliq North are rollout step C (owner go). Instagram posting, analytics and `fb-variant` are out of scope.

## Changes after code review (2026-12-19)

A fresh-context review found 7 must-fix issues and several minor ones; all were fixed with tests (QA results list them). Spec text was updated to match: D7 (wait until 00:00 UTC, oldest first), D8 (hash with handle), D11 (4 tries, the full code list, `account_disconnected`), rollout C and the stop switch (one repo variable `SOCIAL_V2` for both workflows).
