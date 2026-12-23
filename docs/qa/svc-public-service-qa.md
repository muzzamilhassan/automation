# QA — Quarry Studio public service, the whole service (issue #132)

Spec: `docs/superpowers/specs/2026-12-23-quarry-studio-public-service-design.md` (EARS SVC-1 to SVC-40).
One row per EARS criterion. Each row names the slice that built it, the test files and test names that cover it, and the slice QA row with the evidence. Slice QA files: `docs/qa/svc-s1-qa.md`, `svc-s2-qa.md`, `svc-s3-tenant-data-model-qa.md`, `svc-s4-qa.md`, `svc-s6-qa.md`, `svc-s7-qa.md`, `svc-s8-qa.md`. Owner runbook: `docs/runbooks/tiktok-app-quarry-studio.md`.

**Status rule.**
- **PASS**: every automated test for the criterion passes on `main`, and the slice's real-server or rolled-back Neon check (where it had one) passed.
- **PENDING-OWNER**: part of the criterion can only be shown after an owner step (deploy, an env switch, T0/T1, a real login) that hasn't happened.
- **GAP**: not built yet, or no test.

Criteria that are PASS in code still get one live check on the deployed site; those are listed under "Live checks still to do".

`tests/svc-public-service-qa.test.mjs` keeps this file honest: it checks every SVC-1..40 has exactly one row with a valid status, and that every test file and quoted test name below really exists in that file.

## Summary (2026-12-23, updated after S9 landed at `6de1898a`)

| Status | Count | Criteria |
|---|---|---|
| PASS | 39 | SVC-1 to SVC-37, SVC-39, SVC-40 |
| PENDING-OWNER | 1 | SVC-38 (signed-out `/` → `/welcome` needs `SVC_OPEN=on` and a deploy) |
| GAP | 0 | none (SVC-33 and SVC-34 were GAP at the S10 commit; S9 built them, see `docs/qa/svc-s9-qa.md`) |

Test run for this file: `node --test tests/svc-*.test.mjs tests/social-*.test.mjs tests/tiktok-*.test.mjs` (47 files) → **tests 579, pass 579, fail 0**, before S10's own test was added (see "Evidence").

## Rows

