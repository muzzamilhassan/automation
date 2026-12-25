# QA — Public service slice S8: deletion, cleanup, Meta callback, operator console (issue #132)

Spec: `docs/superpowers/specs/2026-12-23-quarry-studio-public-service-design.md` (N2 Hobby guards, D6 retention, D10, D11, D12, D14; contracts for `/api/svc/account`, `/api/svc/meta/data-deletion`, `/api/svc-admin/creators`; EARS SVC-36, SVC-37, SVC-39).
The full service QA file belongs to slice S10; this file holds S8's evidence only.

## What S8 adds

- **Delete my account**: `/app/settings` (type DELETE, press the button) → `DELETE /api/svc/account` → `{ok, code}`. Logic in `studio/lib/svc/svc-deletion.mjs`.
- **Daily cleanup**: `scripts/svc-cleanup.mjs` (dry run unless `--apply`) and `.github/workflows/svc-cleanup.yml` (manual run only; the 03:00 UTC schedule line is commented out until the owner switches it on).
- **Meta data-deletion callback**: `POST /api/svc/meta/data-deletion` (signed_request checked with `META_APP_SECRET`).
- **Operator console**: `/svc-admin` (owner only) and `GET/PATCH /api/svc-admin/creators`.

## QA rows

| # | Req | Check (plain English) | Type | How |
|---|---|---|---|---|
| 1 | SVC-36 | Deleting an account signs out every device, cancels posts not yet sent, revokes each TikTok account at TikTok, deletes the accounts, the videos (blobs and rows), the svc posts and their attempts, and the creator row; the answer is `{ok:true, code}` with a 16-character code | automated | `node --test tests/svc-deletion.test.mjs` |
| 2 | SVC-36 | If TikTok's revoke fails, the deletion still goes ahead (sessions, posts, blobs) but keeps that one account row so cleanup can try the revoke again; cleanup's pass is final (the account goes even if TikTok still refuses), so the deletion completes within 24 h | automated | same test file |
| 3 | SVC-36 | If deleting the blobs fails (or `SVC_BLOB_READ_WRITE_TOKEN` is missing while blobs exist), the database rows that point to them are NOT deleted, so no blob is orphaned; cleanup finishes it later | automated | same test file |
| 4 | SVC-36 | Blob deletes use only `SVC_BLOB_READ_WRITE_TOKEN` (passed as `token`), only by stored pathname, only paths of the form `svc/<creatorId>/<mediaId>.mp4`, and never call `list()`; the panel's `BLOB_READ_WRITE_TOKEN` is never read | automated | same test file + source scan of the route and the script |
| 5 | SVC-36 | The confirmation code matches the status page's format (`/data-deletion/status/<code>` accepts it), is the same for a repeated request, and contains no personal data | automated | same test file |
| 6 | SVC-36 | `DELETE /api/svc/account` needs `{confirm:'DELETE'}` (422 otherwise), works for active and waitlisted creators, is 403 for suspended ones, 401 signed out, and clears the session cookie | automated | same test file (handler) + source scan of the route |
| 7 | SVC-36 | The owner's pipeline rows (`origin='pipeline'`, `creator_id` NULL) are never touched by deletion or cleanup | automated + live DB | same test file; Neon rehearsal below |
| 8 | SVC-37 | The Meta endpoint answers 400 for a missing, malformed or wrongly signed `signed_request` (or a non-HMAC-SHA256 algorithm), and for a valid one returns `{url:'https://quarry-studio.vercel.app/data-deletion/status/<code>', confirmation_code:<code>}` | automated | `node --test tests/svc-deletion.test.mjs` |
| 9 | SVC-37 | A Meta user who never became a creator gets a code and a "done" record (nothing stored); a creator-owned Facebook/Instagram row with that user id is deleted; a panel-owned row (creator_id NULL) is left alone | automated | same test file |
| 10 | SVC-37 / D2 | The Meta endpoint is reachable with no session at all (public path, already in `svc-paths.mjs`) | automated | `node --test tests/svc-proxy.test.mjs` + S8 test |
| 11 | N2 / D6 | Cleanup (dry run by default) lists, and with `--apply` deletes: blobs of media deleted by the creator, blobs 24 h after their posts are finished, never-scheduled blobs after 3 days; then marks the rows deleted. It also finishes pending account deletions and removes expired/revoked creator sessions | automated | `node --test tests/svc-cleanup.test.mjs` |
| 12 | N2 / D12 | Cleanup logs only counts and 8-character id prefixes, never email, name, open_id or blob paths | automated | same test file (log spy) |
| 13 | N2 | Cleanup with no `DATABASE_URL`, no `SVC_BLOB_READ_WRITE_TOKEN` or no `MASTER_KEY` (tokens unreadable → a revoke would be skipped) prints a notice and exits 0; with svc tables not created yet it says so and exits 0 without creating anything | automated | same test file (runs the real script) |
| 14 | N2 | `svc-cleanup.yml` has `workflow_dispatch`, the 03:00 UTC schedule line commented out, read-only permissions, and passes only the svc secrets | automated | same test file (source scan) |
| 15 | SVC-39 / D14 | `/svc-admin` and `/api/svc-admin/*` are owner-only in `route-roles.js` (staff and clients get 403/redirect), outside the creator zone; the API re-checks the owner role itself; the panel's Settings list (command palette, breadcrumbs — not the sidebar) has one owner-only `/svc-admin` entry | automated | `node --test tests/svc-admin.test.mjs`, `tests/route-roles.test.mjs`, `tests/svc-route-isolation.test.mjs` |
| 16 | D14 | The console lists creators (id, email, status, created, last seen, accounts count, media count) and never tokens, Google ids or videos; with svc tables not created yet it shows an empty list | automated | `tests/svc-admin.test.mjs` |
| 17 | SVC-39 | Suspend: status → suspended, every session revoked, queued svc posts held (`creator_suspended`). Reactivate: back to active, those held posts queued again. Approve: waitlisted → active. The operator's own row can't be suspended; a deleting row can't be changed. Every change is audited as `svc:<id>` | automated | `tests/svc-admin.test.mjs` |
| 18 | SVC-39 | A suspended creator's mutations answer 403 (existing `requireCreator`) | automated | `tests/svc-session.test.mjs` (S1) + S8 account handler test |
| 19 | SVC-36 | Rolled-back Neon rehearsal: temp creator + session + TikTok account + media + svc post → deletion flow → everything gone, pipeline rows unchanged, transaction rolled back | manual (scripted) | scratchpad rehearsal script, see Evidence |
| 20 | SVC-40 | Full `npm test`: no new failures against main; `next build` passes | automated | see Evidence |
| 21 | D11 | Real deletion on the deployed site, and the Meta Data Deletion URL set in the Meta app | manual, owner | after deploy; see "Owner steps" |

