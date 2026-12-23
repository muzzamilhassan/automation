# Quarry Studio as a public service (multi-creator TikTok posting)

*2026-12-23 · **Approved by the owner on 2026-12-23 with every recommended choice (N1–N7, bold). Later the same day the owner changed N2 to Vercel Hobby (free) with Blob guards; see N2.** Tracked in issue #132 (follow-up).*
*Builds on: [Phase 2 (Facebook)](2026-12-19-social-distribution-phase2-facebook-design.md) · [Phase 3 (Instagram)](2026-12-22-social-distribution-phase3-instagram-design.md) · [Phase 4 (analytics)](2026-12-22-social-distribution-phase4-analytics-design.md) · [Phase 5 (TikTok) incl. "Step 0 result"](2026-12-22-social-distribution-phase5-tiktok-design.md) · [Meta app runbook](../../runbooks/meta-app-quarry-studio.md).*

## In plain English

TikTok refused our earlier app because it only posted to our own accounts. TikTok approves apps that **real outside creators** use. So Quarry Studio becomes a small public website where any creator can:

1. sign in with Google;
2. connect their own TikTok account;
3. upload a short video they made;
4. fill in TikTok's required post screen (privacy, comments, labels, consent) and press **Post now**, or pick a time;
5. watch it go out on a simple "My posts" page, and disconnect or delete everything at any time.

**What clients get at launch: TikTok only.** Posting to *other people's* Facebook Pages and Instagram accounts needs Meta's "Advanced Access". Meta only gives that to apps linked to a **verified business**, and you told us you have no registered business. Meta also stopped allowing individual verification, and it only allows employees (or people acting for you) as app testers. So there is no honest way to offer Facebook/Instagram to clients today. Your own 4 channels keep posting to Facebook and Instagram exactly as now; nothing there changes.

Your own channels become normal users for TikTok. When a clip is ready, your phone gets a link. You open it, check the post screen, and tap Post. TikTok's rules require a person to confirm each post, so this tap can't be automated away.

**Until TikTok finishes its audit**, TikTok only allows posts that are private ("only me"), only to private accounts, and only for 5 users a day. The site says so plainly. Public posting starts after TikTok approves the app **and** passes its audit.

Strangers can never see or reach your panel, your channels, your YouTube keys or your settings. They get their own separate login, their own pages and their own data.

## What the repo has today (read 2026-12-23)

| Thing | State |
|---|---|
| Panel login | `qs_session` cookie (signed claims + opaque token in Neon `sessions`), roles `owner/staff/client` (`users.role` CHECK). Google sign-in refuses non-invited emails (`api/auth/google/callback`). |
| Front door | `studio/proxy.js` + `lib/route-roles.js`. **An unlisted path is open to any signed-in role.** So adding a new role to this system would expose every unlisted route. |
| Social tables | `social_accounts` (UNIQUE `(platform, external_id)`, no owner column), `channel_destinations` (keyed by `channel_slug`), `publications` (`channel_slug NOT NULL`, `source_kind IN (short, doc, clip)`, `source_asset` = GitHub Release archive), `publication_attempts`. |
| Global functions that would cross tenants | `revokeMetaAccounts()` revokes **every** Facebook/Instagram row. `pruneUnmappedPages()` deletes every Page row not used by a channel. `listAccounts()` lists all. |
| Vault | `social-vault.mjs`, AES-256-GCM, key `sha256('quarry-social-tokens-v1|'+MASTER_KEY)`, no row binding. |
| Publisher | `social-publisher.mjs` in GitHub Actions every 20 min (public repo: **public logs**), `media.mjs` downloads from public GitHub Releases. |
| Rate limiter | `studio/lib/rate-limit.mjs` (Neon, fail-open by design: a cost guard, not an auth gate). |
| TikTok apps | `autoposts` (org-owned, rejected 2026-09-03; `.env` `TIKTOK_CLIENT_KEY/SECRET` belong to it, stay unused). **Quarry Studio 7681985430409742356** (owned by the owner as an individual, empty draft, created 2026-09-05). |
| Meta app | Quarry Studio 1146131941522176: Published, Business type, no business portfolio, Standard Access, 7 permissions. Serves only the owner's assets. |

## Owner decisions recorded

1. (2026-12-23) Web address stays **https://quarry-studio.vercel.app** (no own domain).
2. (2026-12-23) **Open sign-up, free beta.**
3. (2026-12-23) Submit the **"Quarry Studio" TikTok app** (7681985430409742356, owned by the owner as an individual).
4. (2026-12-23) Launch scope asked for: TikTok + Facebook + Instagram for clients. **Changed by decision 5.**
5. (2026-12-23) **The owner has no registered business: plan without Meta Business Verification** or anything that needs company documents.

## Decisions N1–N7, approved 2026-12-23: the recommended choice (bold) in each

- **N1. Client Facebook/Instagram.** **Launch TikTok-for-clients only.** The owner's own channels keep Facebook/Instagram through the existing Standard-Access app. Add client Facebook/Instagram later through one of:
  - (a) registering a business, then Business Verification and App Review;
  - (b) a vendor with its own approved Meta app: Upload-Post Professional ($50/month, or $33/month yearly, white-label, 25 profiles) or Zernio ($6/account/month for accounts 3–10, $3 for 11–100).

  Each is a separate decision when ≥5 clients ask. Not allowed, and not planned: adding clients as Meta app Testers ("only … if they are your employee").
- **N2. Hosting and video storage.** **Vercel Pro ($20/month) with a private Vercel Blob store.** Hobby is "personal or non-commercial use" only. Hobby Blob gives 1 GB of storage and 10 GB of transfer, and exceeding either locks Blob for 30 days, which would break the service. Alternatives: Hobby + Cloudflare R2 (10 GB free, free egress; new vendor; Hobby terms still apply), or Hobby + Blob (not recommended).
  - **CHANGED 2026-12-23 by the owner: stay on Vercel Hobby (free).** Videos go to a private Hobby Blob store with the "Hobby guards" below (D6, SVC-17, SVC-19) so the 1 GB storage / 10 GB transfer cliff is never reached. The service stays free with no ads and no payments, which keeps it personal/non-commercial; charging money later needs Pro first. If the beta outgrows the guards, the fallback is Cloudflare R2 (10 GB free), a separate owner decision. S4 re-reads the current Hobby Blob limits (storage, transfer, operations) in Vercel's docs before building.
- **N3. Beta cap.** **50 creators**, then a waitlist. Env `SVC_MAX_CREATORS=50`.
- **N4. Operator on legal pages.** **The owner as an individual operator**, plus a new dedicated support Gmail. No business name, because none exists.
- **N5. Owner's TikTok.** **Connected in `/app` under the owner's own creator account** (marked operator). Facebook/Instagram connections stay in the panel as today.
- **N6. Video limits.** **MP4/MOV, ≤250 MB, ≤600 s and ≤ the creator's `max_video_post_duration_sec`; ≤10 waiting videos and ≤30 uploads per 30 days per creator.**
- **N7. Before TikTok's audit.** **Sign-up stays open, with a banner:** "TikTok posts are private until TikTok completes its review of Quarry Studio."

---

## Goal

Any creator can sign up, connect their own TikTok, upload a video and publish or schedule it through a composer that meets TikTok's Content Sharing Guidelines. Each creator sees only their own data. The owner's panel and pipeline stay unreachable to them. The owner's own channels use the same TikTok flow with one confirming tap per clip.

## Architecture overview

