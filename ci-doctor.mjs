// CI Doctor — checks all channels are healthy and publishing.
// Usage: node ci-doctor.mjs
// Creates a health report and GitHub issue if problems found.
import fs from 'node:fs';
import { google } from 'googleapis';
import { sendAlert, displayName } from './lib/ntfy-alert.mjs';
import { loadEnv } from './lib/env.mjs';
// T4d (#106): the health check covers every channel the nightlies see —
// CHANNELS env if set, else every mapped YT_TOKEN_<SLUG> secret (CI), else
// yt-mcp/channels/*/token.json locally. Same discovery as analytics-nightly;
// a channel joins the doctor by adding its secret, never by editing code.
import { discoverChannels } from './scripts/analytics-nightly.mjs';
import { listChannels } from './lib/registry.mjs';

import { planDoctorAlerts, doctorExitCode } from './lib/doctor-alerts.mjs';

loadEnv();

// The previously committed report is the alert memory (audit #7b).
let prevReport = null;
try { prevReport = JSON.parse(fs.readFileSync('ci-doctor-report.json', 'utf8')); } catch { prevReport = null; }

// T4d round 1 (#106): passive discovery (token files / mapped secrets) is
// gated on the ACTIVE registry+brands set — the parked brands keep local
// token files and would otherwise guarantee doctor failures for channels
// that are parked on purpose. An explicit CHANNELS env list overrides the
// gate (the documented escape hatch).
const discovered = discoverChannels(process.env);
const knownActive = new Set(listChannels().map((c) => c.slug));
const SLUGS = process.env.CHANNELS ? discovered : discovered.filter((s) => knownActive.has(s));
const results = [];

import { validateWorkflows } from './lib/workflow-validator.mjs';

// ---- Workflow file validation (09-20) ----
// Sep 18 lesson: one orphaned YAML line silently dropped every scheduled run
// while this doctor reported green. Parse every workflow file, fail loudly.
const { valid: workflowsValid, problems: yamlProblems } = await validateWorkflows('.github/workflows');
if (!workflowsValid) {
  results.push({ slug: 'workflows', status: 'BROKEN_WORKFLOW', error: yamlProblems.join(' | ') });
  console.log('🚨 BROKEN WORKFLOW FILES:\n  ' + yamlProblems.join('\n  '));
} else {
  console.log('✅ all workflow files parse clean');
}

for (const slug of SLUGS) {
  const envName = `YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`;
  const tokenFile = `yt-mcp/channels/${slug}/token.json`;
  const raw = process.env[envName] || (fs.existsSync(tokenFile) ? fs.readFileSync(tokenFile, 'utf8') : '');
  if (!raw) { results.push({ slug, status: 'NO_TOKEN' }); continue; }

  try {
    const t = JSON.parse(raw);
    const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
    auth.setCredentials({ refresh_token: t.refresh_token });
    const yt = google.youtube({ version: 'v3', auth });

    const { data } = await yt.channels.list({ part: 'snippet,statistics,contentDetails', mine: true });
    const c = data.items?.[0];
    if (!c) { results.push({ slug, status: 'NO_CHANNEL' }); continue; }

    // 48h stall check — videoCount > 0 alone can't see a channel stalled for
    // weeks (issue #69). Uploads playlist latest item = last upload/schedule.
    let lastUploadHours = null;
    try {
      const up = c.contentDetails?.relatedPlaylists?.uploads;
      if (up) {
        const pl = await yt.playlistItems.list({ part: 'snippet', playlistId: up, maxResults: 1 });
        const publishedAt = pl.data.items?.[0]?.snippet?.publishedAt;
        if (publishedAt) lastUploadHours = Math.round((Date.now() - new Date(publishedAt)) / 3600000);
      }
    } catch { } // analytics-adjacent call; stall check stays best-effort

    const stale = lastUploadHours !== null && lastUploadHours > 48;
    results.push({
      slug,
      channel: c.snippet.title,
      subs: c.statistics.subscriberCount,
      totalVideos: c.statistics.videoCount,
      lastUploadHours,
      status: stale ? 'STALE' : (+c.statistics.videoCount > 0 ? 'OK' : 'NO_VIDEOS')
    });
  } catch (e) {
    results.push({ slug, status: 'ERROR', error: e.message.slice(0, 100) });
  }
}

