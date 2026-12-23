# QA: public service slice S6, TikTok connect, tokens and API client (issue #132)

Spec: `docs/superpowers/specs/2026-12-23-quarry-studio-public-service-design.md` (D1, D3, D4/D5, D7, D8, D11, D12; interface contracts for `/api/svc/tiktok/**`; EARS SVC-11 to SVC-16; rollout T0/T1; build slice S6).
The full service QA file (`docs/qa/svc-public-service-qa.md`) belongs to slice S10. This file holds only S6's evidence.

## What S6 adds

- A TikTok API client (`studio/lib/svc/tiktok-api.mjs`, root shim `lib/social/tiktok-api.mjs`). It covers the authorize URL with PKCE, the code exchange, refresh, revoke (`revokeTikTokAccess`, used by S8), user info, creator info, Direct Post init, chunk upload, post status and error classes.
- Rotation-safe tokens (`studio/lib/svc/tiktok-token.mjs`, root shim `lib/social/tiktok-token.mjs`). This follows Phase 5 D2: a refresh lease, then compare-and-set on `token_rev`, and the new refresh token is saved before any other call.
- The Direct Post adapter `lib/social/adapters/tiktok.mjs`. S7 wires it into the publisher.
- Creator connect flow `studio/lib/svc/svc-tiktok-connect.mjs` and the routes `GET /api/svc/tiktok/{start,callback,accounts,creator-info}`, `POST /api/svc/tiktok/{disconnect,webhook}`.
- The page `/app/accounts` and the creator nav (Home, Accounts, Settings) in `SvcShell`.
- Everything is harmless while the TikTok keys are unset: connect answers 503 "TikTok isn't set up yet", the webhook ignores events, and no call reaches TikTok.

## TikTok docs read (2026-12-23)

| Topic | URL | Last updated |
|---|---|---|
| Login Kit for Web (authorize URL, `disable_auto_auth`, callback params) | https://developers.tiktok.com/doc/login-kit-web | 2026-11-26 |
| PKCE (hex SHA-256 `code_challenge`, `S256`, 43–128 char verifier) | https://developers.tiktok.com/doc/login-kit-desktop | 2026-11-26 |
| Token management (2 h access, 180-day refresh, rotation) | https://developers.tiktok.com/doc/oauth-user-access-token-management | 2026-11-30 |
| Get a user access token (`code_verifier` "required for mobile and desktop apps") | https://developers.tiktok.com/docs/en/oauth-get-a-user-access-token | 2026-11-30 |
| Refresh a user access token | https://developers.tiktok.com/docs/en/oauth-refresh-a-user-access-token | 2026-11-30 |
| Revoke a user access token (`POST /v2/oauth/revoke/`, `client_key`, `client_secret`, `token`) | https://developers.tiktok.com/docs/en/oauth-revoke-a-user-access-token | 2026-11-30 |
| OAuth error codes (`invalid_grant`, `invalid_client`, …) | https://developers.tiktok.com/docs/en/oauth-error-handling | 2026-11-30 |
| User info (`/v2/user/info/`, fields `open_id,display_name,avatar_url`) | https://developers.tiktok.com/doc/tiktok-api-v2-get-user-info | 2026-11-25 |
| Direct Post init and its error codes | https://developers.tiktok.com/doc/content-posting-api-reference-direct-post | 2026-12-22 |
| Query creator info (20/min per token; some errors come back as HTTP 200) | https://developers.tiktok.com/doc/content-posting-api-reference-query-creator-info | 2026-12-16 |
| Post status and `fail_reason` values | https://developers.tiktok.com/doc/content-posting-api-reference-get-video-status | 2026-12-16 |
| Send video file (5–64 MB chunks, last ≤128 MB, 1–1,000 chunks, `floor(size/chunk)`) | https://developers.tiktok.com/doc/content-posting-api-reference-send-video-file | 2026-12-16 |
| Media transfer guide | https://developers.tiktok.com/doc/content-posting-api-media-transfer-guide | 2026-12-16 |
| Webhooks overview (answer 200 at once, at-least-once, retries for 72 h) | https://developers.tiktok.com/doc/webhooks-overview | 2026-11-30 |
| Webhook events (`authorization.removed`, `content.reason` 0–5) | https://developers.tiktok.com/doc/webhooks-events | 2026-11-30 |
| Webhook verification (`TikTok-Signature: t=…,s=…`, HMAC-SHA256 of `t + "." + body` keyed by the client secret) | https://developers.tiktok.com/docs/en/webhooks-verification | 2026-11-30 |

