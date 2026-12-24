# QA — Held video: automatic same-day retry

*Spec: `docs/superpowers/specs/2026-12-24-held-video-retry.md`. Owner approved 24 Dec 2026.*

## In plain words
When the AI planner is down, the deck guard holds the day's long video instead of publishing title cards. Before this
change it stayed held until the owner pressed Redispatch. Now the system presses Redispatch itself, later the same day:
at most twice more, at least 90 minutes apart, and only when the AI providers look like they answer again. After the
third hold it stops and tells the owner once: "held 3 times today — Redispatch tomorrow".

## Checks
| # | What we check | How we know it works | Result |
|---|---|---|---|
| 1 | A hold of the approved script exits 75; any other failure keeps its own exit code (HR1) | `tests/held-video-retry.test.mjs` "HR1 …" (`exitIfHeld`, a real child process: hold → 75, crash → 1, source pin of the resume exit) | |
| 2 | Only a hold of an approved script sets the marker; count grows the same day, restarts on a new day (HR2) | test "HR2 …" | |
| 3 | A success or any other failure removes the marker; no doc run leaves it alone (HR3) | test "HR3 …" | |
| 4 | Spacing: no retry before 90 min after the hold (HR5) | test "HR5 spacing …" | |
| 5 | Cap: no retry after the 3rd hold; yesterday's marker ignored (HR5) | test "HR5 cap …" | |
| 6 | One retry per hold: a run already started since the hold blocks a second dispatch; unreadable runs list blocks too (HR5, HR10) | test "HR5 one retry per hold …" | |
| 7 | A script no longer approved (rejected / published) is not retried (HR5) | test "HR5 script must still be approved …" | |
| 8 | The dispatch is exactly Redispatch's: POST channel-autopilot.yml dispatches `{ref:'main', inputs:{channel, resume}}` (HR6) | test "HR6 dispatch shape …" | |
| 9 | Providers plainly refusing → the tick waits, no attempt used; unreadable ledger does not block (HR7) | test "HR7 …" | |
| 10 | The 3rd hold raises one `deck_plan_held_gave_up` warning (HR8) | test "HR8 …" (pure decision + pipeline source pin) | |
| 11 | No marker = no change: scheduler selection identical, no DB/GitHub call (HR9) | test "HR9 …" + `tests/schedule-slot.test.mjs`, `tests/autopilot-discovery.test.mjs` unchanged | |
| 12 | `HELD_RETRY=off` and `DRY_RUN=1` dispatch nothing (HR10) | test "HR10 …" | |
| 13 | A whole day, simulated (fake clock, fake dispatcher): hold 03:40 → retry 05:10 → hold → providers busy → retry → hold → gave up; and a day where the 1st retry succeeds | test "simulated day …" + the printed sequence in the commit/report | |
| 14 | No new failures in the full suite (same 9 known failures as main) | `node --test tests/` | |
