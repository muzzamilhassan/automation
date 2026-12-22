# Social distribution: Phase 4 design (views and likes for Facebook and Instagram Reels)

*2026-12-22 · **Approved by the owner on 2026-12-22 with every recommended choice** (the bold option in each decision below). Tracked in issue #132.*
*Builds on: [Phase 2 spec](2026-12-19-social-distribution-phase2-facebook-design.md) (Facebook, live on 4 Pages since 2026-12-19) · [Phase 3 spec](2026-12-22-social-distribution-phase3-instagram-design.md) (Instagram, being built) · [research](../../../research/social-distribution-fb-ig-tiktok-2026-12-12.md) §2, §3.2, §9, §13 · [Meta app runbook](../../runbooks/meta-app-quarry-studio.md) · Meta docs read 2026-12-22 (listed in "Meta facts checked").*

## In plain English

Reels are going out on Facebook every day, but Studio can't yet tell you whether anyone watches them. Phase 4 adds the numbers:

1. **Each posted Reel shows its numbers** on the channel's Distribution card: plays, likes, comments and shares, with the date they were read ("as of 23 Dec").
2. **The Analytics page gets a "Facebook & Instagram" card** next to the YouTube leaderboard. For each channel it shows views gained on YouTube, Facebook and Instagram over the same 7, 28 or 90 days.
3. **The Sunday report** (phone and Analytics › Reports) gets a Facebook & Instagram section: Reels posted this week, plays gained and the best Reel.
4. **It includes a built-in "reach check".** If a Page's Reels sit near zero plays while they are public, the report says so and suggests switching on the Facebook edit (`fb-variant`) for that Page. This is the check the Phase 2 spec promised in D9. Today it is done by hand.
5. **Numbers are read once a night** by the same nightly job that saves YouTube numbers. Instagram can take up to 2 days to settle, so very new Reels are marked "early numbers".
6. **One-time setup, about 5 minutes.** You tick 2 extra permissions inside the Meta app and click **Reconnect Facebook** once. Until then, Studio says "Stats need a reconnect" and never shows a fake 0.
7. Reading numbers never posts anything, and never pauses or changes posting. If it breaks, the Reels keep going out.

## Owner decisions recorded (2026-12-22): the recommendation (bold) in each was chosen

1. **The main number on each Reel.** **Facebook: "plays" (first plays, not counting replays). Instagram: "views".** Likes, comments and shares show next to it. Watch time and replays are in the detail view. Or: count replays too, which gives a bigger number that is less honest.
2. **How long each Reel is tracked.** **Every night for its first 28 days, then once a week until day 90, then stop.** After day 90 only 5 readings per Reel are kept (day 2, 7, 28, 90 and the last one). Or: track forever (more calls, little new information, since most Reels stop growing within weeks).
3. **The reach check rule.** **Flag a Page when its Reels from the last 14 days have a median under 25 plays at 2 days old, counting only if there are at least 3 such Reels.** The report suggests the fix and you decide. Nothing switches itself. Or: a different threshold, or switch `fb-variant` on automatically (not recommended: the edit changes what your audience sees).
4. **What the Analytics card compares.** **Views *gained* in the chosen window** (7/28/90 days) on each platform, so YouTube and Meta are measured the same way. Or: lifetime totals per Reel, which can't be compared fairly with YouTube's window.
5. **Alerts.** **No new phone alerts.** A missing permission shows in Studio and in the Sunday report. Posting problems already alert you through Phase 2. Or: one phone alert the first night stats stop working.

## Goal

For every Reel the system has posted, a trustworthy, dated set of numbers (plays/views, likes, comments, shares), shown in Studio and in the weekly report, read only through the Meta app's own permissions. It must not affect posting or YouTube.

## Meta facts checked (2026-12-22)