**Where the docs were unclear, and what S6 does:**
- **PKCE on the web.** The token page says `code_verifier` is "required for mobile and desktop apps". The web Login Kit page doesn't mention PKCE. The owner's brief asks for state plus PKCE. S6 sends PKCE: an S256 hex challenge, with the verifier in the HttpOnly state cookie. The verifier is sent again at exchange time. If the T1 sandbox shows TikTok refusing PKCE for a web app, set `SVC_TIKTOK_PKCE=off` and connect again. The state check stays either way.
- **Webhook signature.** The verification page is readable now (the spec said it wasn't). S6 checks the signature (HMAC-SHA256 with the client secret, constant-time compare, timestamp no more than 73 h old, which covers TikTok's 72 h of retries). As the spec asks, it still re-checks with TikTok before deleting anything. It looks up the stored token: TikTok refuses a refresh, or `user/info` answers `access_token_invalid`. If TikTok still accepts the token, nothing happens.
- **Webhook and a database outage.** The contract says the webhook answers 200 always, so TikTok does not retry. If Neon is down when `authorization.removed` arrives, the event is logged and dropped. That is safe: the token is already dead at TikTok, so the next use of the account turns it `needs_relogin` and its posts wait.
- **A refused connect never revokes.** When the creator grants too few scopes, or the TikTok account belongs to someone else, the new token is simply not saved. Revoking it would end every grant that TikTok user has given our app, including a connection already in use.
- **Before the audit.** Unaudited apps may only post `SELF_ONLY`. While `SVC_TIKTOK_AUDITED` isn't `on`, creator-info offers only `SELF_ONLY`, and the adapter refuses any other privacy level.

## QA rows

