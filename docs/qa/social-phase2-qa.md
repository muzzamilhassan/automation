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
