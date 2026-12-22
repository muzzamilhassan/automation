# Social distribution: Phase 5 design (TikTok)

*2026-12-22 · **Approved by the owner on 2026-12-22 with every recommended choice** (the bold option in each decision below). Tracked in issue #132.*
*Builds on: [Phase 2 spec](2026-12-19-social-distribution-phase2-facebook-design.md) (Facebook, live on 4 Pages) · [Phase 3 spec](2026-12-22-social-distribution-phase3-instagram-design.md) (Instagram, being built) · [research](../../../research/social-distribution-fb-ig-tiktok-2026-12-12.md) §4, §11, §13 · TikTok developer docs re-read 2026-12-22 (links in "Sources").*

## In plain English

TikTok is different from Facebook and Instagram. TikTok's rules don't let an app post publicly to the owner's own accounts with nobody pressing a button. Its guidelines even name "a tool to upload to accounts you or your team manage" as an example of what it won't approve. So the plan has four steps, and each later step only starts if the one before it works:

1. **5a, drafts (start here).** When a clip goes public on YouTube, Studio sends the same clip to your TikTok account as a **draft**. Your phone buzzes and you open TikTok, paste the caption Studio gives you, and tap **Post**. That takes about one minute per clip, and you decide privacy and labels in the TikTok app yourself. Studio notices when you posted and shows the link.
2. **5b, Post from Studio.** A "Post to TikTok" screen inside Studio, built exactly the way TikTok's rules require: preview, privacy choice with no default, the consent text. Until TikTok audits the app, posts from it are **private** (only you can see them). The screen is mainly the demo TikTok needs for the audit.
3. **5c, the audit.** You submit the app to TikTok with the full set of materials. Claude prepares everything and drives the browser, and you log in and press submit. TikTok **may refuse**, because our real use is our own channels.
4. **5d, paid helper (only if 5c is refused and you want hands-off posting).** A service like Zernio (free for 1–2 accounts) or Upload-Post ($16–24 a month) posts for us through *their* approved app.

Only clips and Shorts go to TikTok. Documentaries stay on YouTube. Nothing changes on YouTube, Facebook or Instagram.

**One thing nobody can promise:** even drafts (5a) need TikTok to approve the app for "video upload". TikTok checks that against the same "not for private use" rule. If TikTok says no, you still get a **zero-cost manual mode**: Studio gives you the clip file and caption on your phone, and you upload them in TikTok yourself.

## What the repo has today (found 2026-12-22, read-only)