| # | Criterion (plain English) | Slice | Tests (file and test names) | Evidence | Status |
|---|---|---|---|---|---|
| SVC-1 | With only a creator cookie, every panel page sends you to `/login` and every panel API answers 401 | S1 | `tests/svc-route-isolation.test.mjs` "SVC-1: with ONLY a valid qs_svc, every route outside the creator zone"; `tests/svc-proxy.test.mjs` "SVC-1: a qs_svc cookie never opens a panel page or API" | S1 rows 1, 3, 18 (real `next start`) | PASS |
| SVC-2 | With only a panel cookie, every creator page and API is signed out | S1 | `tests/svc-route-isolation.test.mjs` "SVC-2: with ONLY a panel qs_session"; `tests/svc-proxy.test.mjs` "SVC-2: the creator zone decides on qs_svc alone"; `tests/svc-tiktok-routes.test.mjs` "row 19: signed out (or only a panel cookie)" | S1 rows 2, 18; S6 row 19 | PASS |
| SVC-3 | Creator-zone files import only the allowed modules | S1 (kept by S3, S4, S6, S7, S8) | `tests/svc-boundary.test.mjs` "SVC-3: every creator-zone file imports only allowlisted modules" "SVC-3: the checker really catches violations" | S1 rows 4, 17; S4 row 24; S7 row 29 | PASS |
| SVC-4 | Every creator read and write is limited to that creator; another creator's post, video or account is "not found" | S1, S3, S6, S7 | `tests/svc-session.test.mjs` "SVC-4: the creator comes from the session row"; `tests/svc-store-media.test.mjs` "SVC-4: media reads and writes are scoped"; `tests/social-store-tenancy.test.mjs` "SVC-4: creator account reads are scoped"; `tests/svc-posts-routes.test.mjs` "row 26 (SVC-4): GET one"; `tests/svc-tiktok-connect.test.mjs` "row 12 (D7): creator-info" | S1 row 5; S3 row 7 (+ Neon rehearsal 4e); S6 row 12; S7 row 26 | PASS |
| SVC-5 | If the database is down, creator sign-in fails closed (no creator, 503) | S1 | `tests/svc-session.test.mjs` "SVC-5: creator authentication fails closed when the database is unreachable" "D3/SVC-5: no MASTER_KEY"; `tests/svc-proxy.test.mjs` "D2: with no MASTER_KEY every qs_svc fails closed" | S1 rows 6, 18 (real server: signed-in, no DB → 503) | PASS |
| SVC-6 | Panel functions never read or change a creator's account row | S3 | `tests/social-store-tenancy.test.mjs` "SVC-6: listAccounts lists only panel rows" "SVC-6: revokeMetaAccounts revokes every panel Meta row" "SVC-6: pruneUnmappedPages deletes only unmapped panel Pages" "SVC-6: destinationRefs reads channel_destinations only" | S3 row 3 | PASS |
| SVC-7 | First Google sign-in creates one creator row and records the accepted legal version; the next sign-in reuses it | S1 | `tests/svc-session.test.mjs` "SVC-7/SVC-8: createOrGetCreator decides status inside one INSERT" "SVC-7: a verified Google user" | S1 row 7 (+ rolled-back Neon: 22 pass) | PASS |
| SVC-8 | With sign-up closed or the cap reached, a new creator is waitlisted and can't upload, connect or post | S1 (gates in S4, S6, S7) | `tests/svc-session.test.mjs` "SVC-8: with SVC_OPEN unset/off a new creator is waitlisted"; `tests/svc-media.test.mjs` "D3: only an active creator gets a token"; `tests/svc-tiktok-routes.test.mjs` "row 3: the callback sends a waitlisted or suspended creator back"; `tests/svc-session.test.mjs` "D3: requireCreator"; `tests/svc-publisher.test.mjs` "row 6 (SVC-26, SVC-39)" | S1 row 8; S4 row 8; S6 row 3; S7 rows 6, 26 | PASS |
| SVC-9 | More than 5 new sign-ups from one network in an hour are refused | S1 | `tests/svc-session.test.mjs` "SVC-9: a new sign-up over the per-IP-hash limit is refused" | S1 row 9 | PASS |
| SVC-10 | Logout and account deletion end the session; the next request is signed out | S1, S8 | `tests/svc-session.test.mjs` "SVC-10: a revoked session (logout) is unauthenticated on the very next request"; `tests/svc-deletion.test.mjs` "SVC-36: deleting an account signs out" | S1 row 10; S8 row 1 | PASS |
| SVC-11 | Connect TikTok asks for exactly `user.info.basic,video.publish`, with a random state and `disable_auto_auth=1`; a wrong state exchanges nothing | S6 | `tests/svc-tiktok-connect.test.mjs` "row 1 (SVC-11): start" "row 2 (SVC-11): wrong/missing state"; `tests/tiktok-api.test.mjs` "row 1: the authorize URL asks for exactly user.info.basic,video.publish" | S6 rows 1, 2 | PASS |
| SVC-12 | A TikTok account owned by another creator (or the panel) is refused with "owned by other"; nothing is saved | S3, S6 | `tests/svc-tiktok-connect.test.mjs` "row 4 (SVC-12): an account another creator"; `tests/social-store-tenancy.test.mjs` "SVC-12: a creator connects, reconnects" "SVC-12: the panel upsert never takes over a creator-owned row" | S6 row 4; S3 row 4 (+ Neon 4d) | PASS |
| SVC-13 | Tokens are stored only as v2 ciphertext bound to the account row; copied to another row they don't decrypt | S3, S6 | `tests/social-vault-v2.test.mjs` "SVC-13: a v2 ciphertext copied to another row does not decrypt"; `tests/social-store-tenancy.test.mjs` "SVC-13: creator rows take only v2 tokens"; `tests/svc-tiktok-connect.test.mjs` "rows 1, 5: a full connect saves one v2 row bound to its id" | S3 row 1; S6 row 5 | PASS |
| SVC-14 | Token refresh is a compare-and-set: one winner; "needs relogin" only when nobody else rotated the token | S3, S6 | `tests/tiktok-token.test.mjs` "row 7: two concurrent refreshers" "row 8: refresh refused and token_rev unchanged"; `tests/social-store-tenancy.test.mjs` "SVC-14: rotateToken is a compare-and-set on token_rev" | S6 rows 6–8; S3 row 5 | PASS |
| SVC-15 | Disconnect revokes at TikTok, deletes the account row and cancels its posts that never reached TikTok | S3, S6 | `tests/svc-tiktok-connect.test.mjs` "row 9 (SVC-15): disconnect revokes at TikTok"; `tests/social-store-tenancy.test.mjs` "SVC-15: deleteCreatorAccount deletes the row" | S6 row 9 | PASS |
| SVC-16 | TikTok's `authorization.removed` webhook disconnects that account; repeats are harmless | S6 | `tests/svc-tiktok-webhook.test.mjs` "row 11 (SVC-16): a signed authorization.removed" "row 11: forged, unsigned, stale" | S6 row 11 | PASS |
| SVC-17 | Uploads refuse non-videos, files over 100 MB, more than 10 waiting / 30 a month, a full store and a used-up monthly read budget | S3, S4 | `tests/svc-media.test.mjs` "SVC-17: non-video types, a missing size, files over 100 MB" "SVC-17 / N6: 10 waiting videos" "SVC-17: stored bytes + uploads in flight" "SVC-17: at the monthly read budget previews are refused"; `tests/svc-store-media.test.mjs` "SVC-17 Hobby guard: recordBlobRead" | S4 rows 1–7; S3 row 9 | PASS |
| SVC-18 | Videos live at `svc/<creatorId>/<mediaId>.mp4` in the private store; only the owner can preview | S3, S4 | `tests/svc-media.test.mjs` "SVC-18: the browser cannot choose the path or the id" "SVC-18: preview streams only to the owner"; `tests/svc-store-media.test.mjs` "SVC-18: createMedia accepts only the path" | S4 rows 10, 11; S3 row 8 | PASS |
| SVC-19 | The blob is deleted when its last post ends; leftovers go within 24 h; never-scheduled videos after 3 days | S3, S7, S8 | `tests/svc-publisher.test.mjs` "row 14 (SVC-19): the last post of a video ends"; `tests/svc-store-media.test.mjs` "SVC-19: mediaDueForCleanup"; `tests/svc-cleanup.test.mjs` "N2 / D6 / SVC-36: --apply finishes pending deletions" | S7 row 14 (+ Neon: 5 deletes); S8 row 11 | PASS |
| SVC-20 | The composer asks TikTok's creator info every time it opens, shows nickname and avatar; privacy has no default and only TikTok's options | S7 | `tests/svc-compose.test.mjs` "row 19 (SVC-20): the composer fetches creator-info on EVERY open" "rows 20, 21 (SVC-20..22): defaults" | S7 row 19 (+ Playwright 1280/375) | PASS |
| SVC-21 | Comment, Duet and Stitch start unchecked and are greyed out when TikTok says so | S7 (S6 adapter) | `tests/svc-compose.test.mjs` "interactions unchecked and disabled when TikTok says so"; `tests/tiktok-adapter.test.mjs` "row 15: creator says comments/duet/stitch off" | S7 row 20 (+ Playwright) | PASS |
| SVC-22 | Commercial toggle starts off; on with nothing picked blocks Post; Branded content blocks "Only me"; the consent sentence is TikTok's exact text | S7 | `tests/svc-compose.test.mjs` "row 21 (SVC-22): consent line and label follow the commercial choices" "row 21 (SVC-22): commercial on with nothing ticked" "row 21: the consent sentence renders as" | S7 row 21 (+ Playwright) | PASS |
| SVC-23 | A video longer than the account allows is refused before anything goes to TikTok | S6, S7 | `tests/svc-compose.test.mjs` "rows 22, 23: too long for the account"; `tests/tiktok-adapter.test.mjs` "row 15: video longer than max_video_post_duration_sec"; `tests/svc-publisher.test.mjs` "row 9: a video now longer than the account allows" | S7 row 22; S6 row 15 | PASS |
| SVC-24 | Nothing goes to TikTok before Post now / Schedule; consent time is recorded at that press | S3, S7 | `tests/svc-store-media.test.mjs` "SVC-24: confirmPost stores the choices, sets consented_at"; `tests/svc-posts-routes.test.mjs` "row 26: POST makes a draft (nothing sent)"; `tests/svc-publisher.test.mjs` "row 8 (SVC-24): a queued row without consented_at" | S7 rows 8, 24 (+ Playwright: 0 PATCH before the press); S3 row 10 | PASS |
| SVC-25 | The server re-checks every composer choice and answers 422 with a plain reason | S7 | `tests/svc-compose.test.mjs` "row 25 (SVC-25): the server refuses every bad choice"; `tests/svc-posts-routes.test.mjs` "row 25 (SVC-25): PATCH answers 422" | S7 row 25 | PASS |
| SVC-26 | The publisher never posts without consent, for an inactive creator, or to an account another creator owns | S7 | `tests/svc-publisher.test.mjs` "row 6 (SVC-26, SVC-39)" "row 7 (SVC-26): another creator" "row 8 (SVC-24)" | S7 rows 6–8 | PASS |
| SVC-27 | At post time TikTok is asked again; if the privacy is no longer offered or the creator can't post, nothing is posted and the creator confirms again | S6, S7 | `tests/svc-publisher.test.mjs` "row 9 (SVC-27): TikTok no longer offers the chosen privacy"; `tests/tiktok-adapter.test.mjs` "row 15 (SVC-27): privacy no longer offered" | S7 row 9; S6 row 15 | PASS |
| SVC-28 | The TikTok post id is saved before any byte; a killed run never makes a second post | S6, S7 | `tests/svc-publisher.test.mjs` "row 12 (SVC-28): end to end"; `tests/tiktok-adapter.test.mjs` "row 14 (SVC-28): killed after init" | S7 row 12; S6 row 14 | PASS |
| SVC-29 | At most 5 posts per TikTok account per UTC day; at most 3 creator posts per creator per run | S3, S7 | `tests/svc-publisher.test.mjs` "row 10 (SVC-29): 5 posts per TikTok account per UTC day" "row 10 (SVC-29): at most 3 creator rows per creator per run"; `tests/social-store-tenancy.test.mjs` "SVC-29: claimDue takes at most 3 svc rows per creator per run" | S7 row 10 (+ Neon: fairness on real Postgres); S3 row 6 | PASS |
| SVC-30 | TikTok's "unaudited client" answer fails the post with "TikTok only allows private accounts until our app's audit is done" | S6, S7 | `tests/svc-publisher.test.mjs` "row 13: adapter outcomes"; `tests/tiktok-adapter.test.mjs` "row 16: init errors"; `tests/tiktok-api.test.mjs` "row 16: every TikTok answer maps to the D7 error classes" | S7 row 13; S6 row 16 | PASS |
| SVC-31 | While `SVC_PUBLISH` is off, creator posts are held and go out when it's on again | S7 | `tests/svc-publisher.test.mjs` "row 5 (SVC-31): SVC_PUBLISH off" | S7 row 5 | PASS |
| SVC-32 | Public publisher logs show only an 8-character id and the status; no token, upload URL, blob URL, caption, email or open_id anywhere | S6, S7 | `tests/svc-publisher.test.mjs` "row 16 (SVC-32): log spy"; `tests/tiktok-adapter.test.mjs` "row 17 (SVC-32): no outcome carries a token"; `tests/svc-tiktok-connect.test.mjs` "row 17 (D12): no token, secret, open_id or code" | S7 row 16 (+ Neon: 6 real log lines); S6 row 17 | PASS |
| SVC-33 | A pipeline short/clip for a channel with TikTok linked to the operator's account writes one "awaiting confirm" row and sends one phone push with the composer link | S9 | `tests/social-enqueue-tiktok.test.mjs` "ONE awaiting_confirm row, no consent" "ONE ntfy push with the channel, the title and the composer link" "shadow mode never writes a real TikTok row"; `tests/social-tiktok-destination.test.mjs` "POST links the channel"; `tests/social-enqueue-s9-pin.test.mjs` (FB/IG enqueue byte-identical while no TikTok is linked) | `docs/qa/svc-s9-qa.md` rows 1–10, 14–16; rolled-back Neon rehearsal (one row, one push, idempotent repeat). Real post needs T1 | PASS |
| SVC-34 | A pipeline TikTok row posts only after the owner confirms in the composer; unconfirmed after 7 days → cancelled | S9 (S3 store part) | `tests/svc-s9-publisher.test.mjs` "a pipeline TikTok row with no consent goes back to awaiting_confirm"; `tests/social-enqueue-tiktok.test.mjs` "the awaiting_confirm row is never claimed by the publisher"; `tests/social-tiktok-destination.test.mjs` "only pipeline TikTok rows waiting 7 days are cancelled"; `tests/svc-store-media.test.mjs` "D9: confirmPost also confirms the operator" | `docs/qa/svc-s9-qa.md` rows 11–13; rehearsal: 6 days → 0 cancelled, 8 days → 1 `not_confirmed`. The 7-day cancel runs in the daily svc cleanup, so it needs that schedule switched on | PASS |
| SVC-35 | Facebook and Instagram pipeline posting is unchanged | S3, S7 | `tests/social-publisher-pipeline-pin.test.mjs` "SVC-35 pin: a mixed live run" "SVC-35: with the svc wiring present (SVC_PUBLISH off)"; every other `tests/social-*.test.mjs` | S7 rows 1–3; S3 rows 2, 13 | PASS |
| SVC-36 | Delete my account revokes and deletes every account, cancels posts, deletes videos and records, and the creator; leftovers finish within 24 h | S3, S8 | `tests/svc-deletion.test.mjs` "SVC-36: deleting an account signs out" "SVC-36: a failed TikTok revoke does not block deletion"; `tests/svc-cleanup.test.mjs` "N2 / D6 / SVC-36: --apply finishes pending deletions"; `tests/svc-store-media.test.mjs` "SVC-36: deleteCreatorData removes the creator" | S8 rows 1–7, 19 (+ Neon: 41 pass) | PASS |
| SVC-37 | The Meta data-deletion endpoint rejects a bad signature and returns `{url, confirmation_code}` for a good one | S8 | `tests/svc-deletion.test.mjs` "SVC-37: a bad signature is 400" "SVC-37: a Meta user who never became a creator gets" | S8 rows 8–10 (+ real server 400) | PASS |
| SVC-38 | `/welcome` opens signed out at `/`, with visible Privacy, Terms and Data deletion links, all 200 without a session | S1, S2 | `tests/svc-public-site.test.mjs` "SVC-38: the footer links to Privacy, Terms and Data deletion" "SVC-38: every footer link has a real page file"; `tests/svc-proxy.test.mjs` "D2.2: with SVC_OPEN=on a signed-out / goes to the product site /welcome" "D2: svc public paths pass with no cookie at all" | S2 rows 9, 10; S1 rows 18, 19 (local server: every public page 200 signed out). Pending: `SVC_OPEN=on` (T3) and the signed-out check on the deploy | PENDING-OWNER |
| SVC-39 | Only the owner opens `/svc-admin` and suspends; a suspended creator's changes get 403 and their queued posts are held | S7, S8 | `tests/svc-admin.test.mjs` "SVC-39: Suspend" "SVC-39 / D14: /svc-admin and /api/svc-admin are owner-only"; `tests/svc-publisher.test.mjs` "row 6 (SVC-26, SVC-39)"; `tests/svc-session.test.mjs` "D3: requireCreator" | S8 rows 15–18 (+ Neon); S7 row 6 | PASS |
| SVC-40 | Full `npm test` has no new failures against `main`, and `next build` passes | all | whole suite (`npm test`) | "Evidence" below | PASS |

