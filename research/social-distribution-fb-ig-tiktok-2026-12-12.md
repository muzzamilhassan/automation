# Social distribution: Facebook, Instagram, TikTok on top of Quarry Studio

Date: 2026-12-12. Read-only research + architecture proposal. **No code was changed.**
Builds on (does not replace) `research/next-platform-fb-ig-tiktok-2026-11-24.md` (platform choice, monetization, policy) — this document covers *how to build it into our system*.

**Evidence labels**
- **[R]** verified in this repo today (file:line or file named).
- **[V]** verified on an official developer page read 2026-12-12 (link given).
- **[V-old]** from the 2026-11-24 research doc, not re-read today.
- **[A]** assumption / not verified. **[Rec]** recommendation.

---

## 0. One-page summary

1. **This is not greenfield.** The repo already publishes (or did, until paused on 2026-10-23) to Facebook Reels, Instagram Reels and Threads, and has a half-built TikTok app. All of it is **script-and-file based** (an `fb-outbox/` folder carried between GitHub Actions runs in the Actions cache, `.fb-done`/`.done` file renames, one fleet `FB_PAGE_TOKEN` secret). YouTube by contrast has proper Neon-backed state (`upload_intents`, `jobs`, encrypted tokens). [R]
2. **Two urgent hygiene facts:** Graph API **v20.0 expired 2026-09-24** and is still called by `fb-crosspost.mjs`, `yt-daily.mjs`, `studio/lib/accounts-health.mjs`, `studio/lib/data.mjs`; **v21.0 (used by `ig-crosspost.mjs`) expires 2027-01-21 — 6 weeks from today.** [R][V]
3. **All three platforms accept direct byte upload from our GitHub Actions runner** — FB Reels via `rupload.facebook.com`, IG via resumable upload (Facebook Login route only), TikTok via `FILE_UPLOAD` chunks. So we can drop the third-party `uguu.se` public host and need **no new media hosting**: the GitHub Release archive we already write every render to is the byte source. [V][R]
4. **Meta (FB + IG) for our own Pages/accounts needs no App Review** (Standard Access). One Meta connection (Facebook Login for Business) covers both. [V]
5. **TikTok is the hard one, for policy, not technical, reasons:** unaudited apps post `SELF_ONLY` only, max 5 users/24 h; the audit lists "*A utility tool to help upload contents to the account(s) you or your team manages*" as unacceptable; and the guidelines require a human UI step per post (manual privacy choice with no default, consent declaration, preview). **Fully unattended public TikTok posting is not achievable on our own app** under current rules. [V]
6. **[Rec] Architecture:** one shared pipeline (unchanged) → after YouTube success, write **publication rows** (one per enabled destination) into Neon → one **publisher worker** (new GitHub Actions workflow) with **per-platform adapters** behind a common interface → status, retries, metrics in Neon → Studio shows/controls it. This is the `upload_intents` pattern generalized, not a new system.
7. **[Rec] Approach:** **direct official APIs for Meta** ($0, code exists, full control); **TikTok: direct for drafts/manual-confirm now, audit attempt in parallel, vendor adapter (Upload-Post / Zernio) only as a fallback** behind the same adapter interface — i.e. a *hybrid with a direct default*.
8. **[Rec] Order:** Phase 0 (prove Meta posts are actually visible + version bump) → Phase 1 (schema + vault + worker in shadow mode) → Phase 2 Facebook → Phase 3 Instagram → Phase 4 analytics → Phase 5 TikTok. YouTube code paths get exactly **one new fail-open call** after a verified upload.

---

## 1. Existing architecture and workflow (verified in code)

### 1.1 Runtime shape
| Part | What it is | Where |
|---|---|---|
| Production engine | GitHub Actions, one matrix job per active registry channel | `.github/workflows/channel-autopilot.yml` reads `yt-mcp/studio-channels.json` [R] |
| Orchestrator | `channel-pipeline.mjs` (phases 1–6) | [R] |
| Lanes | `yt-daily.mjs` (Shorts), `yt-deepdive.mjs` (documentary), `longvideo/shorts-clips.mjs`, `longvideo/tiktok-clips.mjs` | [R] |
| Dashboard | Quarry Studio — Next.js 16 app in `studio/`, deployed on Vercel (`studio/proxy.js` checks `VERCEL`) | [R] (PLAN T18 still says "localhost only" — **confirm prod URL**, needed for OAuth redirects) |
| Database | Neon Postgres (`DATABASE_URL`), tables created ensure-on-write by each store module | [R] |
| Blob | Vercel Blob (Hobby, ~1 GB cap) — scripts/TTS/review renders only, **not** final videos | `studio/lib/artifact-store.mjs` header [R] |
| Final video archive | GitHub Release assets `archive-YYYY-MM` (private repo) | PLAN.md 2026-09-14; `archiveUpload` in `yt-daily.mjs:755` [R] |
| Alerts | NTFY push + `warnings` table (Studio bell) | `lib/ntfy-alert.mjs`, `lib/warnings-store.mjs` [R] |

### 1.2 The pipeline, stage by stage (Shorts lane)
1. **Topic** — trend research, theme banks, `topics_queue` table, competitor scan. [R]
2. **Script** — `lib/ai-adapter.mjs` provider chain (Gemini → Groq → Cerebras → Mistral → HF, routable per channel in Studio), fact-pack / grounded-script, usage ledger `usage_events`. [R]
3. **Review gate** — `lib/review-gate.mjs`: template-driven human approval hold, fail-closed. [R]
4. **Voice** — Kokoro / human-voice TTS (`youtube-flow/`, `lib/voice-profile.mjs`). [R]
5. **Assets** — stock clips/photos (Pixabay/Pexels), AI images, music engine (incompetech rotation + credit lines). [R]
6. **Render** — Remotion / HyperFrames / ffmpeg per template family (registry in Neon). [R]
7. **Validation** — `lib/media-qc.mjs`, `lib/dup-gate.mjs` (title dedupe), readiness gate. [R]
8. **Storage** — job rows (`jobs`, `job_steps`, `job_artifacts`), artifacts on Blob, final MP4 → GitHub Release archive. [R]
9. **YouTube publish** — `upload_intents` INSERT-as-mutex → resumable upload → `verify-run.mjs` → state commit. [R]
10. **Social hand-off (today)** — `yt-daily.mjs:252-261` / `:665-686` writes `fb-outbox/<slug>/<stamp>.mp4` + `.json` (`{videoFile, publishAt, title, description, tags, slug}`); `yt-deepdive.mjs:1076-1079` writes the doc with `kind:'episode'`. The workflow saves `fb-outbox/<slug>` to the Actions cache key `ig-outbox-<slug>-<run_id>` (`channel-autopilot.yml:305-309`). [R]
11. **Social publish (today)** — see 1.3. **Paused:** `PLATFORMS_PAUSED` defaults to true (`channel-pipeline.mjs:445-447`), `ig-slot-poster.yml` crons commented out ("2026-10-23 owner: platforms paused"). [R]
12. **Analytics** — `analytics_snapshots` (YouTube only: `channel_id, date, source, views, watch_hours, subs_delta, per_video`), nightly workflow. FB/IG follower counts read live in `studio/lib/data.mjs:149`. [R]

