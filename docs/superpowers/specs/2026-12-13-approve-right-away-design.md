# Approve right away — a per-channel "no human" choice

Owner, 2026-12-13: "show per channel: auto-approve the script, or wait for
human approval. If the channel is set to auto-approve, no human interaction."
Owner decision (same day): a script whose facts cannot be verified still waits
for the owner (one alert); every other script goes out on its own.

## What exists

Schedule drawer → "If I don't answer a script": `kit.autoApproveHours`
0 (wait for me) or 1/2/4/8/24 hours. The engine (`scripts/auto-approve.mjs`,
every scheduler tick, ~30 min) approves an unanswered long-video script once it
is that old AND every checked claim has a source.

## Change

A new choice, **"Approve it right away, if its facts check out"**, stored as
`kit.autoApproveHours = 'now'`.

## Acceptance criteria (EARS)

- AR1 — WHEN a channel's choice is `'now'` and a waiting long-video script's
  facts passed with at least one source, the auto-approve tick SHALL approve
  it at once (no age wait), with the note "approved right away; every number
  has a source".
- AR2 — WHEN the choice is `'now'` and the facts failed or have no source, the
  script SHALL wait for the owner and raise the existing
  `script_facts_unverified` alert (never approved on its own).
- AR3 — All other rules stay: channel off/paused, older than 48 h, written
  before facts were checked, or another approved video still being made →
  no automatic approval.
- AR4 — The panel route SHALL accept `'now'` (owner only, like the other
  choices) and reject any other unknown value; `autoApproveHours()` SHALL read
  `'now'` back unchanged and anything unknown as the 2-hour default.
- AR5 — The Review page line for a `'now'` channel SHALL say the script is
  approved on the next check instead of naming a time.
- AR6 — The Schedule drawer SHALL offer the choice and save it, keeping the
  value a string (not `NaN`).
- AR7 — Rollout: the owner's choice is set on every channel FROM THE PANEL in
  a browser (Playwright), never by editing files.