## S10 additions

| # | Check | How | Result |
|---|---|---|---|
| 1 | The demo spec is opt-in: skipped without `SVC_DEMO=1`, outside the default e2e projects, never part of `npm test` | `tests/svc-public-service-qa.test.mjs` + `npx playwright test -c e2e/svc-demo.config.mjs` (no flag) + `npx playwright test -c e2e/playwright.config.mjs --list` | PASS: "1 skipped"; the default config lists 1061 tests in 14 files, none from `svc-demo` |
| 2 | The demo spec never types a password; Google and TikTok wait for the human | source check in the kit test (no `.fill(` on a password, `waitForURL` with the login timeout) | PASS |
| 3 | The demo walks every reviewer step and every composer selector | local rehearsal (`SVC_DEMO_REHEARSAL=1`) on `next start` with keys unset and no database | PASS: 11/11 steps, video recorded (1.1 MB); reached "TikTok isn't set up yet" with Connect disabled; real-only steps (Connect TikTok, upload) skipped |
| 4 | The runbook has no secrets and no email addresses, and names the exact redirect, webhook and scopes | kit test | PASS |
| 5 | This file has one row per SVC criterion, and every test file and test name it cites exists | kit test | PASS |

## Live checks still to do (owner, after deploy)

| Criteria | Check | Runbook step |
|---|---|---|
| SVC-7, SVC-8, SVC-10 | Real Google sign-in on the deploy (operator active; a second account waitlisted while `SVC_OPEN` is off); logout | B (S1 row 15) |
| SVC-11 to SVC-16 | Real connect against the TikTok sandbox; TikTok's consent shows exactly 2 permissions; disconnect; remove the app in TikTok and see the webhook disconnect it | T1, B (S6 row 22) |
| SVC-17 to SVC-19 | A real upload to `quarry-svc-media`, preview, and the blob gone after the post | B (S4 "Not tested here") |
| SVC-20 to SVC-32 | One real private Direct Post through the publisher; "Post now" dispatch with `SVC_DISPATCH_TOKEN` | B, T2 (S7 "Not tested here") |
| SVC-36, SVC-37 | A real account deletion; the Meta Data Deletion URL set in the Meta app | T2 (demo deletes its test account); S8 row 21 |
| SVC-38 | `SVC_OPEN=on`, then signed-out `/`, `/welcome`, `/privacy`, `/terms`, `/data-deletion` all 200 on the deploy | T3 |