## Results (23 Dec 2026)

| # | Result | Evidence |
|---|---|---|
| 1 | PASS | `tests/svc-deletion.test.mjs` (20 tests) + Neon rehearsal "A deleted … nothing of A left" |
| 2 | PASS | unit test "a failed TikTok revoke does not block deletion …"; rehearsal steps for creator C (pending revoke → cleanup final pass finished it) |
| 3 | PASS | unit test "blob delete failure (or no SVC_BLOB_READ_WRITE_TOKEN) keeps every row …" |
| 4 | PASS | unit tests + source scans; rehearsal: one Blob call, the svc token, exactly the creator's `svc/<creator>/<media>.mp4` |
| 5 | PASS | unit test "the confirmation code fits the status page …"; real server: `/data-deletion/status/ABCDEFGH12345678` → 200 |
| 6 | PASS | unit + source tests; real server: `DELETE /api/svc/account` with no session → 401 `{"error":"sign in at /app/sign-in"}`; `/app/settings` with no session → 307 to `/app/sign-in?next=%2Fapp%2Fsettings` |
| 7 | PASS | unit tests (pipeline rows unchanged); rehearsal: pipeline publications (41) and panel accounts (9) unchanged by count and md5 digest after every step |
| 8 | PASS | unit tests; real server: bad signature → 400 `{"error":"bad signed_request"}`; rehearsal: valid → 200 `{url, confirmation_code}` |
| 9 | PASS | unit tests; rehearsal: unknown Meta user → code + `done` record; a live panel Facebook id → 200 and the row is NOT deleted |
| 10 | PASS | `tests/svc-proxy.test.mjs`; real server with the panel gate on (`STUDIO_PASSWORD` set) and no cookie: the Meta route answered its own handler (400 for a bad signature, 503 for a valid one with no database), never 401 or a redirect |
| 11 | PASS | `tests/svc-cleanup.test.mjs`; rehearsal: dry run deleted nothing, `--apply` finished C, deleted B's never-scheduled 4-day-old blob, removed the dead session, 0 errors |
| 12 | PASS | unit log spy; rehearsal log check (no `@`, no `svc/`, no full uuid) |
| 13 | PASS | the test runs the real script three times (no DB URL / no Blob token / no MASTER_KEY) → notice, exit 0 |
| 14 | PASS | source scan test |
| 15 | PASS | `tests/svc-admin.test.mjs`, `tests/route-roles.test.mjs`, `tests/svc-route-isolation.test.mjs`; real server with the gate on: `/svc-admin` → 307 `/login?next=%2Fsvc-admin`; `GET`/`PATCH /api/svc-admin/creators` with no session or a creator cookie → 401 `locked — sign in at /login first` |
| 16 | PASS | unit tests; rehearsal: console list ran on the real tables, A listed with 1 account / 1 video and no token or Google-id fields |
| 17 | PASS | unit tests; rehearsal: Suspend → 2 sessions out, 1 post held (`creator_suspended`), B untouched; Reactivate → post queued; Approve → active; operator Suspend → 409; unknown → 404; 3 audits `svc:<id>` |
| 18 | PASS | `tests/svc-session.test.mjs` (S1) + rehearsal "a suspended creator cannot start deletion" |
| 19 | PASS | rehearsal below: 41 pass, 0 fail, rolled back |
| 20 | PASS | full suite and `next build` below |
| 21 | NOT RUN | owner step after deploy |