| Thing | State |
|---|---|
| TikTok developer app | `.env` has `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET` (both set; values not read). From the repo alone, we can't tell **which** app they belong to or what its status and scopes are. Research from 2026-09 says the "Quarry Studio" app was **rejected as an auto-poster**. `tiktok-audit-kit.md` says to create a *new* app. `tiktok-app-site/api-config.js` still holds the placeholder `SET_AFTER_APP_CREATION`. So the new app was probably never wired in. **Step 0 checks this in the portal.** |
| Scopes asked for today | `tiktok-app-site/dashboard.html` asks for `user.info.basic,video.upload,video.publish`. The audit kit says request only `video.upload` + `video.publish`. |
| Redirect URI | `https://muzzamilhassan.github.io/quarrystudio/callback.html` (GitHub Pages). It hands the code to a **localhost** backend. |
| `quarry-studio-server.mjs` | A local server on port 8787: code exchange, refresh, **Direct Post only**. It stores the token in **plaintext** `quarry-studio-token.json` (the file isn't present now). It assumes 24 h tokens and sets no privacy UI. It will be retired, not reused. |
| Public pages | `tiktok-app-site/`: landing, privacy and terms (served at `muzzamilhassan.github.io/quarrystudio/…`). Also `icon-1024.png`. |
| Old clip lane | `longvideo/tiktok-clips.mjs` cuts quotequarry docs into about 1-minute parts. Its `post-next` has been a no-op since Zernio was removed on 2026-10-17. `channel-pipeline.mjs` Phase 2b (TikTok) is a documented no-op, and Phase 6 still stages doc renders for TikTok. |
| TikTok handles | `yt-mcp/studio-channels.json` has **no** `tiktokHandle` for any channel. The only known account is **@muzzamilhassan16**: the 2026-09-03 `tiktok-brand-kit.md` brands it "Quote Quarry \| Motivation". |
| New social code, ready for TikTok | `social_accounts` already allows `platform='tiktok'` and has `token_rev`, `access_expires_at` and `refresh_expires_at` (unused so far). `publications` allows `awaiting_confirm`. `channel_destinations.mode` exists (default `auto`). `social-publisher.mjs` maps `tiktok → dryrun`, so no TikTok row can post today. `enqueue.mjs` already turns a `tiktokHandle` into a TikTok target. |
| Plan notes | `PLAN.md`: "[~] TikTok 'Quarry Studio' own-app approval" and "B3 — TikTok posting (needs: Google Play 'Quarry Studio' app approval)". The Google Play wording looks stale: TikTok approval happens in TikTok's developer portal. |

## Owner decisions recorded (2026-12-22): the recommendation (bold) in each was chosen

1. **Which TikTok accounts:** **5a starts with one account only: quotequarry → @muzzamilhassan16** (the one TikTok account we know, already branded Quote Quarry). Each other channel gets TikTok only after you create a separate TikTok account for it. Don't post several brands to one account. Alternatively, create accounts for all channels now.
2. **How many drafts:** **at most 1 draft per account per day**, the same as Facebook and Instagram. Studio also never has more than 3 un-posted drafts waiting, which leaves room under TikTok's limit of 5 for anything you upload by hand.
3. **How to get TikTok's approval:** **two small steps, not one big one.** First ask for draft upload only (`video.upload`), describing the app truthfully. Later, separately, ask for public posting (`video.publish`) with the 5b demo. While the first review is pending, use the free manual mode, and use the sandbox only for test drafts. Alternatively, submit everything in one go.
4. **Which app:** **keep one app: the one whose keys are already in `.env`**, after step 0 shows its state. Create a new app only if the portal won't let the old one be resubmitted.
5. **If TikTok refuses (5d):** **decide only after the answer arrives.** If you then want hands-off public posting, use **Zernio's free tier** (2 accounts free), or Upload-Post Basic at $16/month (billed yearly) if you need more than 2. Alternatively, stay on drafts for $0 at about 1 minute per clip.

---

## Goal

Every eligible clip reaches the channel's TikTok account in a way TikTok's rules allow. It arrives as a draft you finish in one minute, or later through an audited Studio screen. No clip ever becomes two TikTok posts. YouTube, Facebook and Instagram stay untouched.

## Decisions

- **D1: Connect TikTok in Studio, per channel, with the secret kept on the server.**
  - New owner-only routes, modelled on `meta-connect.mjs`:
    - `GET /api/social/tiktok/start?slug=` returns the URL `https://www.tiktok.com/v2/auth/authorize/` with `client_key`, `response_type=code`, the requested scopes, `redirect_uri` = `https://quarry-studio.vercel.app/api/social/tiktok/callback`, a random `state` (HttpOnly cookie, 10 min, holds the slug) and `disable_auto_auth=1`, so TikTok asks which account to use instead of reusing the logged-in one.
    - `GET /api/social/tiktok/callback` checks the state and the Studio session. It then exchanges the code server-side at `POST https://open.tiktokapis.com/v2/oauth/token/` (`grant_type=authorization_code`) and reads `GET /v2/user/info/?fields=open_id,display_name,avatar_url`.
  - It stores one `social_accounts` row:
    - `platform='tiktok'`, `external_id` = `open_id`
    - `token_enc` = `{access_token, refresh_token}` encrypted with `social-vault`
    - `scopes` = what TikTok actually granted
    - `access_expires_at` / `refresh_expires_at` computed from the response's `expires_in` / `refresh_expires_in`. Lifetimes are never hard-coded, because TikTok's pages disagree (see Honest limits).
  - It links that account to the channel the connect started from: `channel_destinations (slug, 'tiktok')`, `account_ref` = `open_id`, `mode='draft'`, `enabled=false`.
  - One TikTok account serves one channel. Connecting an account that is already linked to another channel is refused in plain words.
  - If `video.upload` isn't in the granted scopes, the callback saves nothing and says "approve video upload on TikTok's screen".
  - Scopes in 5a: **`user.info.basic` + `video.upload` only.** `video.publish` is added in 5b. Analytics scopes (`user.info.stats`, `video.list`) are Phase 4's decision; each extra scope is more audit surface and needs a reconnect.
  - `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET` go in Vercel and `.env`. Unlike Meta, refreshing a TikTok token needs the client secret, so **GitHub gets these 2 secrets too** (the publisher refreshes).
- **D2: Rotation-safe tokens.** TikTok access tokens are short-lived, and **every refresh returns a new refresh token; the old one stops working**. The shared helper `lib/social/tiktok-token.mjs` is used by the publisher and, in 5b, by Studio:
  1. Read the row (`token_enc`, `token_rev`, `access_expires_at`). If the access token is valid for more than 10 more minutes, use it.
  2. Otherwise take a short **refresh lease** on the row with a conditional `UPDATE … WHERE id=$1 AND token_rev=$rev AND (lease is empty or expired)`. Whoever doesn't get the lease waits a few seconds and re-reads.
  3. Call `grant_type=refresh_token`. **Save the new pair immediately**, before any other call, with `UPDATE … SET token_enc=$new, token_rev=token_rev+1 … WHERE id=$1 AND token_rev=$rev`.
  4. If TikTok rejects the refresh, re-read the row first: a changed `token_rev` means someone else already refreshed, so use theirs. Only if nothing changed does the account become `needs_relogin`, with its rows held and one Studio warning plus one ntfy alert, the same as S2-15.
  5. Studio shows "Reconnect TikTok by <date>" and warns 14 days before `refresh_expires_at`.

  `upsertAccount` already bumps `token_rev` on reconnect. A new store function `rotateToken` does the compare-and-set.
- **D3: Which channels.** The map lives in `channel_destinations` and is filled in by connecting from each channel's card (D1). The registry's `tiktokHandle` stays a read fallback for shadow rows only. Per owner decision 1, the pilot is **quotequarry → @muzzamilhassan16**. Because `user.info.basic` doesn't return the @username, the owner types the handle once on the card (prefilled `muzzamilhassan16` for quotequarry). It's used only to build post links.
- **D4: Enqueue.** This is the same rule as Facebook and Instagram. While `SOCIAL_V2=live`, a verified `short` or `clip` gets a **real** TikTok row (`options.shadow=false`, `options.mode='draft'`) only when the channel's TikTok destination is enabled and linked to a `connected` account. A `doc` TikTok row is written `held` with `kind_not_published`. `scheduled_for` is the YouTube go-public time, so the draft arrives as the video goes public. `off`/`shadow` behave as today.
- **D5: The adapter, `lib/social/adapters/tiktok.mjs`, in draft mode.** It has the same `process(pub)` contract, never throws, and returns classified, redacted outcomes.
  1. Load media with the existing archive download and a TikTok spec check, without contacting TikTok:
     - MP4/MOV/WebM, H.264/H.265
     - 23–60 fps, each side 360–4096 px
     - ≤ 180 s ("all creators can post 3-minute videos")
     - ≤ 4 GB

     Our clips are 20–60 s and vertical. A failed check is `terminal_media`. `media.mjs` gains a per-platform spec argument; the Reels check stays the default.
  2. Before init, apply two guards, and wait (no attempt used) if either is reached:
     - the **pending-draft guard** (D6)
     - the **daily limit**: `DAILY_LIMIT.tiktok = 1` per account per UTC day, counting drafts *sent* (not posted), oldest first. The 3-day stale cancel applies.
  3. Call `POST /v2/post/publish/inbox/video/init/` with `source_info: {source:'FILE_UPLOAD', video_size, chunk_size, total_chunk_count}`. **Save the returned `publish_id` in `external_handle` and set `uploading` before sending any bytes.** The `upload_url` is never stored or logged.
  4. Send the bytes with `PUT` and `Content-Range`. A clip under 64 MB goes as one chunk. Larger ones go in 10 MB chunks, in order, with the remainder in the last chunk; TikTok's rules are 5–64 MB per chunk, last chunk ≤ 128 MB, 1–1,000 chunks. The upload must finish within 1 hour of init.
  5. Poll `POST /v2/post/publish/status/fetch/` and map the answers:

     | TikTok status | Row status |
     |---|---|
     | `PROCESSING_UPLOAD` | `uploading` |
     | `SEND_TO_USER_INBOX` | **`awaiting_confirm`** ("Waiting for you in TikTok") |
     | `PUBLISH_COMPLETE` with no public id yet | `processing` ("Posted, TikTok is still reviewing it") |
     | public id present | `published`, permalink `https://www.tiktok.com/@<handle>/video/<id>` |
     | `FAILED` | by `fail_reason` (D7) |

     If no public id appears within 24 h of `PUBLISH_COMPLETE`, the row becomes `published` without a link, with a note.
  6. **Polling cadence:** every publisher run (20 min) for the first 48 h, then every 6 h. After **7 days still in the inbox**, the row becomes `cancelled` with class `draft_not_posted` ("not posted in TikTok within 7 days"). `fail_reason=publish_cancelled` (you deleted the draft) becomes `cancelled` with class `owner_skipped`.

  `claimDue` is extended to pick up due `awaiting_confirm` rows.
- **D6: The ≤5 pending-drafts rule.** TikTok allows at most 5 un-posted uploaded drafts per user in any 24 hours. Past that, init fails with `spam_risk_too_many_pending_share`.
  - Our guard counts this account's rows in `uploading` / `processing-before-PUBLISH_COMPLETE` / `awaiting_confirm` created in the last 24 h. If there are **3 or more**, the row stays `queued` until the oldest of them is 24 h old.
  - If TikTok still answers `spam_risk_too_many_pending_share` (because of drafts made outside Studio), that's the `quota` class: wait 24 h, no attempt used.
  - With 1 draft a day the guard should never trigger. It only matters if you stop posting for a few days, and then the 3-day stale rule cancels the backlog instead of flooding your inbox.
- **D7: One clip, at most one TikTok draft, and error classes.**
  - **A row with an `external_handle` never calls init again** while TikTok reports `PROCESSING_UPLOAD` (under 70 min old), `SEND_TO_USER_INBOX`, `PUBLISH_COMPLETE` or `PROCESSING_DOWNLOAD`.
  - It **may** call init once more only if the earlier upload never completed: `FAILED` with `internal`, or `PROCESSING_UPLOAD` older than 70 minutes, when the upload URL has expired. An unfinished upload never reaches your inbox, so this can't create a second draft.
  - The resume refuses a different file (sha256 in `content_hash`, as with Facebook).

  | Class | TikTok answer | What happens |
  |---|---|---|
  | `retryable` | 5xx, network, `fail_reason=internal` | Retried at 5 min, 30 min and 2 h, then `failed` (same as S2-14) |
  | `rate_limited` | 429 `rate_limit_exceeded` (6 inits/min/token) | Deferred, no attempt used |
  | `quota` | `spam_risk_too_many_pending_share`, `spam_risk_too_many_posts` | Waits 24 h / next UTC day, no attempt used |
  | `auth` | `access_token_invalid` after one refresh, `scope_not_authorized`, `fail_reason=auth_removed`, a token that won't decrypt | Account `needs_relogin`, rows held, one warning plus one ntfy |
  | `account_disconnected` | disconnected in Studio | Held, no alert |
  | `account_blocked` | `spam_risk_user_banned_from_posting`, `spam_risk*` | `failed`, plus one action-required warning ("TikTok has blocked posting on this account"). Not a reconnect. |
  | `terminal_media` | `duration_check_failed`, `file_format_check_failed`, `frame_rate_check_failed`, `picture_size_check_failed`, `invalid_param` | `failed` with the reason |

  No token, `upload_url` or raw TikTok body is ever logged or saved. **This repo's workflow logs are public.**
- **D8: What you do per clip in 5a (about 1 minute).**
  1. Your phone buzzes twice: TikTok's own inbox notification, and a Studio ntfy push with the channel, the title and the **ready-to-paste caption**.
  2. Open the TikTok notification. The clip opens in TikTok's editor.
  3. Paste the caption. TikTok's API can't attach a caption to a video draft, so this step can't be skipped. Studio's card also has a **Copy caption** button.
  4. Choose who can watch (normally Everyone). Turn on TikTok's **AI-generated content** label when the push says so (it mirrors the channel's YouTube "altered or synthetic" setting, as with Instagram). Keep the original sound.
  5. Tap **Post**. Within about 20 minutes, plus TikTok's own review, Studio shows **Posted** with the link.

  To skip a clip, delete the draft in TikTok (Studio shows Skipped) or ignore it (after 7 days Studio shows Not posted).

  The caption follows the Instagram rules from Phase 3: title once, description without YouTube-only lines, **no links** (not clickable on TikTok), ≤ 30 hashtags, ≤ 2,200 characters. Music credit lines from the description are kept.
