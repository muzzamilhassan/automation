# QA — Public service slice S1: identity and zone (issue #132)

Spec: `docs/superpowers/specs/2026-12-23-quarry-studio-public-service-design.md` (D1, D2, D3; data model `svc_creators`, `svc_sessions`).
The full service QA file (`docs/qa/svc-public-service-qa.md`) belongs to slice S10; this file holds S1's evidence only.

## What S1 adds

- A second, separate front door in `studio/proxy.js` for the creator zone (`/app`, `/app/*`, `/api/svc/*`). It honours only the `qs_svc` cookie. Panel routes keep honouring only `qs_session`.
- Creator identity: `svc_creators` + `svc_sessions` (Neon), the `qs_svc` cookie (own HMAC key domain from `MASTER_KEY`), and a creator Google sign-in separate from the panel's invited-only one.
- Pages `/app/sign-in` and `/app` (empty "My posts"); routes `/api/svc/auth/google/{start,callback}`, `/api/svc/logout`, `/api/svc/me`.
- Everything is off by default: with `SVC_OPEN` unset, new creators are waitlisted, the sign-in page says sign-up is closed, and the signed-out home `/` still goes to `/login`.

## QA rows

| # | Req | Check (plain English) | Type | How |
|---|---|---|---|---|
| 1 | SVC-1 | With only a valid creator cookie, every real route file outside the creator zone and the public lists answers 401 (API) or sends you to `/login` (page) | automated | `node --test tests/svc-route-isolation.test.mjs` (enumerates every `studio/app/**/route.js` and `page.js`) and `tests/svc-proxy.test.mjs` |
| 2 | SVC-2 | With only a panel cookie (owner, staff or client), every creator-zone route is signed out (401 / `/app/sign-in?next=`); with both cookies the creator zone decides on `qs_svc` alone | automated | same two tests |
| 3 | SVC-1/2 | Every panel route answers exactly as before S1 for 7 cookie mixes (none, creator, owner, staff, client, owner+creator, forged), with the dev bypass on and off; with `SVC_OPEN=on` the only change is a signed-out `/` → `/welcome` | automated | `tests/svc-route-isolation.test.mjs` "parity" tests against `tests/fixtures/proxy-pre-svc.js` (frozen copy of the old proxy) |
| 4 | SVC-3 | Creator-zone files import only the D1.3 allowlist; the checker itself catches 8 kinds of violation | automated | `node --test tests/svc-boundary.test.mjs` |
| 5 | SVC-4 (S1 part) | The creator always comes from the session row; a validly signed cookie naming another creator is refused; a `?creator=` in the request is ignored; malformed hashes/ids never reach SQL | automated | `tests/svc-session.test.mjs` |
| 6 | SVC-5 | Creator auth fails closed: database down → no creator (503 from routes, `unavailable` at sign-in, no cookie); no `MASTER_KEY` → every cookie invalid | automated | `tests/svc-session.test.mjs`, `tests/svc-proxy.test.mjs` |
| 7 | SVC-7 | First verified Google sign-in creates one `svc_creators` row with the accepted legal version; the second reuses it; only the token's SHA-256 is stored | automated + live DB | `tests/svc-session.test.mjs`; Neon check below |
| 8 | SVC-8 | `SVC_OPEN` unset/off or the cap reached → new creator `waitlisted` (403 on everything but `/api/svc/me`); the operator email is always `active` | automated + live DB | `tests/svc-session.test.mjs`; Neon check below |
| 9 | SVC-9 | More than 5 new sign-ups per IP hash per hour → `signup_limited`, nothing saved; the IP is hashed with `SVC_IP_SALT`; returning creators are not throttled | automated | `tests/svc-session.test.mjs` |
| 10 | SVC-10 (logout part) | Logout revokes this device's session row; the next request is unauthenticated; other devices stay signed in; `revokeCreatorSessions` signs out every device | automated + live DB | `tests/svc-session.test.mjs`; Neon check below |
| 11 | D3 | Creator Google start asks for `openid email profile` only, redirect `/api/svc/auth/google/callback`, state cookie `qs_svc_gstate` (HttpOnly, Secure, 10 min, Path `/api/svc/auth/google`); a missing/mismatched state calls Google zero times; unverified email or another client's token → `google_failed` | automated | `tests/svc-session.test.mjs` |
| 12 | D2 | Public creator paths open with no cookie: `/welcome`, `/privacy`, `/terms`, `/data-deletion`, `/data-deletion/status/<code>`, `/app/sign-in`, the Google start/callback, TikTok webhook, Meta data-deletion, and `SVC_VERIFY_FILES` signature files (only single top-level `.txt` names) | automated | `tests/svc-proxy.test.mjs` |
| 13 | D2 | The panel AppShell never mounts on creator or public pages (`isBarePath`) | automated | `tests/svc-proxy.test.mjs` |
| 14 | SVC-40 | Full `npm test`: no new failures against main; `next build` passes | automated | see Evidence |
| 15 | D3 | Real Google sign-in on the deployed site, after the owner deploys (G1 done) | manual, owner | open `/app/sign-in`, tick the box, Continue with Google; expect `/app?waitlisted=1` while `SVC_OPEN` is off, unless you sign in with `SVC_OPERATOR_EMAIL` |
| 16 | D2 / S2 rule | Creator pages (`/app`, `/app/*`) and the S2 public pages are bare pages, never panel menu items, and no panel menu item points into `/app` | automated | `node --test tests/nav-ia.test.mjs` |
| 17 | SVC-3 | The import-boundary check also judges lazy imports by what they destructure (S3's `const { adaptPostgres } = await import('../provider-routing.js')` passes; a bare lazy import of provider-routing fails) | automated | `node --test tests/svc-boundary.test.mjs` |
| 18 | SVC-1/2, D2, SVC-5 | On a real `next start` build (throwaway `STUDIO_PASSWORD`/`MASTER_KEY`, no database): every public page answers 200 with no cookie, with only `qs_svc` and with only `qs_session`; `/app` and `/api/svc/me` are signed out for no cookie and for a panel cookie; a valid `qs_svc` with no database is 503 (fail closed); panel pages and APIs with only `qs_svc` go to `/login` / 401; signed-out `/` → `/login` while `SVC_OPEN` is unset | manual (scripted) | scratchpad `svc-s1-smoke.mjs` against `localhost:3456` |
| 19 | D2 | In a real browser, signed out, the 5 public pages and `/app/sign-in` stay on their URL and call no panel API (`/api/me`, `/api/brands`, `/api/overview`): the panel AppShell does not mount | manual (scripted) | Playwright, 1366×900 |

### Decision kept: signed-out `/` follows `SVC_OPEN`

Spec D2.2 says a signed-out `/` shows the product site. S1 does that only once `SVC_OPEN=on`; while it is unset or `off`, a signed-out `/` still goes to `/login`, so the live panel's front door is unchanged until the owner opens sign-up. `/welcome` and the legal pages are public either way. It is a redirect (307 → `/welcome`), not a rewrite: under a rewrite the browser path stays `/`, `isBarePath('/')` is false, and the panel AppShell would mount and bounce visitors to `/login`. If the owner wants `/` to show the product site before sign-up opens (for example for TikTok's reviewers), remove the `isSvcOpen()` condition in `studio/proxy.js` and update the two `SVC_OPEN` tests.