## Evidence

### Test files

```
node --test tests/svc-deletion.test.mjs tests/svc-cleanup.test.mjs tests/svc-admin.test.mjs tests/route-roles.test.mjs \
  tests/svc-route-isolation.test.mjs tests/svc-proxy.test.mjs tests/svc-session.test.mjs
ℹ tests 91
ℹ pass 91
ℹ fail 0
```

### Full suite, branch vs main (row 20)

Before the rebase: branch 3983 tests, 3971 pass, 9 fail; origin/main fb22be31: 4013 tests, 3999 pass, 9 fail. The 9 failing tests have identical names on both (factory documentary EARS ×6, storyteller prompt, owner re-check route, ffprobe on this PC); none is in S8's files. After the rebase on fb22be31: 4051 tests, 4037 pass, 9 fail — the same 9 names as main (4013 + 38 S8 tests).

### `next build` (row 20)

`npx next build` in `studio/`: exit 0; `/api/svc-admin/creators`, `/api/svc/account`, `/api/svc/meta/data-deletion` (dynamic), `/app/settings`, `/svc-admin` built.

### Neon rehearsal (rows 1–4, 7, 9, 11, 16, 17, 19): one transaction on live Neon, rolled back

Script in the session scratchpad (`s8-rehearsal.mjs`). Live Neon from `.env` (the URL is never printed); `statement_timeout` 15 s, `lock_timeout` 5 s. A fake TikTok revoke and a fake Blob delete (no real Blob or TikTok call); a throwaway `MASTER_KEY` and Meta secret in that process only. Three temp creators: A (deleted cleanly), B (bystander), C (TikTok refuses the revoke), plus a temp operator.

