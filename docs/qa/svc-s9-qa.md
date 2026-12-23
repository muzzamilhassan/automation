# QA: public service slice S9, TikTok for the owner's own channels (pipeline confirm) (issue #132)

Spec: `docs/superpowers/specs/2026-12-23-quarry-studio-public-service-design.md` (D8, D9, D12; EARS SVC-33, SVC-34, SVC-35, SVC-40; build slice S9).
Notes taken from: `docs/qa/svc-s7-qa.md` (pipeline TikTok rows take the pipeline checks; the composer already confirms `awaiting_confirm` rows) and `docs/qa/svc-s6-qa.md` (the TikTok connect).
The full service QA file belongs to slice S10. This file holds only S9's evidence.

## What S9 adds

- **Distribution card, TikTok picker** (owner only): lists the TikTok accounts the owner connected at `/app` (the operator's svc creator). Choosing one links the channel's TikTok destination (`social_account_id`, `account_ref` = the account's open_id, switched on). "Not posting to TikTok" clears it and switches it off.
- **Enqueue** (`lib/social/enqueue.mjs`): in `SOCIAL_V2=live`, a Short/clip for a channel whose TikTok destination is switched on and linked to a connected operator account gets ONE real row, `origin='pipeline'`, `creator_id` = the account's creator, `status='awaiting_confirm'`, no consent, the TikTok caption, scheduled at the YouTube go-public time, plus ONE ntfy push with the composer link. Nothing posts until the owner confirms in the composer.
- **7-day cancel** (`scripts/svc-cleanup.mjs`): pipeline TikTok rows still waiting after 7 days → `cancelled` (`not_confirmed`).
- **Small fixes**: a TikTok reconnect releases posts held for `auth` (S6); the auth alert for a pipeline TikTok row speaks TikTok (Meta wording unchanged); the publisher's pipeline path refuses a TikTok row whose account belongs to someone else, or that has no consent.

## QA rows

| # | Req | Check (plain English) | Type | How |
|---|---|---|---|---|
| 1 | SVC-35 | **Pinned before any change**: with no TikTok destination linked, enqueue returns the same result, logs the same lines, sends the same SQL with the same values in the same order and writes the same rows — off, shadow, live clip/short/documentary, Facebook switched off, Facebook needing a reconnect, a repeat enqueue | automated | `tests/social-enqueue-s9-pin.test.mjs` + `tests/fixtures/social-enqueue-s9-pin.json` (recorded on the unchanged code) |
| 2 | SVC-35 | **Pinned**: the TikTok shapes that can exist before the owner uses the picker change nothing — a TikTok destination row unlinked, switched on without an account, linked but off, linked + on but needing a reconnect, shadow mode, and a TikTok handle in the channel list (shadow row, as today) | automated | same pin test |
| 3 | SVC-35 | Every existing `social-*` test still passes (Facebook/Instagram enqueue and posting, the S7 publisher pin) | automated | `node --test tests/social-*.test.mjs` |
| 4 | SVC-33 | Live + a clip (or Short) + TikTok switched on and linked to a connected operator account → exactly one TikTok row: `awaiting_confirm`, `origin='pipeline'`, `creator_id` = the account's creator, `consented_at` empty, `options.shadow=false`, linked account, `account_ref` = open_id, scheduled at the go-public time, archive clip as the source, caption by TikTok rules. Facebook and Instagram rows in the same call are exactly as without TikTok | automated | `tests/social-enqueue-tiktok.test.mjs` |
| 5 | SVC-33 | One ntfy push to the owner: the channel, the video title and the link `https://quarry-studio.vercel.app/app/compose/<publicationId>`. A repeat enqueue of the same video makes no second row and no second push. A failing or hanging push never fails or delays enqueue beyond its bound | automated | enqueue-tiktok test |
| 6 | SVC-33 | No TikTok row (and no push) for a documentary, in shadow mode, when the account needs reconnecting, or when the linked account is not a creator's (a panel row) | automated | enqueue-tiktok test |
| 7 | D12 | The enqueue log line and the push title carry no open_id, caption or email; the push goes only to the owner's `NTFY_TOPIC` | automated | enqueue-tiktok test (log spy) |
| 8 | D9 | `caption.mjs` with `{platform:'tiktok'}`: the title once, no YouTube lines or `#shorts`, no web links, at most 2,200 characters. Facebook and Instagram captions unchanged | automated | `tests/social-caption.test.mjs` (existing, unchanged) + enqueue-tiktok test |
| 9 | SVC-34 | An `awaiting_confirm` row is never claimed by the publisher, so it never posts before the owner confirms | automated | enqueue-tiktok test (claimDue over the written row) |
| 10 | SVC-34 | After the composer confirms (`confirmPost`), the row is queued with `consented_at` set. The publisher's pipeline path then refuses a TikTok row with no consent (back to `awaiting_confirm`, no attempt used) or whose account's creator differs (`failed`, `tenant_mismatch`); with the TikTok keys unset it stays `held` (`no_adapter`) and nothing is sent | automated | `tests/svc-s9-publisher.test.mjs` |
| 11 | SVC-34 | The daily svc cleanup cancels pipeline TikTok rows that waited 7 days (`cancelled`, `not_confirmed`) — only `platform='tiktok'`, `origin='pipeline'`, `awaiting_confirm`, not yet at TikTok. A row waiting 6 days, a creator's own row, Facebook/Instagram rows and queued rows are untouched. The dry run only counts. It runs even before the Blob token / MASTER_KEY secrets exist | automated | `tests/svc-s9-cleanup.test.mjs` |
| 12 | S6 fix | A TikTok reconnect puts the account's posts held for `auth` (or `account_disconnected`) back in the queue; a failed connect releases nothing | automated | `tests/svc-tiktok-connect.test.mjs` (new case) |
| 13 | S7 fix | The auth alert for a pipeline TikTok row says TikTok (title, explanation, what to do). The Facebook and Instagram alert texts are byte-identical to before | automated | `tests/svc-s9-publisher.test.mjs` + S7 pin |
| 14 | D9 | Picker API `GET /api/social/destinations?slug=`: owner only (staff/client 403, signed out 401); lists only the operator's TikTok accounts with name and status — never the open_id or another creator's account; says plainly when the owner has not signed in at `/app` yet | automated | `tests/social-tiktok-destination.test.mjs` |
| 15 | D9 | Picker API `POST {slug, platform:'tiktok', accountId}`: links the destination (account id, `account_ref` = open_id from the database, switched on); `accountId:null` clears it and switches it off; another creator's account or a panel account → 404 and nothing changes; an account needing reconnecting → 409; bad input → 400; audited. The Facebook/Instagram switch (`{slug, platform, enabled}`) is unchanged | automated | destination test |
| 16 | UI | The Distribution card shows the TikTok picker to the owner only, with the operator's accounts; choosing and clearing call the API and the card reloads; it fits at 1440 and 375 px with no page errors and no horizontal scroll | manual (scripted) | Playwright on `next start` |
| 17 | D9 | Distribution card and My posts reasons for TikTok rows in TikTok words (`not_confirmed`, `auth`) | automated | destination test + `tests/svc-compose.test.mjs` |
| 18 | Safety | With `SVC_OPEN=off`, `SVC_PUBLISH=off` and the TikTok keys unset, nothing reaches TikTok: enqueue only writes rows that wait for the owner, and a confirmed row is held `no_adapter` | automated | rows 9–10 |
| 19 | SVC-33/34 | Rolled-back Neon rehearsal: temp operator creator + temp TikTok account + temp TikTok destination on a test channel slug, enqueue a fake verified clip → the `awaiting_confirm` row; the 7-day cancel; the owner's existing rows untouched (digest before = after); everything rolled back | manual (scripted) | rehearsal script, run away from :10/:30/:50 |
| 20 | SVC-40 | Full `npm test`: no new failures against main; `next build` succeeds | automated | `npm test` on the branch and on origin/main; `npx next build` |
| 21 | D9 | The composer's preview of the archive clip | gap | documented below |

## Evidence

(filled in after the build)