- **D9: Manual mode, the $0 fallback with no TikTok approval.** This is `channel_destinations.mode='manual'`. The publisher contacts TikTok in no way. At go-public time the row becomes `awaiting_confirm`, and the ntfy push carries the caption plus a Studio link that downloads the clip. You upload in the TikTok app, then press **I posted it** on the card, optionally pasting the TikTok link. This mode is used while the 5a review is pending, or forever if TikTok refuses.
- **D10: Studio controls (Distribution card, TikTok block).** The pattern follows D12 of Phase 2:
  - **Connect TikTok / Reconnect / Disconnect** (owner only). Disconnect calls `POST /v2/oauth/revoke/`, wipes `token_enc`, sets `revoked` and holds rows.
  - The **Send drafts to TikTok** switch (owner only, audited).
  - A **Mode** choice: Drafts / Manual (owner only).
  - A handle field.
  - Row labels: Queued, Sending draft, Waiting for you in TikTok (+ Copy caption), Posted (link), Skipped, Not posted, Held, Failed, Cancelled.
  - Cancel and Retry for owner and staff. A client sees their own rows without controls. Everything is written to `audit_log`.

  The Social page gets a TikTok tab only once a real account is connected (the honesty rule).
- **D11: Out of the way of everything else.** TikTok is a new adapter file. The publisher adds `tiktok` to its live map and limit table, and a TikTok failure never blocks a Facebook or Instagram row. Phase 3 (Instagram) edits the same files (`social-publisher.mjs`, `social-store.mjs`, `enqueue.mjs`, `caption.mjs`, the panel), so **5a is built after Phase 3 is on main** and rebased onto it.