### 1.3 What already exists per platform
| Platform | Code | Auth | State / idempotency | Status |
|---|---|---|---|---|
| Facebook Reels | `fb-crosspost.mjs` (multipart `POST /v20.0/{page}/videos`, native `scheduled_publish_time`, 1 native reel/page/day cadence, `fb-variant.mjs` re-edit), `fb-images.mjs` posters, `fb-now.yml` manual drain | `FB_PAGE_TOKEN` (one fleet user token → `me/accounts` → page tokens at runtime) | file renames `.fb-done`; title lookup on page before retry (#62) | Paused; 2026-09-20 audit: ~60 reels = 2 views |
| Instagram Reels | `ig-crosspost.mjs` (container → poll `status_code` → `media_publish`), `ig-slot-poster.yml` 3×/day | Same `FB_PAGE_TOKEN`; IG id via `instagram_business_account` of the page | `yt-mcp/ig-state.json` + caption lookup | Paused; hosts the MP4 on **uguu.se** (`threads-publisher.mjs:104-118`) |
| TikTok | `quarry-studio-server.mjs` (local port 8787, token exchange + refresh + publish), `tiktok-app-site/` (GitHub Pages: landing, privacy, terms, callback), `tiktok-audit-kit.md`, `longvideo/tiktok-clips.mjs` (cuts docs into ~1-min parts → Release assets → queue) | `TIKTOK_CLIENT_KEY/SECRET` in `.env`; token in **plaintext** `quarry-studio-token.json` | `state/tiktok-clips.json` | App previously rejected; Zernio removed 2026-10-17; posting no-op |
| Threads | `threads-publisher.mjs`, `threads-daily.mjs` | `THREADS_TOKEN_JSON` secret | date guard | Runs inside ig-slot-poster |
| Destinations | Registry `destinations.{fbPageId, igHandle, threadsHandle, tiktokHandle}` (`lib/registry.mjs:93-118`); wizard step `studio/components/wizard/DestinationsStep.js` (free-text IDs/handles) | — | — | Only `money-rulebook` has `fbPageId` in the registry file; the 4 legacy slugs floor to `FB_DESTINATIONS` in code |
| Health | `studio/lib/accounts-health.mjs` `checkFacebook` (real Graph check, statuses connected / needs_relogin / not_connected / unknown) | — | — | Settings › Accounts |
| Social page | `studio/app/social/page.js` (YouTube / Facebook / Instagram / Threads tabs from `/api/overview`) | — | — | TikTok tab removed (honesty doctrine) |

### 1.4 Credentials today (three different mechanisms)
| What | Storage | Encryption |
|---|---|---|
| BYOK provider keys (Gemini, Groq, …) | Neon / `yt-mcp/channel-keys.json` | AES-256-GCM, key = `sha256('quarry-channel-keys-v2|'+MASTER_KEY)` (`studio/lib/keys-vault.js`, mirrored in `lib/channel-keys.mjs`) [R] |
| YouTube OAuth tokens | GitHub secret `YT_TOKEN_<SLUG>` (libsodium sealed box) **and** `channels.token_enc` | AES-256-GCM, key = `sha256('quarry-studio-tokens-v2|'+MASTER_KEY)` (`studio/lib/channels-registry.js:42-72`) [R] |
| Meta / TikTok / Threads tokens | Plain env/GitHub secrets (`FB_PAGE_TOKEN`, `THREADS_TOKEN_JSON`), local plaintext file for TikTok | none at app level [R] |

The house pattern to copy is clear: **domain-separated AES-256-GCM under `MASTER_KEY`, v-tagged, fail-closed decrypt.** Social tokens should get their **own** domain string and own table so they never mix with BYOK keys.

### 1.5 Reusable pieces (do not rebuild)
- **Store house pattern** — `lib/job-store.mjs` / `lib/upload-intents.mjs`: ensure-schema-on-write, injected `dbClient`, never-throw `{ok}` results, one warn per error class, fail-open. New stores should look exactly like these.
- **INSERT-as-mutex idempotency** — `upload_intents.dedupe_key UNIQUE` + re-claim of failed/abandoned rows.
- **Warnings + NTFY** — `emitWarning` with `severity`, `code`, `dedupe_key`.
- **Accounts health** — status vocabulary and the "one fix button" UI.
- **OAuth route pattern** — `studio/app/api/oauth/start|callback`: HMAC-signed state, `qs_oauth` HttpOnly cookie, link mode, owner-only.
- **Matrix-per-registry-channel workflows + concurrency group `crosspost-<slug>`** (#63).
- **`fb-variant.mjs`** (platform re-edit), **`longvideo/tiktok-clips.mjs` / `shorts-clips.mjs`** (cutting long docs into ≤ 1–3 min parts), **music credits**, **media-qc**.

### 1.6 Weak spots the new design should fix
- Actions cache as a queue: 7-day eviction, cache-overwrite race (#63), not queryable from Studio.
- No per-platform status in the DB → Studio cannot show "FB scheduled / IG failed".
- Idempotency by title/caption lookup (works, but fragile; the persisted external ID is better — see §8.4).
- Expired / expiring Graph versions hard-coded in 6+ places.
- Third-party public file host (uguu.se) for our media.
- Unencrypted social tokens; one fleet token = one point of failure for all Pages.
- Known bug PLAN T1: `execFileSync` not imported in `yt-daily.mjs` (FB frame-post silently dead).

---

## 2. Facebook (Pages) — research

| Topic | Finding | Source |
|---|---|---|
| Reels publish flow | 1) `POST /{page-id}/video_reels upload_phase=start` → `video_id`, `upload_url` (`rupload.facebook.com/video-upload/{video-id}`); 2) upload bytes with `Authorization: OAuth`, `offset`, `file_size` headers (or `file_url` header for a hosted file); 3) `POST /{page-id}/video_reels upload_phase=finish video_state=DRAFT|SCHEDULED|PUBLISHED` | [V] [Reels publishing](https://developers.facebook.com/docs/video-api/guides/reels-publishing/) |
| Resume | `GET` upload status → `bytes_transfered` → use as `offset` | [V] same |
| Permissions | `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`; Page token of a person with `CREATE_CONTENT` task | [V] same |
| Reels specs | 9:16, 1080×1920 recommended (min 540×960), 24–60 fps, **3–90 s**, H.264/H.265 (VP9/AV1 ok), closed GOP 2–5 s, progressive, 4:2:0; AAC-LC stereo 48 kHz ≥128 kbps; file size not stated | [V] same |
| Limit | "30 API-published posts within a 24-hour moving period" per Page | [V] same |
| Scheduling | Native: `video_state=SCHEDULED`, `scheduled_publish_time` > 10 min and ≤ 29 days ahead | [V] same |
| Status | `GET /{video-id}?fields=status` → `video_status` (uploading, upload_complete, processing, ready, error, expired, upload_failed) + `uploading_phase` / `processing_phase` / `publishing_phase.publish_status` (draft/scheduled/published/error) | [V] same |
| Errors | 1363040 aspect, 1363127 resolution, 1363128 duration, 1363129 fps; `ProcessingFailedError` → start a new session | [V] same |
| Privacy | Page Reels are Public only | [V] same |
| Long video (non-Reel) | Resumable upload `POST /{app-id}/uploads` (user token) → handle → `POST graph-video.facebook.com/{page}/videos` with `fbuploader_video_file_chunk`; length/size limits and scheduling window **not stated on that page** | [V] [Video publishing](https://developers.facebook.com/docs/video-api/guides/publishing) |
| Tokens | Long-lived user token ≈ 60 days; Page tokens derived from it "do not have an expiration date" but can be invalidated (conditions page 404 today — typical causes such as password change / role or permission removal are **[A]**) | [V] [Long-lived tokens](https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived) |
| Rate limits | Page/system-user tokens: BUC "4800 × engaged users" calls / 24 h; header `X-Business-Use-Case-Usage` incl. `estimated_time_to_regain_access`; error 80001 (user token: 32; platform 4/17) | [V] [Rate limiting](https://developers.facebook.com/docs/graph-api/overview/rate-limiting/) |
| Webhooks | Page webhook field `videos` = encoding-status changes (needs `pages_manage_metadata`); no publish-status webhook → poll | [V] [Page webhooks](https://developers.facebook.com/docs/graph-api/webhooks/reference/page/) |
| Insights | `GET /{video-id}/video_insights`; Reels metrics incl. `blue_reels_play_count`, `fb_reels_total_plays`, `fb_reels_replay_count`, `post_impressions_unique`, `post_video_avg_time_watched`, `post_video_view_time`, `post_video_retention_graph`, `post_video_social_actions`; needs `read_insights` (+ `pages_manage_engagement` listed), ANALYZE task | [V] [video_insights](https://developers.facebook.com/docs/graph-api/reference/video/video_insights/) |
| Versions | v20 expired 2026-09-24; v21 → 2027-01-21; v22 → 2027-05-20; v23 → 2027-10-08; v24 → 2028-02-18; v25 → 2028-07-29; v26 (2026-07-29) TBD. Doc examples use **v27.0** while the version table tops out at v26 — pin whichever the live changelog shows as latest at build time | [V] [Versions](https://developers.facebook.com/docs/graph-api/changelog/versions/) |
| App modes | Development mode: only role users; data "can only be seen by role users". Live: anyone, but only App-Review-approved permissions | [V] [App modes](https://developers.facebook.com/docs/development/build-and-test/app-modes/) |
| Own-business review | Business apps get Standard Access automatically for role holders; how a Live, un-reviewed own-use app behaves for Page post visibility is **unresolved** (docs pull different ways) | [V-old] |

**How our videos get to a Page:** Shorts (30–60 s, 1080×1920) → `video_reels` with `SCHEDULED` at the slot time (fits 3–90 s). Documentaries (8–40 min, 16:9) → regular Page video via resumable upload, or ≤ 90 s clips as Reels from the existing clips lane. [Rec]

---

## 3. Instagram — research

### 3.1 Account types and connection routes
- Only **professional accounts (Business or Creator)** are supported; personal accounts cannot be used. [V] [Overview](https://developers.facebook.com/docs/instagram-platform/overview/)
- Three setups are documented:

| | Instagram Login | Facebook Login for Business (our current route) | Unified Login (new) |
|---|---|---|---|
| Host | graph.instagram.com | graph.facebook.com | graph.facebook.com |
| Facebook Page needed | No | **Yes** (IG account linked to a Page) | No |
| Permissions | `instagram_business_basic`, `instagram_business_content_publish` (+ `instagram_business_manage_insights`) | `instagram_basic`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement` (+ `instagram_manage_insights`; `business_management`/ads perms if Business Manager role) | system-user token |
| Token | Long-lived 60 days, refresh after ≥24 h, dies if not refreshed in 60 days | Page token (no fixed expiry) | system user |
| Local-file (resumable) upload | **Not documented** — public `video_url` only | **Yes** — "available only for apps that have implemented Facebook Login for Business" | — |
| Collaborators / polls / paid-partnership | — | Facebook Login only | — |
Sources: [V] [Overview](https://developers.facebook.com/docs/instagram-platform/overview/), [Business Login](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login), [Resumable uploads](https://developers.facebook.com/docs/instagram-platform/content-publishing/resumable-uploads/). Permission names differ slightly on the App Review page (`…_content_publishing`) — check the app dashboard at build time.

**[Rec] Keep Facebook Login for Business.** It is what we already use, it serves FB and IG from one consent, and it is the only route that lets us push bytes without a public URL.

### 3.2 Publishing
| Topic | Finding | Source |
|---|---|---|
| Flow | `POST /{ig-id}/media` (`media_type=REELS|VIDEO|STORIES|CAROUSEL`, `video_url` or `upload_type=resumable`) → container id → (resumable: `POST rupload.facebook.com/ig-api-upload/{container}` with `offset`, `file_size`, binary or `file_url` header) → poll → `POST /{ig-id}/media_publish creation_id=` | [V] [Content publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing/) |
| Container status | `status_code`: IN_PROGRESS, FINISHED, PUBLISHED, ERROR, EXPIRED (not published within 24 h); poll once/min for ≤ 5 min | [V] [IG container](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-container) |
| Reels specs | MOV/MP4, moov atom first, no edit lists; H.264/HEVC, progressive, closed GOP, 4:2:0; 23–60 fps; max width 1920; 9:16 recommended; ≤ 25 Mbps VBR; AAC ≤ 48 kHz 128 kbps; **3 s – 15 min, ≤ 300 MB**; cover JPEG ≤ 8 MB | [V] [ig-user/media](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media) |
| Images | JPEG only, ≤ 8 MB, 4:5 – 1.91:1, 320–1440 px wide | [V] same |
| Caption | ≤ 2200 chars, ≤ 30 hashtags, ≤ 20 @-mentions | [V] same |
| Useful params | `share_to_feed`, `cover_url` / `thumb_offset`, `audio_name` (rename once), `collaborators` (≤3), `user_tags`, `location_id`, **`is_ai_generated`**, **`trial_params`** (Trial Reels: MANUAL / SS_PERFORMANCE) | [V] same |
| Limits | **50 published posts / 24 h** (`media_publish` + `content_publishing_limit` say 50; the guide's "100" is an outlier); 400 containers / 24 h; check `GET /{ig-id}/content_publishing_limit` | [V] [media_publish](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media_publish), [content_publishing_limit](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit) |
| Scheduling | **No native API scheduling.** Our app must publish at the slot time (as `ig-slot-poster.yml` already does) | [V] |
| App Review | Not required for a business you own/manage (Standard Access); required (+ Business Verification) for Advanced Access / serving other businesses | [V] [App Review](https://developers.facebook.com/docs/instagram-platform/app-review/) |
| Insights | `GET /{media-id}/insights`; Reels: `views`, `reach`, `likes`, `comments`, `shares`, `saved`, `total_interactions`, `ig_reels_avg_watch_time`, `ig_reels_video_view_total_time`, `reels_skip_rate`, `facebook_views`, `crossposted_views`; up to 48 h delay; `impressions` deprecated | [V] [Media insights](https://developers.facebook.com/docs/instagram-platform/reference/instagram-media/insights) |

**How our videos get to Instagram:** Shorts → `REELS` via resumable upload from the runner. Docs > 15 min or > 300 MB do not fit → use the clips lane. [Rec]

---

## 4. TikTok — research

### 4.1 Direct Post vs Upload (draft)
| | Direct Post | Upload to inbox (draft) |
|---|---|---|
| Endpoint | `POST /v2/post/publish/video/init/` | `POST /v2/post/publish/inbox/video/init/` |
| Scope | `video.publish` | `video.upload` |
| Who finishes | Our app (TikTok publishes) | **Creator**, by tapping the inbox notification and completing the post in the TikTok editor |
| Caption / privacy from us | Yes (`post_info`) | No — creator sets them in-app |
| Limits | 6 init req/min/token; ~15 posts/day/creator (shared across all apps) | 6 req/min/token; **≤ 5 pending shares / 24 h** |
| Unaudited | `SELF_ONLY` only, private accounts only, ≤ 5 users / 24 h | Not stated how the audit restriction applies to drafts **[A]** |
Sources: [V] [Get started](https://developers.tiktok.com/doc/content-posting-api-get-started), [Direct Post](https://developers.tiktok.com/doc/content-posting-api-reference-direct-post), [Upload](https://developers.tiktok.com/doc/content-posting-api-reference-upload-video), [Content Sharing Guidelines](https://developers.tiktok.com/doc/content-sharing-guidelines) (updated 2026-11-30).

### 4.2 Rules that shape the product (Content Sharing Guidelines) [V]
- Fetch `creator_info` fresh when the post page renders; show the creator's nickname; respect `max_video_post_duration_sec`.
- **Privacy:** dropdown from `privacy_level_options`, "**there should be no default value**".
- Comment / Duet / Stitch toggles: none checked by default; greyed if disabled.
- **Commercial content disclosure** toggle (off by default) with "Your brand" / "Branded content" labels; branded content cannot be private.
- Consent text before publish ("By posting, you agree to TikTok's Music Usage Confirmation").
- Title/hashtags editable by the user; show a preview; send media only after explicit consent.
- **No promotional watermarks, logos or links added by the app.**
- **Unacceptable use:** copying arbitrary content from other platforms to TikTok; "*A utility tool to help upload contents to the account(s) you or your team manages.*"
- App review: "Apps must not be for private or personal use"; no apps still in development; ≤ 5 demo videos; request only needed scopes. [V] [App review guidelines](https://developers.tiktok.com/doc/app-review-guidelines)

**Implication:** even an *audited* app is expected to present a per-post human confirmation UI. A cron that posts publicly with no human in the loop is outside the guidelines. [V → interpretation, high confidence]

### 4.3 Technical details
| Topic | Finding | Source |
|---|---|---|
| OAuth | Authorize at `https://www.tiktok.com/v2/auth/authorize/` (`client_key`, `response_type=code`, `scope`, `redirect_uri`, `state`); redirect URIs: https, static, no query/fragment, ≤ 10 registered; PKCE not mentioned for web | [V] [Login Kit web](https://developers.tiktok.com/doc/login-kit-web) |
| Tokens | Token endpoint `open.tiktokapis.com/v2/oauth/token/`; **access 2 h, refresh 180 days; refresh rotates** — store the new refresh token every time or later refreshes fail | [V] [Token management](https://developers.tiktok.com/doc/oauth-user-access-token-management) |
| Media transfer | `FILE_UPLOAD`: chunks 5–64 MB (last ≤ 128 MB), 1–1000 chunks, sequential, `upload_url` valid 1 h, max 4 GB. `PULL_FROM_URL`: https, no redirects, **domain/URL-prefix must be verified** in the developer portal | [V] [Media transfer guide](https://developers.tiktok.com/doc/content-posting-api-media-transfer-guide) |
| Video specs | MP4 (rec.)/WebM/MOV; H.264 (rec.)/H.265/VP8/VP9; 23–60 fps; 360–4096 px per side; API accepts up to 10 min (creator limit may be 3/5/10 min); ≤ 4 GB | [V] same |
| Post fields | `title` ≤ 2200 UTF-16 (hashtags/mentions parsed), `privacy_level`, `disable_comment/duet/stitch`, `video_cover_timestamp_ms`, `brand_content_toggle`, `brand_organic_toggle`, **`is_aigc`** | [V] [Direct Post](https://developers.tiktok.com/doc/content-posting-api-reference-direct-post) |
| Status | `POST /v2/post/publish/status/fetch/` (30 req/min): PROCESSING_UPLOAD, PROCESSING_DOWNLOAD, SEND_TO_USER_INBOX, PUBLISH_COMPLETE, FAILED; `fail_reason` (format/duration/fps/size checks, `internal` retryable, `spam_risk_*`, `auth_removed`); `publicaly_available_post_id` after moderation | [V] [Get post status](https://developers.tiktok.com/doc/content-posting-api-reference-get-video-status) |
| Webhooks | `post.publish.complete`, `.failed`, `.inbox_delivered`, `.publicly_available`, `.no_longer_publicaly_available`; app-level `authorization.removed` | [V] same + [Webhook events](https://developers.tiktok.com/doc/webhooks-events) |
| Init errors | `spam_risk_too_many_posts`, `reached_active_user_cap`, `unaudited_client_can_only_post_to_private_accounts`, `url_ownership_unverified`, `privacy_level_option_mismatch`, 429 `rate_limit_exceeded` | [V] Direct Post |
| Analytics | `user.info.stats` → `follower_count`, `following_count`, `likes_count`, `video_count`; video object has `view_count`, `like_count`, `comment_count`, `share_count`, `duration`, `share_url`, `is_aigc` (via `video.list` / query — exact scope for stats fields not stated) | [V] [User info](https://developers.tiktok.com/doc/tiktok-api-v2-get-user-info), [Video object](https://developers.tiktok.com/doc/tiktok-api-v2-video-object), [Scopes](https://developers.tiktok.com/doc/tiktok-api-scopes) |

**Repo correction:** `quarry-studio-server.mjs` assumes a 24 h access token (`ensureFresh` refreshes after 23 h); the doc says **2 h**. It also stores the token in a plaintext file. [R][V]

### 4.4 Which TikTok approach fits our workflow
| Option | Automation | Public? | Approval | Verdict |
|---|---|---|---|---|
| A. Inbox drafts (`video.upload`), pipeline pushes nightly | High (owner taps "post" in app) | Yes, owner chooses | Scope approval; audit not obviously required **[A]** | **[Rec] Start here** — legal, cheap, ≤ 5 pending/day is enough for 1–3 posts/day |
| B. Direct Post from a Studio "Post to TikTok" composer (owner clicks) | Medium (one click per post in Studio) | Only after audit | Audit — **likely rejected** for own-account use | Build it anyway as part of A/B: it is the compliant UI TikTok demands and the audit demo |
| C. Unattended cron Direct Post | Full | After audit | Audit + guideline conflict (no-default privacy, consent) | **Not recommended** |
| D. Vendor (Upload-Post / Zernio / Ayrshare) | Full, via their app | Vendor-dependent (none states its app is audited; Zernio says Business-app connections are public-only) | Vendor's | Fallback only, behind the same adapter |
| E. Cookie/browser uploaders | Full | — | Violates TikTok terms ("automation tools… to bypass our systems") [V-old] | **Never** |

---

## 5. Official documentation links (all read 2026-12-12 unless marked)

**Meta / Facebook**
- Reels publishing — https://developers.facebook.com/docs/video-api/guides/reels-publishing/
- Video publishing (Page video, resumable) — https://developers.facebook.com/docs/video-api/guides/publishing
- Pages API overview — https://developers.facebook.com/docs/pages-api/overview
- Long-lived tokens — https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived
- Rate limiting — https://developers.facebook.com/docs/graph-api/overview/rate-limiting/
- Graph API versions — https://developers.facebook.com/docs/graph-api/changelog/versions/
- App modes — https://developers.facebook.com/docs/development/build-and-test/app-modes/
- Video insights — https://developers.facebook.com/docs/graph-api/reference/video/video_insights/
- Page webhooks — https://developers.facebook.com/docs/graph-api/webhooks/reference/page/

**Meta / Instagram**
- Overview — https://developers.facebook.com/docs/instagram-platform/overview/
- Content publishing — https://developers.facebook.com/docs/instagram-platform/content-publishing/
- Resumable uploads — https://developers.facebook.com/docs/instagram-platform/content-publishing/resumable-uploads/
- IG User media — https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
- media_publish — https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media_publish
- content_publishing_limit — https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit
- IG container — https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-container
- Business Login (IG Login) — https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login
- App Review — https://developers.facebook.com/docs/instagram-platform/app-review/
- Insights — https://developers.facebook.com/docs/instagram-platform/insights/ and https://developers.facebook.com/docs/instagram-platform/reference/instagram-media/insights

**TikTok**
- Get started — https://developers.tiktok.com/doc/content-posting-api-get-started
- Direct Post — https://developers.tiktok.com/doc/content-posting-api-reference-direct-post
- Upload (draft) — https://developers.tiktok.com/doc/content-posting-api-reference-upload-video
- Media transfer — https://developers.tiktok.com/doc/content-posting-api-media-transfer-guide
- Creator info — https://developers.tiktok.com/doc/content-posting-api-reference-query-creator-info
- Post status — https://developers.tiktok.com/doc/content-posting-api-reference-get-video-status
- Content Sharing Guidelines — https://developers.tiktok.com/doc/content-sharing-guidelines
- App review guidelines — https://developers.tiktok.com/doc/app-review-guidelines
- Login Kit web — https://developers.tiktok.com/doc/login-kit-web
- Token management — https://developers.tiktok.com/doc/oauth-user-access-token-management
- Scopes — https://developers.tiktok.com/doc/tiktok-api-scopes
- Webhook events — https://developers.tiktok.com/doc/webhooks-events
- User info / video object — https://developers.tiktok.com/doc/tiktok-api-v2-get-user-info, https://developers.tiktok.com/doc/tiktok-api-v2-video-object

**Vendors** — https://www.upload-post.com/pricing, https://docs.upload-post.com/, https://zernio.com/pricing, https://docs.zernio.com/platforms/tiktok.md, https://www.ayrshare.com/pricing/, https://www.ayrshare.com/docs/apis/post/social-networks/tiktok, https://www.blotato.com/pricing, https://docs.postiz.com/providers/tiktok

---

## 6. Platform comparison matrix

| | YouTube (today) | Facebook Page | Instagram (pro) | TikTok |
|---|---|---|---|---|
| Connect | Google OAuth per channel (Studio) | FB Login for Business → Page tokens | Same Meta login (IG linked to Page) | Login Kit per account |
| Review needed for our use | Consent screen in production (done) | No (own Pages, Standard Access) | No (own business) | **Audit for public posts; own-account tools named unacceptable** |
| Token life | Refresh token, long-lived | Page token: no fixed expiry | Page token (FB route) / 60 d refreshable (IG route) | Access 2 h, refresh 180 d, **rotating** |
| Byte upload without public URL | Yes (resumable) | Yes (`rupload`) | Yes (resumable, FB-Login route only) | Yes (`FILE_UPLOAD`) |
| Short-form spec | Shorts ≤ 3 min | Reels 3–90 s, 9:16 | Reels 3 s–15 min, ≤ 300 MB | ≤ 10 min API (creator cap varies), ≤ 4 GB |
| Long-form | Yes | Page video (limits not on page) | ≤ 15 min | ≤ 10 min (creator-dependent) |
| Native scheduling | Yes (`publishAt`) | Yes (10 min – 29 days) | **No** | **No** |
| Daily cap | Quota units | 30 Reels / 24 h / Page | 50 posts / 24 h | ~15 / day / creator; 5 drafts pending |
| Status model | upload → processing | upload/processing/publishing phases | container status_code | publish status fetch |
| Webhooks | — | encoding only (`videos`) | not used | `post.publish.*`, `authorization.removed` |
| AI label | `containsSyntheticMedia` | (Meta labels) | `is_ai_generated` | `is_aigc` |
| Analytics API | YT Analytics | `video_insights` | media insights (48 h delay) | user stats + video counts |
| Repo readiness | Production | Code exists, paused, expired Graph version | Code exists, paused, uguu.se, v21 expiring | Scaffold only, app not approved |

---

## 7. Integration approaches compared

| Criterion | Direct official APIs | Third-party service | Hybrid (direct default + vendor adapter) |
|---|---|---|---|
| Cost | $0 | Upload-Post Basic $16–24/mo (5 profiles, TikTok incl.); Zernio ~$6/account (first 2 free); Ayrshare $149+/mo; Blotato $29+/mo [V] | $0 for Meta; vendor only if TikTok audit fails |
| API restrictions | Ours to manage; TikTok audit blocker | Vendor absorbs app review; still subject to platform caps (vendors quote TikTok 6/min, 15/day) [V] | Same |
| Reliability | Depends on our code (we already have retry/idempotency patterns) | Extra hop + vendor uptime claims only (99.7–99.99 %, self-reported) | Best of both |
| Control | Full (specs, AI flags, trial reels, scheduling) | Limited to vendor's surface | Full for Meta |
| Account management | Our tokens, encrypted in our DB | Tokens live at the vendor; another party with publish rights to all brands | Vendor scope limited to TikTok |
| Maintenance | Graph version bumps (~2 yr cycle), TikTok doc changes | Vendor handles | Medium |
| Dev experience | More code, but most exists | Simplest | Adapter interface makes the vendor a plug-in |
| Long-term flexibility | Highest | Lock-in, price changes | High |
| Fit with owner constraints ($0, private repo, own brands) | Strong | Weak (recurring cost, already removed Zernio once) | Strong |

**[Rec] Hybrid with a direct default.** Evidence: Meta needs no review for our case and the code largely exists; TikTok's blocker is policy, which a vendor can sometimes absorb — so keep the vendor as a swappable adapter, decided only after the TikTok audit outcome.

---

## 8. Recommended architecture

### 8.1 Principle
**One render → many publications.** Stages 1–8 (topic → validation → storage) stay shared and untouched. Distribution becomes a separate, DB-backed stage that starts only after YouTube has succeeded and been verified, so it cannot affect YouTube.

| Stage | Shared | Platform-specific |
|---|---|---|
| Topic, script, review, voice, assets, render, QC, archive | ✅ | — |
| Platform variant (trim, re-encode to spec, intro/end cards, no YouTube end-screen/“subscribe”) | engine shared (`fb-variant.mjs` generalized) | profile per platform |
| Metadata (caption, hashtags, title, AI flag, privacy) | generator shared (from script + kit) | template + limits per platform |
| Queue, retries, idempotency, status, alerts | ✅ (`publications`) | error classifier per platform |
| Auth, upload protocol, status polling, metrics | — | adapter per platform |

### 8.2 Components
```
lib/social/
  graph-version.mjs        // ONE pinned Graph version constant (kills v20/v21 drift)
  social-vault.mjs         // encrypt/decrypt social tokens (own key domain)
  accounts-store.mjs       // social_accounts + channel_destinations (house store pattern)
  publications-store.mjs   // publications + publication_attempts (INSERT-as-mutex)
  enqueue.mjs              // called once after a verified YouTube upload (fail-open)
  variants.mjs             // per-platform encode profile + caption builder (reuses fb-variant)
  adapters/
    facebook.mjs           // rupload Reels / Page video, native schedule, status, insights
    instagram.mjs          // resumable container, publish-at-slot, status, insights
    tiktok.mjs             // FILE_UPLOAD, inbox draft or direct post, status, stats
    vendor-*.mjs           // optional, same interface
social-publisher.mjs       // worker: claim due rows → adapter → record
.github/workflows/social-publish.yml   // cron (e.g. every 20 min) + workflow_dispatch
studio/app/api/social/...  // connect/callback/disconnect, destinations, publications, retry
```
Adapter interface (all methods never throw; return `{ok, ...}`):
`preflight(account)` (token valid, quota left) → `prepare(pub, file)` (variant + caption) → `upload(pub, file)` (persist external id **before** bytes) → `poll(pub)` → `finalize(pub)` (publish container / confirm schedule) → `metrics(pub)`.

### 8.3 Media bytes
- Source = the GitHub Release archive asset already written per render; the publication row stores `source_asset` (release tag + asset name + sha256). The worker downloads with `GITHUB_TOKEN` (private repo is fine — no public URL needed). [R]
- All three uploads go **runner → platform** directly (rupload / resumable / FILE_UPLOAD). **Retire uguu.se.** [V]
- No new hosting, no Vercel Blob growth. If ever a public URL is required (e.g. IG cover image), a short-lived signed URL can be added later. [Rec]
- Retires the Actions-cache hand-off (`fb-outbox` cache) after cutover.

### 8.4 Idempotency and retries
- `dedupe_key = platform:account_id:source_video_id:variant` UNIQUE → `INSERT … ON CONFLICT DO NOTHING` = mutex (same as `upload_intents`).
- **Persist the external handle before sending bytes:** FB `video_id` from `upload_phase=start`, IG container id, TikTok `publish_id`. After a lost response, the worker **polls that handle** instead of re-uploading (stronger than today's title/caption lookup, which stays as a last-resort check).
- Error classes → action:
  - `retryable` (5xx, network, TikTok `internal`, FB `ProcessingFailedError` → new session) → backoff 5 min / 30 min / 2 h, max 3 attempts.
  - `rate_limited` (FB 80001/4/17/32 using `estimated_time_to_regain_access`; TikTok 429) → defer to the hinted time.
  - `quota` (FB 30/24 h, IG 50/24 h via `content_publishing_limit`, TikTok `spam_risk_too_many_posts`, 5 pending drafts) → defer to the next window, no attempt counted.
  - `auth` (Graph 190, TikTok 401/`auth_removed`) → account `needs_relogin`, all its rows `held`, warning + NTFY.
  - `terminal_media` (FB 13631xx, IG container ERROR, TikTok `*_check_failed`) → `failed`, warning with the reason; no retry.
- Concurrency: one worker run at a time per account (`concurrency: social-<account>`), rows claimed with a conditional `UPDATE … WHERE status='queued' RETURNING`.

### 8.5 Webhooks vs polling
At ≤ ~15 posts/day/platform, **polling inside the worker run is enough** (IG 1/min ≤ 5 min, TikTok 30/min, FB status field). Later, optionally: TikTok `authorization.removed` and Meta deauthorize/data-deletion callbacks on Studio (Meta requires those URLs for a Live app anyway [V-old]). [Rec]

### 8.6 Publishing workflow diagram
```mermaid
flowchart TD
  A[channel-autopilot.yml<br/>channel-pipeline.mjs] --> B[Topic → Script → Review gate → Voice → Assets → Render → QC]
  B --> C[GitHub Release archive<br/>final MP4 + sha256]
  B --> D[YouTube upload<br/>upload_intents mutex]
  D --> E{verify-run OK?}
  E -- no --> W1[warning + NTFY<br/>no social rows]
  E -- yes --> F[enqueue.mjs fail-open<br/>1 publications row per enabled destination]
  F --> G[(Neon: publications<br/>status=queued, scheduled_for)]
  H[social-publish.yml cron] --> I[social-publisher.mjs<br/>claim due rows]
  G --> I
  I --> J[download archive asset]
  J --> K[variants.mjs<br/>platform encode + caption]
  K --> L{adapter}
  L --> FB[Facebook<br/>video_reels start → rupload → finish SCHEDULED]
  L --> IG[Instagram<br/>resumable container → poll → media_publish at slot]
  L --> TT[TikTok<br/>creator_info → FILE_UPLOAD → inbox draft<br/>or Studio-confirmed direct post]
  FB & IG & TT --> M[(publication_attempts<br/>external ids, status, errors)]
  M --> N{outcome}
  N -- published/scheduled --> O[Studio: per-video chips + Social page]
  N -- retryable/quota --> G
  N -- auth/terminal --> W2[account needs_relogin / failed<br/>warning + NTFY + Reconnect button]
  P[analytics-nightly.yml] --> Q[adapter.metrics → social_metrics] --> O
```

---

## 9. Database changes proposal

All new tables, ensure-schema-on-write in their store modules (the house pattern). **No change to `channels`, `upload_intents`, `jobs`, or BYOK tables.**

```sql
-- Who we can post as. Tokens encrypted with the social key domain (§11).
CREATE TABLE IF NOT EXISTS social_accounts (
  id uuid PRIMARY KEY,
  platform text NOT NULL CHECK (platform IN ('facebook','instagram','tiktok')),
  external_id text NOT NULL,            -- Page id / IG user id / TikTok open_id
  parent_account_id uuid,               -- IG → its FB Page row
  handle text, display_name text, account_type text,   -- e.g. BUSINESS/CREATOR
  token_enc text,                       -- AES-256-GCM blob (null for IG riding on Page token)
  token_key_version int NOT NULL DEFAULT 1,
  token_rev int NOT NULL DEFAULT 0,     -- optimistic lock for TikTok refresh rotation
  scopes text[] NOT NULL DEFAULT '{}',
  access_expires_at timestamptz, refresh_expires_at timestamptz,
  status text NOT NULL DEFAULT 'connected'
    CHECK (status IN ('connected','needs_relogin','revoked','disabled')),
  connected_by text, connected_at timestamptz NOT NULL DEFAULT now(),
  last_checked_at timestamptz, last_error text,
  meta jsonb,
  UNIQUE (platform, external_id)
);

-- Which channel posts where, with per-platform settings.
CREATE TABLE IF NOT EXISTS channel_destinations (
  channel_slug text NOT NULL,
  platform text NOT NULL,
  social_account_id uuid NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  mode text NOT NULL DEFAULT 'auto',    -- auto | draft | manual_confirm
  config jsonb NOT NULL DEFAULT '{}',   -- caption template, hashtags, ai_label, slots, variant, privacy default (not TikTok)
  updated_by text, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (channel_slug, platform)
);

-- One row per (video × destination). Generalizes upload_intents.
CREATE TABLE IF NOT EXISTS publications (
  id uuid PRIMARY KEY,
  dedupe_key text NOT NULL UNIQUE,      -- platform:account:source_video_id:variant
  channel_slug text NOT NULL, platform text NOT NULL, social_account_id uuid NOT NULL,
  source_kind text NOT NULL,            -- short | doc | clip
  source_video_id text,                 -- YouTube id it was cut from
  job_id uuid, source_asset text, content_hash text,
  caption text, title text, options jsonb,     -- final per-platform metadata
  status text NOT NULL DEFAULT 'queued' CHECK (status IN
    ('queued','awaiting_confirm','uploading','processing','scheduled','published','held','failed','cancelled')),
  scheduled_for timestamptz,
  external_handle text,                 -- FB video_id / IG container / TikTok publish_id (written BEFORE bytes)
  external_post_id text, permalink text,
  attempts int NOT NULL DEFAULT 0, next_attempt_at timestamptz,
  last_error_class text, last_error text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS publications_due_idx ON publications (status, next_attempt_at, scheduled_for);
CREATE INDEX IF NOT EXISTS publications_channel_idx ON publications (channel_slug, created_at DESC);

CREATE TABLE IF NOT EXISTS publication_attempts (
  id bigserial PRIMARY KEY, publication_id uuid NOT NULL,
  attempt_no int NOT NULL, phase text NOT NULL,      -- prepare|upload|poll|finalize
  started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
  http_status int, error_code text, error_class text, detail text   -- redacted, never tokens/URLs
);

CREATE TABLE IF NOT EXISTS social_metrics (
  publication_id uuid NOT NULL, captured_on date NOT NULL,
  metrics jsonb NOT NULL,               -- platform-native names kept as-is
  PRIMARY KEY (publication_id, captured_on)
);
```
Notes:
- Registry `destinations.*` fields stay as a **read fallback** during migration; Studio writes the new tables; a later slice removes the fallback.
- `job_steps` vocabulary gains one step (`distribute` = enqueue) — a small additive change to `lib/job-store.mjs` `STEP_NAMES`.
- `social_metrics` is separate from YouTube `analytics_snapshots` (different grain: per publication vs per channel/day). A channel/day roll-up for the Social page is a view.

---

## 10. Backend implementation proposal

1. **`lib/social/graph-version.mjs`** — single constant; replace the 6+ hard-coded `v20.0`/`v21.0` strings (Phase 0/1). Weekly CI check that warns when the pinned version is < 120 days from expiry (reads the changelog table, falls back to a hard-coded date map).
2. **Stores** — `accounts-store.mjs`, `publications-store.mjs` modelled on `lib/upload-intents.mjs` (same tests style with a fake `dbClient`).
3. **`enqueue.mjs`** — called in `yt-daily.mjs` / `yt-deepdive.mjs` / clips lane right after the YouTube upload is verified, wrapped in try/catch, fail-open, never blocks. During migration it **also** keeps writing `fb-outbox` (feature flag `SOCIAL_V2=shadow|on`).
4. **Adapters** — §8.2; per-platform encode profiles:
   - FB/IG Reels: 1080×1920, 30 fps CFR, H.264 high, closed GOP (`-g 60 -keyint_min 60 -sc_threshold 0`), yuv420p, AAC 48 kHz 128 k+, `+faststart`, ≤ 90 s (FB) / ≤ 300 MB (IG).
   - TikTok: same base; **no app-added watermark/branding**; `is_aigc` set honestly.
   - Today `fb-variant.mjs` sets neither `-ar 48000`, `-pix_fmt yuv420p` nor a GOP — add to the profile. [R]
5. **Worker** — `social-publisher.mjs` + `social-publish.yml` (cron every ~20 min + dispatch input `platform`, `publication_id`). Concurrency group per account. Needs `DATABASE_URL`, `MASTER_KEY`, `GITHUB_TOKEN`, platform app ids/secrets.
6. **Token maintenance** — inside the worker: TikTok refresh-on-use with `UPDATE … WHERE token_rev = $old` (rotation-safe); Meta daily health check (reuse `checkFacebook`); expiry warnings at T-14 d (TikTok refresh, IG-Login tokens if ever used).
7. **Warnings** — new codes: `social_auth_needed`, `social_publish_failed`, `social_quota_deferred` (info), `social_token_expiring`, `graph_version_expiring`.
8. **Studio API routes** — `/api/social/meta/start|callback`, `/api/social/tiktok/start|callback`, `/api/social/accounts` (list/disconnect/check), `/api/social/destinations`, `/api/social/publications` (list/retry/cancel/confirm), `/api/social/tiktok/creator-info`.
9. **Retire after parity** — `fb-crosspost.mjs`, `ig-crosspost.mjs`, `ig-slot-poster.yml`, `fb-now.yml` reels job, `quarry-studio-server.mjs`, `quarry-studio-token.json`, uguu hosting for video, `FB_PAGE_TOKEN` secret. Retirement is its own reviewed slice, never mixed with new code.

---

## 11. Security and OAuth strategy

- **Separate from BYOK:** new table (`social_accounts`), new module (`social-vault.mjs`), new key domain `sha256('quarry-social-tokens-v1|' + MASTER_KEY)`. BYOK keys (`quarry-channel-keys-v2|`) and YouTube tokens (`quarry-studio-tokens-v2|`) are untouched. A compromise or bug in one domain cannot decrypt another.
- **Same crypto as the house standard:** AES-256-GCM, random 12-byte IV, auth tag, fail-closed decrypt (wrong key → null). No legacy fallback for this new domain — `MASTER_KEY` required.
- **OAuth flow (reuse the YouTube route pattern):** owner-only start route → random `state` in an HttpOnly SameSite=Lax cookie (10 min) and/or HMAC-signed link-mode state → callback verifies state + Studio session → server-side code exchange (client secret never leaves the server) → tokens encrypted → only `handle`, status and scopes ever reach the browser.
  - Meta: Facebook Login for Business, scopes `pages_show_list, pages_read_engagement, pages_manage_posts, instagram_basic, instagram_content_publish, instagram_manage_insights, read_insights` (+ `business_management` only if Pages sit in a Business Manager). Exchange → long-lived user token → `GET /me/accounts` → store **each Page token** and its linked IG id as separate rows; keep the user token only if needed for re-listing.
  - TikTok: Login Kit, scopes `video.upload` (+ `video.publish` only once audit is pursued, + `user.info.basic`, `user.info.stats`, `video.list` for analytics — each extra scope is audit surface; request the minimum).
  - Redirect URIs: Studio's production https domain (static paths). Replaces the GitHub Pages callback in `tiktok-app-site/`.
- **Revocation:** Disconnect button = provider revoke call (TikTok revoke endpoint; Meta `DELETE /{user-id}/permissions`) + wipe `token_enc` + status `revoked`. Handle TikTok `authorization.removed` and Meta deauthorize callbacks when webhooks are added.
- **Logging:** never log tokens, upload URLs (`upload_url` / rupload session URLs are bearer-capable, same rule as `session_uri` in `upload-intents.mjs`), or raw provider bodies; classify then truncate.
- **Secrets in CI:** worker gets `MASTER_KEY` + `DATABASE_URL` (both already used by workflows) + app secrets. Per-account tokens never become GitHub secrets.
- **Audit log:** connect/disconnect/destination changes/manual retries → existing `audit_log`.
- **Roles:** connect/disconnect owner-only (as YouTube); staff can retry/cancel; client role sees only own channels' publications (existing `route-roles`).

---

## 12. Frontend / dashboard proposal (existing design system: `components/ui.js`, `DataTable`, `Drawer`, `SlideoutDrawer`, `Chip`, `Segmented`, `PublishTimeInput`, warnings bell)

| Surface | Change |
|---|---|
| Settings › Accounts (`components/settings/AccountsTab.js` + `lib/accounts-health.mjs`) | "Connect Facebook & Instagram" (one Meta login lists Pages + linked IG), "Connect TikTok". Rows reuse the status words Connected / Needs re-login / Can't check; Reconnect & Disconnect buttons. |
| Channel wizard step 6 (`DestinationsStep.js`) | Pickers from connected accounts instead of free-text IDs (keep text fallback until migration ends). |
| Channel page → new "Distribution" tab | Per platform: enable toggle, mode (auto / draft / confirm), caption template + hashtags with live limit counters (IG 2200/30/20, TikTok 2200, FB title 255), AI-label default, slot times (IG/TikTok need ours; FB native), variant on/off, preview of the last generated caption. |
| Videos / Calendar | Per-video chips: `YT ✓ · FB scheduled 18:20 · IG ⟳ retry 14:05 · TT awaiting you`. Drawer with attempts timeline, error in plain words, Retry / Cancel / Open post. |
| Review page | For gated channels: optional per-platform caption edit before approve. |
| TikTok composer (required by TikTok) | Preview player, creator nickname/avatar from `creator_info`, privacy dropdown **with no default**, comment/duet/stitch toggles unchecked, commercial-content disclosure, consent text, "processing may take a few minutes" state. Used for direct posts and as the audit demo. |
| Social page (`app/social/page.js`) | Add TikTok tab only when a real account is connected (honesty doctrine); counts from `social_metrics` + live health; per-platform top videos. |
| Warnings | New codes surface in the existing bell + `/warnings`. |

---

## 13. Phased implementation roadmap

Each phase follows the repo's loop: EARS spec → owner approval → plan → QA file → build (TDD) → QA evidence → PLAN.md add-only update. YouTube is never on the critical path of any phase.

### Phase 0 — Meta reality check + version hygiene (S, ~½–1 day)
- **Objective:** know whether Meta posts are even visible before building more; stop calling an expired API.
- **Owner steps (manual):** record the Meta app's type, mode (Development/Live), purpose, granted permissions; confirm which Pages and IG pro accounts exist and are linked; publish one test Reel (existing script, one channel) and view it logged-out.
- **Code:** bump Graph version to one constant in the 6 call sites (or at minimum to a supported version); fix PLAN T1 (`execFileSync` import). No schema.
- **Reuse:** `fb-crosspost.mjs`, `ig-crosspost.mjs`, `accounts-health.mjs`.
- **Tests:** existing suite green; a unit test that no file contains a hard-coded `graph.facebook.com/v2x` outside the constant.
- **Blockers:** Meta app in Development mode → posts invisible to the public; app must go Live (needs privacy-policy URL, data-deletion URL, icon).
- **Exit:** a Reel visible to a logged-out browser, written down with URL.

### Phase 1 — Distribution foundation, shadow mode (M, ~2–3 days)
- **Objective:** DB-backed accounts, destinations and publications with zero posting.
- **New:** `social_accounts`, `channel_destinations`, `publications`, `publication_attempts` stores; `social-vault.mjs`; `enqueue.mjs` (fail-open, `SOCIAL_V2=shadow`); `social-publisher.mjs` skeleton with a `dryrun` adapter; `social-publish.yml` (dispatch only).
- **Changes:** one guarded call in `yt-daily.mjs`/`yt-deepdive.mjs` after verified upload; `distribute` step name in `job-store`.
- **Frontend:** read-only "Distribution" list on the channel page showing shadow rows.
- **Tests:** store unit tests (mutex, re-claim, state machine, never-throw, no token in logs); enqueue fail-open test with a dead DB; vault round-trip + wrong-key-null.
- **Exit:** a week of production runs creating correct shadow rows, YouTube unaffected.

### Phase 2 — Facebook Pages via the new path (M–L, ~3–4 days)
- **Objective:** replace `fb-crosspost.mjs` with the FB adapter for one pilot channel, then all.
- **New:** Meta connect routes (FB Login for Business → Page tokens encrypted), `adapters/facebook.mjs` (rupload Reels, `SCHEDULED`, status poll, error classes), encode profile, Accounts UI connect/reconnect, Distribution tab (FB), per-video chips.
- **Reuse:** `fb-variant.mjs`, `checkFacebook`, warnings, archive download, OAuth route pattern.
- **Tests:** adapter tests with recorded fixtures (start/transfer/finish, lost-response → poll handle, 1363xxx terminal, 80001 defer); QA: real scheduled Reel on the pilot Page, visible logged-out; kill-the-runner-mid-upload test does not double-post.
- **Blockers:** Phase 0 visibility; Studio prod redirect URL.
- **Exit:** 7 days pilot, 0 duplicates, then cut over and retire `fb-crosspost` reels path (separate slice).

### Phase 3 — Instagram Reels (M, ~2–3 days)
- **New:** `adapters/instagram.mjs` (resumable container, poll ≤ 5 min, publish at `scheduled_for`, `content_publishing_limit` preflight, `is_ai_generated`, optional `trial_params`), Distribution tab (IG: slot times, caption limits).
- **Reuse:** the Meta connection from Phase 2 (IG id from the Page), `ig-crosspost.mjs` logic, slot times from `ig-slot-poster.yml`.
- **Retire (later slice):** uguu.se video hosting, `ig-slot-poster.yml`, `yt-mcp/ig-state.json`.
- **Tests:** container ERROR/EXPIRED handling, 24 h expiry re-create, limit deferral, no duplicate on publish retry.
- **Blockers:** IG accounts must be Business/Creator and linked to the Page; originality/duplicate rules (one account per content stream).

### Phase 4 — Analytics (M, ~2 days)
- **New:** `metrics()` for FB (`video_insights`) and IG (media insights, 48 h delay) in `analytics-nightly.yml`; `social_metrics`; Social page per-platform views; Excel daily report sheet (optional).
- **Permissions:** `read_insights`, `instagram_manage_insights` (requested in Phase 2 consent to avoid re-consent).

### Phase 5 — TikTok (L, external blocker)
- **5a (M):** Login Kit connect in Studio (rotation-safe refresh, encrypted), `adapters/tiktok.mjs` with `FILE_UPLOAD` + **inbox drafts** (`video.upload`), ≤ 5 pending guard, clips-lane parts for docs. Owner finishes posts in the app. Sandbox/unaudited first.
- **5b (M):** Studio TikTok composer (full guideline UX) calling Direct Post (`video.publish`); in unaudited mode posts are `SELF_ONLY` — fine for testing and for the audit demo video.
- **5c (S + waiting):** audit submission with demo; honest positioning. Expect possible rejection (own-account use is named unacceptable).
- **5d (S, only if needed and approved):** `adapters/vendor-uploadpost.mjs` or Zernio behind the same interface; vendor token stored in the social vault.
- **Retire:** `quarry-studio-server.mjs`, plaintext token file, GitHub Pages callback.
- **Blockers:** app approval, audit, possible Pakistan-region availability issues [V-old].

### Phase 6 — Hardening (S–M)
- Webhooks (TikTok `post.publish.*`, `authorization.removed`; Meta deauthorize), Graph-version expiry probe, retention for `publication_attempts`, per-channel cadence rules (e.g. 1 native reel/page/day from the 2026-09-20 audit), removal of registry `destinations` fallback.

| Phase | Complexity | Depends on | Touches YouTube path? |
|---|---|---|---|
| 0 | S | owner Meta access | No (FB code only) |
| 1 | M | 0 | One fail-open call |
| 2 | M–L | 1, Studio URL | No |
| 3 | M | 2 | No |
| 4 | M | 2/3 | No |
| 5 | L | 1 (+ TikTok approvals) | No |
| 6 | S–M | 2–5 | No |

---

## 14. Risks, limitations, unresolved questions

### Risks
| Risk | Evidence | Mitigation |
|---|---|---|
| Graph v21 (IG code) expires 2027-01-21; v20 already expired | [V][R] | Phase 0 constant + expiry probe |
| Meta posts invisible (app Development mode) — would explain "60 reels = 2 views" | [V] app modes; hypothesis [V-old] | Phase 0 logged-out check before anything else |
| Low Meta reach from duplicate/unoriginal signals; identical copies across own accounts only the original is recommended | [V-old] | One account per content stream; platform variants; unique captions; no YouTube end-screens |
| TikTok audit rejection (own-account tool) | [V] | Drafts path; composer; vendor fallback decided by owner |
| TikTok "no app-added watermark/branding" vs our intro/end cards | [V] | TikTok variant without app-added overlays; brand only as part of the creative itself **[A] interpretation** |
| Music licensing off YouTube (incompetech CC BY needs credit; YouTube Audio Library not cleared off-YT) | [V-old] | Credit line in captions; music source flag per render; skip platforms when the track isn't cleared |
| AI labeling | `is_ai_generated` / `is_aigc` exist [V] | Default per channel, honest |
| Token rotation race (TikTok) | [V] rotating refresh | Optimistic lock `token_rev` |
| Single fleet `FB_PAGE_TOKEN` | [R] | Per-Page tokens in vault |
| Platform caps (FB 30, IG 50, TikTok ~15/day, 5 drafts) | [V] | Quota-aware scheduler; our volume is far lower |
| Account suspension waves (Meta) | [V-old] | API-only, human login, slow ramp |
| Monetization for a Pakistan-resident owner largely unavailable on all three | [V-old] | Judge by reach/funnel, not RPM |

### Limitations of this research
- Meta's token-invalidation page and the FB webhook guide returned 404 today; FB long-video length/size limits are not on the publishing page.
- TikTok: domain-verification page 404 (rules taken from the media transfer guide); revoke endpoint and the exact scope for video stats fields not confirmed; how the audit restriction applies to inbox drafts is not stated.
- Graph "latest version" is inconsistent between pages (v26 in the table, v27 in examples).
- Vendor claims (uptime, audit status) are self-reported; no vendor TOS read.
- No live API call was made from this session (read-only research).

### Questions for you (these decide the plan)
1. **Unpause?** Platforms were paused on 2026-10-23 for a "YouTube-only focus". Is distribution back in scope now, and for which channels?
2. **Meta app:** can you check its mode (Development/Live), type and permissions (Phase 0, ~15 min)? Which Pages and IG Business/Creator accounts exist, and which channel maps to which?
3. **Pilot order:** engineering-wise I recommend **Facebook → Instagram** (simpler upload, native scheduling, proves the Meta connection). The 2026-11-24 research ranked **Instagram first** for reach and policy reasons. Both use the same Phase 1–2 foundation. Which pilot do you want?
4. **TikTok model:** (a) drafts that you finish in the app, (b) one click per post in Studio (private until audited), (c) attempt the audit, (d) pay a vendor for unattended public posts (~$16–24/mo Upload-Post Basic, or Zernio ~$6/account after 2 free). Any combination?
5. **Studio production URL** for OAuth redirects (PLAN T18 says localhost only; code suggests Vercel).
6. **Variants:** keep `fb-variant.mjs` style edits (intro/end cards, 4 % speed-up) for Meta? Drop them for TikTok?
7. **Long documentaries:** post full docs to FB as Page videos, or only clips to all three?

---

*Nothing in this document has been implemented. After your approval of the approach and answers to §14, the next step is an EARS spec for Phase 0 + Phase 1 (per AGENTS.md), then a PLAN.md add-only entry.*
