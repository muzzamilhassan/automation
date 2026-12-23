# QA — Shorts topic fit (2026-12-23)

Spec: [2026-12-23-shorts-topic-fit.md](../superpowers/specs/2026-12-23-shorts-topic-fit.md).

## What this is, in plain English

When a channel makes its own Shorts from trending videos, each Short starts from a popular video in
the niche. Until now nothing checked that the popular video was really about the channel's topic.
This adds the same check the documentaries got on 22 Dec. It is **off** for every channel. Turning it
on is one setting per channel: `"shortsTopicFit": true` in that channel's kit.

Today every channel makes its Shorts as clips of its documentary, so this check has nothing to do
until a channel goes back to its own generated Shorts.

## How to switch it on (owner, later)

Add `"shortsTopicFit": true` to the channel's `kit` in the Neon `channels` row and in
`yt-mcp/studio-channels.json` (the repo file is rebuilt from Neon, so a repo-only edit can be lost).
Remove the key to switch it off.

## What to look for in a run log

With it on, when a trending video is skipped:

`[shorts] topic fit: skipped 3 of 10 trend videos as off-niche — first: "<title>" (no niche word)`

When no trending video fits, the line ends with ` — none fit, keeping the usual trend pick` and the
Shorts are made exactly as before.

## QA table

| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | R1: switch off picks exactly as before, for many random trend lists, used lists, cool-down lists and slots | `node --test tests/shorts-topic-fit.test.mjs`, "R1: with no fit check the pick equals the old inline loop" (compares with a copy of the old loop) | pass (2000 seeded random cases, with and without `fits: null`) |
| 2 | R1/R9: yt-daily calls the shared pick, and only imports and logs the topic check when the kit says `shortsTopicFit === true` | same file, source pin "R1/R5/R9: yt-daily …" | pass |
| 3 | R2: an off-niche wave in the rotation is skipped; the next fitting one is taken | same file, "R2: …" | pass |
| 4 | R3: all fitting waves used: rotation over fitting waves, cooled ones skipped; all cooled: first fitting one | same file, "R3: …" | pass |
| 5 | R4: nothing fits: the pick is the same as with the check off | same file, "R4: …" | pass |
| 6 | R5/R6: Shorts log line text; documentary log line unchanged | same file, "R5/R6: …"; `tests/topic-fit.test.mjs` still passes | pass; `tests/topic-fit.test.mjs` 15/15 |
| 7 | R7: owner topics and Topic Desk entries are not checked | source pin: the check sits inside the `if (waves.length)` research block, after the desk loop | pass (same source pin: desk loop < research block < switch < pick) |
| 8 | R8: the kit key is carried only when exactly `true` | same file, "R8: …" | pass; the five real channels resolve with no `shortsTopicFit` key (all off) |
| 9 | Dry run numbers in the spec | offline script over committed state history (no network) | done — see the spec table |
| 10 | No regressions: related suites and full `node --test tests/` — only the known baseline failures | test run | pass. Related: shorts-topic-fit 7/7, topic-fit 15/15, brand-resolve 19/19. Full `node --test tests/`: tests 3629, pass 3604, fail 22, skipped 3. The 22 = the 18 known local baseline failures + breadcrumbs, nav-ia, palette-rank, wave-c1 (file-level), which fail the same on clean origin/main. factory-pipeline's 5 CRLF failures pass 13/13 on LF-normalised source with this change |
| 11 | Live: a channel with `generated` Shorts and the switch on logs the `[shorts] topic fit` line when an off-niche video is in the trend list | run log (manual, after the owner switches it on) | pending (manual) |
