# QA: Social distribution Phase 4 (views and likes for Facebook and Instagram Reels)

Spec: `docs/superpowers/specs/2026-12-22-social-distribution-phase4-analytics-design.md` (approved 2026-12-22). Plan: `docs/plans/2026-12-22-social-phase4-analytics.md`. Issue #132.
Rule: a row is PASS only with real evidence, such as quoted test output, a screenshot, a log line or a Neon query.

## Rows

| # | Criterion | What to check, in plain English | Type | How |
|---|---|---|---|---|
| 1 | S4-1 | The nightly job reads only real, published Facebook/Instagram Reels that have a Meta ID and are due by age: every night up to day 28, Mondays up to day 90, never after. Shadow, unpublished and older Reels are never read. It does nothing unless the switch `SOCIAL_METRICS` is `on`. | automated | `tests/social-metrics.test.mjs` (schedule), `tests/social-metrics-nightly.test.mjs` (selection + switch) |
| 2 | S4-2 | The job asks Meta only for the agreed metrics, never the retired ones (`plays`, `clips_replays_count`, `ig_reels_aggregated_all_plays_count`, `impressions`), and makes one call per Reel, plus one-metric retries only after an "unknown metric" answer. | automated | same two files |
| 3 | S4-3 | If Meta refuses one metric, it is listed under "unavailable", the other numbers are still saved (marked partial), and that metric is not asked for again in the same run. | automated | `tests/social-metrics-nightly.test.mjs` |
| 4 | S4-4 | A number Meta doesn't give is stored as missing, and Studio and the report show "—", never 0. | automated | `tests/social-metrics.test.mjs`, `tests/social-metrics-view.test.mjs`, `tests/performance-report.test.mjs` |
| 5 | S4-5 | Running the job twice on the same day updates that day's row; there is never a second row. | automated + Neon | `tests/social-metrics-store.test.mjs` + rolled-back Neon check |
| 6 | S4-6 | When Meta says a Reel no longer exists, one "gone" row is written and that Reel is never read again. Studio says "Removed from Facebook/Instagram". | automated | nightly + store + view tests |
| 7 | S4-7 | An account whose saved permissions lack `read_insights` (Facebook) or `instagram_manage_insights` (Instagram) gets no stats call and is recorded as "needs permission". A permission answer from Meta records "needs permission"; an expired key records "key invalid". | automated | `tests/social-metrics-nightly.test.mjs` |
| 8 | S4-8 | Whatever happens, the job never changes an account's status, never holds, releases or edits a post, and never sends a phone alert. | automated | nightly tests (read-only store spy, every outcome) |
| 9 | S4-9 | A key that can't be decrypted records "this computer can't read the saved keys" for that account and the job moves on to the next one. | automated | nightly tests |
| 10 | S4-10 | A slow-down answer from Meta (codes 4, 17, 32, 613, 80001, 80002 or HTTP 429), or a usage header above 75%, stops calls for that account for the night; other accounts carry on. | automated | nightly tests |
| 11 | S4-11 | No log line, saved row or Studio answer contains a key, a raw Meta answer, or any Reel's numbers in the public workflow log. | automated | log-spy test in nightly tests; view tests |
| 12 | S4-12 | The stats job and the YouTube snapshot job are separate: one failing never fails or delays the other. The YouTube job is unchanged. | automated | `tests/social-metrics-nightly.test.mjs` (workflow parsed with js-yaml) |
| 13 | S4-13 | Each Published Reel shows plays/views, likes, comments and shares with "as of" date; under 2 days old says "early numbers"; a gone Reel says removed; no reading yet says "Numbers arrive after tonight's update". | automated (data) + visual (card, later) | `tests/social-metrics-view.test.mjs`; card: see "Remaining slice" below |
| 14 | S4-14 | When an account needs a reconnect for stats, the owner sees "Stats need a reconnect" with the Reconnect button; staff and clients see "—" with no button. A client only gets their own channels' numbers. | automated (data) + visual | view tests; Analytics card now, Distribution card later |
| 15 | S4-15 | The Analytics "Facebook & Instagram" card shows per channel, for 7/28/90 days: YouTube views gained, Facebook plays gained, Instagram views gained and Reels posted. It reads Neon only and says "since tracking began on …" when readings don't cover the window. A channel with no linked Page says "not linked". | automated + visual | `tests/social-metrics.test.mjs` (gained maths), `tests/social-metrics-view.test.mjs` (route shaping), screenshot at step E |
| 16 | S4-16 | The Sunday report has a Facebook & Instagram section per channel (Reels posted, plays/views gained this week, best Reel) and one reach check line per Facebook Page and Instagram account: "near zero" with the fb-variant tip (Facebook only) when at least 3 Reels have a day-2 median under 25, otherwise "OK" or "not enough Reels yet". | automated | `tests/performance-report.test.mjs`, `tests/social-metrics.test.mjs` |
| 17 | S4-17 | Full `npm test` has no new failures compared with main, `next build` succeeds, and the Phase 2/3 tests are unchanged and green. | automated | `npm test` on branch and main, `npx next build` |

## Live rows (rollout steps B–F, need the owner)

| # | What | Evidence |
|---|---|---|
| L1 | Owner setup done: `read_insights` and `instagram_manage_insights` added inside the two existing use cases, `META_EXTRA_SCOPES` set in Vercel, one Reconnect Facebook | Dashboard screenshots (no secrets) |
| L2 | Step B manual run (`workflow_dispatch` with `force=on`): which key reads Instagram numbers, whether Facebook needs more than `read_insights`, and whether Facebook likes/comments can be read before the reconnect (`GET /{video-id}?fields=likes.summary(true),comments.summary(true)`) | Workflow log totals + Neon `social_insights_probe` rows |
| L3 | Step C: Studio numbers match Meta's Insights screen for 2 Facebook Reels (and 2 Instagram Reels once Phase 3 is live) | Screenshots side by side |
| L4 | Step D: `SOCIAL_METRICS=on`, 7 nights with a reading for every due Reel or a recorded reason | Neon query |
| L5 | Step E: Distribution card and Analytics card at desktop and phone width | Playwright screenshots |
| L6 | Step F: the first Sunday report has the section and the reach check line | Report file |

## Remaining slice: the Distribution card (after Phase 3 is on main)

`studio/components/DistributionPanel.js` is being edited by Phase 3, so its part of S4-13/S4-14 waits. Everything it needs is already built and tested; the card change is UI only:

1. Fetch `GET /api/social/metrics?slug=<slug>` next to the existing `/api/social/publications` call (same access rules; a failed read shows nothing extra, never zeros).
2. For each Published row, look up `metrics.byPublication[row.id]` and show its `line` (already worded, e.g. "1,240 plays · 56 likes · 3 comments · 2 shares · as of 23 Dec"; or "Removed from Facebook", or "Numbers arrive after tonight's update"). Add `early` → a small "early numbers" chip. Add `note` (e.g. "views need a reconnect") in faint text.
3. A **Show more** toggle per row renders `detail` (an array of `{ label, value }`, values already formatted, "—" when unknown) and `series` (plays/views per day, `[{ day, value }]`) as a small `MiniBars` line.
4. In the connection block, for each entry in `metrics.stats` with `needsReconnect: true`: the owner (`metrics.permissions.canReconnect`) sees "Stats need a reconnect" next to the existing **Reconnect Facebook** button; anyone else sees nothing extra (their numbers already read "—").
5. Screenshot at desktop and phone width (step E).

## Results

_Filled in as the build goes._