## Later steps and their entry conditions

### 5b: Post from Studio (Direct Post composer)
- **Starts when:** 5a has run for 7 days, and the owner confirms the audit (5c) will be attempted.
- **What it is:**
  - A Studio page per waiting TikTok row (`mode='confirm'`), built to the Content Sharing Guidelines (last updated 2026-11-30):
    - It calls `POST /v2/post/publish/creator_info/query/` (scope `video.publish`, 20/min) **each time the page opens**, and shows the account's nickname and avatar.
    - It shows a preview player and an editable caption (≤ 2,200).
    - It respects `max_video_post_duration_sec`.
    - The privacy dropdown is built from `privacy_level_options` **with no default**.
    - The Comment, Duet and Stitch toggles start unchecked, and are greyed out if the account disables them.
    - The commercial-content toggle starts off, with "Your brand" / "Branded content"; branded content can't be private.
    - It shows the AI-content flag (`is_aigc`), the text "By posting, you agree to TikTok's Music Usage Confirmation", and a "processing can take a few minutes" state.
    - Nothing is uploaded before the owner presses Post.
  - On Post, Studio saves the choices in the row's `options` and sets it `queued` with `direct=true`. It then starts `social-publish.yml` through the existing dispatch, and the publisher calls `POST /v2/post/publish/video/init/` with `post_info`.
- **Limit until audited:** posts can only be `SELF_ONLY`, the account must be **set to private**, and only 5 users per 24 h. So in 5b the composer is used with a **test account** for the audit demo, not on the real channels.