## Evidence (2026-12-23)

**svc + social + TikTok tests** on the S10 branch (`origin/main` 541a55e5 plus the S10 files), before S10's own test:

```
node --test tests/svc-*.test.mjs tests/social-*.test.mjs tests/tiktok-*.test.mjs
ℹ tests 579
ℹ pass 579
ℹ fail 0
```

S10's own test: `node --test tests/svc-public-service-qa.test.mjs` → tests 9, pass 9, fail 0 (a mutation check, renaming one cited test name, makes it fail as it should).

**Full suite (SVC-40)**, `npm test`:

| Run | tests | pass | fail | skipped |
|---|---|---|---|---|
| `origin/main` 541a55e5 (before S10) | 4213 | 4199 | 9 | 5 |
| S10 branch | 4222 | 4208 | 9 | 5 |

The 9 failing test names are identical on both (diffed): the factory documentary / "unset = unchanged" EARS tests (5), "both routes re-check owner in-route", "slotPublishISO", "every channel's long-video prompt asks for a storyteller", and "real checkout: bundled ffprobe resolves on this Windows machine". None is a service test. `yt-mcp/schedule-state.json` was changed by the suite and restored, never committed.

**next build**: `npx next build` in `studio/` on the S10 branch, exit 0 (all `/api/svc/**`, `/app/**` and public routes listed). S10 changes no product code.
