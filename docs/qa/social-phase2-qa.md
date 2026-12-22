# QA: Social distribution Phase 2 (real Facebook posting)

Spec: `docs/superpowers/specs/2026-12-19-social-distribution-phase2-facebook-design.md` (approved 2026-12-19). Issue #132.
Rule: a row is PASS only with real evidence, such as quoted test output, a screenshot, a log line or a Neon query.

## Rows

| # | Criterion | What to check, in plain English | Type | How |
|---|---|---|---|---|
| 1 | S2-1 | Connect Facebook opens Meta's login with our app ID, the Studio callback address, a random state and only the configured permissions. A non-owner gets 401/403 and is sent nowhere. | automated | `tests/social-meta-connect.test.mjs` |
| 2 | S2-2 | A callback whose state doesn't match the cookie, or with nobody signed in, exchanges nothing and says "start the connect again". | automated | same file |
| 3 | S2-3 | A good callback stores one account per Page (plus linked Instagram accounts) with an encrypted token, links each channel's matching destination, and sends no token to the browser. Connecting twice updates rows and never duplicates them. | automated | same file + `social-store` |
| 4 | S2-4 | Disconnect calls Meta's revoke, wipes the tokens, marks the accounts revoked and holds their queued rows. | automated | same file |
| 5 | S2-5 | In `live` mode, a clip for an enabled Page with a connected account gets a real row (not shadow, with the YouTube go-public time). Every other destination gets a shadow row. | automated | `tests/social-enqueue.test.mjs` |
| 6 | S2-6 | In `live` mode, a documentary never gets a postable Facebook row: it's held with reason `kind_not_published`. | automated | same file |
| 7 | S2-7 | In `off` and `shadow` modes, everything behaves exactly as in Phase 1: the Phase 1 tests are unchanged and green. | automated | Phase 1 `social-*` tests |
| 8 | S2-8 | The YouTube scripts only gain a `publishAt` field inside the existing guarded calls; nothing else changes, and the call still can't fail or delay a run. | automated + manual | lane test + `git diff` |
| 9 | S2-9 | A shadow row is never sent to the real Facebook adapter, whatever its platform. | automated | `tests/social-publisher.test.mjs` |
| 10 | S2-10 | Meta's `video_id` is saved before any bytes are sent, and a row that already has one never calls `start` again. | automated | `tests/social-facebook-adapter.test.mjs` |
| 11 | S2-11 | Kill the run after each step (after start, mid-upload, after finish); the next run finishes the same video, and there is exactly 1 `start` call in total. | automated | same file |
| 12 | S2-12 | When Meta says published, the row becomes Posted with a facebook.com link. A file that is too short, too long, not vertical or too small fails without contacting Meta. | automated | same file |
| 13 | S2-13 | A second clip for the same Page on the same UTC day waits until the next day. A clip still unposted 3 days late is cancelled (`stale_backlog`). | automated | publisher tests |
| 14 | S2-14 | Temporary errors retry at 5 min, 30 min, then 2 h, and fail after 3 tries. Rate limits wait without using a try. Bad-media errors fail at once with the reason. | automated | adapter + publisher tests |
| 15 | S2-15 | A broken or expired token marks the account "needs relogin", holds its rows, and raises exactly one Studio warning (with phone alert) per account, not one per row. | automated | publisher tests |
| 16 | S2-16 | The caption has the title once, no YouTube links, "subscribe" lines or `#shorts`, and is at most 2,000 characters. | automated | `tests/social-caption.test.mjs` |
| 17 | S2-17 | No log line, attempt row, warning or API answer contains a token, an upload URL, the app secret or a raw Meta response. | automated | log-spy tests in adapter, connect and publisher files |
| 18 | S2-18 | Only the owner can flip the Post to Facebook switch or connect/disconnect. Owner and staff can Cancel and Retry. A client sees only their own channels' rows, with no buttons. Every change is written to the audit log. | automated | `tests/social-publications-view.test.mjs`, connect tests |
| 19 | S2-19 | The Distribution card shows each row's status in plain words, the Reel link when posted, and the reason when held, failed or cancelled. | automated + visual | view tests + screenshot after deploy |
| 20 | S2-20 | Full `npm test` has no new failures compared with main, and `next build` succeeds. | automated | `npm test`, `npx next build` |

