# Channel folders, first channel: Behind The AI Bill (owner order 2026-12-31)

Follows `2026-12-29-channel-folders-plan.md`. `channels/yt-bot/` holds what belongs only to this channel. Undo: tag `before-channel-folders-2026-12-31`.

- CF1: WHEN the daily rival check or a video lane asks for a channel's rivals, the system SHALL read `channels/<slug>/rivals.json` first and the shared `yt-brands/rivals.json` for channels without a folder; IF a folder file is broken, THEN it SHALL stop with an error.
- CF2: WHEN a branding kit is named, the script SHALL accept only `channels/<slug>/branding/*.json` and `yt-brands/kits/*.json`.
- CF3: WHEN the daily check runs, the system SHALL write each folder's `channel.json` from the panel's settings, without e-mail addresses or sign-ins. IF this fails, THEN the check SHALL go on.
- CF4: WHEN a video of this channel is made, it SHALL use the same finished scripts, pictures and thumbnails as before the move.
- CF5: the state ("already posted") SHALL stay where it is until all four commit steps save the new place too, and SHALL move only when no job runs.

Changed from the plan: no test compares `channel.json` with the panel's settings, because every save in the panel would then break the tests; the copy is refreshed daily instead.
Left: watch one long and one Short made from the folder, then the state, then the next channel.