## Evidence (2026-12-23)

| # | Result | Evidence |
|---|---|---|
| 1, 2, 3 | PASS | `tests/svc-route-isolation.test.mjs` + `tests/svc-proxy.test.mjs`: 6/6 and 17/17 pass (enumerates every real `route.js` and `page.js`; >500 parity comparisons against the frozen pre-S1 proxy) |
| 4, 17 | PASS | `tests/svc-boundary.test.mjs`: 2/2 pass. RED first after rebasing on S3: `lib\svc\svc-store-media.mjs: ../provider-routing.js (provider-routing: only { adaptPostgres } may be imported)` |
| 5, 6, 9, 11 | PASS | `tests/svc-session.test.mjs`: 23/23 pass |
| 7, 8, 10 | PASS | unit tests above + Neon check below (22 pass, 0 fail, rolled back) |
| 12, 13 | PASS | `tests/svc-proxy.test.mjs` + rows 18, 19 |
| 14 | PASS | full suite below; `cd studio && npx next build` exit 0 on the final rebased branch (`/app` ○, `/app/sign-in` ƒ, `/api/svc/{auth/google/start,auth/google/callback,logout,me}` ƒ, S2 pages present) |
| 15 | PENDING (owner) | needs a deploy; not done by this slice |
| 16 | PASS | `tests/nav-ia.test.mjs` 14/14. RED first: `/app has no menu/palette entry and no redirect` |
| 18 | PASS | 27/27 checks, output below |
| 19 | PASS | 6/6: `stayed=true panelApiCalls=[]` on `/welcome`, `/privacy`, `/terms`, `/data-deletion`, `/data-deletion/status/ABCD1234EFGH5678`, `/app/sign-in` |

