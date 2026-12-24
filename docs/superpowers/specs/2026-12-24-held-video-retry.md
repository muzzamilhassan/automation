# Held video: automatic same-day retry (24 Dec 2026)

**Why:** the deck fallback guard (`docs/superpowers/specs/2026-12-24-deck-fallback-guard.md`, main 9ba0e23f) holds a
documentary whose editorial plan is mostly safe-fallback title cards — an AI provider outage. Today the ONLY way back is
the owner pressing Redispatch in Studio > Review. Free-tier quotas often come back within hours (Groq's per-minute limit,
Gemini's 08:00 UTC reset), so a held video can usually be made later the same day without anyone acting.

**Owner decision (24 Dec, "yes start all three agents"):** retry automatically, same UTC day, at most 2 more attempts,
at least 90 min apart, through the same path Redispatch uses; give up with one clear warning.

## What happens today after a hold (main 9ba0e23f)

1. The approved script renders on a `--resume <jobId>` run (the approval dispatch, `studio/lib/review-actions.mjs`
   `dispatchResumeRun`) — or on a plain run whose review gate found an approved script on today's slot
   (`channel-pipeline.mjs` sets `PIPELINE_RESUME_JOB_ID` from `gate.script.job_id`). Either way the child takes
   `resumeApprovedDoc` (`yt-deepdive.mjs` top level, `if (RESUME_SCRIPT_JOB)`).
2. `renderDiagramEpisode` → `guardDeckPlan` throws `DECK_PLAN_FALLBACKS`; the hold branch in `renderAndShipEpisode`
   records `deck_plan_held` and rethrows; the rejection escapes the top-level await → the child exits **1** (the same code
   as a crash or a refused resume).
3. `channel-pipeline.mjs` Phase 5: `doc_render_failed` ("crashed (exit 1)"), the run still exits 0 and commits state.
   The script stays `approved`, `deepdiveDate` is not set. Nothing in state records the hold.
4. Nothing re-renders it later that day: the scheduler's catch-up (`selectChannelsDueOrMissed`) skips the channel because
   today's Short already ran/posted (`lastRunDate` / `clipLastPostDate` = today) and the doc-retry marker
   (`docFailedDate`) is set only when the *script* fails. A plain catch-up run WOULD render the approved script (the gate's
   slot lookup returns `approved` → resume semantics) if it were selected, but it is not. `auto-approve` does not
   re-dispatch an already-approved script. The nightly `approved_not_published` sweep only warns.

## Requirements (EARS)

- **HR1** WHEN the deck fallback guard holds the video on the approved-script path (`resumeApprovedDoc`), `yt-deepdive.mjs`
  SHALL exit with code **75** (`DECK_HELD_EXIT_CODE`, "temporary failure") instead of 1. Every other failure keeps its exit
  code; the same-run (ungated) path is unchanged (exit 1 — there is no stored script to retry).
- **HR2** WHEN the doc child exits 75 AND the run rendered a stored approved script (`PIPELINE_RESUME_JOB_ID` set),
  `channel-pipeline.mjs` SHALL record `docHeld = { date, count, at, jobId }` in the channel state: `count` is the number of
  holds today (a hold on an earlier day starts again at 1), `at` the time of this hold.
- **HR3** WHEN the doc child succeeds, or fails in any other way (crash, timeout, upload error, refused resume),
  `channel-pipeline.mjs` SHALL remove `docHeld` — only a hold is ever retried, and a success clears the marker.
  A run whose doc lane did not run SHALL leave the marker unchanged. Recording errors SHALL never stop the run.
- **HR4** WHEN the doc child exits 75, the `doc_render_failed` cause SHALL read "held by the deck fallback guard (AI planner
  outage)" instead of "crashed (exit 75)".
- **HR5** Every scheduler tick, `scripts/held-retry.mjs` SHALL dispatch ONE retry for a channel WHEN all hold:
  its `docHeld.date` is today (UTC); `docHeld.count` < 3 (the original attempt + at most 2 retries); at least 90 minutes
  have passed since `docHeld.at`; no single-channel autopilot run for that channel was created since `docHeld.at`
  (one retry per hold; a waiting or running retry is never doubled); the script for `docHeld.jobId` is still `approved`
  with no video; and the AI providers are not plainly refusing (HR7).
- **HR6** The retry SHALL be exactly a Redispatch: `dispatchResumeRun({ slug, jobId })` → channel-autopilot.yml with
  `channel=<slug>`, `resume=<jobId>` → `channel-pipeline.mjs --resume <jobId>` → `resumeApprovedDoc`, which renders the
  STORED script (zero script-generation calls) and recomputes `publishAt` as the next future long slot on a doc day
  (`nextSlotOnDays`) — so a retry publishes exactly where a Redispatch pressed at the same moment would.
- **HR7** Quota check, before a retry spends a planning pass: one read-only `usage_events` query (no AI call, 3 s cap).
  The providers are "plainly refusing" WHEN 3 or more `script-gen` calls were refused in the last 2 minutes (the M3 busy
  rule, `lib/story-plan-shadow.mjs` `DEFAULT_BUSY_FAILS`) OR, in the last 30 minutes, 3 or more were refused and none
  answered. Then the retry waits for the next tick (no attempt is used). An unreadable ledger SHALL NOT block the retry
  (the 90-minute spacing still applies).
- **HR8** WHEN the third hold of the day is recorded, `channel-pipeline.mjs` SHALL raise ONE action-required warning
  `deck_plan_held_gave_up` ("held 3 times today — Redispatch tomorrow"), deduped per channel per day.
- **HR9** A channel with no `docHeld` marker SHALL see no change: the scheduler's selection is byte-identical (the marker is
  not read by `selectChannelsDueOrMissed`), and `held-retry.mjs` makes no database or GitHub call when no channel has a
  marker for today.
- **HR10** `HELD_RETRY=off` (env; the workflow passes repo variable `HELD_RETRY`) SHALL switch the dispatcher off; `DRY_RUN=1`
  SHALL only print what it would do. A GitHub runs list that cannot be read SHALL skip the retry (fail closed — the
  owner still has the `deck_plan_held` warning and Redispatch).

## Not in scope

- Retrying any other failure (timeouts, crashes, upload errors) — those clear the marker (HR3).
- A same-run (ungated) doc: there is no stored script to re-render without new AI calls; its exit stays 1 and no marker is set.
- Retrying on a later day. The next day the owner uses Redispatch (the warnings say so).
