# Plan: Social distribution Phase 4 (views and likes for Reels)

Spec: `docs/superpowers/specs/2026-12-22-social-distribution-phase4-analytics-design.md`. QA: `docs/qa/social-phase4-qa.md`.
Test-first, one commit per green task. Phase 3 (Instagram) is being built at the same time, so this build does **not** touch `studio/components/DistributionPanel.js`, the existing `lib/social/**` files, `social-publisher.mjs`, `social-store.mjs`, `meta-connect.mjs` or `publications-view.mjs`. The Distribution card slice comes after Phase 3 is on main (QA file, "Remaining slice").

## Tasks

| # | Task | Files | Tests (QA rows) |
|---|---|---|---|
| T1 | Pure logic: D1 metric lists, request URLs, answer parser (empty → missing), Meta error classes, usage header check, age schedule, gained-in-window maths, reach check, display numbers | `studio/lib/social/metrics.mjs` + shim `lib/social/metrics.mjs` (pure; canonical inside studio/ so the Studio routes can use it — `next build` can't import outside studio/) | `tests/social-metrics.test.mjs` (1, 2, 4, 15, 16) |
| T2 | Store: `social_metrics` + `social_insights_probe`, upsert reading, record probe, due Reels, prune (day 2/7/28/90 + last), channel readings, insights state per destination, window data | `studio/lib/social/social-metrics-store.mjs` + shim `lib/social/social-metrics-store.mjs` | `tests/social-metrics-store.test.mjs` (5, 6) |
| T3 | Nightly runner: switch, scope check, key choice (Facebook Page key; Instagram parent Page key then user key), one call per Reel at ~1/s, unknown-metric retries, gone, throttle + usage stop, 5xx retry once, totals-only log, never writes `social_accounts`/`publications`, no alerts | `scripts/social-metrics-nightly.mjs` | `tests/social-metrics-nightly.test.mjs` (1–3, 6–11) |
| T4 | Workflow: new `social-metrics` job, gated by `vars.SOCIAL_METRICS` (or a manual `force` input for step B); YouTube job byte-identical | `.github/workflows/analytics-nightly.yml` | YAML parse test (12) |
| T5 | View + routes: per-Reel numbers for the Distribution card, per-channel gained numbers for Analytics, reconnect state, client scoping | `studio/lib/social/metrics-view.mjs`, `studio/app/api/social/metrics/route.js`, `studio/app/api/analytics/social/route.js` | `tests/social-metrics-view.test.mjs` (4, 13, 14, 15) |
| T6 | Analytics page "Facebook & Instagram" card | `studio/components/SocialAnalyticsCard.js`, mounted in `studio/app/analytics/page.js` | `next build` + screenshot at step E (15) |
| T7 | Sunday report section + reach check; read-only query in a savepoint so a missing table never breaks the YouTube report | `lib/performance-report.mjs`, `scripts/performance-report.mjs` | `tests/performance-report.test.mjs` (16) |
| T9 | Distribution card: numbers line, early/removed, Show more, owner-only "Stats need a reconnect" (after Phase 3 reached main) | `studio/components/DistributionPanel.js` | `next build` + screenshot at step E (13, 14) |
| T8 | Neon check (every new SQL once, in one rolled-back transaction), full suite vs main, `next build`, self-review | — | 17 |

## Fixed interfaces

- Reading row: `{ publicationId, capturedOn 'YYYY-MM-DD', platform, channelSlug, ageDays, metrics {metaName: number}, unavailable [names], outcome ok|partial|empty|gone }`.
- Probe outcomes: `ok`, `needs_permission`, `token_unreadable`, `token_invalid`, `rate_limited`, `error`. `detail` is a short fixed phrase (for `ok`, which key worked: `key=page` / `key=user`).
- The main number: Facebook `blue_reels_play_count` ("plays"), Instagram `views` ("views"). Facebook likes = sum of `post_video_likes_by_reaction_type`; comments/shares from `post_video_social_actions`.
- Before the Instagram reconnect, the job reads the media fields `like_count,comments_count` (allowed by today's permissions) and stores them as `partial` with a "views need a reconnect" note.
- "Gone" needs proof the key works: a Reel answered "does not exist" is only written `gone` if another Reel on the same account was read in the same run; otherwise it is skipped and retried tomorrow (Meta's 100/33 also means "missing permissions").

## Not in this build

Deploying Studio, setting `SOCIAL_METRICS`, dispatching the job and the Meta app permission changes (rollout steps B–D, the lead with the owner). The runbook's permission list (after step B). Facebook likes/comments before the reconnect: step B checks whether they are readable; if they are, it is a small follow-up.
