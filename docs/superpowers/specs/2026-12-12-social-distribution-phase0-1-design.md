# Social distribution — Phase 0 + Phase 1 design (Facebook first)

*2026-12-12 · Design only — no code written yet. Owner approval required before the issue is created and building starts.*
*Research basis: [research/social-distribution-fb-ig-tiktok-2026-12-12.md](../../../research/social-distribution-fb-ig-tiktok-2026-12-12.md).*

## Owner decisions recorded (2026-12-12)

1. Social platforms are back in scope (lifts the 2026-10-23 "YouTube-only" pause, **for the new path only** — the old scripts stay paused).
2. Meta app mode: unknown to the owner → checked read-only below; the remaining unknown is settled in Phase 0.
3. Order: the recommendation — **Phase 0 → 1 → Facebook → Instagram → analytics → TikTok.**
4. TikTok: the owner will submit the app for audit with complete materials (Phase 5; not in this spec).
5. Studio production URL: **https://quarry-studio.vercel.app** (repo: `studio/app/settings/page.js:311`, QA docs) → OAuth redirects in Phase 2 live there.
6. Platform variants (`fb-variant.mjs` intro/end cards, speed-up) and long-documentary policy: **deferred until Facebook is wired.** Phase 0/1 keep today's variant behaviour unchanged.

## Verified current state (read-only check, 2026-12-12)

Inspected with the `.env` credentials; no token values were printed or stored.

