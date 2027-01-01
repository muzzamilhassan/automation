// T4a (#106 Phase 4.5) — registry-side slot gating for the channel autopilot.
// channel-autopilot.yml fires ONE heartbeat every 30 minutes (SCHEDULER_CRON,
// at :05/:35 — off GitHub's worst top-of-hour minute); this module decides,
// per channel, whether the CURRENT UTC time is inside that channel's
// 30-minute gate window. A channel's window opens at its scheduled time —
// entry.cron in yt-mcp/studio-channels.json (the simple daily 'M H * * *'
// form, written by Studio's schedule route from the channel's short slots;
// mirrored in kit.gateCron so DB->repo registry syncs cannot wipe it) — and
// the schedule lives in the registry (editable from the Admin Panel) instead
// of a hand-edited workflow cron list.
//
// Gate rule: a channel with cron '21 3 * * *' is selected iff the current UTC
// minute-of-day lies in [03:21, 03:51) — HH:MM within 30 minutes AFTER the
// channel's scheduled time. A heartbeat landing inside the window runs the
// channel, so the delay tolerance stretches up to the window edge — 1-30 min
// depending on the gate time's position within the half hour. Windows wrap
// modulo 1440, so a '51 23 * * *' cron gates 23:51-00:00 + 00:00-00:21.
// Entries whose cron is missing or not the daily form keep the legacy wizard
// catch-all slot ('33 2 * * *') — unchanged behavior from the static-list era.

// 2026-12-20 (docs/qa/script-outage-retry-qa.md): Money Rulebook posted its Short at 03:37, then its documentary
// script failed on a provider outage, and catch-up skipped it all day (clipLastPostDate === today). channel-pipeline
// now records a failed documentary script in the channel state (docOutcomeState); catch-up retries it at most
// until the day's DOC_RETRY_MAX_FAILURES-th failure. Success clears the marker. No marker = exactly as before.
export const DOC_RETRY_MAX_FAILURES = 3;
/** The channel state after a documentary-script attempt: a failure sets/counts the marker, a success clears it. */
export function docOutcomeState(st, todayUTC, ok) {
  const out = { ...(st || {}) };
  if (ok) {
    delete out.docFailedDate;
    delete out.docFailures;
    return out;
  }
  out.docFailures = out.docFailedDate === todayUTC ? (Number(out.docFailures) || 1) + 1 : 1;
  out.docFailedDate = todayUTC;
  return out;
}
