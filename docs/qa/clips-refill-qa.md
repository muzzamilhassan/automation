# Spec + QA — Clips lane refills itself (2026-12-22)

Debt Free Doctrine posted no Short from 13 Dec to 22 Dec. Three causes, all
found in the run logs.

## Findings (evidence)

- **Self-feed only on an empty queue.** `post-next` cut clips from the newest
  documentary only when the queue list was EMPTY. DFD's queue (doc run
  48247621279, built 9 Dec) held 4 clips that were all posted, so it was not
  empty, the self-feed never ran, and every run since 13 Dec said "queue
  exhausted (all posted or dup vs live uploads) — Shorts skipped today".
- **Doc-day refill failed on 21 Dec** (run 50729154081). The documentary gave
  165 candidate windows (about 58,500 characters, about 14,600 tokens), all in
  one ranking prompt. Gemini answered 429, Groq answered 413 (request too
  large), Cerebras answered 402 (no credit). There was no retry, so the result
  was "LLM moment selection failed (all providers)".
- **Doc-day refill lost on 14 Dec** (run 49213404634). The job waited 17
  minutes in the channel queue, then checked out the commit that started the
  run, which was out of date. Its state commit conflicted on
  `yt-mcp/state/debt-free-doctrine.json` and `yt-mcp/schedule-state.json`.
  `git pull --rebase … || true` hid the conflict, the push failed, and the new
  queue was lost.

## Requirements (EARS)

- R1: WHEN post-next finds no clip it can post (queue empty, OR every entry
  posted or a duplicate of a live upload), THE CLIPS LANE SHALL cut the newest
  documentary that is not yet clipped (artifact self-feed) and pick again
  before it skips or alerts.
- R2: THE SELF-FEED SHALL run at most once per post-next run. A refill that
  finds nothing new SHALL end in the same skip or alert as before, never a
  loop.
- R3: A refill SHALL never post a clip that was already posted. Documentaries
  in `doneRuns`/`lastRunId` are never cut again, and every pick still goes
  through the posted check, the dup-vs-live check and the intent-ledger sweep.
- R4: THE RANKING PROMPT SHALL carry at most 60 candidate windows, and at most
  24,000 characters of them. The windows are spread evenly from the start of
  the documentary to the end and numbered again from 0.
- R5: WHEN Gemini or Groq answer 429 or 503, THE CLIPPER SHALL try that
  provider once more after 5 seconds, then move to the next provider. Other
  errors (413, 402, …) go straight to the next provider. Keys and prompts are
  never logged.
- R6: A produce job SHALL check out the newest commit of its branch when it
  starts, not the commit that started the run. A job that waited in the
  channel queue then starts from the newest saved state.
- R7: THE STATE COMMIT SHALL never push a half-finished rebase or settle a
  conflict on its own (no ours/theirs: `studio-channels.json` is the
  registry). If a rebase stops on a conflict, it is cancelled and tried again
  once. If the state still cannot be pushed, the run page shows an
  `::error::` that names the files.

## QA (plain English)

1. Look at the next DFD run on a Shorts day. The clips step should say
   "no clip left to post — checking for a new documentary to clip", then
   "queue ready: 3 clips from run 50729154081", then "✓ queued <videoId>".
2. The next day's run should post clip 2 from the same queue, with no new cut.
3. On the next documentary day, the log should show "N candidate windows,
   60 sent to the ranking". If a provider answers 429 or 503, the log shows
   "retrying once in 5s".
4. When the queue runs out again and no new documentary exists, the run says
   "nothing new to clip (…already clipped)" and then "queue exhausted". It
   happens once per run, not in a loop.