| Fact | Value |
|---|---|
| Meta app | "autopost", category **Business**, privacy-policy URL and ToS URL **set** |
| `FB_PAGE_TOKEN` | valid **USER** token for that app, no fixed expiry; **`data_access_expires_at` = 2026-11-23 (already passed)** |
| Granted scopes (relevant) | `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `pages_manage_metadata`, `publish_video`, `business_management`, `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights` (+ ads/branded-content scopes not needed) |
| Missing for later phases | `read_insights` (FB video insights, Phase 4) |
| App mode (Development / Live) | **not readable via the API** → owner checks in Phase 0 (one look at the app dashboard header) |

Pages the token manages (all with `CREATE_CONTENT` + `ANALYZE`), mapped through `FB_DESTINATIONS` in `lib/registry.mjs:21-26`:

| Channel | Facebook Page | Linked Instagram |
|---|---|---|
| quotequarry | Reliq North (114550268199751) | @quotequarry8 |
| investors-compass | Silent Wealth (116157974886564) | @silentwealth.hq |
| money-rulebook | Eon Ventures (1077306835630491) | @moneyrulebook.hq |
| debt-free-doctrine | The Boundaries Club (106473735839651) | @debtfreedoctrine.hq |
| (unmapped) | Strategic Silence (108044922375174) | none — retired QQ page (#38) |
| yt-bot | — | — |

**Meaning:** every live channel already has a Page and a linked Instagram professional account, and the token holds the publishing scopes. Two open risks: (a) app mode unknown — Development mode would make every post visible only to app role users, the leading explanation for "≈60 reels = 2 views"; (b) the user token's data-access window lapsed on 2026-11-23 — it still lists Pages today, but it should not be relied on; Phase 2's own Meta connect replaces it.

Also verified (grep, 2026-12-12): **22 hard-coded Graph version literals in 9 files.** Graph **v20.0 expired 2026-09-24** and is still used in `fb-crosspost.mjs` (2, plus one `path: '/v20.0/…'` request option the URL grep misses), `fb-dedupe.mjs` (3), `fb-images.mjs` (2), `yt-daily.mjs` (2), `daily-excel-report.mjs` (1), `ig-crosspost.mjs` (1), `studio/lib/accounts-health.mjs` (1), `studio/lib/data.mjs` (1). **v21.0**, which expires **2027-01-21**, is used in `ig-crosspost.mjs` (5) and `weekly-compilation.mjs` (4). v25.0 answered every call above and has a published expiry of **2028-07-29**.

---

## Phase 0 — reality check + version hygiene

### Goal
Know, with evidence, whether Meta posts from this app are publicly visible, and stop calling expired Graph versions — before building anything new.

### P0-A (code, tiny) — one pinned Graph version
- New `lib/social/graph-version.mjs`: `export const GRAPH_VERSION = 'v25.0'` and `graphBase()` / `graphVideoBase()` helpers, plus `GRAPH_VERSION_EXPIRES = '2028-07-29'`.
- Every hard-coded `graph.facebook.com/v2x.0` / `graph-video.facebook.com/v2x.0` in repo code (root scripts, `lib/`, `studio/lib/`, `studio/app/`) is replaced by the constant. Studio imports a copy inside `studio/lib/` if a cross-root import would break `next build` (the repo's existing shim pattern).
- **YouTube code is not touched** except the two Graph URL strings inside `yt-daily.mjs`'s FB frame-post block (paused path). If the owner prefers zero edits to `yt-daily.mjs` in Phase 0, that block is left for Phase 2's retirement slice — decision point D-P0.
- Test: a repo scan test fails if any `graph(-video)?.facebook.com/v\d+` literal appears outside the constant module.

### P0-B (owner, ~10 min) — app mode
- Open developers.facebook.com → My Apps → **autopost** → read the **App Mode** toggle in the top bar (Development / Live). Record it in the issue.
- If Development: switch to Live (privacy policy + ToS URLs are already set; Meta may also ask for an app icon, a data-deletion URL and a category — fill them in). No App Review is needed for our own Pages and IG accounts (Standard Access).

### P0-C (owner-approved single test post) — visibility proof
- With the version bump in place, post **one** Reel to **one** pilot Page (Reliq North / quotequarry, unless the owner picks another) using the existing single-file mode: `node fb-crosspost.mjs <video.mp4> quotequarry` — published, not scheduled.
- Owner opens the Reel's link in a **logged-out / private browser window** and on a second account. Record: visible yes/no, URL, screenshot.
- Also open 2-3 *old* reels the same way (the 2026-09 batch).
- This is an outward action (a real public post) → it runs only on the owner's explicit go in the issue.

### Phase 0 exit
- One Reel confirmed visible logged-out (URL + screenshot in the issue), app mode recorded, version constant merged, full test suite green.
- If the Reel is NOT visible after switching to Live → stop and investigate before Phase 2 (Phase 1 can still proceed; it posts nothing).

---

## Phase 1 — distribution foundation (shadow mode, posts nothing)

### Goal
Neon-backed accounts, destinations and publication records, plus a publisher worker that runs a **dry-run adapter** — so a week of real production runs proves the rows are right before any platform adapter exists. The YouTube path gains exactly one fail-open call.

### Decisions
- **D1 — Generalize, don't fork.** `publications` follows `lib/upload-intents.mjs` exactly: ensure-schema-on-write, injected `dbClient`, never-throw `{ok}` results, one warn per error class, `dedupe_key UNIQUE` + `INSERT … ON CONFLICT DO NOTHING` as the mutex, failed/abandoned rows re-claimable.
- **D2 — Social tokens get their own key domain.** `lib/social/social-vault.mjs`: AES-256-GCM, key `sha256('quarry-social-tokens-v1|' + MASTER_KEY)`, `iv.tag.ct` format, fail-closed `null`. **No legacy fallback** — encrypt refuses without `MASTER_KEY`. BYOK (`quarry-channel-keys-v2|`) and YouTube (`quarry-studio-tokens-v2|`) derivations are untouched.
- **D3 — Bytes come from the archive.** A publication stores `source_asset` = `{ tag, name, sha256 }` of the GitHub Release archive asset the lane already uploads. No new hosting; the Actions-cache `fb-outbox` hand-off keeps running unchanged in Phase 1 (`SOCIAL_V2=shadow`).
- **D4 — Enqueue only after YouTube is verified.** `lib/social/enqueue.mjs` is called once per produced video **after** the upload is recorded, wrapped so any error (dead DB, bad config) logs one warn and returns — it can never fail, delay or alter a YouTube run.
- **D5 — Destinations source of truth.** `channel_destinations` rows are the future truth; in Phase 1 they are **seeded read-only** from today's registry (`destinationsFor(slug)`) with `enabled=false` and `social_account_id` null (accounts arrive with Phase 2's connect). Enqueue in shadow mode writes rows for destinations that *would* be enabled (registry has a page/handle), status `queued`, `options.shadow=true`.
- **D6 — Worker skeleton.** `social-publisher.mjs` claims due rows with a conditional `UPDATE … WHERE status='queued' … RETURNING`, hands them to an adapter chosen by platform; in Phase 1 every platform maps to the **dryrun adapter**, which records a `publication_attempts` row (`phase='dryrun'`) and moves the row to `held` with `last_error_class='shadow'`. New workflow `.github/workflows/social-publish.yml`: `workflow_dispatch` only (no cron in Phase 1), concurrency group `social-publish`, env `DATABASE_URL`, `MASTER_KEY`.
- **D7 — Job vocabulary.** `lib/job-store.mjs` `STEP_NAMES` gains `'distribute'` (additive). The lane records the enqueue as that step (`succeeded` / `skipped` with reason / `failed` non-fatal).
- **D8 — Studio, read-only.** Channel page gets a read-only "Distribution" section listing the channel's recent publication rows (platform, status, created, source video), via a new `GET /api/social/publications?slug=` (owner/staff; client role only own channels — existing `route-roles`). No connect buttons yet (Phase 2).

### Schema (Phase 1 creates; Phase 2+ fills)
`social_accounts`, `channel_destinations`, `publications`, `publication_attempts` — exactly as §9 of the research doc. `social_metrics` is deferred to Phase 4.

### Touch list
| File | Change |
|---|---|
| `lib/social/graph-version.mjs` | new (Phase 0) |
| `lib/social/social-vault.mjs` | new |
| `lib/social/accounts-store.mjs` | new — `social_accounts`, `channel_destinations` |
| `lib/social/publications-store.mjs` | new — `publications`, `publication_attempts` |
| `lib/social/enqueue.mjs` | new — fail-open, `SOCIAL_V2` flag (`off` default, `shadow`) |
| `lib/social/adapters/dryrun.mjs` | new |
| `social-publisher.mjs` | new — worker |
| `.github/workflows/social-publish.yml` | new — dispatch only |
| `yt-daily.mjs`, `yt-deepdive.mjs`, `longvideo/shorts-clips.mjs` | **one guarded call each** after the upload is recorded |
| `lib/job-store.mjs` | `'distribute'` added to `STEP_NAMES` |
| `channel-autopilot.yml` | env `SOCIAL_V2: shadow` on the produce job (one line), after owner go |
| `studio/app/api/social/publications/route.js` | new — read-only |
| `studio/app/channels/[slug]/…` | read-only Distribution section (existing `Card`/`DataTable`/`Chip`) |
| tests | `tests/social-*.test.mjs` |

### Out of scope (explicit)
Any real post; Meta/TikTok connect UI; retiring `fb-crosspost.mjs`/`ig-crosspost.mjs`/workflows; variants; analytics; webhooks; PLAN T1 fix (unless D-P0 says otherwise).

---

## EARS acceptance criteria

### Phase 0
- **S0-1**: THE SYSTEM SHALL reference the Meta Graph API version from one module only; WHEN any other repo code file contains a `graph(-video).facebook.com/v<N>` literal or a `'/v<N>.0/'` Graph request path, THE test suite SHALL fail.
- **S0-2**: THE pinned version SHALL be one whose published expiry is at least 12 months away on the merge date (v25.0 → 2028-07-29).
- **S0-3**: WHEN the version constant changes, existing FB/IG/Studio Graph calls SHALL keep their request shape (path, params) unchanged apart from the version segment.
- **S0-4**: The issue SHALL record the app mode and one logged-out-visible Reel URL before Phase 2 starts.

### Phase 1
- **S1-1**: WHEN a lane records a verified YouTube upload AND `SOCIAL_V2=shadow`, THE SYSTEM SHALL insert one `publications` row per destination the registry resolves for that channel, with `status='queued'`, `options.shadow=true`, `source_video_id`, `source_asset` (when the archive upload succeeded) and a `dedupe_key` of `platform:account-or-page:source_video_id:variant`.
- **S1-2**: WHEN the same video is enqueued twice (re-run, resume), THE SYSTEM SHALL keep exactly one row per destination (mutex), and SHALL report the existing row instead of erroring.
- **S1-3**: IF the database is unreachable, the schema write fails, or enqueue throws for any reason, THEN THE lane SHALL continue exactly as without the call (same exit code, same YouTube state), and SHALL log one warning per error class.
- **S1-4**: WHILE `SOCIAL_V2` is unset or `off`, THE SYSTEM SHALL make no database writes for distribution and no behaviour change at all.
- **S1-5**: THE SYSTEM SHALL NOT call any Meta or TikTok publishing endpoint in Phase 1; the only adapter wired is `dryrun`.
- **S1-6**: WHEN the worker runs, THE SYSTEM SHALL claim only rows that are `queued` and due, SHALL never process one row in two concurrent runs, and SHALL write one `publication_attempts` row per processed publication.
- **S1-7**: `social-vault` SHALL round-trip any JSON token object under `MASTER_KEY`; WITH a wrong or missing `MASTER_KEY` decrypt SHALL return `null` and encrypt SHALL refuse; its ciphertext SHALL NOT decrypt under the BYOK or YouTube-token derivations, and vice versa.
- **S1-8**: No log line, warning, attempt row or API response produced by these modules SHALL contain a token, an upload URL or a raw provider response body (log-spy test, as in `upload-intents`).
- **S1-9**: WHEN an owner or staff user opens a channel page, Studio SHALL show that channel's latest publication rows read-only; a client-role user SHALL see rows only for channels they own; the API SHALL return 401 when signed out.
- **S1-10**: THE existing test suite SHALL stay green and `next build` SHALL succeed.

### Phase 1 exit
Seven consecutive days of production runs with `SOCIAL_V2=shadow`: every verified YouTube upload has exactly one shadow row per mapped destination, zero lane failures attributable to distribution, YouTube publishing unchanged (verify-run green).

## Honest limits
- Phase 1 proves bookkeeping, not delivery — nothing reaches Facebook until Phase 2.
- App mode cannot be read through the API; it depends on the owner's Phase 0 look.
- The `data_access_expires_at` lapse is a reason to replace the fleet token, not a confirmed outage — Pages still list today.

## Rollback
- Phase 0: revert the constant commit (old literals return; v20 calls still resolve to the next usable version per Meta's versioning rule, i.e. today's behaviour).
- Phase 1: set `SOCIAL_V2=off` (or remove the env line) → zero behaviour; tables are additive and can stay.

## Decision points for the owner
- **D-P0**: allow the two Graph URL edits inside `yt-daily.mjs`'s paused FB frame-post block in Phase 0 (recommended: **yes** — string-only, paused path), or leave `yt-daily.mjs` untouched until Phase 2?
- **Pilot page for P0-C**: Reliq North (quotequarry) unless you name another.
- **Approve this spec** → I open the GitHub issue (personal account, via `scripts/gh-personal`), write the QA file, and start Phase 0.