// Report
console.log('\n=== CI DOCTOR REPORT ===');
let problems = 0;
for (const r of results) {
  const icon = r.status === 'OK' ? '✅' : '⚠️';
  console.log(`${icon} ${r.slug} | ${r.channel || 'N/A'} | subs: ${r.subs || '?'} | last upload: ${r.lastUploadHours != null ? r.lastUploadHours + 'h ago' : '?'} | status: ${r.status}`);
  if (r.status !== 'OK') problems++;
}
console.log(`\n${problems} channel(s) with issues out of ${results.length}`);

// ---- Alert on CHANGE, remind daily (audit 2026-11-13 #7b) ----
// Before: every run (3/day) with any non-OK channel paged ntfy + commented on
// issue #90 + exited 1 — a 420h STALE channel produced ~50 identical pages and
// the red exit skipped the report commit. planDoctorAlerts compares against the
// previous committed report's `alerts` memory: new/changed problems page now,
// an unchanged problem re-pages once per 24h, a recovery is announced once.
const bad = results.filter((r) => r.status !== 'OK');
for (const r of bad) console.log(`::warning title=CI Doctor: ${r.slug} ${r.status}::${r.error || (r.lastUploadHours != null ? `last upload ${r.lastUploadHours}h ago` : r.status)}`);
const plan = planDoctorAlerts(prevReport, results, new Date());
const line = (r) => `${r.slug}: ${r.status}${r.error ? ' — ' + r.error : ''}${r.lastUploadHours != null ? ` (last upload ${r.lastUploadHours}h ago)` : ''}`;
const sections = [
  plan.alertNow.length ? `NEW:\n${plan.alertNow.map(line).join('\n')}` : '',
  plan.reminders.length ? `STILL BROKEN (daily reminder):\n${plan.reminders.map(line).join('\n')}` : '',
  plan.recovered.length ? `RECOVERED: ${plan.recovered.join(', ')}` : '',
].filter(Boolean);
const due = sections.length > 0;
let delivered = false;
if (due) {
  const summary = sections.join('\n\n');
  // One sender, one shape. A person reading the lock screen gets what broke,
  // how many, and where to look — the slugs and hours ride `details`.
  const flagged = [...plan.alertNow, ...plan.reminders];
  const headline = plan.alertNow.length
    ? `${flagged.length} channel${flagged.length === 1 ? '' : 's'} need${flagged.length === 1 ? 's' : ''} a look`
    : plan.reminders.length
      ? `still broken - ${flagged.length} channel${flagged.length === 1 ? '' : 's'}`
      : 'the channels that were broken are healthy again';
  const alert = await sendAlert({
    kind: plan.alertNow.length || plan.reminders.length ? 'problem' : 'success',
    title: `CI Doctor: ${headline}`,
    message: plan.recovered.length && !flagged.length
      ? `${plan.recovered.map((s) => displayName(s)).join(', ')} ${plan.recovered.length === 1 ? 'is' : 'are'} uploading again.`
      : [
        flagged.length ? `${flagged.map((r) => displayName(r.slug)).join(', ')}${flagged.length === 1 ? ' is' : ' are'} not uploading as expected.` : '',
        plan.recovered.length ? `${plan.recovered.map((s) => displayName(s)).join(', ')} recovered.` : '',
        'This is the daily health check across every channel.',
      ].filter(Boolean).join(' '),
    action: flagged.length ? 'Open the Runs page to see the latest logs.' : null,
    details: summary,
    // second channel: comment on the open doctor issue; only CREATE one when a
    // channel is actually bad (a recovery note never opens a new issue)
    issueTitle: bad.length ? '🏥 CI Doctor: channels reporting problems' : null,
    issueSearch: 'CI Doctor in:title',
  });
  delivered = alert.ok;
} else {
  console.log(bad.length ? `ongoing problem(s) already paged — next reminder within 24h (${bad.map((r) => r.slug).join(', ')})` : '✅ no problems — nothing to alert');
}

// Save the report — `alerts` is the memory the next run diffs against. An
// alert that could not be delivered is NOT remembered, so the next run retries.
const alertsMemory = due && !delivered ? (prevReport?.alerts || {}) : plan.alerts;
fs.writeFileSync('ci-doctor-report.json', JSON.stringify({ at: new Date().toISOString(), problems, results, alerts: alertsMemory }, null, 2));
console.log('Report saved: ci-doctor-report.json');

// Red only when an alert was due and nothing could deliver it (issue #69).
process.exitCode = doctorExitCode({ due, delivered });
