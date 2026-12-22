# Social distribution: Phase 3 design (Instagram Reels)

*2026-12-22 · Design only, no code written yet. Owner approval is required before building starts. Tracked in issue #132.*
*Builds on: [Phase 2 spec](2026-12-19-social-distribution-phase2-facebook-design.md) (Facebook, live on 4 Pages since 2026-12-19) · [research](../../../research/social-distribution-fb-ig-tiktok-2026-12-12.md) §3 · Meta docs read 2026-12-22 (content publishing, resumable uploads, IG User Media reference).*

## In plain English

Every clip that goes to a channel's Facebook Page will also go to that channel's Instagram account as a Reel:

| Channel | Instagram |
|---|---|
| quotequarry | @quotequarry8 |
| investors-compass | @silentwealth.hq |
| money-rulebook | @moneyrulebook.hq |
| debt-free-doctrine | @debtfreedoctrine.hq |

1. **Nothing new to connect.** When you connected Facebook on 19 Dec, Studio also recorded each Page's Instagram account. Those accounts post with the same login.
2. **A "Post to Instagram" switch** appears on each channel's Distribution card, next to "Post to Facebook". Every switch starts **off**.
3. A clip goes to Instagram at its YouTube go-public time, at most **one Reel per account per day**. Documentaries stay on YouTube.
4. Same safety as Facebook: one clip can never become two Instagram posts, problems show in plain words with Cancel and Retry, and the same switches stop everything.
5. Studio hands the clip file straight to Instagram. The old Instagram script's free public file site (uguu.se) is not used.

## Owner decisions needed (recommendations in bold)

1. **Rollout:** **switch on @quotequarry8 first, check its first Reel logged-out, then switch on the other 3 the same day.** Or: all 4 at once, as you chose for Facebook.
2. **Daily limit:** **1 Reel per account per day**, the same as Facebook. Instagram itself allows far more (50–100 a day).
3. **"Made with AI" label:** **copy each channel's YouTube setting.** Where the YouTube upload is marked as altered/synthetic content, the Instagram Reel gets Meta's `is_ai_generated` label too. Or: never / always.
4. **Captions:** **the Facebook caption** (title once, no YouTube-only lines), plus Instagram's limits. Web links are removed (they aren't clickable on Instagram), at most 30 hashtags, at most 2,200 characters.

## Goal

A real Instagram Reel for every eligible clip on switched-on accounts. Each clip is posted once and is visible logged-out. YouTube and the live Facebook posting stay untouched.

## Decisions

- **D1: No new connection or permissions.** The app already holds `instagram_basic` and `instagram_content_publish`. `social_accounts` already has 4 `instagram` rows, each linked to its Page through `parent_account_id`.
  - Meta's documentation contradicts itself about which key publishes: one page says the Page key, another the user key. The build settles it with one harmless test call per account: create an upload container and leave it unpublished. Unpublished containers expire after 24 h and post nothing.
  - The adapter uses whichever key works, read from the vault the same way as for Facebook. No new secrets.
- **D2: Where the Instagram destinations come from.** The channel list (`studio-channels.json`) has no Instagram handles, so the database becomes the source:
  - Connect Facebook (and a one-time backfill for the 4 existing accounts) writes a `channel_destinations` row per channel: `platform='instagram'`, `account_ref` = IG user ID, `social_account_id` = the IG row, `enabled=false`.
  - In `SOCIAL_V2=live`, enqueue adds DB destinations for platforms the channel list doesn't name.
  - Shadow and off modes are unchanged; Phase 1/2 tests stay green.
