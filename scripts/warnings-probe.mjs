#!/usr/bin/env node
// Thin runner over lib/warnings-probe.mjs for .github/workflows/warning-probe.yml
// (Phase 4 T4 — spec D11 / AC-P4-14). The workflow runs one matrix lane per
// registry channel (no static channel map — yt-mcp/studio-channels.json is
// the source of truth, mirror of channel-autopilot's discover job): each lane
// passes its slug as argv[2] and re-tests THAT channel's parked warnings with
// the cheap auto-verifiable probe (token_revoked = refresh + 1-unit
// channels.list); a pass auto-resolves the warning (resolved_by='probe') and
// the channel un-parks by morning. Bare invocation (no arg) probes every
// parked channel — local use. Probe activity is log-only — it never
// re-alerts (once per park EPISODE, D11).
// DB-down day: no probe enumeration is possible; ntfy still fires (the
// fallback channel) and the job exits 1 — AC-P4-5 degradation posture.
import { loadEnv } from '../lib/env.mjs';
import { sendAlert } from '../lib/ntfy-alert.mjs';

// Local runs read repo-root .env; CI injects everything via the workflow env.
// Order-safe: the Neon client is lazy-imported inside getDefaultWarningsStore,
// i.e. AFTER this line.
loadEnv();

const log = console.log;
const arg = (process.argv[2] || '').trim();
const channelId = arg && !arg.startsWith('-') ? arg : null;

try {
  const { getDefaultWarningsStore } = await import('../lib/warnings-store.mjs');
  const { probeParkedChannels } = await import('../lib/warnings-probe.mjs');

  const store = await getDefaultWarningsStore();
  if (!store) {
    log('[warning-probe] warnings store unavailable (no DATABASE_URL / schema failed) — cannot enumerate parked channels');
    await sendAlert({
      kind: 'warning',
      title: 'the nightly health probe could not run',
      message: 'The database that holds the warnings could not be opened, so no parked channel was re-checked tonight. A parked channel simply stays parked - nothing breaks, but a channel that recovered will wait until the database is back.',
      action: 'Check that the database is reachable. No channel needs anything else.',
      details: 'warnings store unavailable (DATABASE_URL missing or Neon unreachable) — AC-P4-5 degradation',
      issueTitle: 'warning-probe: warnings store unreachable (nightly job)',
    });
    process.exit(1);
  }

  const r = await probeParkedChannels({
    store,
    channelId,
    clientId: process.env.YOUTUBE_CLIENT_ID,
    clientSecret: process.env.YOUTUBE_CLIENT_SECRET,
    log,
  });
  if (!r.ok) {
    log(`[warning-probe] probe run failed: ${r.error}`);
    await sendAlert({
      kind: 'problem',
      title: 'the nightly health probe failed',
      message: `The probe could not finish${channelId ? ` for ${channelId}` : ''}, so parked channels were not re-checked tonight.`,
      action: 'Open the warning-probe run log to see what failed.',
      details: r.error,
      issueTitle: 'warning-probe: run failed (nightly job)',
    });
    process.exit(1);
  }

  const resolved = r.results.filter((x) => x.resolved).length;
  const failed = r.results.filter((x) => !x.passed).length;
  log(`[warning-probe] done${channelId ? ` (${channelId})` : ''}: ${r.openBlocking} open blocking row(s), ${r.checked} probed, ${resolved} auto-resolved, ${failed} still failing`);
  process.exit(0);
} catch (e) {
  log(`[warning-probe] unexpected runner failure: ${String(e && e.message ? e.message : e).slice(0, 160)}`);
  await sendAlert({
    kind: 'problem',
    title: 'the nightly health probe crashed',
    message: 'The probe stopped before it finished, so parked channels were not re-checked tonight. Nothing was changed.',
    action: 'Open the warning-probe run log to see the error.',
    details: String(e && e.message ? e.message : e).slice(0, 300),
    issueTitle: 'warning-probe: runner crashed (nightly job)',
  }).catch(() => {});
  process.exit(1);
}
