# Deck fallback guard (24 Dec 2026)

**Why:** on 23 Dec every AI provider refused the editorial planner (Gemini 429, Groq 429 after 5 answers, Cerebras/Mistral 402). The ledger-look dry run (run 51382579247) came out with 104 of 130 scenes as safe-fallback title cards (80%). Nothing in the doc lane stops that: `lib/diagram-episode.mjs` only logs "(N safe fallback)", so a real deck video made during an outage would publish mostly title cards. The owner approved (24 Dec): hold such a video instead of publishing it.

**Today's behaviour kept:** any OTHER failure of the diagram lane still falls back to the storybook look for that episode (owner decision D4, step 1: the slot is never lost to the new lane). Normal days (yt-bot 24 Dec: 1 fallback of 64) are untouched.

## Requirements (EARS)

- **FG1** WHEN the editorial deck plan has more than 30% safe-fallback scenes AND at least 5 of them, `renderDiagramEpisode` SHALL stop right after planning — before voice and render — with an error whose `code` is `DECK_PLAN_FALLBACKS`, naming the count, the share and the limit.
- **FG2** WHEN the doc lane catches `DECK_PLAN_FALLBACKS`, it SHALL NOT fall back to the storybook look; it SHALL record one `deck_plan_held` action-required warning (panel Inbox + phone) saying the video was held, why, and what to do, and SHALL rethrow so the run records the doc as failed (`doc_render_failed`; an approved script stays approved, `approved_not_published` follows from the nightly sweep).
- **FG3** WHILE the plan is at or under the limit, or has fewer than 5 fallbacks, nothing SHALL change: same props, same log lines, same render.
- **FG4** The limit SHALL be overridable by env `DECK_FALLBACK_MAX` (a share between 0 and 1, e.g. `0.5`); env `DECK_FALLBACK_GUARD=off` SHALL switch the guard off. A bad value SHALL mean the default.
- **FG5** The guard SHALL apply to the editorial deck only (the planner that counts fallbacks); the other diagram looks are unchanged.
- **FG6** The guard SHALL log one line either way when the deck has fallbacks: `[fallback-guard] N of M scenes are fallbacks (P%) — limit L%: ok` or `… HOLD`.
- **FG7** The diagram dry run uses the same function, so a dry run during an outage SHALL stop at the same point with the same message (saves the ~40-min render of a useless video).

Retry after a hold stays manual (Studio > Review > Redispatch on the approved script, once the providers answer again). Automatic same-day retry is a possible follow-up, not part of this change.
