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

## The Distribution card slice (built after Phase 3 reached main)

Phase 3 edited `studio/components/DistributionPanel.js`, so this part of S4-13/S4-14 was built last, on top of Phase 3 (its Instagram switch untouched). The card now:

1. Reads `GET /api/social/metrics?slug=<slug>` next to `/api/social/publications` (same access rules; a failed read adds nothing, never zeros).
2. Under each Published (real) row shows `byPublication[row.id].line` ("1,240 plays · 56 likes · 3 comments · 2 shares · as of 23 Dec", "Removed from Facebook", or "Numbers arrive after tonight's update"), an "early numbers" chip under 2 days, and the owner-only `note` ("views need a reconnect").
3. **Show more** lists `detail` (replays, average watch time, people reached, saves / new followers; "—" when unknown) and a `MiniBars` line of plays/views gained per reading.
4. In the owner's connection block, "Stats need a reconnect" sits next to the existing **Reconnect Facebook** button. Staff and clients see no message and no button.
5. Still to do at step E: screenshots at desktop and phone width.

## Results (2026-12-23, branch rebased on origin/main be78c23d)

| # | Result | Evidence |
|---|---|---|
| 1 | PASS | `tests/social-metrics.test.mjs` "S4-1: age in UTC days, daily to day 28, Mondays to day 90, never after"; `tests/social-metrics-nightly.test.mjs` "S4-1: the switch …" and "S4-1: only Reels due by age are read …"; store test "S4-1: due Reels come only from published, real (not shadow) rows …" |
| 2 | PASS | "S4-2: only the D1 metrics are requested; the retired ones never are", "S4-2: one insights call per Reel with only the D1 metrics, paced one at a time" |
| 3 | PASS | "S4-3: a rejected metric is retried one by one, listed as unavailable, others saved (partial), skipped for the rest of the run" |
| 4 | PASS | "S4-4: an empty answer is missing, never 0 …", "S4-4: display never turns unknown into 0", view "S4-13 / S4-4 …", report "S4-4 / S4-16: unknown numbers read "—" …" |
| 5 | PASS | store "S4-5: a second reading on the same UTC day updates that row …"; Neon (rolled back): "S4-5: one row per day, updated in place — rows=1" |
| 6 | PASS | nightly "S4-6: a removed Reel gets one gone row …"; view "S4-6 / S4-13: a gone Reel says it was removed"; Neon: prune keeps the gone row as the last |
| 7 | PASS | "S4-7: a missing saved scope means no insights call and needs_permission", "S4-7 / D6: Instagram without the insights scope still reads likes and comments …", "S4-7: Meta permission errors record needs_permission; 190 records token_invalid …" |
| 8 | PASS | "S4-8: whatever happens, accounts and posts are never written and no alert is sent" (6 outcomes, read-only store spy); Neon: "publications and social_accounts byte-identical" (md5 before/after) |
| 9 | PASS | "S4-9: a key that cannot be decrypted records token_unreadable and the next account carries on" |
| 10 | PASS | "S4-10: a throttle code or HTTP 429 stops that account …", "S4-10: usage above 75% saves this Reel, then stops the account", pure "S4-10: the usage header …" |
| 11 | PASS | "S4-11: logs show totals only — never a key, a raw Meta answer or any Reel number"; view "D8: the route returns numbers per publication and never Meta-internal fields" |
| 12 | PASS | "S4-12: the stats job is its own job, gated by SOCIAL_METRICS; the YouTube job is unchanged" (js-yaml); `git diff` of the workflow is add-only (34 insertions, 0 deletions) |
| 13 | PASS (data) · visual at step E | view tests "S4-13: …"; card built (T9), `next build` ✓ |
| 14 | PASS (data) · visual at step E | view "S4-14: reconnect state …", "S4-14: the owner sees "Stats need a reconnect" …", analytics "client scoping" |
| 15 | PASS (data) · visual at step E | pure "S4-15: gained in window …", "… since tracking began …"; view "S4-15: per channel …" (stores are the only source — no fetch); Neon: "gains maths on real rows — fb gained=40" |
| 16 | PASS | report "S4-16: Facebook & Instagram section …", pure "S4-16: reach check …", "S4-16: the report reads the stats in a savepoint, read-only, only when the table exists" |
| 17 | PASS | Branch `npm test`: tests 3643, pass 3622, fail 18. Clean origin/main: tests 3593, pass 3572, fail 18. Failing test names identical (0 new, 0 fixed). `npx next build` ✓ (routes /api/social/metrics, /api/analytics/social). Phase 2/3 `tests/social-*.test.mjs` unchanged and green (269/269 with Phase 4's). |

### Real-database check (Neon, one transaction, always rolled back)

Every new statement ran once: DDL, upsertReading ×3, the 93-reading prune case, recordProbe ×2, dueReels, prune, readingsForChannel, insightsStates, windowData, reelsSince, dayTwoReadings and the report's `to_regclass` check in a savepoint. 23/23 PASS, including "prune: past day 90 keeps day 2, 7, 28, 90 and the last — pruned=89, kept ages=2,7,28,90,93", "dueReels — 6 published real Reels with a Meta ID in 91 days", and "rolled back: no Phase 4 table exists afterwards".

### Notes for steps B–D

- Facebook likes/comments **before** the reconnect (D6) are not read: step B checks `GET /{video-id}?fields=likes.summary(true),comments.summary(true)` with the Page key. If it works, it is a small follow-up; until then Facebook shows "—".
- "Removed" needs proof the key works: a Reel answered "does not exist" is written `gone` only if another Reel on the same account was read in the same run (Meta's 100/33 also means "missing permissions"). Otherwise it is skipped and tried tomorrow.
- Instagram keys: the job tries the parent Page key, then the user key, and records `key=page`/`key=user` in `social_insights_probe.detail`.