```
before: svc_creators=null svc_sessions=null svc_media=null svc_deletion_requests=null
PASS svc ensureSchema
PASS media ensureSchema
pipeline rows: publications=41 accounts=9
PASS console list runs on real tables
PASS temp creators active
PASS sessions created
PASS creator TikTok accounts (v2 tokens)
PASS media rows
PASS queued svc posts
PASS an attempt row on A's post
PASS console lists A with 1 account and 1 video, no token fields
PASS Suspend: 200, 2 sessions signed out, 1 queued post held
PASS Suspend: the post is held (creator_suspended)
PASS Suspend: B's post untouched
PASS a suspended creator cannot start deletion
PASS Reactivate: 200, the held post back in the queue
PASS Approve: waitlisted → active
PASS the operator row cannot be suspended (409)
PASS unknown creator → 404
PASS every change audited as svc:<id>
PASS A deleted: {ok, code (16 A-Z0-9), finished}
PASS revoke called once with the decrypted token
PASS Blob delete: one call, the svc token, exactly A's pathname
PASS nothing of A left (creator, sessions, accounts, media, posts, attempts)
PASS deletion record: done, source creator, no PII columns
PASS B untouched (creator, account, media, queued post)
PASS a repeat is a clean not_allowed
PASS C: revoke refused → ok, not finished, pending revoke
PASS C: status deleting, sessions revoked, post cancelled, account kept
PASS C: deletion record received
PASS cleanup dry run: counts 1 deletion, 1 due blob (+C's), 1 dead session, deletes nothing
PASS cleanup --apply: C finished on the final pass, B's blob deleted, dead session removed, 0 errors
PASS C gone; its record done
PASS B's media row kept as deleted (30-day count), B still active
PASS cleanup logs: no email, no full id, no blob path
PASS Meta: unknown user → 200 {url, confirmation_code}
PASS Meta: its record is done (nothing stored)
PASS Meta: a panel-owned Facebook id → 200, the row is NOT deleted
PASS Meta: a wrong signature → 400
PASS pipeline publications and accounts unchanged (count + digest)
PASS no store warnings
after rollback: svc_creators=null svc_sessions=null svc_media=null svc_deletion_requests=null
PASS rolled back: table presence as before
41 pass, 0 fail
```

The first try stopped at a NOT NULL on `svc_sessions.last_used` (the script set it to NULL to fake an old session; the column can never be NULL, so the cleanup statement needs no COALESCE). The transaction rolled back; the script was fixed and re-run as above.

### Real server (rows 5, 6, 8, 10, 15)

`next start` on the build, no database, `STUDIO_PASSWORD`/`META_APP_SECRET`/`MASTER_KEY` set to throwaway local values:

```
POST /api/svc/meta/data-deletion (valid signature, no session) → 503 {"error":"Quarry Studio cannot reach its database right now. Try again later."}
POST /api/svc/meta/data-deletion (bad signature)               → 400 {"error":"bad signed_request"}
DELETE /api/svc/account (no session)                            → 401 {"error":"sign in at /app/sign-in"}
GET /api/svc-admin/creators (no session)                        → 401 {"error":"locked — sign in at /login first"}
PATCH /api/svc-admin/creators (no session)                      → 401
GET /api/svc-admin/creators (creator cookie qs_svc only)        → 401
GET /svc-admin (no session)                                     → 307 /login?next=%2Fsvc-admin
GET /app/settings (no session)                                  → 307 /app/sign-in?next=%2Fapp%2Fsettings
GET /data-deletion/status/ABCDEFGH12345678                      → 200
```

## Owner steps (row 21, after a deploy)

1. Meta app → Settings → Basic → **Data Deletion Request URL** = `https://quarry-studio.vercel.app/api/svc/meta/data-deletion` (callback type). Vercel needs `META_APP_SECRET` (already used by the panel's Meta connect) — without it the endpoint answers 503.
2. GitHub secret `SVC_BLOB_READ_WRITE_TOKEN` (same value as Vercel); later `SVC_TIKTOK_CLIENT_KEY` / `SVC_TIKTOK_CLIENT_SECRET`. `DATABASE_URL` and `MASTER_KEY` already exist.
3. Run "🧹 svc cleanup" by hand once (mode dry), then uncomment the two `schedule` lines in `.github/workflows/svc-cleanup.yml`.
4. A real delete on the deployed site with a test Google account.

## Every 6 hours from outside GitHub (25 Dec 2026, SVC-19 / SVC-36)

GitHub starts this repo’s daily schedules 6–7 h late, so a leftover video could outlive the 24 h the privacy policy promises. WHEN it is 03:20, 09:20, 15:20 or 21:20 UTC, cron-job.org SHALL start `svc-cleanup.yml` with `mode=apply`. GitHub’s own daily schedule stays as a backup.

| Check | Expected | Result |
|---|---|---|
| `node --test tests/setup-cronjob-cleanup.test.mjs` | right workflow, `mode=apply`, 4 times a day, token hidden | PASS (5 of 5) |
| `node scripts/setup-cronjob.mjs --cleanup --history` after the first firing | HTTP 204, and a green “🧹 svc cleanup” run in GitHub that says `APPLY done … errors=0` | to check after the first firing |