| Component | Responsibility |
|---|---|
| **Public site** (`/` for logged-out visitors → `/welcome`, `/privacy`, `/terms`, `/data-deletion`) | The real product description TikTok requires, with visible legal links |
| **Creator zone** (`/app/*` pages, `/api/svc/*` APIs) | Sign-in, connect TikTok, upload, composer, queue, settings and deletion. Own identity, own tables |
| **Panel zone** (everything else) | Unchanged owner/staff/client panel |
| **Operator console** (`/svc-admin`, owner only, panel zone) | List creators (id, status, counts), suspend or unsuspend. No access to tokens or videos |
| **Publisher** (`social-publisher.mjs`, GitHub Actions every 20 min, plus a dispatch on "Post now") | Posts due rows for pipeline and creators. Adds the TikTok Direct Post adapter |
| **Storage** | Neon (tables), private Vercel Blob (uploaded videos), social vault (tokens) |

## Decisions

### D1: Security architecture: separate identity, same deployment (see ADR-A)

Options compared:

| | (a) "creator" role in `users`/`qs_session` | (b) Separate Next.js app/Vercel project behind a multi-zone rewrite | **(c) Separate identity namespace in the same deployment** |
|---|---|---|---|
| Isolation from the panel | Weak: the route matrix is default-allow, and every route must be re-audited forever | Strongest: separate code and separate env secrets | Strong: the creator cookie is never read by panel auth; panel cookies are never read by creator auth |
| Same domain | Yes | Only through rewrites (proxy hop, OAuth callbacks via rewrite, hard reloads between zones) | Yes |
| Ops burden | Low | Two deploys (the panel is already a manual `vercel --prod`) and two env sets | Low |
| Secret exposure if a creator route has a bug | All panel env | Only svc env | All panel env. Mitigated by the import boundary, no server-side fetch of user URLs, and small surface |

**Choice: (c).** (b) is the right move if the service grows past roughly 500 creators or takes payments; ADR-A records how to get there.

Rules:
1. A creator never gets a `users` row or a `qs_session`. A panel user never gets authenticated by `qs_svc`.
2. Creator pages live only under `/app` and `/app/*`, creator APIs only under `/api/svc/*`. The proxy treats both prefixes as the creator zone.
3. Import boundary: files under `studio/app/app/**`, `studio/app/api/svc/**`, `studio/lib/svc/**` and `studio/components/svc/**` may import only from:
   - `studio/lib/svc/**`, `studio/components/svc/**`;
   - `studio/lib/social/social-store.mjs`, `studio/lib/social/social-vault.mjs`;
   - `studio/lib/db.mjs`, `studio/lib/rate-limit.mjs`, `studio/lib/provider-routing.js` (only `adaptPostgres`), `studio/lib/ntfy-alert.mjs`;
   - packages `react`, `next/*`, `lucide-react`, `@vercel/blob`, `node:crypto`.

   This is enforced by `tests/svc-boundary.test.mjs`.
4. Creator code never fetches a URL supplied by a user (no SSRF). Videos go browser → Blob directly.
5. Every svc store function takes `creatorId` as its first argument, taken from the session, never from the request body or query.

### D2: Proxy and routing

`studio/proxy.js` order (first match wins):
1. `isPublicPath(p)` (existing) **or** `isSvcPublicPath(p)` → pass. New module `studio/lib/svc/svc-paths.mjs` exports:
   - `isSvcPublicPath(p)`: `/welcome`, `/privacy`, `/terms`, `/data-deletion`, `/data-deletion/status/*`, `/app/sign-in`, `/api/svc/auth/google/start`, `/api/svc/auth/google/callback`, `/api/svc/tiktok/webhook`, `/api/svc/meta/data-deletion`, and the TikTok signature file path(s) listed in env `SVC_VERIFY_FILES` (comma list of exact paths, e.g. `/tiktokXXXX.txt`).
   - `isSvcZone(p)`: `p === '/app' || p.startsWith('/app/') || p.startsWith('/api/svc/')`.
2. `p === '/'` and no valid `qs_session` claims → `NextResponse.rewrite('/welcome')` (the anonymous home is the product site). With a panel session, `/` is the panel as today.
3. `isSvcZone(p)` → validate `qs_svc` claims (signature + expiry) only.
   - Missing or invalid: APIs get 401 `{error:'sign in at /app/sign-in'}`; pages redirect to `/app/sign-in?next=`.
   - `qs_session` is ignored here.
4. Otherwise (panel zone), the existing logic runs unchanged. `qs_svc` is ignored.

`studio/lib/safe-next.mjs` `isBarePath()` also returns true for `isSvcZone(p)` and the public pages, so the panel `AppShell` (which fetches `/api/me`, `/api/brands`, `/api/review`) never mounts for creators. Creator pages use `studio/components/svc/SvcShell.js`.

### D3: Creator identity

- **Google sign-in** reuses the existing Google OAuth client (`YOUTUBE_CLIENT_ID/SECRET`, scopes `openid email profile` only) with a new redirect URI `https://quarry-studio.vercel.app/api/svc/auth/google/callback` (owner adds it in Google Cloud).
  - `email_verified` must be true.
  - State cookie `qs_svc_gstate` (HttpOnly, 10 min, Path `/api/svc/auth/google`).
- **First sign-in creates** `svc_creators` with `status='active'`, or `'waitlisted'` when the active count ≥ `SVC_MAX_CREATORS`, or when `SVC_OPEN=off`.
  - If the email equals `SVC_OPERATOR_EMAIL`, the row gets `is_operator=true`.
  - The Terms and Privacy versions accepted on the sign-in screen are stored (`tos_version`, `tos_accepted_at`).
- **Sessions:** table `svc_sessions`; cookie `qs_svc` = `hex(json{t,c,x}).hmac` where `t` = 64-hex opaque token (only its sha256 is stored), `c` = creator id, `x` = expiry ms (30 days).
  - HMAC key = `sha256('quarry-svc-session-v1|' + MASTER_KEY)`, separate from the panel's session key.
  - Cookie flags: `HttpOnly; Secure; SameSite=Lax; Path=/`.
- `getCreator(req)` (`studio/lib/svc/svc-auth.mjs`): verify claims, look up `svc_sessions` by hash (revoked or expired → null), load the creator (status `active` required for any mutation; `waitlisted` may only read `/api/svc/me` and delete the account; `suspended` → 403 `{error:'account suspended'}`).
  - **Fail closed:** DB unreachable → null. This differs from the panel's fallback on purpose.
- Sign-up throttle: `allow({bucket:'svc-signup', key: ipHash, limit:5, windowSec:3600})` before creating a row.

### D4: Tenancy in the data model (see ADR-B)