| # | Req | Check (plain English) | Type | How |
|---|---|---|---|---|
| 1 | SVC-11 | Connect asks TikTok for exactly `user.info.basic,video.publish`. The request carries `disable_auto_auth=1`, a random 32-hex state, an S256 PKCE challenge and the fixed redirect `https://quarry-studio.vercel.app/api/svc/tiktok/callback`. The state cookie is `qs_svc_tt` (HttpOnly, Secure, Path `/api/svc/tiktok`, 10 min) and is bound to the creator | automated | `tests/svc-tiktok-connect.test.mjs` |
| 2 | SVC-11 | A callback with a missing or wrong state, or with another creator's state cookie, makes **zero** calls to TikTok, saves nothing and redirects to `?tiktok=error&reason=state` | automated | same |
| 3 | SVC-11 | The user pressed Cancel → `reason=declined`. They granted without `video.publish` → `reason=scopes`, nothing saved. The exchange failed → `reason=exchange`. The database failed → `reason=database`. A waitlisted or suspended creator → `reason=account` (an extra reason, beyond the contract list) | automated | same |
| 4 | SVC-12 | A TikTok account already owned by another creator, or by the panel, is refused (`owned_by_other`). That row's token and owner don't change | automated | same (real `social-store` on the fake DB) |
| 5 | SVC-13 | The saved token is vault v2, bound to the account id. Copied to another row it doesn't decrypt. The browser never receives a token | automated | same + `tests/tiktok-token.test.mjs` |
| 6 | SVC-14 | A token valid for more than 10 min is used with no refresh. A token close to expiry is refreshed and saved with compare-and-set **before** it's returned | automated | `tests/tiktok-token.test.mjs` |
| 7 | SVC-14 | Two refreshers race against a fake TikTok that kills the old refresh token on first use. TikTok is asked once, one token is stored, both callers get the same new token, and the account stays `connected`. Same result when the lease expired and both really called TikTok | automated | same |
| 8 | SVC-14 | Refresh refused and `token_rev` unchanged → the account becomes `needs_relogin`. Refresh refused but `token_rev` moved → the other process's token is used and the account isn't marked broken. Network or 5xx → `retryable`, account untouched. `invalid_client` (our keys wrong) → never marks a creator's account broken | automated | same |
| 9 | SVC-15 | Disconnect calls TikTok revoke with the stored token (one refresh-and-retry if the token has expired), deletes the row and cancels its posts that have no `external_handle`. Another creator's account → 404 with nothing changed. Keys unset → the row is still deleted, `revokedAtTikTok:false` | automated | `tests/svc-tiktok-connect.test.mjs` |
| 10 | S8 contract | `revokeTikTokAccess({accessToken, clientKey, clientSecret, fetchImpl})` returns `{ok:true}` or `{ok:false, reason}` and never throws, whether TikTok answers 200, 4xx, 5xx, a network error or garbage | automated | `tests/tiktok-api.test.mjs` |
| 11 | SVC-16 | A signed `authorization.removed` for a known open_id disconnects that account (after TikTok confirms the token is dead). A repeat delivery is harmless. A forged, unsigned, stale (>73 h) or wrong-app event changes nothing. A signed event whose token TikTok still accepts changes nothing. TikTok unreachable → the account is held (`needs_relogin`), not deleted. The route always answers 200 | automated | `tests/svc-tiktok-webhook.test.mjs` |
| 12 | D7 | creator-info returns nickname, avatar, privacy options (only `SELF_ONLY` before the audit), the comment/duet/stitch flags, max duration and `canPost`. A dead token → 409 `needs_relogin`. 20/min per creator → 429. Not yours → 404. TikTok's own "too many posts" or "active user cap" → `canPost:false` with "try again later" | automated | `tests/svc-tiktok-connect.test.mjs` |
| 13 | D8 / Phase 5 D5 | The adapter: init with `FILE_UPLOAD` and `post_info` from `options.tiktok`. `publish_id` is saved before any byte. Chunks follow TikTok's rules (single ≤64 MB, else 10 MB chunks with the remainder in the last, `floor(size/chunk)`, `Content-Range`). Status poll → published / processing / failed / cancelled | automated | `tests/tiktok-adapter.test.mjs` (fake TikTok) |
| 14 | SVC-28 | Kill after init, mid-upload and after upload, then re-run. The fake TikTok counts posts that reached a profile: always 1. Re-init only once, and only when TikTok says the earlier upload never completed | automated | same |
| 15 | SVC-27 | At post time the adapter re-queries creator_info. If the privacy is no longer offered, the video is now too long, or it's private-only before the audit with a non-`SELF_ONLY` choice → `awaiting_confirm` ("TikTok settings changed — open and confirm again"), and **init is never called**. No `consented_at` → nothing sent | automated | same |
| 16 | D7 errors / SVC-30 | Every TikTok answer maps to a class: 5xx, network or `internal` → retryable; 429 → rate_limited; `spam_risk_too_many_posts` / `reached_active_user_cap` → quota; `access_token_invalid` → one forced refresh, then auth; banned → account_blocked; `invalid_param` and the media checks → terminal_media; `unaudited_client_can_only_post_to_private_accounts` → failed with "TikTok only allows private accounts until our app's audit is done" | automated | `tests/tiktok-api.test.mjs`, `tests/tiktok-adapter.test.mjs` |
| 17 | SVC-32 / D12 | Log spy over connect, refresh, disconnect, webhook, creator-info and a full post. No access token, refresh token, client secret, open_id, `upload_url` or caption appears in any log, warning, returned `detail` or redirect URL | automated | all six S6 test files |
| 18 | harmless while off | Keys unset → `/api/svc/tiktok/start` answers 503 "TikTok isn't set up yet". The webhook ignores events, the adapter refuses, and no fetch is made. The rejected app's `TIKTOK_CLIENT_KEY/SECRET` are never read | automated | `tests/svc-tiktok-connect.test.mjs` |
| 19 | D2 / SVC-3 | The webhook is reachable with no cookie at all. The other TikTok routes need a creator session (401 without), and a panel cookie doesn't count. Every new creator-zone file passes the import boundary | automated | `tests/svc-proxy.test.mjs` (webhook already public since S1, no proxy edit), `tests/svc-boundary.test.mjs`, `tests/svc-route-isolation.test.mjs`, `tests/svc-tiktok-routes.test.mjs` (real route files) |
| 20 | UI | `/app/accounts` (signed-in creator, keys unset, no database) renders. The shell nav shows Home / Accounts / Settings, and the page explains "TikTok isn't set up yet" without crashing | manual (scripted) | real `next start` build + Playwright screenshot |
| 21 | SVC-40 | Full `npm test`: no new failures against `origin/main`. `npx next build` passes | automated | Evidence below |
| 22 | T1 | Real connect against the TikTok sandbox | manual, owner | **pending**: needs T0/T1 (portal, sandbox keys). Not done by this slice |

## Evidence

(filled in after the build)