### 5c: The audit (owner submits; Claude prepares and drives the browser)
- **Starts when:** 5b works end-to-end in the sandbox.
- **Materials checklist:**
  - [ ] App name, icon (`tiktok-app-site/icon-1024.png`), category, and a **truthful** description of what Studio is and who uses it. The old wording in `tiktok-audit-kit.md` ("serves an external media business and its client brand channels") must be checked by the owner and kept only if true.
  - [ ] A public website that describes the product and isn't just a landing or login page, with privacy policy and terms linked. Update `privacy.html` and `terms.html` for:
    - the Studio domain
    - encrypted token storage
    - deletion on Disconnect
    - revoke via TikTok settings
    - a contact email
  - [ ] Products: Login Kit and Content Posting API (Direct Post turned on).
  - [ ] Scopes: `user.info.basic`, `video.upload`, `video.publish`, each with a one-line reason. Nothing else.
  - [ ] Redirect URI: the Studio callback (D1). Remove the GitHub Pages callback once the old server is retired.
  - [ ] Demo videos: 1 to 5, ≤ 50 MB each, recorded in the **sandbox**. They show:
    - landing page
    - Connect TikTok and the consent screen with exactly those scopes
    - the composer, showing each guideline item (no-default privacy, unchecked toggles, disclosure, consent text, preview)
    - Post, then status, then the post on the profile (private)
    - Disconnect, and revoking access in TikTok settings
  - [ ] A short written note mapping each Content Sharing Guidelines item to the screen that meets it.
- **Expected answer time:** TikTok's FAQ says app review takes "several days to two weeks". No page gives a time for the Content Posting audit.
- **If approved:** the composer posts publicly on the real channels, still with one click per post in Studio. A cron that posts publicly with nobody choosing privacy stays **out**, because it breaks the guidelines even for audited apps.
- **If refused:** stay on 5a or manual mode, or go to 5d.

### 5d: A paid helper (only if 5c is refused and the owner approves)
- **Starts when:** TikTok refuses the audit, or hasn't answered after 30 days, **and** the owner wants hands-off public posts.
- **What it is:** `lib/social/adapters/vendor-zernio.mjs` (or `-uploadpost`), behind the same interface. The vendor API key is stored in the social vault. It is chosen per destination with `mode='vendor'`.
- **Cost (vendor pages read 2026-12-22):**

  | Vendor | Price | Notes |
  |---|---|---|
  | **Zernio** | 1–2 connected accounts free; $6 per account per month for accounts 3–10 | TikTok included, "unlimited posts". Used here Sep–Oct 2026, removed 2026-10-17. Its TikTok public-vs-draft behaviour isn't stated on the pricing page. |
  | **Upload-Post** | Basic $24/month, or $16/month billed yearly ($192/yr), 5 profiles; Professional $50 ($33 yearly), 25 profiles | TikTok isn't on the free plan. Audit status not stated. |
  | Ayrshare / Blotato | $149+/month / $29+/month (research 2026-12-12) | Not recommended at our size. |

- **Trade-off:** the vendor holds a key that can post to our TikTok, and neither vendor says on these pages that its own TikTok app is audited or how it handles TikTok's per-post rules. We find out with one test post before switching any channel on.

## Owner setup