| Fact | What the official page says | Source |
|---|---|---|
| Facebook Reel numbers | `GET /{video-id}/video_insights`. Reels metrics, all `lifetime`: `blue_reels_play_count` (plays after an impression, **excluding replays**), `fb_reels_total_plays` (including replays), `fb_reels_replay_count`, `post_impressions_unique` (people reached), `post_video_avg_time_watched` (ms), `post_video_view_time` (ms), `post_video_likes_by_reaction_type`, `post_video_social_actions` (comments and shares), `post_video_followers`, `post_video_retention_graph`. "Data is only available for the past 2 years." **No delay is stated.** Examples use v27.0 | [video_insights reference](https://developers.facebook.com/docs/graph-api/reference/video/video_insights/) |
| Facebook permission | The reference lists `read_insights` and `pages_manage_engagement`, plus a Page token from a person who can do the `ANALYZE` task. The Video insights *guide* says `pages_read_engagement` plus `ANALYZE`. **The two pages disagree.** We request `read_insights` and settle the question with a probe (rollout step B) | [reference](https://developers.facebook.com/docs/graph-api/reference/video/video_insights/), [guide](https://developers.facebook.com/docs/video-api/guides/insights) |
| `post_impressions_unique` is being removed | The v25.0 changelog removes it from Video, Post and Page Insights. The removal "will apply to all versions when v26.0 is released", and v26.0 was released 2026-07-29. So it has probably already gone, although the video_insights reference still lists it. It is treated as optional (D1) | [v25.0 changelog](https://developers.facebook.com/docs/graph-api/changelog/version25.0), [versions](https://developers.facebook.com/docs/graph-api/changelog/versions/) |
| Instagram Reel numbers | `GET /{ig-media-id}/insights`. Reels: `views`, `reach`, `likes`, `comments`, `shares`, `saved`, `total_interactions`, `ig_reels_avg_watch_time`, `ig_reels_video_view_total_time`, `reels_skip_rate`, `facebook_views`, `crossposted_views` (errors if the Reel wasn't shared to Facebook), `reposts`, `viewers`. Several are marked "in development". Period is "automatically set to `lifetime`". "Data … can be delayed up to 48 hours." "Metrics data is stored for up to 2 years." Missing data comes back as "an empty data set instead of `0`" | [IG media insights](https://developers.facebook.com/docs/instagram-platform/reference/instagram-media/insights) |
| Instagram permission | `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`. The page names a **Facebook User access token** | same |
| Instagram deprecated metrics | `plays`, `clips_replays_count`, `ig_reels_aggregated_all_plays_count` and `impressions` were deprecated for all versions on 2025-04-21. `views` replaces them | [v22.0 changelog](https://developers.facebook.com/docs/graph-api/changelog/version22.0) |
| Likes/comments without new permissions | IG Media fields `like_count` and `comments_count` need only `instagram_basic` and `pages_read_engagement`, which are already granted. `like_count` is omitted if the owner hides like counts | [IG Media reference](https://developers.facebook.com/docs/instagram-platform/reference/instagram-media) |
| Rate limits | Page token: "Calls within 24 hours = 4800 * Number of Engaged Users". Instagram: "4800 * Number of Impressions". Usage is in the `X-Business-Use-Case-Usage` header, with `estimated_time_to_regain_access`. Throttle codes: 4, 17, 32, 613, 80001 (Pages), 80002 (Instagram) | [Rate limiting](https://developers.facebook.com/docs/graph-api/overview/rate-limiting/) |
| Privacy page | The app's public privacy page already says it uses "aggregate insights". No change is needed | runbook §3 step 1 |

## Decisions

- **D1: What we read.** One call per Reel per reading, all metrics in that one call. Meta's names are kept as they are.
  - **Facebook** (`/{external_post_id}/video_insights`; for our Reels `external_post_id` is the Facebook video ID): `blue_reels_play_count`, `fb_reels_total_plays`, `fb_reels_replay_count`, `post_video_avg_time_watched`, `post_video_view_time`, `post_video_likes_by_reaction_type`, `post_video_social_actions`, `post_video_followers`, plus `post_impressions_unique` as **optional**.
  - **Instagram** (`/{external_post_id}/insights`, the media ID from Phase 3): `views`, `reach`, `likes`, `comments`, `shares`, `saved`, `total_interactions`, `ig_reels_avg_watch_time`, `ig_reels_video_view_total_time`.
  - **Never requested:** the deprecated `plays`, `clips_replays_count`, `ig_reels_aggregated_all_plays_count` and `impressions`. Also not requested: `crossposted_views`, which errors for Reels not shared to Facebook, and the retention graph, which is too big to store nightly.
  - If Meta rejects the whole call because one metric is unknown (error 100), the collector retries **once per metric** and records the rejected names in `unavailable`. Those names are then skipped for that platform for the rest of the run. A removed metric can therefore never blank out all the others.
  - An empty answer is stored as **missing, never as 0**.
- **D2: Which Reels, and how often.** Only `publications` rows with `status='published'` and an `external_post_id`. Shadow rows never qualify.
  - The schedule depends on the Reel's age (days since `published_at`), per owner decision 2: every night for days 0–28, then on Mondays until day 90, then never again.
  - A Reel that Meta says no longer exists (error 100 with "does not exist", or 803) gets one final row with outcome `gone` and is not read again. Studio shows "Removed from Facebook/Instagram".
  - A night the job doesn't run costs nothing except a missing point on the line. Every number is a running total, so nothing needs to be caught up.
- **D3: The `social_metrics` table** (research §9, extended). It lives in a **new store module**, `studio/lib/social/social-metrics-store.mjs`, with the usual root shim. It doesn't go in `social-store.mjs`, which Phase 3 is changing right now. The module follows the house pattern: the schema is created on first use, the database client is injected, calls never throw, and they return `{ ok }`.

  ```sql
  CREATE TABLE IF NOT EXISTS social_metrics (
    publication_id uuid NOT NULL,
    captured_on date NOT NULL,              -- UTC day of the reading
    platform text NOT NULL,                 -- facebook | instagram
    channel_slug text NOT NULL,
    age_days integer NOT NULL,              -- days since published_at
    metrics jsonb NOT NULL DEFAULT '{}',    -- Meta's names, lifetime values; absent = unknown
    unavailable text[] NOT NULL DEFAULT '{}',
    outcome text NOT NULL DEFAULT 'ok' CHECK (outcome IN ('ok','partial','empty','gone')),
    captured_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (publication_id, captured_on)
  );
  CREATE INDEX IF NOT EXISTS social_metrics_channel_idx ON social_metrics (channel_slug, platform, captured_on DESC);

  -- one row per Meta account: may the nightly job read stats? (mirrors YouTube's analytics_probe_log)
  CREATE TABLE IF NOT EXISTS social_insights_probe (
    social_account_id uuid PRIMARY KEY,
    platform text NOT NULL,
    checked_at timestamptz NOT NULL,
    outcome text NOT NULL CHECK (outcome IN ('ok','needs_permission','token_unreadable','token_invalid','rate_limited','error')),
    detail text                              -- redacted, never a token or raw Meta body
  );
  ```

  - A re-run on the same day updates that day's row in place (`ON CONFLICT … DO UPDATE`), so there are never duplicates.
  - **Retention (owner decision 2):** once a Reel is past day 90, a prune keeps only its readings nearest day 2, 7, 28 and 90, plus its last one. At about 8 Reels a day that is about 37 rows per Reel while tracked and 5 afterwards, a few MB a year.
  - The YouTube tables (`analytics_snapshots`, `video_performance`) are not touched.
- **D4: Where it runs.** A **new, separate job `social-metrics`** in `.github/workflows/analytics-nightly.yml`, on the same 05:17 UTC (10:17 PKT) schedule. It is independent of the YouTube job: either one failing leaves the other alone. It runs `node scripts/social-metrics-nightly.mjs` with `DATABASE_URL` and `MASTER_KEY` only.
  - **It must run on GitHub.** The laptop's `.env` `MASTER_KEY` differs from production (Phase 2 QA, L2 notes), but GitHub's `MASTER_KEY` is proven to decrypt the Page keys (Phase 2 QA, L3).
  - A local run that can't decrypt a key records `token_unreadable` ("this computer can't read the saved keys") and changes nothing else.
  - The job only runs while the repo variable `SOCIAL_METRICS` is `on` (rollout step D), so the owner can stop it with one switch.
- **D5: Which key, and what the job must never do.** Reading is strictly read-only.
  - **Facebook:** the Page key from `social_accounts` (row `platform='facebook'`, `account_type='page'`), decrypted with `social-vault`.
  - **Instagram:** the key Phase 3 settles for publishing (rollout step B there). Meta's insights page names the **user** key, so the job tries the parent Page key first, then the stored long-lived user key, and records which one worked in the probe row.
  - The job **never** changes `social_accounts.status`, never holds or releases `publications` rows, and never sends the Phase 2 reconnect alert. A permission problem on a *stats* call must not pause *posting*. Only the publisher decides account health.
- **D6: When the permission is missing.** The answer is an honest "needs reconnect for stats", never zeros.
  - Before calling Meta, the job checks the account's saved `scopes` (written at connect time from `/me/permissions`). For Facebook it looks for `read_insights`; for Instagram, `instagram_manage_insights`. If the scope is missing, it writes `needs_permission` to `social_insights_probe` and makes no insights call.
  - If the scope is there but Meta still answers with a permission error (10, 200–299), it also writes `needs_permission`. Error 190 writes `token_invalid`.
  - **Studio shows "Stats need a reconnect"** on the Distribution card's connection block and on the Analytics card, owner only, with the existing **Reconnect** button. It shows **"—"** where a number would be.
  - **Before the reconnect**, Instagram Reels still show likes and comments from the media fields that today's permissions allow (`like_count`, `comments_count`), marked "views need a reconnect". For Facebook, the build checks whether the video's likes/comments counts can be read with `pages_read_engagement`; if they can't, Facebook shows "—" until the reconnect.
- **D7: Errors and rate limits.**
  - Calls go one at a time, about 1 per second.
  - After each answer the job reads `X-Business-Use-Case-Usage`. When the account's `call_count` or `total_time` passes 75%, it stops reading that account for the night.
  - A throttle answer (4, 17, 32, 613, 80001, 80002 or HTTP 429) writes `rate_limited` for that account and moves on to the next account. There is no waiting and no retry storm; tomorrow's run carries on.
  - At steady state (about 8 Reels a day, D2's schedule) a night is about 300 calls across 8 accounts. Meta's budget is 4,800 × engaged users (Facebook) or × impressions (Instagram) per account per day.
  - A 5xx or network error is retried once, then counted, then skipped.
  - **The repo and its workflow logs are public.** The log shows totals only ("41 Reels read, 2 skipped, 0 errors"). It never shows a token, a raw Meta answer, or **any Reel's numbers**. The YouTube rule is the same: analytics data stays private.
- **D8: The Distribution card (per Reel).** Each Published row gains one line, for example: "1,240 plays · 56 likes · 3 comments · 2 shares · as of 23 Dec".
  - Facebook likes add up all reaction types. Comments and shares come from `post_video_social_actions`.
  - A Reel under 2 days old adds "early numbers". A `gone` Reel says "Removed from Facebook". A Reel with no reading yet says "Numbers arrive after tonight's update".
  - **Show more** opens the detail: replays, average watch time, people reached (if Meta still gives it), saves (Instagram), new followers (Facebook), and a small line of plays per day.
  - The numbers come from a new read route, `GET /api/social/metrics?slug=`. Access is the same as the Distribution card: a client sees only their own channels.
- **D9: The Analytics card "Facebook & Instagram".** It sits next to the Channel leaderboard, uses the same channel picker and the same 7/28/90-day choice, and is read from Neon only (no live Meta calls, like the leaderboard).
  - One row per channel: YouTube views gained (from the existing snapshots), Facebook plays gained, Instagram views gained, and Reels posted in the window.
  - "Gained" = the latest reading minus the reading at the window's start, per Reel. A Reel posted inside the window counts from 0.
  - Until enough readings exist, the card says "since tracking began on …" instead of pretending to cover the full window.
  - A channel without a linked Page shows "not linked", not 0.
  - Route: `GET /api/analytics/social?days=`.
- **D10: The Sunday report and the reach check.** `lib/performance-report.mjs` gains a **Facebook & Instagram** section per channel: Reels posted this week, plays/views gained this week, the best Reel (linked), and median plays at 2 days old. The phone summary line adds "FB 1.2k plays, IG 800 views".
  - **The reach check** (Phase 2 D9 made automatic), per Facebook Page:
    - Take the Reels posted in the last 14 days that are at least 2 days old and have a day-2 reading.
    - If there are at least 3, and their median `blue_reels_play_count` is under 25 (owner decision 3), print: "Reach check — Reliq North: Reels sit near zero (median 6 plays at 2 days, 4 Reels). They're posted public. Consider switching on the Facebook edit (fb-variant) for this Page; open one in a private window to double-check it plays."
    - Otherwise print "Reach check — Reliq North: OK (median 140 plays at 2 days, 5 Reels)", or "not enough Reels yet".
  - Instagram gets the same line, with no fb-variant suggestion (that edit is Facebook-only).
  - The report stays read-only and is never committed.
- **D11: Turning on `fb-variant` is not part of Phase 4.** The report only advises. Switching it on stays the small separate follow-up from Phase 2 D9 (`channel_destinations.config.variant='fb'`), built only if a Page is flagged and you say go.

## Owner setup (once, about 5 minutes, before step B)

Claude can drive the browser with Playwright. You type the Facebook password whenever Meta asks.

1. Meta dashboard → **Use cases** → "Manage everything on your Page" → **Customize** → **Permissions and features** → **+ Add** on `read_insights`.
2. **Use cases** → "Manage messaging & content on Instagram" → **Customize** → **Permissions and features** → **+ Add** on `instagram_manage_insights`.
   **Add them only inside these two existing use cases. Never add a new use case.** Use cases can't be removed, and an extra one can block the published app (runbook §2, §7). Both should show "Ready for testing".
3. Vercel → Project → Settings → Environment Variables (Production): `META_EXTRA_SCOPES=read_insights,instagram_manage_insights`, then redeploy. Studio's connect code already accepts exactly these two (`metaScopes()` in `studio/lib/social/meta-connect.mjs`).
4. In Studio, click **Reconnect Facebook** once. Again choose "all current and future Pages" and "all current and future Instagram accounts". Meta's review screen should now list 7 lines.
   - Posting is unaffected: the reconnect updates the same rows and keys and duplicates nothing (S2-3).
   - Avoid the minutes around :10/:30/:50 UTC, when the publisher runs.

## Rollout

| Step | What | Posts or changes posting? |
|---|---|---|
| A | Build, test, deploy Studio, push to main. `SOCIAL_METRICS` is unset, so the job does nothing. Studio shows "Stats need a reconnect" | No |
| B | Owner setup 1–4. Then one manual run of the job (`workflow_dispatch`, `SOCIAL_METRICS` forced on for that run). It settles which key reads Instagram numbers and whether Facebook needs anything beyond `read_insights` | No |
| C | Check: for 2 Facebook Reels (and 2 Instagram Reels once Phase 3 is live), Studio's numbers match Meta's own Insights screen (Meta Business Suite or the Professional dashboard), allowing for Meta's delay | No |
| D | Owner go: set the repo variable `SOCIAL_METRICS=on`. The job runs every night | No |
| E | Distribution card and Analytics card screenshots at desktop and phone width (Playwright) | No |
| F | The first Sunday report includes the section and the reach check line | No |

Facebook numbers can start right after step D. Instagram numbers start on their own once Phase 3 publishes its first Reel; no extra step is needed.

**Stop:** set `SOCIAL_METRICS` to anything but `on`, or disable the job. Posting is never affected.

## Touch list

| File | Change |
|---|---|
| `lib/social/metrics.mjs` | new, pure: metric lists (D1), request builder, answer parser (empty → missing), error classes (D6, D7), age schedule (D2), "gained in window" maths (D9), reach check (D10) |
| `scripts/social-metrics-nightly.mjs` | new: the nightly runner (D4–D7), with fetch, store and vault injected |
| `studio/lib/social/social-metrics-store.mjs` (+ shim `lib/social/social-metrics-store.mjs`) | new: the two tables, upsert, prune, reads (D3) |
| `.github/workflows/analytics-nightly.yml` | new independent `social-metrics` job, gated by `vars.SOCIAL_METRICS` (D4). The YouTube job is unchanged |
| `studio/app/api/social/metrics/route.js` | new: per-Reel numbers for the Distribution card (D8) |
| `studio/app/api/analytics/social/route.js` | new: per-channel gained numbers (D9) |
| `studio/lib/social/metrics-view.mjs` | new, pure: shaping, access rules, "needs reconnect" state |
| `studio/components/DistributionPanel.js` | numbers line, detail and "Stats need a reconnect" (D8). **Built after Phase 3 merges**, because Phase 3 also edits this file |
| `studio/app/analytics/page.js` | the "Facebook & Instagram" card (D9) |
| `lib/performance-report.mjs`, `scripts/performance-report.mjs` | Facebook & Instagram section and the reach check (D10). Read-only query added to `loadReportData` |
| `docs/runbooks/meta-app-quarry-studio.md` | after step B: the permissions list grows to 7 |
| tests | `tests/social-metrics.test.mjs` (pure logic), `social-metrics-store`, `social-metrics-nightly` (fake Graph: missing scope, removed metric, throttle header, gone Reel, wrong key), `social-metrics-view`, plus additions to `performance-report.test.mjs` |

Not touched: the publisher, both adapters, `social-store.mjs`, `meta-connect.mjs` (scopes are already supported), the YouTube lanes and the YouTube analytics job.

## Out of scope

TikTok numbers (Phase 5); Page-level numbers such as followers over time (the Analytics "Audience split" card still reads followers through the old app's `FB_PAGE_TOKEN`; moving it to the vault keys is a separate small slice); the retention graph; comment text; numbers for posts the system didn't make; the Excel daily workbook; switching `fb-variant` on (D11); Meta webhooks.

---

## EARS acceptance criteria

### Collect
- **S4-1**: WHILE `SOCIAL_METRICS=on`, WHEN the nightly job runs, THE SYSTEM SHALL read numbers for every `published` Facebook/Instagram publication with an `external_post_id` that is due by age (daily to day 28, Mondays to day 90), and for no shadow, unpublished or past-day-90 row.
- **S4-2**: THE job SHALL request only the D1 metrics, SHALL NOT request `plays`, `clips_replays_count`, `ig_reels_aggregated_all_plays_count` or `impressions`, and SHALL make at most one insights call per Reel per run, plus single-metric retries after an "unknown metric" error.
- **S4-3**: WHEN Meta rejects a metric, THE SYSTEM SHALL record it in `unavailable`, SHALL still save the other metrics (`partial`), and SHALL skip that metric for the rest of the run.
- **S4-4**: WHEN Meta returns no value for a metric, THE SYSTEM SHALL store it as missing, and Studio and the report SHALL show "—", never 0.
- **S4-5**: A second run on the same UTC day SHALL update that day's row, never add a second one.
- **S4-6**: WHEN Meta says a Reel no longer exists, THE SYSTEM SHALL write one `gone` row and SHALL NOT read that Reel again.

### Permissions and safety
- **S4-7**: IF an account's saved scopes lack `read_insights` (Facebook) or `instagram_manage_insights` (Instagram), THEN THE SYSTEM SHALL make no insights call for it and SHALL record `needs_permission`. WHEN Meta answers 10/200–299 or 190, it SHALL record `needs_permission` or `token_invalid`.
- **S4-8**: THE job SHALL NOT change any `social_accounts.status`, SHALL NOT hold, release or edit any `publications` row, and SHALL NOT send a phone alert (test: every outcome leaves those tables byte-identical).
- **S4-9**: IF a key can't be decrypted, THEN THE SYSTEM SHALL record `token_unreadable` and continue with the next account.
- **S4-10**: WHEN Meta returns a throttle code (4, 17, 32, 613, 80001, 80002, HTTP 429), or `X-Business-Use-Case-Usage` shows more than 75% use, THE SYSTEM SHALL stop calling that account for the run and continue with the others.
- **S4-11**: No log line, row or API response SHALL contain a token, a raw Meta body, or any Reel's numbers in the public workflow log (log-spy test, as in S2-17).
- **S4-12**: A failure of the social job SHALL NOT fail or delay the YouTube snapshot job, and vice versa.

### Studio
- **S4-13**: THE Distribution card SHALL show, for each Published Reel, plays/views, likes, comments and shares with the "as of" date. Reels under 2 days old SHALL be marked "early numbers", and `gone` Reels SHALL be marked removed.
- **S4-14**: WHILE an account's latest probe is `needs_permission` or `token_invalid`, THE owner SHALL see "Stats need a reconnect" with the Reconnect button. Staff and clients SHALL see "—" without the button. A client SHALL see only their own channels' numbers.
- **S4-15**: THE Analytics card SHALL show, per channel and for the chosen 7/28/90 days, YouTube views gained, Facebook plays gained, Instagram views gained and Reels posted. It SHALL use Neon only (no live Meta call), and it SHALL say "since tracking began on …" when the readings don't cover the window.

### Report
- **S4-16**: ON Sundays, THE weekly report SHALL include, per channel, Reels posted, plays/views gained this week and the best Reel. It SHALL include one reach check line per Facebook Page and per Instagram account: "near zero" (with the fb-variant suggestion, Facebook only) when at least 3 eligible Reels have a day-2 median under the owner's threshold, otherwise "OK" or "not enough Reels yet".

### Whole change
- **S4-17**: The full `npm test` SHALL show no new failures against main, `next build` SHALL succeed, and the Phase 2/3 tests SHALL be unchanged and green.

## Phase 4 exit
- Step C passes: Studio's numbers match Meta's Insights screen for the sampled Reels, allowing for Meta's delay.
- 7 nights in a row with a reading for every due Reel, or a recorded, explained reason (permission, throttle, gone).
- Posting unaffected: no change in Phase 2/3 publish results in the same week.
- The first Sunday report carries the section and the reach check line.

## Honest limits
- **Meta's pages disagree on the Facebook permission** (`read_insights` + `pages_manage_engagement` in the reference, `pages_read_engagement` in the guide). Step B settles it with a real call. If `pages_manage_engagement` turns out to be required, it is one more permission added inside the same Page use case, and one more Reconnect.
- **Reach on Facebook may not be available.** `post_impressions_unique` is removed under the v25.0 changelog (effective since v26.0, 2026-07-29) but still listed in the reference. It is optional, and no replacement is documented for Video Insights.
- **Instagram numbers can be up to 48 hours late.** Facebook states no delay. Day-2 readings are the earliest we treat as settled.
- **Instagram may need the user key**, which lasts about 60 days after each Reconnect, unlike the Page keys. If so, stats stop about 2 months after a reconnect and Studio says "needs a reconnect". Posting is unaffected.
- **"Public" is inferred, not seen.** The app is Live, so published Reels are public. The reach check still asks you to open one in a private window before acting.
- **Numbers are Meta's estimates and change later.** We keep Meta's latest value per day and never "correct" it.
- **Some Instagram metrics are "in development"** (`views`, `total_interactions`, `reels_skip_rate`) and may change name; S4-3 keeps the others working if one disappears.
- **Old Reels** posted before go-live by the old "autopost" app are not in `publications`, so they have no numbers here.

## Rollback
- Set `SOCIAL_METRICS` to off. Studio then shows the last numbers with their dates. Reverting the code is safe: both tables are new, and nothing else reads them.

## Next after approval
QA file `docs/qa/social-phase4-qa.md` (one row per S4 criterion), then the plan, then the build test-first: the collector and Facebook first, and the Studio card parts after Phase 3 merges. Then rollout step A.