- **D3: A per-account switch.** "Post to Instagram" appears on the Distribution card. The Facebook-only switch rule from review #16 widens to Instagram, owner-only, audited. Turning it on needs a connected account, as for Facebook.
- **D4: When to post.** `scheduled_for` = the clip's YouTube go-public time, the same as Facebook. Instagram has no scheduling in its API; the publisher posts on its first run after that time. Since 22 Dec it runs every 20 minutes via the cron-job.org trigger.
- **D5: Daily limit.** `DAILY_LIMIT.instagram = 1` per account per UTC day, the same rule and oldest-first backlog as Facebook. The 3-day stale cancel also applies.
- **D6: The adapter, `lib/social/adapters/instagram.mjs`.** Same contract and error classes as the Facebook adapter.
  1. Load the clip from the archive and check it locally: 3 s–15 min, at most 300 MB, MP4, vertical. Our clips are 20–60 s.
  2. `POST /{ig-user-id}/media` with `media_type=REELS`, `upload_type=resumable`, the caption and, per decision 3, `is_ai_generated`. **The returned container ID is saved in `external_handle` before any bytes are sent.**
  3. `POST https://rupload.facebook.com/ig-api-upload/{version}/{container-id}` with `Authorization: OAuth`, `offset` and `file_size`. A resume continues from `video_status.uploading_phase.bytes_transferred`, with the same hash check as Facebook.
  4. Check `GET /{container}?fields=status_code,status,video_status` once a minute for up to 5 minutes (Meta's advice), across runs. `FINISHED` means ready.
  5. `POST /{ig-user-id}/media_publish` with `creation_id`. Its media ID goes in `external_post_id`, and `GET /{media-id}?fields=permalink` gives the link.
- **D7: One clip, one Instagram post.** On Instagram a post only exists after `media_publish`, so the rule becomes **never call `media_publish` twice for one row.**
  - Before publishing, the adapter checks the container. If it's `PUBLISHED`, the earlier answer was lost: find the media among the account's newest posts, matched by caption and time, and record it.
  - If the container is `EXPIRED` or `ERROR` and was never published, nothing was posted, so a fresh container is allowed (unlike Facebook). The row records each container it used.
  - Meta's 24-hour container expiry means a stuck upload never lingers.
- **D8: Errors.** These follow the Facebook classes:
  - `auth`: 190 / 10 / 200–299 → reconnect warning, same as Facebook.
  - `rate_limited`: 4 / 9 / 17 / 32 / 613 / 80002, or HTTP 429.
  - `terminal_media`: container `ERROR` with `ProcessingFailedError` marked not retriable, or media rejected.
  - `quota`: Instagram's publish limit reached → wait until the next UTC day, no attempt used.
  - unknown → `retryable`, bounded by 4 tries.
  - The specific `2207xxx` subcodes aren't documented on the pages read, so they're classified from live answers during the build and recorded in the QA file.
- **D9: The old Instagram path stays off.** `ig-slot-poster.yml` (schedule commented out since 2026-10-23), `ig-crosspost.mjs` and the uguu.se hosting are retired in the step-G cleanup, together with the old Facebook path.
- **D10: Out of the way of Facebook.** The Instagram adapter is a new file; the Facebook adapter isn't changed. The publisher only adds `instagram` to its adapter map and limit table. A failure on one platform never blocks the other: separate rows, separate attempts.

## Rollout

| Step | What | Posts anything? |
|---|---|---|
| A | Build, test, deploy Studio, push to main. All Instagram switches **off** | No |
| B | One test call per account to settle which key works (D1); backfill the 4 Instagram destinations (D2) | No (unpublished containers expire after 24 h) |
| C | Owner go: switch on @quotequarry8 | That account only |
| D | First Instagram Reel opened in a logged-out browser on desktop and mobile; its row shows Published with a link | — |
| E | Switch on the other 3, per decision 1 | All 4 |
| F | The 7-day check, like Facebook's | — |

Stop: the account's switch, or `SOCIAL_V2=shadow` (stops Facebook too), or the cron-job.org job.

## Touch list

| File | Change |
|---|---|
| `lib/social/adapters/instagram.mjs` | new (D6–D8) |
| `lib/social/caption.mjs` | `buildCaption(..., { platform: 'instagram' })`: no links at all, at most 30 hashtags |
| `lib/social/enqueue.mjs` | live mode adds DB destinations (D2) |
| `studio/lib/social/social-store.mjs` | seed/backfill Instagram destinations; list containers used (D7) |
| `studio/lib/social/meta-connect.mjs` | seed each linked Instagram account as a destination on connect (D2) |
| `social-publisher.mjs` | `instagram` adapter in the live map; `DAILY_LIMIT.instagram = 1`; `quota` class |
| `studio/lib/social/publications-view.mjs`, `studio/components/DistributionPanel.js` | the Instagram switch (D3) |
| tests | `tests/social-instagram-adapter.test.mjs` (fake IG Graph + rupload), plus extensions of the enqueue, publisher, view and connect tests |

The Facebook adapter, the YouTube lanes and the workflows are unchanged. The cron-job.org trigger already runs the publisher every 20 minutes.

## EARS acceptance criteria

- **S3-1**: WHEN Facebook is connected, THE SYSTEM SHALL keep one `instagram` destination per channel whose Page has a linked Instagram account. It SHALL start disabled, and reconnecting SHALL never duplicate it.
- **S3-2**: WHILE `SOCIAL_V2=live`, WHEN a channel's clip or Short is recorded AND its Instagram destination is enabled AND linked to a connected account, THE SYSTEM SHALL write one real `instagram` row scheduled at the YouTube go-public time. Shadow and off modes SHALL behave exactly as in Phase 2.
- **S3-3**: THE adapter SHALL save the container ID before sending any bytes, SHALL resume an interrupted upload at `bytes_transferred`, and SHALL refuse to resume with a different file.
- **S3-4**: THE SYSTEM SHALL NOT call `media_publish` more than once for one row. IF the container is already `PUBLISHED`, THEN it SHALL record that media instead. IF the container `EXPIRED` or `ERROR`ed before publishing, THEN it MAY create one new container.
- **S3-5**: WHEN publishing succeeds, THE row SHALL become `published` with an `https://www.instagram.com/...` permalink.
- **S3-6**: A clip outside 3 s–15 min, over 300 MB or not vertical SHALL fail `terminal_media` without contacting Meta.
- **S3-7**: At most 1 Instagram Reel per account per UTC day. The backlog goes oldest first; rows 3 days stale are cancelled. Instagram's own publish-limit answer SHALL wait until the next day without using an attempt.
- **S3-8**: THE Instagram caption SHALL contain the title once, no links, at most 30 hashtags and at most 2,200 characters. `is_ai_generated` SHALL follow owner decision 3.
- **S3-9**: Auth, rate-limit, retry and leak rules SHALL be the same as S2-14, S2-15 and S2-17: no token, upload URL or raw Meta answer in any log, row or response.
- **S3-10**: The Instagram switch is owner-only and audited. Owner and staff can Cancel and Retry Instagram rows. A client sees only their own channels.
- **S3-11**: The Facebook adapter and its tests SHALL be unchanged and green, and a failing Instagram post SHALL never delay or block a Facebook post.
- **S3-12**: The full `npm test` SHALL show no new failures against main, and `next build` SHALL succeed.

## Honest limits
- **Which key publishes** isn't settled by Meta's documentation; it's settled by the step-B test call.
- **Instagram's error subcodes** (`2207xxx`) aren't documented on the pages read; they're learned from live answers.
- **Reach on Instagram** is unknown until it's live. The same clip on Facebook and Instagram is normal cross-posting by the same owner.

## Next after approval
QA file `docs/qa/social-phase3-qa.md` (one row per S3 criterion), then the plan, then the build test-first, run as a background agent the way you asked, then step A.