**Step 0 (about 10 minutes, before building).** Claude drives the browser with Playwright, and the owner logs in to TikTok.
1. Open developers.tiktok.com → Manage apps. Write down every app's name, status (draft / in review / live / rejected), products, approved scopes and any rejection text into a new runbook `docs/runbooks/tiktok-app-quarry-studio.md`. Never write down the secret.
2. Confirm which app the `.env` key belongs to (compare the client key's last 4 characters only).
3. Add the redirect URI `https://quarry-studio.vercel.app/api/social/tiktok/callback`.
4. Create a sandbox and add **@muzzamilhassan16** as a target user. TikTok allows up to 10 owned accounts, and the owner types that account's login.

**Before rollout step B.** Put `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET` (sandbox values first) into Vercel (Production), the local `.env` and GitHub secrets. Never paste them into chat, issues or commits.

## Rollout

| Step | What | Posts anything? |
|---|---|---|
| 0 | Owner setup step 0. The app state is recorded | No |
| A | After Phase 3 is on main: build 5a (adapter, connect, guards, manual mode) test-first, deploy Studio, push to main. Every TikTok switch is **off** | No |
| B | Sandbox test: Connect TikTok on quotequarry with the sandbox keys, switch on, one draft. The owner posts it **publicly** from the app, and it's checked in a logged-out browser. This settles the open question of whether an unaudited app's drafts can be posted publicly. Then switch off | 1 draft, owner-posted |
| C | Owner submits the review for `video.upload` (decision 3). Meanwhile quotequarry runs in **manual mode** | Only what the owner uploads by hand |
| D | If approved: production keys, reconnect, mode Drafts, quotequarry switch on. **7-day check**: one draft a day, 0 duplicate drafts, every posted clip shows Posted with a working link, no unexplained failure, Facebook and Instagram unaffected | quotequarry drafts |
| E | The other channels, one by one, as their TikTok accounts are created (decision 1) | Per channel |
| F | 5b, then 5c, then 5d if needed, per the entry conditions above | — |
| G | Separate, reviewed cleanup slice (owner OK): retire `quarry-studio-server.mjs`, `tiktok-app-site/dashboard.html` / `callback.html` / `api-config.js` (keep the public landing, privacy and terms pages), `longvideo/tiktok-clips.mjs` `post-next`, and the Phase 2b no-op and Phase 6 TikTok doc staging in `channel-pipeline.mjs`. Fix the `PLAN.md` B3 wording. Make the manual TikTok row in `daily-excel-report.mjs` read the new tables | — |

**Ways to stop it, fastest first:**
1. Turn the channel's TikTok switch off in Studio.
2. Set the repo variable `SOCIAL_V2=shadow`; this stops Facebook and Instagram too.
3. Disconnect TikTok.

A draft already in your inbox stays there until you post or delete it.

## Touch list

| File | Change |
|---|---|
| `lib/social/adapters/tiktok.mjs` | new: D5–D7 (draft mode); 5b adds the Direct Post path |
| `lib/social/tiktok-token.mjs` | new: D2 refresh with lease and compare-and-set |
| `lib/social/media.mjs` | per-platform spec check (TikTok limits); the Reels default is unchanged |
| `lib/social/caption.mjs` | `platform: 'tiktok'` (same rules as Instagram, 2,200 cap) |
| `lib/social/enqueue.mjs` | TikTok real rows (D4), doc → held |
| `studio/lib/social/social-store.mjs` | `upsertAccount` takes the expiry times; `rotateToken`; `revokeAccount(id)` for one TikTok account; pending-draft count (D6); `claimDue` picks up due `awaiting_confirm`; daily count includes sent drafts for TikTok; manual "I posted it" |
| `studio/lib/social/tiktok-connect.mjs` | new: pure start/callback/disconnect handlers (D1, D10) |
| `studio/app/api/social/tiktok/start`, `…/callback`, `…/disconnect` routes | new, thin wrappers |
| `studio/app/api/social/destinations/route.js` | TikTok switch, mode, handle (owner only, audited) |
| `studio/app/api/social/publications/route.js` | "I posted it" (manual mode); clip download link for manual mode |
| `studio/lib/social/publications-view.mjs`, `studio/components/DistributionPanel.js` | D10 TikTok block, labels, Copy caption |
| `social-publisher.mjs` | `tiktok` in `liveAdapters()`; `DAILY_LIMIT.tiktok = 1`; `quota` / `account_blocked` classes; the ntfy "draft ready" push |
| `.github/workflows/social-publish.yml` | pass `TIKTOK_CLIENT_KEY` / `TIKTOK_CLIENT_SECRET` |
| `docs/runbooks/tiktok-app-quarry-studio.md` | new: step 0 findings, review and audit materials |
| tests | `tests/social-tiktok-adapter.test.mjs` (fake TikTok API: init, chunk PUT, status, every error class, kill-and-rerun), `social-tiktok-token` (two concurrent refreshes leave one valid token), `social-tiktok-connect`, plus extensions of the enqueue, publisher, store and view tests |

5b adds `studio/app/social/tiktok/compose/[id]/page.js` and `studio/app/api/social/tiktok/creator-info/route.js`. The YouTube lanes, the Facebook and Instagram adapters, and `channel-autopilot.yml` are unchanged.

## Out of scope
Documentaries on TikTok. Cutting docs into parts for TikTok (the old `tiktok-clips.mjs` idea). TikTok analytics (Phase 4 decides the scopes). Webhooks (`post.publish.*`, `authorization.removed`; polling is enough at our volume, so these go to Phase 6). An unattended public-posting cron. Cookie or browser uploaders (against TikTok's terms). TikTok edits (intro/end cards). Photo posts.

---

## EARS acceptance criteria

### Connect and tokens
- **S5-1**: WHEN the owner starts Connect TikTok from a channel, Studio SHALL redirect to `https://www.tiktok.com/v2/auth/authorize/` with the client key, the Studio callback, a random `state`, `disable_auto_auth=1` and only the configured scopes. IF the user isn't the owner, THEN the route SHALL return 401/403 and redirect nowhere.
- **S5-2**: WHEN TikTok calls back with a mismatched `state` or no Studio session, THE callback SHALL exchange nothing and SHALL ask to start again. WHEN the granted scopes lack `video.upload`, it SHALL save nothing.
- **S5-3**: WHEN the callback succeeds, THE SYSTEM SHALL store one `tiktok` `social_accounts` row (key `open_id`) with tokens encrypted under the social key domain and expiry times taken from TikTok's response. It SHALL link it to the starting channel's TikTok destination (`enabled=false`, `mode='draft'`) and SHALL return only name, status and scopes to the browser. A reconnect SHALL update the row, never duplicate it. An account already linked to another channel SHALL be refused.
- **S5-4**: WHEN a token refresh succeeds, THE SYSTEM SHALL save the new access and refresh token with a compare-and-set on `token_rev` before making any other TikTok call. WHEN two refreshes race, exactly one SHALL be stored, and the other process SHALL use the stored one without marking the account broken (test: two concurrent refreshers against a fake that invalidates the old refresh token).
- **S5-5**: IF a refresh is refused AND `token_rev` is unchanged, THEN THE account SHALL become `needs_relogin`, its rows SHALL be held, and one Studio warning plus one phone alert SHALL be raised. WHEN `refresh_expires_at` is 14 days away or closer, Studio SHALL show "Reconnect TikTok by <date>".
- **S5-6**: WHEN the owner disconnects, THE SYSTEM SHALL call `POST /v2/oauth/revoke/`, wipe `token_enc`, set `revoked` and hold that account's queued rows.

### Enqueue and drafts
- **S5-7**: WHILE `SOCIAL_V2=live`, WHEN a `short` or `clip` is recorded AND the channel's TikTok destination is enabled and linked to a connected account, THE SYSTEM SHALL write one real TikTok row at the YouTube go-public time. A `doc` SHALL be `held` with `kind_not_published`. `off` and `shadow` SHALL behave as in Phase 3.
- **S5-8**: THE adapter SHALL save TikTok's `publish_id` in `external_handle` before sending any bytes. WHEN a row has an `external_handle`, THE adapter SHALL NOT call init again unless TikTok reports the earlier upload as never completed (D7). The account SHALL end with at most one draft per row (test: kill after init, mid-upload and after upload; re-run; count inits that reached the inbox = 1).
- **S5-9**: THE upload SHALL use `FILE_UPLOAD` with chunks inside TikTok's rules (5–64 MB, last ≤ 128 MB, ≤ 1,000, in order). A clip outside the TikTok spec (D5) SHALL fail `terminal_media` without contacting TikTok.
- **S5-10**: WHILE an account has 3 or more of our un-posted drafts from the last 24 h, THE publisher SHALL NOT send another. WHEN TikTok answers `spam_risk_too_many_pending_share`, the row SHALL wait 24 h without using an attempt.
- **S5-11**: At most 1 draft per TikTok account per UTC day, oldest first. Rows 3 days stale SHALL be `cancelled` (`stale_backlog`).
- **S5-12**: WHEN TikTok reports `SEND_TO_USER_INBOX`, THE row SHALL be `awaiting_confirm` and ONE ntfy push SHALL carry the channel, the title and the caption. WHEN it reports `PUBLISH_COMPLETE` and a public post id, THE row SHALL be `published` with a `https://www.tiktok.com/@…/video/…` link. WHEN `publish_cancelled`, it SHALL be `cancelled` (`owner_skipped`). WHEN still in the inbox after 7 days, it SHALL be `cancelled` (`draft_not_posted`) and polling SHALL stop.
- **S5-13**: Errors SHALL map to the classes in D7: retry 5 min, 30 min, 2 h, then fail; rate limit and quota defer without an attempt; auth once per account; banned-from-posting fails with one warning.
- **S5-14**: THE TikTok caption SHALL contain the title once, no links, no "subscribe" line or `#shorts`, ≤ 30 hashtags and ≤ 2,200 characters.
- **S5-15**: WHILE a destination is in manual mode, THE SYSTEM SHALL make no TikTok API call for it. The row SHALL wait as `awaiting_confirm` with a caption and a clip download for the owner, and SHALL become `published` when the owner presses "I posted it".
- **S5-16**: No log line, attempt row, warning, push or API response SHALL contain a TikTok token, `upload_url`, client secret or raw TikTok body (log-spy test, as in S2-17).

### Studio
- **S5-17**: Only the owner SHALL connect or disconnect TikTok or change a channel's TikTok switch, mode or handle. Owner and staff SHALL cancel and retry. A client SHALL see only their own channels' rows without controls. Every change SHALL be written to `audit_log`.
- **S5-18**: THE Distribution card SHALL show each TikTok row's status in plain words (including "Waiting for you in TikTok" with Copy caption), the posted link, and the reason for held, failed, skipped and cancelled rows.

### Whole change
- **S5-19**: The Facebook and Instagram adapters and their tests SHALL be unchanged and green, and a failing TikTok row SHALL never delay a Facebook or Instagram row.
- **S5-20**: The full `npm test` SHALL show no new failures against main, and `next build` SHALL succeed.

### 5b (only when started)
- **S5-21**: THE composer SHALL fetch `creator_info` each time it opens. It SHALL show the nickname, a preview, a privacy dropdown with no default, unchecked Comment/Duet/Stitch toggles (greyed out when disabled), the commercial-content toggle off, and the Music Usage Confirmation text. It SHALL upload nothing before the owner presses Post, and SHALL refuse a clip longer than `max_video_post_duration_sec`.

## Honest limits
- **TikTok may refuse the app, even for drafts.** Its review rules say "Apps must not be for private or personal use", and its sharing guidelines name "a utility tool to help upload contents to the account(s) you or your team manages" as not acceptable. That is our real use. The manual mode (D9) and the vendor (5d) exist for this case.
- **Nobody has confirmed that drafts from an unaudited app can be posted publicly.** TikTok's pages describe the private-only rule for Direct Post and say nothing about drafts; one FAQ line says "all content posted by unaudited clients will be restricted to private viewing mode". Rollout step B settles it with one real draft.
- **TikTok's docs contradict themselves on token lifetimes.** The text says the access token lasts 2 hours and the refresh token 180 days from first issue. Sample responses show 24 h and 365 days, and no page says whether a refresh extends the 180 days. We store whatever TikTok returns and warn before it ends. **Expect a reconnect about every 6 months.**
- **Captions can't travel with video drafts.** The API has no caption field for video drafts, so pasting the caption is a manual step in 5a.
- **There is no posts-per-day number.** TikTok names a daily API cap (`spam_risk_too_many_posts`) without saying what it is. We stay at 1 a day.
- **Pakistan:** no TikTok developer page we read mentions Pakistan or country eligibility for the API. Earlier research found TikTok has been "blocked and restored repeatedly" by the PTA (vendor source, unverified), that Creator Rewards doesn't pay Pakistan-resident creators, and that whether a Pakistan-registered account reaches US viewers is unverified. Judge TikTok by reach and funnel to YouTube, not by pay. A VPN or a foreign identity is **not** part of this plan.
- **Music and branding:** TikTok asks apps not to add promotional watermarks. Our clips carry channel branding inside the video itself (not added by the app), and some carry CC-BY music, whose credit line we keep in the caption. TikTok may still mute or flag audio. That is learned from live posts.
- **Webhook names differ between two TikTok pages.** We poll instead, so this doesn't block us.
- **The sandbox is for testing.** TikTok doesn't say whether it may be used for daily posting, so we use it only for the step B test and the audit demo.

## Rollback
Turn the channel's TikTok switch off, set `SOCIAL_V2=shadow`, or Disconnect. All take effect on the next run. Drafts already in the inbox and posts already made stay. Reverting the code is safe: the TikTok columns and statuses already exist, and shadow behaviour is unchanged.

## Sources (TikTok developer docs, read 2026-12-22)
- Get started, upload: https://developers.tiktok.com/doc/content-posting-api-get-started-upload-content (updated 2026-12-16). Covers the `video.upload` prerequisite, the 5-pending-drafts limit and that a video draft can't carry a caption.
- Upload (inbox) reference: https://developers.tiktok.com/doc/content-posting-api-reference-upload-video
- Direct Post reference: https://developers.tiktok.com/doc/content-posting-api-reference-direct-post
- Send video file (chunks): https://developers.tiktok.com/doc/content-posting-api-reference-send-video-file
- Media transfer: https://developers.tiktok.com/doc/content-posting-api-media-transfer-guide · media requirements: https://developers.tiktok.com/doc/content-posting-api-media-requirements
- Creator info: https://developers.tiktok.com/doc/content-posting-api-reference-query-creator-info
- Post status: https://developers.tiktok.com/doc/content-posting-api-reference-get-video-status · track status: https://developers.tiktok.com/doc/content-posting-api-track-post-status
- Content Sharing Guidelines (updated 2026-11-30): https://developers.tiktok.com/doc/content-sharing-guidelines
- App review guidelines (updated 2026-11-30): https://developers.tiktok.com/doc/app-review-guidelines · FAQ: https://developers.tiktok.com/doc/getting-started-faq
- Sandbox (updated 2026-11-30): https://developers.tiktok.com/doc/add-a-sandbox
- Login Kit web: https://developers.tiktok.com/doc/login-kit-web · token management: https://developers.tiktok.com/doc/oauth-user-access-token-management · refresh: https://developers.tiktok.com/doc/oauth-refresh-a-user-access-token · revoke: https://developers.tiktok.com/doc/oauth-revoke-a-user-access-token
- User info (updated 2026-11-25): https://developers.tiktok.com/doc/tiktok-api-v2-get-user-info (`username` needs `user.info.profile`) · scopes: https://developers.tiktok.com/doc/tiktok-api-scopes
- Vendors: https://zernio.com/pricing, https://www.upload-post.com/pricing (read 2026-12-22)

## Next after approval
Step 0 (portal check, about 10 minutes, owner logs in). Then the QA file `docs/qa/social-phase5-qa.md` (one row per S5 criterion), the plan, and a test-first build of 5a as a background agent once Phase 3 is on main. Then rollout step A.

## Step 0 result (2026-12-22, read-only check of TikTok for Developers; the owner logged in, Claude read the portal)

| App | ID | Owner | Status | Notes |
|---|---|---|---|---|
| **autoposts** | 7678258289583360021 | organisation "automation" | Production: **Not approved** (rejected by TikTok Admin 2026-09-03). No sandbox created | **The `.env` keys (`TIKTOK_CLIENT_KEY`/`SECRET`) belong to this app.** It has Login Kit + Content Posting API with scopes `user.info.basic`, `video.upload`, `video.publish`, and Direct Post on. Its description was "Self-hosted social media scheduler that cross-posts our original motivational quote reels to TikTok." Its web redirect URI points to an expired temporary tunnel (`*.lhr.life`) |
| Quarry Studio | 7681985430409742356 | the owner (individual) | Production: **Draft**, never submitted | Created 2026-09-05. No products, no scopes, empty description |

**TikTok's written reason for the rejection** (reviewer note on autoposts): *"TikTok for Developers currently does not support personal or internal company use. Not acceptable: Display posts from the TikTok account(s) you or your team manage on your website. Not acceptable: A utility tool to help upload contents to the account(s) you or your team manages."*

**What this changes in the plan.** The rejection covers our exact use case, uploading to our own accounts, so it applies to `video.upload` (drafts, 5a) as well as `video.publish` (Direct Post, 5b/5c). Submitting again with a truthful description would very likely be refused the same way, and the plan never misdescribes the app. So:
- **D9, manual mode, becomes the default TikTok path.** It is free, needs no TikTok approval and makes no TikTok API calls. At go-public time the owner's phone gets the caption plus a Studio link to the clip, and the owner uploads in the TikTok app and presses "I posted it".
- **5a drafts, 5b and 5c are on hold** unless TikTok's policy changes.
- **5d, an approved vendor** (Zernio, free for 2 accounts; or Upload-Post, $16–24 a month), is the only hands-off route. It is the owner's decision.
- The "autoposts" app and its `.env` keys stay unused; removing them is a later cleanup with the owner's OK.