- `social_accounts.creator_id`: NULL means a panel/pipeline-owned account (today's Facebook and Instagram rows); non-NULL means owned by that creator.
- **One social account belongs to at most one owner.** UNIQUE `(platform, external_id)` stays. The connect upsert only updates a row it owns:
  `ON CONFLICT (platform, external_id) DO UPDATE … WHERE social_accounts.creator_id IS NOT DISTINCT FROM EXCLUDED.creator_id RETURNING id`.
  Zero rows back → `{ok:false, error:'owned_by_other'}` → the UI says "This TikTok account is already connected to another Quarry Studio account."
- **Disconnect in the creator zone deletes** the account row (after the platform revoke) and cancels its non-terminal publications, so the account is free for whoever really owns it.
- Panel-side functions are scoped so they can never touch creator rows: `revokeMetaAccounts`, `pruneUnmappedPages`, `listAccounts`, `destinationRefs` and `linkDestinations` add `AND creator_id IS NULL` (or, for `linkDestinations`, `creator_id IS NULL OR creator_id = <operator id>`).
- `publications` gets `creator_id`, `origin`, `media_id`, `consented_at`. Pipeline rows take `creator_id` from the linked account (NULL for Facebook/Instagram today).
- **Every creator read or write filters `creator_id = $1`.** The publisher additionally refuses a row whose `creator_id` differs from its account's `creator_id` (`terminal`, class `tenant_mismatch`).

### D5: Token vault v2 (row-bound)

- `encryptToken(obj, {aad})` writes `v2.<iv>.<tag>.<ct>` with GCM additional data `aad = 'social_accounts:' + accountId`.
- `decryptToken(enc, {aad})` accepts v2 (AAD must match) and legacy 3-part v1 (no AAD) for existing rows.
- Creator rows are always v2. Because the account id is needed before encryption, the connect flow calls `store.reserveAccountId(platform, externalId, creatorId)` first, or generates the uuid in code and passes it to the upsert.
- Same key domain `quarry-social-tokens-v1|`; key rotation is out of scope.

### D6: Uploads and storage

- Private Vercel Blob store `quarry-svc-media` (N2), created by the owner in the Vercel dashboard. **CREATED 2026-12-23** (private, region iad1) and connected to `quarry-studio` (Production + Preview, not sensitive) with prefix `SVC_BLOB`, so Vercel holds `SVC_BLOB_READ_WRITE_TOKEN`, `SVC_BLOB_STORE_ID`, `SVC_BLOB_WEBHOOK_PUBLIC_KEY`. The panel's own store `quarry-blob` keeps `BLOB_READ_WRITE_TOKEN`: creator code SHALL read only `SVC_BLOB_READ_WRITE_TOKEN` (pass it as `token` to every `@vercel/blob` call; never rely on the default env name). The same value goes to GitHub secret `SVC_BLOB_READ_WRITE_TOKEN`.
- **Hobby limits are per ACCOUNT, shared by all 6 Blob stores** (1 GB stored, 10 GB transfer, 10k simple and 2k advanced operations a month). On 2026-12-23 the other stores (mainly the panel's `quarry-blob`) already used 385 MB, so the svc budget is 0.3 GB, not 0.8. Uploads (`put`, multipart parts) and `list` are advanced operations: S4 keeps them few (one `put` per video, no multipart under 100 MB if the SDK allows, no listing; cleanup deletes by stored pathname).
- Browser → Blob **client upload**: `POST /api/svc/media/upload-token` issues the upload token via the `@vercel/blob` client-upload handler. The implementer confirms the private-store options in `node_modules/@vercel/blob` docs.
  - Pathname `svc/<creatorId>/<mediaId>.mp4`.
  - Content types `video/mp4`, `video/quicktime`.
  - `maximumSizeInBytes = 262_144_000`; multipart over 100 MB.
- Before issuing a token, three checks, all counted in Neon (**fail closed**):
  - the creator is `active`;
  - the creator has < 10 `ready`/`uploading` media and < 30 uploads in 30 days;
  - total non-deleted bytes across all creators < `SVC_STORE_BUDGET_GB` (default 20; **0.3 on Hobby**, because the 1 GB is shared with the panel's store);
  - **Hobby guard:** Blob bytes read this calendar month (publisher downloads + previews, counted in Neon) < `SVC_TRANSFER_BUDGET_GB` (default 8). At the limit, new uploads and previews are refused with a plain message; posts already scheduled still publish.
- **Hobby guard:** `maximumSizeInBytes = 104_857_600` (100 MB) instead of 250 MB.
- `svc_media` row: `uploading` → `ready` on completion. The browser first checks duration and size with an HTML video element, for instant feedback. The authoritative ffprobe check runs in the publisher (`terminal_media`).
- Preview: `GET /api/svc/media/[id]/preview` streams the blob after the tenant check (`Cache-Control: private, no-store`).
- Retention: a blob is deleted 24 h after all its publications are terminal, or 14 days after upload if never scheduled (`scripts/svc-cleanup.mjs`). **Hobby guard:** the publisher deletes the blob right after its last publication turns terminal (cleanup catches leftovers within 24 h), and never-scheduled blobs go after 3 days.

### D7: The TikTok composer (Content Sharing Guidelines, updated 2026-11-30)

`/app/compose/[id]` (`id` = publication id) and `/app/new` (pick an uploaded video → creates a `draft` publication → compose). Rules:
1. **On every open**, `GET /api/svc/tiktok/creator-info?account=<id>`. The server calls `POST /v2/post/publish/creator_info/query/` (rate limit 20/min per token). The page shows:
   - `creator_nickname` and `creator_avatar_url`;
   - privacy options built only from `privacy_level_options`, in a **dropdown with no default**;
   - Comment/Duet/Stitch checkboxes **unchecked**, greyed out when `comment_disabled`/`duet_disabled`/`stitch_disabled`;
   - a refusal when `max_video_post_duration_sec` < the video length;
   - if TikTok says the creator can't post now, a stop with "try again later".
2. Editable title/caption (≤2,200 UTF-16 units; preset text is always editable). Preview player.
3. Commercial content toggle **off** by default. When on:
   - checkboxes "Your brand" / "Branded content";
   - labels "Your photo/video will be labeled as 'Promotional content'" / "…'Paid partnership'";
   - Post disabled with the hover reason when nothing is selected;
   - Branded content disables "only me" with "Branded content visibility cannot be set to private."
4. Consent line above the button:
   - "By posting, you agree to TikTok's Music Usage Confirmation";
   - with Branded content: "By posting, you agree to TikTok's Branded Content Policy and Music Usage Confirmation."
5. An AI-generated label checkbox (`is_aigc`), off by default.
6. Buttons **Post now** and **Schedule** (date/time picker; ≥10 min ahead, ≤30 days). Nothing is sent to TikTok until one is pressed.
7. After pressing: "Processing can take a few minutes, and the post may take a while to appear on your profile." The status comes from the publisher polling `status/fetch`.

**Scheduling** isn't mentioned in TikTok's guidelines. Our position: the creator makes every choice and gives consent at scheduling time. At post time the publisher **re-queries creator_info**. If the chosen privacy is no longer offered, the video is now too long, or the creator can't post, **nothing is posted**: the row becomes `awaiting_confirm` with "TikTok settings changed — open and confirm again". The review submission and demo show scheduling openly, so TikTok's reviewer judges it.

No watermark or branding is added by the app. TikTok scopes requested: **`user.info.basic`, `video.publish` only**. Direct Post; drafts (`video.upload`) aren't needed.

### D8: Publisher changes (`social-publisher.mjs`, owned by slice S7)

- Adapter map `tiktok → makeTiktokAdapter` (Direct Post: `POST /v2/post/publish/video/init/` with `post_info` from `options.tiktok` and `source_info` `FILE_UPLOAD`; chunk rules and the `external_handle`-before-bytes rule from Phase 5 D5/D7; status poll mapping as Phase 5 D5, without the inbox states).
- **svc preflight** for `origin='svc'` rows (instead of the channel switch):
  - the creator is `active`;
  - the account is `connected` and `account.creator_id = pub.creator_id`;
  - for TikTok, `consented_at` is not null;
  - creator_info re-check (D7);
  - daily limits `SVC_DAILY_LIMIT_TIKTOK=5` per account per UTC day (TikTok's own note says about 15);
  - no 3-day stale cancel for svc rows; instead a 24 h lateness → `failed` (`too_late`) with "not posted within 24 h of the chosen time".
- **Fairness:** each run takes at most 3 svc rows per creator (window function in `claimDue`), oldest first.
- **Token:** `lib/social/tiktok-token.mjs` (Phase 5 D2: refresh lease plus compare-and-set on `token_rev`; new refresh token saved before any other call).
- **Media:** `makeLoadMedia` dispatches on `source_asset.kind`: `'blob'` downloads with `SVC_BLOB_READ_WRITE_TOKEN`; anything else uses the existing archive path.
- **Logs (public!):** for svc rows, only `svc <first 8 chars of publication id> → <status>`. Never email, caption, account name, open_id or blob path.
- **Post now:** `POST /api/svc/posts` with `when:'now'` dispatches `social-publish.yml` (`workflow_dispatch`) at most once per 2 min globally (`allow({bucket:'svc-dispatch', key:'global', limit:1, windowSec:120})`); otherwise the next cron picks it up. The UI says "goes out within about 20 minutes".

### D9: The owner's channels as a normal user

- The owner signs in at `/app` with `SVC_OPERATOR_EMAIL`, so `is_operator=true`, and connects each channel's TikTok account there.
- In the panel's Distribution card (owner only), the TikTok block gets an **account picker** listing `social_accounts WHERE platform='tiktok' AND creator_id = <operator id>`. It sets `channel_destinations (slug,'tiktok').social_account_id` and `account_ref = open_id`.
- `enqueue.mjs`: for a verified `short`/`clip` whose TikTok destination is enabled, write a real row with:
  - `origin='pipeline'`, `creator_id` = the account's creator_id;
  - `status='awaiting_confirm'`, `consented_at=NULL`;
  - caption from `caption.mjs` (TikTok rules);
  - `scheduled_for` = YouTube go-public time.
- One ntfy push to the owner: channel, title and the link `https://quarry-studio.vercel.app/app/compose/<publicationId>`. The composer loads the archive clip as preview. The owner sets privacy/toggles and taps **Post now** (or **Schedule**, prefilled with the go-public time).
- Not confirmed within 7 days → `cancelled` (`not_confirmed`). Rows the owner doesn't confirm never post.
- Facebook/Instagram pipeline rows are unchanged.

### D10: Limits and abuse (open sign-up)

| Guard | Value | Where | Fail mode |
|---|---|---|---|
| Sign-ups per IP | 5/hour | `rate_limits` (`svc-signup`, key = sha256(ip + salt)) | open (cost guard) |
| Active creators | `SVC_MAX_CREATORS` (50) | count in Neon | closed → waitlist |
| Uploads | N6 | `svc_media` counts | closed |
| Store budget | `SVC_STORE_BUDGET_GB` (20) | sum(bytes) | closed |
| Mutating `/api/svc/*` | 60/min per creator | `rate_limits` (`svc-api`) | open |
| creator-info | 20/min per creator | `rate_limits` | open |
| TikTok posts | 5/account/UTC day | publisher | — |
| Kill switches | `SVC_OPEN=off` (no new sign-ups), `SVC_PUBLISH=off` (svc rows held `paused`), operator **Suspend** | env / `/svc-admin` | — |

Terms forbid unlawful and infringing content and posting to accounts you don't own. We don't scan content; the operator suspends on report.

### D11: Deletion and platform callbacks

- **Delete my account** (`DELETE /api/svc/account`, confirm by typing DELETE):
  1. `status='deleting'`, revoke all `svc_sessions`.
  2. For each account: TikTok `POST /v2/oauth/revoke/`, cancel its non-terminal publications, delete the row.
  3. Delete the creator's blobs and `svc_media`.
  4. Delete `origin='svc'` publications and their attempts.
  5. Delete the `svc_creators` row; write `svc_deletion_requests(code, source='creator', status='done')`.

  A failure at any step leaves `deleting`, and `scripts/svc-cleanup.mjs` finishes within 24 h. The privacy policy promises ≤30 days. Posts already on TikTok stay there; the page says so.
- **TikTok webhook** `POST /api/svc/tiktok/webhook`: answer 200 immediately. On `authorization.removed`, find the account by `user_openid` and do the disconnect (rows cancelled, token wiped). Handle idempotently (TikTok retries for 72 h). Verify the request signature per TikTok's "Verification" doc; until verified it's only a hint, so the handler re-checks by calling `user/info` with the stored token before deleting.
- **Meta** `POST /api/svc/meta/data-deletion` (`signed_request`, HMAC-SHA256 with `META_APP_SECRET`): delete Facebook/Instagram rows whose user `external_id` matches and return `{url:'https://quarry-studio.vercel.app/data-deletion/status/<code>', confirmation_code:'<code>'}`. Only the operator's Meta data exists in the beta, but Meta asks for this URL anyway.

### D12: Logging and PII

- Creators are identified in logs and `audit_log` as `svc:<creatorId>`, never by email.
- IPs are stored only as `sha256(ip + SVC_IP_SALT)`.
- No caption, token, `upload_url`, blob URL or open_id in any log, attempt or warning (`redactSecrets` gains blob URLs: `/https?:\/\/[^\s"'<>]*blob\.vercel-storage\.com[^\s"'<>]*/gi`).
- ntfy goes only to the operator.
- The operator console shows id, email, status, created, counts; never tokens or videos.

### D13: Public site and legal pages (same domain)

- `/welcome` (anonymous home): what the product does, who it's for, beta status, the TikTok-private-until-audit note, "Sign up with Google", and a footer with **visible links** to Privacy, Terms and Data deletion (no menu).
- `/privacy`:
  - the operator (owner as an individual) and support email;
  - data collected: Google email/name; TikTok open_id, nickname, avatar, tokens; uploaded videos, captions, post records;
  - purpose: posting on the user's instruction;
  - storage: Neon, Vercel Blob, tokens AES-256-GCM;
  - retention (D6, D11), deletion, revoke (TikTok settings → Security → Manage app permissions), no sale, no ads.
- `/terms`: beta "as is", acceptable use, user owns content and confirms rights, no guarantee, suspension, governing law left to the owner.
- `/data-deletion`: steps in-app plus email.

All four pages are versioned with a `SVC_LEGAL_VERSION` constant in `studio/lib/svc/svc-legal.mjs`.

### D14: Operator console

`/svc-admin` (owner only; add to `route-roles.js` OWNER rule together with `/api/svc-admin`). `GET /api/svc-admin/creators` lists; `PATCH /api/svc-admin/creators` `{id, status:'active'|'suspended'}`. Every change is audited.

## Data model (Neon; DDL lives in `studio/lib/svc/svc-store.mjs` `ensureSchema`, social changes in `social-store.mjs` `SCHEMA_DDL`)

```
svc_creators(
  id uuid PK, email text NOT NULL UNIQUE, google_sub text NOT NULL UNIQUE, name text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','waitlisted','suspended','deleting')),
  is_operator boolean NOT NULL DEFAULT false, tos_version text, tos_accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz)
  UNIQUE INDEX svc_creators_one_operator ON svc_creators (is_operator) WHERE is_operator

svc_sessions(
  id bigserial PK, token_hash text NOT NULL UNIQUE, creator_id uuid NOT NULL REFERENCES svc_creators ON DELETE CASCADE,
  ip_hash text, user_agent text, created_at, last_used, expires_at timestamptz NOT NULL, revoked boolean NOT NULL DEFAULT false)
  INDEX (creator_id)

svc_media(
  id uuid PK, creator_id uuid NOT NULL REFERENCES svc_creators ON DELETE CASCADE,
  blob_pathname text NOT NULL, bytes bigint, sha256 text, duration_s numeric, width int, height int,
  status text NOT NULL CHECK (status IN ('uploading','ready','rejected','deleted')), reject_reason text,
  created_at timestamptz NOT NULL DEFAULT now(), delete_after timestamptz)
  INDEX (creator_id, created_at DESC), INDEX (status, delete_after)

svc_deletion_requests(
  code text PK (16 chars [A-Z0-9]), source text CHECK (source IN ('creator','tiktok','meta')),
  status text CHECK (status IN ('received','done')), created_at, done_at)   -- no PII

social_accounts  + creator_id uuid NULL REFERENCES svc_creators ON DELETE CASCADE
                 + INDEX (creator_id, platform)
publications     + creator_id uuid NULL, + origin text NOT NULL DEFAULT 'pipeline' CHECK (origin IN ('pipeline','svc')),
                 + media_id uuid NULL, + consented_at timestamptz NULL
                 channel_slug DROP NOT NULL
                 + CHECK ((origin='pipeline' AND channel_slug IS NOT NULL) OR (origin='svc' AND creator_id IS NOT NULL AND media_id IS NOT NULL))
                 source_kind CHECK adds 'upload'; status CHECK adds 'draft'
                 + INDEX publications_creator_idx (creator_id, created_at DESC)
```

- svc rows: `dedupe_key = 'tiktok:<open_id>:<mediaId>:default'` (one post per video per account), `source_asset = {kind:'blob', pathname}`.
- `options.tiktok = {privacy_level, disable_comment, disable_duet, disable_stitch, brand_content_toggle, brand_organic_toggle, is_aigc, consent_text, legal_version}`.
- `draft` is a non-claimable status (not in `claimDue`).
- Migration: additive DDL only; existing rows keep `origin='pipeline'` and `creator_id=NULL`. `scripts/svc-backfill-operator.mjs` is not needed in the beta (Facebook/Instagram stay panel-owned); listed only for N1 later.

## Interface contracts (all JSON; errors `{error:'<plain English>'}`; 401 no session, 403 wrong status or not owner of the object, 404 not found **or not yours** (never reveal another tenant's id), 409 conflict, 422 validation, 429 limit, 503 dependency down)

| Route | In | Out / errors |
|---|---|---|
| `GET /api/svc/auth/google/start` | — | `{url}` + state cookie |
| `GET /api/svc/auth/google/callback` | `code,state` | 302 `/app` (or `/app?waitlisted=1`); 302 `/app/sign-in?error=google_expired|google_failed|signup_limited` |
| `POST /api/svc/logout` | — | `{ok:true}`, revokes session |
| `GET /api/svc/me` | — | `{id,name,email,status,isOperator,limits:{media,uploads30d},tiktokAudited:boolean}` |
| `GET /api/svc/tiktok/start` | — | `{url}` with `client_key=SVC_TIKTOK_CLIENT_KEY`, `scope=user.info.basic,video.publish`, `redirect_uri=https://quarry-studio.vercel.app/api/svc/tiktok/callback`, `state`, `disable_auto_auth=1`; state cookie `qs_svc_tt` (Path `/api/svc/tiktok`, 10 min) |
| `GET /api/svc/tiktok/callback` | `code,state` | 302 `/app/accounts?tiktok=connected|error&reason=state|declined|scopes|owned_by_other|exchange|database` |
| `POST /api/svc/tiktok/disconnect` | `{accountId}` | `{ok, revokedAtTikTok, cancelledPosts}`; 404 not yours |
| `GET /api/svc/tiktok/creator-info` | `?account=` | `{nickname, avatarUrl, privacyOptions[], commentDisabled, duetDisabled, stitchDisabled, maxDurationSec, canPost:boolean}`; 409 `needs_relogin` |
| `POST /api/svc/tiktok/webhook` | TikTok event | 200 always |
| `POST /api/svc/media/upload-token` | Blob client-upload body | token, or 422/429 with reason |
| `GET /api/svc/media` · `DELETE /api/svc/media?id=` | — | `{media:[{id,status,bytes,durationS,createdAt}]}` · 409 if a queued post uses it |
| `GET /api/svc/media/[id]/preview` | — | video stream |
| `GET /api/svc/posts` | `?limit≤50` | `{posts:[{id,platform,accountName,status,label,scheduledFor,permalink,reason}]}` |
| `POST /api/svc/posts` | `{mediaId, accountId}` | `{id}` (status `draft`); 409 duplicate (same media + account) |
| `PATCH /api/svc/posts/[id]` | `{caption, tiktok:{…D7}, when:'now'|ISO, consent:true}` | `{ok,status:'queued',scheduledFor}`; 422 `privacy_not_offered|too_long|brand_private|consent_required|bad_time` |
| `DELETE /api/svc/posts/[id]` | — | cancels `draft/queued/awaiting_confirm` without `external_handle`; 409 otherwise |
| `DELETE /api/svc/account` | `{confirm:'DELETE'}` | `{ok, code}` |
| `POST /api/svc/meta/data-deletion` | `signed_request` | `{url, confirmation_code}`; 400 bad signature |
| `GET/PATCH /api/svc-admin/creators` | owner session | list / `{ok}` |

Store functions (`studio/lib/svc/svc-store.mjs`, `makeSvcStore({dbClient})`, house pattern: never throw, `{ok,…}`):
- `createOrGetCreator({email, googleSub, name, isOperatorEmail, maxCreators, tosVersion})`
- `getCreator(id)`, `setCreatorStatus(id, status, by)`
- `createSession`, `sessionByTokenHash`, `revokeCreatorSessions(creatorId)`
- `createMedia(creatorId, {id, pathname})`, `markMediaReady(creatorId, id, {bytes})`, `listMedia(creatorId)`, `deleteMedia(creatorId, id)`, `mediaQuota(creatorId)`, `storeBytesTotal()`
- `createDraft(creatorId, {mediaId, accountId})`, `confirmPost(creatorId, id, {caption, tiktok, scheduledFor})`, `cancelPost(creatorId, id)`, `listPosts(creatorId, limit)`, `getPost(creatorId, id)`
- `deleteCreatorData(creatorId)`, `recordDeletion(code, source, status)`

In `social-store.mjs`:
- `upsertCreatorAccount({creatorId, …})` returns `owned_by_other` as above;
- `listCreatorAccounts(creatorId)`, `deleteCreatorAccount(creatorId, accountId)`;
- `rotateToken(id, rev, tokenEnc, expiries)` (Phase 5 D2);
- `claimDue` adds the per-creator fairness window.

## Failure modes (what breaks first, and what it degrades into)

1. **Publisher throughput:** 20 rows/run × 3 runs/hour, serial uploads of up to 250 MB. First to saturate at roughly 40 active creators posting daily. Degrades into late posts ("running late"), never lost ones. Fix path: raise `--limit`, run every 10 min, then a second job.
2. **TikTok unaudited cap:** 5 users/24 h, private-only. Row 6+ gets TikTok's error → `quota` class, waits until the next day; the banner explains.
3. **Neon Free (100 CU-h/month):** more wake-ups from creator traffic. Degrades into DB errors → creator APIs 503 (auth fails closed), and the publisher retries. Escape hatch: Neon Launch (~$19/month).
4. **Blob budget:** uploads refused at `SVC_STORE_BUDGET_GB`; existing posts are unaffected.
5. **TikTok token refresh race:** handled by the lease and compare-and-set. If the refresh token expires (180 days) → `needs_relogin`, posts held, and a "Reconnect" banner in `/app`.
6. **Google sign-in misconfigured / project in Testing:** sign-in fails for strangers → `/app/sign-in?error=google_failed`. The owner's step G1 checks this.
7. **Abuse (spam sign-ups):** IP throttle and cap, operator suspend, `SVC_OPEN=off`.
8. **cron-job.org or GitHub outage:** posts wait; "Post now" dispatch still works when GitHub is up.

## Rollout

| Step | What | Who | Posts? |
|---|---|---|---|
| G0 | Owner answers N1–N7 | owner | no |
| G1 | Google Cloud: add redirect URI `/api/svc/auth/google/callback`; check the OAuth consent screen is **In production**; add privacy/terms URLs | owner (Claude drives the browser) | no |
| G2 | Vercel: **stay on Hobby (owner, 23 Dec)**; create private Blob store `quarry-svc-media`; set env `SVC_OPEN=off`, `SVC_PUBLISH=off`, `SVC_MAX_CREATORS=50`, `SVC_STORE_BUDGET_GB=0.3`, `SVC_TRANSFER_BUDGET_GB=8`, `SVC_OPERATOR_EMAIL`, `SVC_IP_SALT`, `SVC_DAILY_LIMIT_TIKTOK=5`; GitHub secrets `SVC_BLOB_READ_WRITE_TOKEN`, `SVC_TIKTOK_CLIENT_KEY`, `SVC_TIKTOK_CLIENT_SECRET` | owner | no |
| A | Build slices S1–S9 test-first, deploy (manual `vercel --prod`), push to main. All switches off | agents | no |
| T0 | TikTok portal, app **Quarry Studio**: name, icon, category, description (text below), Web platform with website `https://quarry-studio.vercel.app/`, Terms `…/terms`, Privacy `…/privacy`; products Login Kit + Content Posting API (Direct Post on); scopes `user.info.basic`, `video.publish`; redirect URI `…/api/svc/tiktok/callback`; webhook URL `…/api/svc/tiktok/webhook`. **Verify URL properties by URL prefix** `https://quarry-studio.vercel.app/` (signature file → `studio/public/<file>`, path added to `SVC_VERIFY_FILES`, deploy, then Verify). **If the vercel.app prefix is refused, stop and report: an own domain would be needed (reopens decision 1).** | owner logs in, Claude drives | no |
| T1 | Create a sandbox; add the owner's own TikTok account(s) as target users (owned accounts only, ≤10); sandbox keys into Vercel; `SVC_TIKTOK_ENV=sandbox` | owner | no |
| B | Owner signs up at `/app` (becomes operator), connects sandbox TikTok, uploads, posts privately; `SVC_PUBLISH=on` | owner | 1 private post |
| T2 | Record 1–5 demo videos (≤50 MB) in the sandbox on quarry-studio.vercel.app, script in `docs/runbooks/tiktok-app-quarry-studio.md`: logged-out home with visible legal links → Google sign-up → Connect TikTok (consent with exactly 2 scopes) → upload → composer showing every guideline item → Post now → status → private post on profile → Schedule flow → My posts → Disconnect → revoke in TikTok settings → Delete account | Claude (Playwright recording), owner logs in | private |
| T3 | `SVC_OPEN=on`. Submit for review with the scope reasons and the guideline-to-screen mapping | owner presses submit | — |
| T4 | Approved: production keys; swap env; owner reconnects. Posts still private and 5 users/day | owner | private |
| T5 | Request the Content Posting audit (process not documented on the pages read; follow the portal / Support form) | owner | — |
| T6 | Audited: public posting for creators; banner removed; pipeline TikTok confirms go live for the owner's channels | owner | public |

Truthful TikTok description (owner checks every claim before submitting):
> "Quarry Studio (https://quarry-studio.vercel.app) is a web app for video creators, in a free public beta. Anyone can sign up with Google, connect their own TikTok account, upload a short video they made, and publish it to their TikTok account now or at a time they choose. Every post is created and confirmed by the creator in our composer, which shows their TikTok nickname, a preview, TikTok's privacy options with no default, comment/duet/stitch settings, commercial-content disclosure and TikTok's Music Usage Confirmation. Creators can disconnect and delete their data at any time. The app is run by an individual developer, who also uses it as one of its users for his own channels."

Scope reasons:
- `user.info.basic`: shows the connected account's name and avatar on the account card and in the composer.
- `video.publish`: publishes the video the creator confirmed in the composer.

**Meta:** no submission in the beta (N1). Optional housekeeping: set the Meta app's Privacy/Terms/Data-deletion URLs to the new pages, add `quarry-studio.vercel.app` to App domains, and set the Data Deletion Request URL to `/api/svc/meta/data-deletion`. **Don't add a business portfolio or use cases.**

**Ways to stop, fastest first:** `SVC_PUBLISH=off` (svc rows held `paused`) · `SVC_OPEN=off` (no new sign-ups) · Suspend a creator · remove the redirect URI in the TikTok portal.

**Can run in parallel:** G1/G2 alongside build wave 1. T0 URL verification as soon as S2 is deployed (do it early; it's the biggest unknown). Demo recording only after S7.

## Build slices (each a background agent; file ownership is exclusive)

| Slice | Owns (files) | Depends on | Size |
|---|---|---|---|
| **S1 identity and zone** | `studio/proxy.js`, `studio/lib/public-paths.js`, `studio/lib/safe-next.mjs`, `studio/lib/svc/svc-paths.mjs`, `svc-session.mjs`, `svc-auth.mjs`, `svc-store.mjs` (creators/sessions), `studio/app/api/svc/auth/google/{start,callback}/route.js`, `studio/app/api/svc/{logout,me}/route.js`, `studio/app/app/sign-in/page.js`, `studio/app/app/page.js` (empty queue), `studio/components/svc/SvcShell.js`; tests `svc-proxy`, `svc-session`, `svc-boundary`, `svc-route-isolation` | — | 2 d |
| **S2 public site** | `studio/app/{welcome,privacy,terms,data-deletion}/page.js`, `studio/app/data-deletion/status/[code]/page.js`, `studio/lib/svc/svc-legal.mjs`, `studio/components/svc/PublicFooter.js` | N4 | 1 d |
| **S3 data model** | `studio/lib/social/social-store.mjs` (+ root shim if needed), `studio/lib/social/social-vault.mjs` (v2 AAD), `svc-store.mjs` media/posts/deletion part; tests `social-store-tenancy`, `social-vault-v2` | — (coordinate the `svc-store.mjs` split with S1: S1 creates the file with the creators section, S3 appends) | 2 d |
| **S4 uploads** | `studio/app/api/svc/media/**`, `studio/lib/svc/svc-media.mjs`, `studio/components/svc/UploadBox.js`, `lib/social/media.mjs` (blob kind) | S3, N2 | 1.5 d |
| **S6 TikTok** | `lib/social/tiktok-api.mjs`, `lib/social/tiktok-token.mjs`, `lib/social/adapters/tiktok.mjs`, `studio/lib/svc/svc-tiktok-connect.mjs`, `studio/app/api/svc/tiktok/**`, `studio/app/app/accounts/page.js`; tests with a fake TikTok (init, chunks, status, every error class, concurrent refresh, webhook) | S3 | 2.5 d |
| **S7 composer, queue, publisher** | `studio/app/app/{new,compose/[id]}/page.js`, `studio/components/svc/{Composer,TikTokOptions,PostList}.js`, `studio/lib/svc/svc-compose.mjs` (pure validator), `studio/app/api/svc/posts/**`, `social-publisher.mjs`, `.github/workflows/social-publish.yml` (secrets) | S4, S6 | 3 d |
| **S8 deletion, cleanup, operator** | `studio/lib/svc/svc-deletion.mjs`, `studio/app/api/svc/account/route.js`, `studio/app/app/settings/page.js`, `studio/app/api/svc/meta/data-deletion/route.js`, `scripts/svc-cleanup.mjs`, `.github/workflows/svc-cleanup.yml` (daily 03:00 UTC), `studio/app/svc-admin/page.js`, `studio/app/api/svc-admin/creators/route.js`, `studio/lib/route-roles.js` (one OWNER entry) | S3 (S6 for TikTok revoke: import only) | 1.5 d |
| **S9 pipeline confirm** | `lib/social/enqueue.mjs`, `studio/components/DistributionPanel.js` (TikTok account picker), `studio/app/api/social/destinations/route.js` | S7 | 1 d |
| **S10 review kit** | `docs/runbooks/tiktok-app-quarry-studio.md`, `e2e/svc-demo.spec.mjs` (recorded demo), `docs/qa/svc-public-service-qa.md` (one row per SVC criterion) | S7 | 1 d |

Waves: {S1, S2, S3} → {S4, S6, S8} → S7 → {S9, S10}. About 16–18 agent-days in total.

## EARS acceptance criteria

### Isolation
- **SVC-1**: WHEN a request carries only a valid `qs_svc` cookie, THE proxy SHALL return 401 (API) or redirect to `/login` (page) for every path outside the creator zone and public list (test: enumerate every `studio/app/**/route.js` and `page.js`).
- **SVC-2**: WHEN a request to `/app*` or `/api/svc/*` carries only a valid `qs_session` cookie, THE proxy SHALL treat it as signed out.
- **SVC-3**: Files in the creator zone SHALL import only the allowlisted modules (D1.3) (`svc-boundary` test).
- **SVC-4**: EVERY svc store read or write SHALL filter by the session's creator id. A request for another creator's post, media or account SHALL return 404 (test: two creators, cross-access matrix).
- **SVC-5**: IF the database is unreachable, THEN creator authentication SHALL fail closed.
- **SVC-6**: Panel functions `revokeMetaAccounts`, `pruneUnmappedPages`, `listAccounts` and `destinationRefs` SHALL never read or change a row with `creator_id` set.

### Identity
- **SVC-7**: WHEN a verified Google user signs in for the first time, THE SYSTEM SHALL create one `svc_creators` row and SHALL record the accepted legal version. A second sign-in SHALL reuse it.
- **SVC-8**: WHEN active creators ≥ `SVC_MAX_CREATORS` OR `SVC_OPEN=off`, a new creator SHALL be `waitlisted` and SHALL NOT upload, connect or post.
- **SVC-9**: WHEN more than 5 sign-ups come from one IP hash in an hour, further sign-ups SHALL be refused with `signup_limited`.
- **SVC-10**: Logout and account deletion SHALL revoke the session(s) so the next request is unauthenticated.

### TikTok connect and tokens
- **SVC-11**: Connect SHALL request exactly `user.info.basic,video.publish` with a random state and `disable_auto_auth=1`. A mismatched state SHALL exchange nothing.
- **SVC-12**: WHEN the TikTok account is already owned by another creator (or the panel), THE callback SHALL save nothing and SHALL show `owned_by_other`.
- **SVC-13**: Tokens SHALL be stored only as vault v2 ciphertext bound to the account id. A ciphertext copied to another row SHALL NOT decrypt.
- **SVC-14**: Token refresh SHALL follow Phase 5 S5-4/S5-5 (compare-and-set, one winner, `needs_relogin` only when `token_rev` is unchanged).
- **SVC-15**: WHEN a creator disconnects, THE SYSTEM SHALL call TikTok revoke, delete the account row and cancel its posts that have no `external_handle`.
- **SVC-16**: WHEN `authorization.removed` arrives for a known open_id, THE SYSTEM SHALL disconnect that account. Repeated deliveries SHALL be harmless.

### Uploads
- **SVC-17**: THE upload-token route SHALL refuse non-video types, files > 100 MB (Hobby guard; was 250 MB), a creator over 10 waiting or 30 per 30 days, any upload when the store total ≥ `SVC_STORE_BUDGET_GB`, and any upload or preview when this month's Blob reads ≥ `SVC_TRANSFER_BUDGET_GB`.
- **SVC-18**: Blob paths SHALL be `svc/<creatorId>/<mediaId>.mp4` in a private store. Preview SHALL stream only to the owning creator.
- **SVC-19**: WHEN the last post of a blob turns terminal, THE publisher SHALL delete the blob (cleanup SHALL remove any leftover within 24 h). Blobs never scheduled SHALL be deleted 3 days after upload (Hobby guard; was 14 days).

### Composer
- **SVC-20**: THE composer SHALL fetch creator_info on every open and show the nickname and avatar. The privacy dropdown SHALL have no default and only TikTok's options.
- **SVC-21**: Comment, Duet and Stitch SHALL start unchecked and SHALL be disabled when TikTok reports them disabled.
- **SVC-22**: The commercial toggle SHALL start off. With it on and nothing selected, Post SHALL be disabled. Branded content SHALL disable "only me". The consent line SHALL match D7.4 exactly.
- **SVC-23**: A video longer than `max_video_post_duration_sec` SHALL be refused before upload to TikTok.
- **SVC-24**: Nothing SHALL be sent to TikTok before the creator presses Post now or Schedule. `consented_at` SHALL be set at that moment.
- **SVC-25**: THE PATCH route SHALL re-validate every choice server-side (`svc-compose.mjs`) and return 422 with a plain reason.

### Publishing
- **SVC-26**: THE publisher SHALL NOT post a TikTok row without `consented_at`, or whose creator isn't active, or whose account's creator differs (`tenant_mismatch`).
- **SVC-27**: AT post time THE publisher SHALL re-query creator_info. IF the chosen privacy is no longer offered or the creator can't post, THEN it SHALL post nothing and set the row `awaiting_confirm` with a reason.
- **SVC-28**: Direct Post SHALL save `publish_id` before sending bytes and SHALL never create a second TikTok post for one row (kill-and-rerun test).
- **SVC-29**: At most `SVC_DAILY_LIMIT_TIKTOK` posts per TikTok account per UTC day; at most 3 svc rows per creator per run.
- **SVC-30**: WHEN TikTok answers `unaudited_client_can_only_post_to_private_accounts`, the row SHALL fail with "TikTok only allows private accounts until our app's audit is done".
- **SVC-31**: WHILE `SVC_PUBLISH=off`, new svc posts SHALL be held `paused` and released when it's on again.
- **SVC-32**: Publisher logs for svc rows SHALL contain only the 8-character id prefix and status. No log, attempt or warning SHALL contain a token, `upload_url`, blob URL, caption, email or open_id (log-spy test).

### Owner's channels
- **SVC-33**: WHEN a pipeline short/clip is recorded for a channel with an enabled TikTok destination linked to the operator's account, THE SYSTEM SHALL write one `awaiting_confirm` row with no consent and SHALL send one ntfy push with the composer link.
- **SVC-34**: A pipeline TikTok row SHALL post only after the owner confirms in the composer. Unconfirmed after 7 days → `cancelled` (`not_confirmed`).
- **SVC-35**: Facebook and Instagram pipeline posting SHALL be unchanged (existing tests green).

### Deletion, legal, operator
- **SVC-36**: WHEN a creator deletes their account, THE SYSTEM SHALL revoke and delete every connected account, cancel pending posts, delete blobs, media and svc publications, and delete the creator row; any step left over SHALL complete within 24 h via cleanup.
- **SVC-37**: THE Meta data-deletion endpoint SHALL reject a bad signature, and SHALL return `{url, confirmation_code}` for a valid one.
- **SVC-38**: `/welcome` SHALL be reachable logged out at `/` and SHALL show visible links to `/privacy`, `/terms` and `/data-deletion`, all returning 200 without a session.
- **SVC-39**: Only the owner SHALL open `/svc-admin` and suspend creators. A suspended creator's mutations SHALL return 403 and their queued posts SHALL be held.

### Whole change
- **SVC-40**: Full `npm test` SHALL show no new failures against main, and `next build` SHALL succeed.

## Honest limits and risks

- **No client Facebook/Instagram without a business.** Meta requires Business Verification for Advanced Access ("individual verification will no longer be allowed"), and testers must be employees or agents. Vendors are the only no-business route, at a monthly cost and with a third party holding client keys.
- **TikTok may still refuse.** The app is individual-owned (TikTok: "not recommended for real app integrations" but allowed), and it's new with few users. The reviewer may also question scheduling.
- **The vercel.app URL verification is unconfirmed.** If TikTok rejects a vercel.app prefix, an own domain (~$10–15/year) becomes necessary. That reopens owner decision 1.
- **Until the audit, the beta is private-only for TikTok**, with 5 users per 24 h and private accounts only. Strangers can try it but can't publish publicly. How to request the audit and how long it takes are not documented on the pages read.
- **Posting time accuracy is ±20 minutes** (GitHub Actions cron), and the publisher runs in a **public repo**: code and logs are public (D12 keeps PII out). Secrets in Actions see every creator's tokens; a compromised CI dependency would expose them. This is the same trust level as today, now covering strangers' tokens too.
- **Vercel Hobby is "personal or non-commercial use"**. The owner chose Hobby (23 Dec), so the service must stay free, with no ads and no payments; charging needs Pro first. The 1 GB Blob cliff (30-day lockout) is the first thing to break. The Hobby guards (0.3 GB store, 8 GB monthly reads, 100 MB files, delete right after posting) keep it far below the cliff, and in exchange the beta holds only about 3 waiting 100 MB videos across all creators at once.
- **Google:** if the shared Google Cloud project is in "Testing", strangers can't sign in (test users only). G1 checks this. Brand verification for a vercel.app domain is unconfirmed; sign-in still works with only non-sensitive scopes.
- **Content responsibility:** we don't scan uploads. Terms and Suspend are the beta's only controls.
- **TikTok webhook signature scheme wasn't readable;** the handler re-checks with TikTok before acting.

## Effort and costs (rough)

- **Build:** about 16–18 agent-days; about 2–3 calendar weeks with parallel agents. Owner time: about 2–3 hours over G1, G2, T0–T3, plus 1 tap per own TikTok clip.
- **Approvals:**
  - TikTok app review: "several days to two weeks" (official FAQ);
  - TikTok audit: unknown;
  - Meta: none in the beta.
- **Running costs per month:**

  | Item | Cost |
  |---|---|
  | Vercel Hobby (owner's choice, 23 Dec) | $0 |
  | Hobby Blob within the guards (≤0.3 GB stored, ≤8 GB read a month; the account-wide 1 GB is shared with the panel) | $0 |
  | Neon Free | $0, Launch about $19 if outgrown |
  | GitHub Actions (public repo) | $0 |
  | TikTok and Meta | $0 |
  | Optional later (N1): Upload-Post Professional | $50 ($33/month yearly) |
  | Optional later (N1): Zernio | $6 per account per month for accounts 3–10 |

## ADR entries (file each in `docs/adr/` under the next free number; Context → Decision → Consequences → Alternatives)

- **ADR-A: Creator identity is a separate namespace inside the Studio deployment.**
  - Context: open sign-up on the same domain, and the panel's route matrix is default-allow.
  - Decision: D1(c) and D2.
  - Consequences: one deploy; panel secrets share a runtime with creator code (mitigated by the import boundary).
  - Reversal: moving creators to their own Vercel project behind Next.js multi-zone rewrites is mechanical, because all creator code is already under `app/app`, `api/svc` and `lib/svc`.
  - Alternatives: (a) a role in `users` (rejected: default-allow matrix); (b) a separate project (deferred until >500 creators or payments).
- **ADR-B: One social account has at most one owner; tenancy by `creator_id` on `social_accounts` and `publications`.**
  - Hard to reverse once creators connect accounts.
  - Alternative: per-tenant uniqueness `(creator_id, platform, external_id)`, rejected because two token holders for one account make cross-tenant posting and token-rotation conflicts possible.
- **ADR-C: Client scope is TikTok-only without a registered business.**
  - Meta Advanced Access needs Business Verification; testers are employees only.
  - Revisit when a business is registered or a vendor is approved.
- **ADR-D: Videos live in a private Vercel Blob store with fixed retention, on Vercel Hobby with guards (owner changed from Pro, 23 Dec).**
  - Guards: 0.3 GB store, 8 GB monthly reads, 100 MB files, delete right after posting, 3-day unscheduled expiry.
  - Alternatives: Vercel Pro ($20/month, declined); GitHub Releases (public, rejected); Cloudflare R2 (10 GB free, new vendor; fallback if the beta outgrows the guards).
- **ADR-E: Scheduled TikTok posts store the creator's full composer choices and consent, and are re-validated against creator_info at post time.** Nothing posts without a fresh match.

## Sources (read 2026-12-23)

**TikTok** (all "Last updated November 30, 2026" unless noted)
- Content Sharing Guidelines: https://developers.tiktok.com/doc/content-sharing-guidelines
- App review guidelines: https://developers.tiktok.com/doc/app-review-guidelines
- FAQ: https://developers.tiktok.com/doc/getting-started-faq
- Create an app (individual vs organisation; URL verification for apps created after 2024-09-09): https://developers.tiktok.com/doc/getting-started-create-an-app
- Development configuration / URL properties: https://developers.tiktok.com/docs/en/set-up-development-configuration
- Direct Post reference (updated 2026-12-22): https://developers.tiktok.com/doc/content-posting-api-reference-direct-post
- Token management: https://developers.tiktok.com/doc/oauth-user-access-token-management
- Webhooks: https://developers.tiktok.com/doc/webhooks-overview and https://developers.tiktok.com/doc/webhooks-events
- Sandbox: https://developers.tiktok.com/doc/add-a-sandbox

**Meta**
- Access levels: https://developers.facebook.com/docs/graph-api/overview/access-levels/
- Business Verification: https://developers.facebook.com/docs/development/release/business-verification/
- 2023 Business Verification for Advanced Access: https://developers.facebook.com/blog/post/2023/02/01/developer-platform-requiring-business-verification-for-advanced-access/
- Access Verification retired: https://developers.facebook.com/blog/post/2026/10/09/retiring-access-verification-for-tech-provider-apps/
- App roles (testers = employees; 50 testers for unlinked apps): https://developers.facebook.com/docs/development/build-and-test/app-roles/
- Instagram App Review: https://developers.facebook.com/docs/instagram-platform/app-review
- Screen recordings: https://developers.facebook.com/docs/app-review/submission-guide/screen-recordings
- Data deletion callback: https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback

**Google**
- OAuth publishing status: https://support.google.com/cloud/answer/15549945

**Vercel**
- Blob pricing (updated 2026-12-16): https://vercel.com/docs/vercel-blob/usage-and-pricing
- Hobby plan: https://vercel.com/docs/plans/hobby
- Fair use: https://vercel.com/docs/limits/fair-use-guidelines
- Terms (Hobby "personal or non-commercial use"): https://vercel.com/terms

**Cloudflare**
- R2 pricing: https://developers.cloudflare.com/r2/pricing/

**Vendors**
- https://www.upload-post.com/pricing
- https://zernio.com/pricing

## Next after approval

QA file `docs/qa/svc-public-service-qa.md` (one row per SVC criterion), then the implementation plan, then wave 1 (S1, S2, S3) as background agents. Do owner step T0 URL verification as soon as S2 is deployed.