### Full suite (SVC-40), branch vs `origin/main` `a003e62f`

| Run | tests | pass | fail |
|---|---|---|---|
| `origin/main` `a003e62f` (clean export) | 3896 | 3884 | 9 |
| S1 branch rebased on it | 3945 | 3933 | 9 |

The 9 failures are the same tests on both, so S1 adds none (all fail on main too, unrelated to the service):

- 7 `EARS:` factory / schedule tests (factory documentary Shorts phase, gated generated channel doc script, owner re-check on two routes, engine plan time, three "unset = unchanged" factory tests);
- `every channel's long-video prompt asks for a storyteller, not an article`;
- `real checkout: bundled ffprobe resolves on this Windows machine`.

Two branch-only failures were found and fixed test-first on the way:

- `root-manifest-imports`: the S1 proxy tests reach `'next/server'`, which the test hooks replace with a stub. The hooks now export `STUBBED_SPECIFIERS` and the guard skips exactly those (self-check added).
- `svc-boundary` SVC-3 after S3 landed (row 17).

### Neon (rows 7, 8, 10): every S1 SQL statement once, inside ONE transaction that was rolled back

Run against the live Neon from `.env` (the URL is never printed). `statement_timeout` 15 s, `lock_timeout` 5 s. Only the new `svc_*` tables were touched; they did not exist before and do not exist after.

```
before: svc_creators=null svc_sessions=null
PASS ensureSchema
PASS new creator, sign-up open → active, created, legal version saved
PASS second sign-in reuses the row and records the new legal version
PASS sign-up closed (SVC_OPEN off) → waitlisted
PASS cap reached → waitlisted
PASS operator is active even when closed and at the cap
PASS returning operator reuses its row
PASS a second operator is refused by the unique index — constraint
PASS creatorByGoogleSub
PASS creatorByGoogleSub unknown → null
PASS getCreator
PASS getCreator with a non-uuid never reaches SQL → null
PASS createSession (two devices)
PASS only the SHA-256 of the token is stored
PASS sessionByTokenHash joins the creator
PASS touchSession
PASS revokeSession signs out this device only
PASS revokeCreatorSessions signs out every device
PASS setCreatorStatus
PASS setCreatorStatus refuses an unknown status
PASS deleting a creator cascades to its sessions
PASS no store warnings
after rollback: svc_creators=null svc_sessions=null
22 pass, 0 fail
```

The tables do not exist in Neon yet; the first creator request creates them (`CREATE … IF NOT EXISTS`, additive only). S3's `svc-store-media.mjs` waits for `svc_creators` before it makes its own tables.

### Real server (row 18)

```
-- public pages, signed out
PASS no cookie  /welcome                             200
PASS no cookie  /privacy                             200
PASS no cookie  /terms                               200
PASS no cookie  /data-deletion                       200
PASS no cookie  /data-deletion/status/ABCD1234EFGH5678 200
PASS no cookie  /app/sign-in                         200
-- public pages with only a creator cookie / only a panel cookie
PASS qs_svc     /welcome                             200
PASS qs_session /welcome                             200
PASS qs_svc     /privacy                             200
PASS qs_session /privacy                             200
PASS qs_svc     /terms                               200
PASS qs_session /terms                               200
PASS qs_svc     /data-deletion                       200
PASS qs_session /data-deletion                       200
-- creator zone
PASS no cookie  /app                                 307 → /app/sign-in?next=%2Fapp
PASS no cookie  /api/svc/me                          401
PASS qs_session /app                                 307 → /app/sign-in?next=%2Fapp
PASS qs_session /api/svc/me                          401
PASS qs_svc     /api/svc/me                          503
PASS no cookie  /api/svc/auth/google/start?accept=2026-12-23 503
-- panel with only a creator cookie
PASS qs_svc     /                                    307 → /login?next=%2F
PASS qs_svc     /settings                            307 → /login?next=%2Fsettings
PASS qs_svc     /channels                            307 → /login?next=%2Fchannels
PASS qs_svc     /api/me                              401
PASS qs_svc     /api/settings                        401
PASS qs_svc     /api/accounts                        401
-- signed-out / while SVC_OPEN is unset
PASS no cookie  /                                    307 → /login?next=%2F
all pass
```