## Live rows (rollout steps B–E, need the owner)

| # | What | Evidence |
|---|---|---|
| L1 | Owner setup done: app domain, redirect address, secret in Vercel and `.env` | Dashboard screenshots (secret never shown) |
| L2 | Studio shows 4 connected Pages after Connect Facebook | Screenshot |
| L3 | First Reel on Reliq North plays in a logged-out browser (desktop + mobile), and its row shows Posted with the link | Screenshots + Neon row |
| L4 | 7-day pilot gate (spec "Phase 2 exit") | Neon query + Page check + plays at 48 hours |

## Regression

- Every Phase 1 `social-*` test and `graph-version` test still passes.
- `SOCIAL_V2` unset or `shadow`: no real rows and no Meta calls (rows 7 and 9).
- YouTube lanes: syntax check passes; the hook still gives up after 15 s (Phase 1 S1-3 tests).

## Results

| # | Status | Actual / evidence |
|---|---|---|
| 1 | ✅ PASS | `social-meta-connect` 14/14: dialog URL with app id, Studio callback, 32-hex state and only `META_SCOPES` (extras only from `META_EXTRA_SCOPES`, filtered); the HttpOnly/SameSite=Lax state cookie is scoped to `/api/social/meta`; 401 signed out, 403 staff/client, 503 without app config, 400 bad slug |
| 2 | ✅ PASS | Same file: state mismatch, missing cookie, no session and a staff user all produce 0 Meta calls and `facebook=error&reason=state|session`; declined → `reason=declined`. Review #6: the callback is now a public path, so the proxy no longer answers first with raw JSON |
| 3 | ✅ PASS | One encrypted row per Page, the Instagram account linked to its Page (no secret), the long-lived user key stored, the channel destination linked, audit `social.connect`; the redirect and audit text contain none of the 3 tokens or the app secret; reconnecting adds no rows and re-queues auth holds; no MASTER_KEY → `reason=vault` with no rows. Real Neon: `upsertAccount` gives `text[]` scopes and bumps `token_rev` (rolled-back check, 38/38 OK) |
| 4 | ✅ PASS | Disconnect sends DELETE `/me/permissions` with the user key, wipes every Meta `token_enc`, holds queued rows as `account_disconnected` and audits. If Meta's revoke fails, keys are still wiped locally and the owner is told to remove the app in Business integrations |
| 5 | ✅ PASS | `social-enqueue-live` 10/10: a real row for an enabled, connected Page, `scheduled_for` = publishAt (or now); switch off / needs relogin / not linked → shadow row, as in Phase 1; re-enqueue keeps 1 row |
| 6 | ✅ PASS | A documentary in live mode → `held` / `kind_not_published`, never postable |
| 7 | ✅ PASS | Shadow mode makes exactly Phase 1's 3 statements (no account lookup). Phase 1 `social-enqueue` 7/7 and `social-store` 10/10 are unchanged and green |
| 8 | ✅ PASS | `social-lanes-phase2` 2/2: yt-daily ×2 and shorts-clips ×1 add only `publishAt` inside the same one-line `try { } catch { }`; yt-deepdive is untouched. Manual: `git diff` shows 3 lines changed; after the rebase, checked that no function or brace ends between each `const publishAt` and its hook call; `node --check` passes |
| 9 | ✅ PASS | `social-publisher-live`: shadow rows and rows with `{}` options end `held/shadow` with 0 Meta calls, even with the real adapter wired |
| 10 | ✅ PASS | `social-facebook-adapter` 22/22: `markUploading` runs before the first byte; a row with a handle never calls `start`; when the handle can't be saved, 0 bytes are sent; `handle_already_set` → skip (review #10). Real Neon: a second `markUploading` is refused |
| 11 | ✅ PASS | Kill points after start, mid-upload (resumed at `bytes_transfered`), after finish, and before finish: each ends published with `start` = 1. Through the publisher: a hard crash left `uploading` is re-claimed after 30 min; a recorded retry resumes the same video. Real Neon: the stuck row is re-claimed without counting an attempt |
| 12 | ✅ PASS | Published plus an `https://www.facebook.com/reel/<id>/` link and `published_at`; `checkReelSpec` boundaries (2.9 / 3 / 90 / 90.5 s, landscape, square, 539×960); a bad clip fails `terminal_media` with 0 Meta calls; a resume with a different archived file is refused (review #7). **Gap:** ffprobe isn't installed on the dev laptop, so the real ffprobe call first runs on the GitHub runner (only its output parsing is tested); step D's first Reel is its live check |
| 13 | ✅ PASS | The 2nd Reel the same UTC day waits until 00:00 UTC with no attempt used, and posts the next day; the backlog goes before a newer clip (review #4); 3 days late → `cancelled/stale_backlog`; batches are sorted oldest-first in code (the fake returns rows reversed to prove it, review #3) |
| 14 | ✅ PASS | Retries at 5 min / 30 min / 2 h, then `failed` "gave up after 4 attempts" (review #1); rate limit waits Meta's minutes (at least 5), refund to 0 attempts; `1363xxx` → failed with the reason; the full classify table is tested |
| 15 | ✅ PASS | Error 190 → account `needs_relogin`, all 3 rows `held/auth`, **1** alert (`social_auth`, action_required, "Reconnect"), only the first row reached Meta; Disconnect → no alert, no status overwrite (review #8) |
| 16 | ✅ PASS | `social-caption` 6/6: title once; youtube.com, youtu.be, subscribe lines and `#shorts` removed; at most 2,000 characters, cut at a line break; blank-line runs collapsed |
| 17 | ✅ PASS | Leak tests in the adapter (a leaky Meta message at start/finish/status/upload: no token, no rupload URL, detail ≤ 300), connect (no token or secret in the redirect or audit), publisher (log lines + attempt rows + publication rows) and media (the GitHub token only in a header) |
| 18 | ✅ PASS | `social-publications-actions` 9/9 + route-roles: connect, disconnect and the switch are owner-only at the proxy and in the handlers; owner/staff Cancel (queued, no handle) and Retry (failed, new 3-day clock); clients get 403, nothing audited; switching ON needs a connected Page (409) and re-queues `switched_off` holds (review #12); every change is audited |
| 19 | ✅ PASS | A plain-words reason for every class; "posts around …"; Cancel/Retry flags; per-Page connection list (review #15). Label wording "Published" (not "Posted") is kept so the Phase 1 view test stays unchanged. Live after the deploy on 2026-12-19 (`quarry-studio-2o6a19922`, status Ready): `docs/qa/evidence/social-phase2-distribution-card.png` shows Facebook "Not connected" + **Connect Facebook**, the switch "Off · Page not connected", and rows "Shadow — queued". `npm run e2e` panel health 17/17 passed after the deploy. Signed out, `/api/social/meta/callback` → 302 `/channels?facebook=error&reason=session` (review #6 live); the other social routes → 401 |
| 20 | ✅ PASS | Full `npm test` after rebasing onto main: 3,365 tests, 3,344 pass, **18 fail, the same 18 as on plain main, compared by test name, 0 new**. `npx next build` exit 0; all 5 `/api/social/*` routes compiled |

**Code review (fresh context, 2026-12-19):** 7 must-fix issues and 10 minor ones found. Fixed with tests: 1–10, 12–16, 18–21. Accepted and recorded:
- #11: a row taken back from a stuck `processing` state without a handle can get one extra retry.
- #17: the extra Meta codes are now listed in spec D11.
- #22: don't run the old manual `fb-now.yml` Reels job for a Page that is switched on (recorded in the spec).

**Real Neon:** every store statement was run inside one transaction that is always rolled back: 38/38 OK, 0 rows left. The `published_at` column is added on the first live write (an additive `ALTER … IF NOT EXISTS`).

## Live results: rollout step B (2026-12-19)

| # | Status | Evidence |
|---|---|---|
| L1 | ✅ PASS | Meta app Quarry Studio, changed through Playwright in the owner's logged-in Chrome. Both changes still show after a reload. App domains: `muzzamilhassan.github.io`, `quarry-studio.vercel.app`. Valid OAuth Redirect URIs: the GitHub Pages callback and `https://quarry-studio.vercel.app/api/social/meta/callback`. Vercel production now has `META_APP_ID` and `META_APP_SECRET` (secret piped from Meta's page straight into `vercel env add`; never printed, logged or written to disk). Redeployed; `/api/social/meta/start` returns the v25.0 dialog URL with the right app ID, callback and the 5 scopes, and no secret |
| L2 | ✅ PASS (after 2 fixes) | 1st connect: only the first 100 Pages read, none of them a channel Page → fix `b4cc4a2d` (paging, keys only for channel Pages, prune). 2nd connect: all 150 listed Pages read, still none of the 4 → probe: each channel Page answers a direct `GET /{page-id}` with a Page key and its Instagram → fix `148a8778` (look up channel Pages by ID; never list or store unrelated Pages). 3rd connect: `facebook=connected&pages=4`. Neon: 4 Page rows with keys (Reliq North, Silent Wealth, Eon Ventures, The Boundaries Club), each linked to its channel; 4 Instagram rows (@quotequarry8, @silentwealth.hq, @moneyrulebook.hq, @debtfreedoctrine.hq); 1 user key; the 100 unrelated keys from the 1st connect pruned; every switch still off. Screenshot: `docs/qa/evidence/social-phase2-connected-4-pages.png` |

Notes:
- This laptop's `.env` `MASTER_KEY` can't decrypt keys Studio wrote, so it differs from Vercel's. Before step C, confirm the GitHub secret `MASTER_KEY` matches Vercel's: the publisher runs on GitHub and must decrypt the Page keys. If they differ, the first run marks the account "needs reconnecting", so it fails visibly and posts nothing.
- The Vercel MCP was registered at user level in `~/.claude.json` (`https://mcp.vercel.com`); signing in to it needs `/mcp` in an interactive session.

## Live results: first Reels (check run 2026-12-22, owner-requested check for 21 Dec)

| # | Status | Evidence |
|---|---|---|
| L3 | ✅ PASS | 5 Reels published 20–22 Dec: Reliq North ×2 (`/reel/1824665548791518/`, `/reel/1959986348715852/`), Silent Wealth ×1 (`/reel/1995014904811853/`), Eon Ventures ×2 (`/reel/3843794842441457/`, `/reel/2283338622231269/`). Each opened in a logged-out browser (fresh context, desktop and iPhone 13): a video element is present, no "content isn't available", and the title matches the clip. Every clip upload since go-live has exactly 1 Facebook row; the 4 documentaries are `held/kind_not_published`; the yt-bot clip has no row (no Facebook Page). 0 duplicate rows, 0 duplicate Meta handles, never more than 1 published per Page per UTC day (a `daily_limit` deferral worked once). All 4 Pages are still `connected`, so GitHub's MASTER_KEY decrypts the Page keys: the step-C risk did not happen |
| L4 | ⏳ running | Two live problems found and fixed in `b5744612`: (1) GitHub fired `social-publish.yml`'s 20-min schedule only 14 times in 3 days (gaps of 3–9.5 h), so Reels posted 3–17 h after YouTube. Fix: cron-job.org job "Quarry social publisher" at :10/:30/:50 UTC (`node scripts/setup-cronjob.mjs --social`), **not yet created: needs the owner's OK**. (2) Meta answers 100/33 for a just-published video, which was counted as a retryable failure (3 of 5 Reels used a 2nd try). Fix: it now means "not visible yet" and never uses up an attempt |
