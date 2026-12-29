# One folder per channel: plan (owner order 2026-12-29), nothing moved yet

Goal: `channels/<slug>/` holds everything that belongs to one channel: details, pictures, finished scripts, state.
Order: yt-bot, then debt-free-doctrine, quotequarry, investors-compass, money-rulebook; fajrofquran fits any time after its listed uploads.

1. One path helper for engine, Python and panel: `channels/<slug>/…` first, the old path second. Move nothing. Tests.
2. yt-bot kit and demo scripts (path rules in `scripts/set-channel-branding.mjs`, `scripts/channel-publish.mjs`, `channel-branding.yml`, `channel-publish.yml`, tests).
3. yt-bot pictures, rivals, script banks (a re-export stays in `lib/`).
4. `channels/yt-bot/channel.json` as a generated copy of its panel and cadence rows, with a test that they match. The panel keeps writing `yt-mcp/studio-channels.json`.
5. State last, when no job runs: first `channels/*/state` in all four commit steps (channel-autopilot, daily-sweeper, fb-now, ig-slot-poster), or "already posted" marks are lost and videos could repeat.
6. Watch one long video and one Short before the next channel.
7. Only then the folders become the source and `studio-channels.json` the generated file.

Riskiest readers: `studio/lib/channels-registry.js` (writes the whole file to main); the channel list step in `channel-autopilot.yml`; `lib/state.mjs` and the four commit steps; `lib/brand-resolve.mjs` (hides read errors); `youtube-flow/narrate.py` (voice). The panel ships only `studio/lib/brands.json` and fonts, so it cannot read `channels/` from disk. `yt-mcp/channels/` holds git-ignored sign-ins: keep it separate.

# Less repetition: the five changes, biggest first

1. Endings: 4 to 6 per style, by turns (`lib/script-styles.mjs` CTA texts, outros in `lib/quiet-bank.mjs`; 51 of 52 endings follow a few patterns today).
2. Titles: `yt-deepdive.mjs` passes `title_shapes` as `true` instead of the list, so the title step sees no shapes; `title_types` is set nowhere. Pass both, skip the last three shapes.
3. Openings: choose one hook per video instead of offering all.
4. Thumbnails: three layouts per channel by turns; the panel's thumbnail choices reach no live channel today.
5. Shorts: 3 to 4 forms for own Shorts, 2 to 3 clip layouts; vary the fixed chapter plan of the quiet documentary.

Found by reading the code on 29 Dec; not checked against live videos.
