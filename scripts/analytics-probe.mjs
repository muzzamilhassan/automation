#!/usr/bin/env node
// Phase 0 probe — READ-ONLY. Which YouTube Analytics metrics does a channel actually return?
// Spec: docs/superpowers/specs/2026-12-16-script-intelligence-design.md §14 (A2: never estimate a refused metric).
//
//   node --env-file=<path to .env> scripts/analytics-probe.mjs <slug> [--days 28] [--out file.json]
//
// Token: ytTokenRaw(slug) (env YT_TOKEN_<SLUG> → local token file → encrypted registry token),
// falling back to YOUTUBE_REFRESH_TOKEN (the main channel's token) when the slug has none.
// Every query is a GET against youtubeanalytics.googleapis.com/v2/reports. Nothing is written anywhere.
import fs from 'node:fs';

const slug = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'quotequarry';
const argv = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const DAYS = Number(argv('days', 28));
const OUT = argv('out', null);
const day = (offset) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
const startDate = day(DAYS + 2);
const endDate = day(2); // Analytics data lags ~2 days

async function refreshToken() {
  let raw = '';
  try { const { ytTokenRaw } = await import('../studio/lib/data.mjs'); raw = await ytTokenRaw(slug); } catch (e) { console.log(`[token] registry lookup failed: ${String(e.message).slice(0, 80)}`); }
  if (raw) return { source: 'channel', refresh_token: JSON.parse(raw).refresh_token };
  if (process.env.YOUTUBE_REFRESH_TOKEN) return { source: 'YOUTUBE_REFRESH_TOKEN (main channel)', refresh_token: process.env.YOUTUBE_REFRESH_TOKEN };
  throw new Error(`no token for ${slug}`);
}

async function accessToken(refresh) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.YOUTUBE_CLIENT_ID, client_secret: process.env.YOUTUBE_CLIENT_SECRET, refresh_token: refresh, grant_type: 'refresh_token' }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(`token refresh failed: HTTP ${r.status} ${j.error || ''}`);
  return { token: j.access_token, scope: j.scope || '' };
}

async function report(token, params) {
  const q = new URLSearchParams({ ids: 'channel==MINE', startDate, endDate, ...params });
  const r = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${q}`, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, status: r.status, error: String(j.error?.message || '').slice(0, 200) };
  return { ok: true, columns: (j.columnHeaders || []).map((c) => c.name), rows: (j.rows || []).length, sample: (j.rows || []).slice(0, 3) };
}

const PER_VIDEO = 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,shares,subscribersGained';
const main = async () => {
  const { source, refresh_token } = await refreshToken();
  const { token, scope } = await accessToken(refresh_token);
  const out = { slug, token_source: source, scopes: scope.split(' ').filter(Boolean), window: { startDate, endDate }, probes: {} };
  const run = async (name, params) => { out.probes[name] = { params, ...(await report(token, params)) }; const p = out.probes[name]; console.log(`${p.ok ? 'OK  ' : 'FAIL'} ${name.padEnd(22)} ${p.ok ? `rows=${p.rows} cols=${p.columns.join(',')}` : `HTTP ${p.status} ${p.error}`}`); };

  await run('channel_totals', { metrics: 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,shares,subscribersGained' });
  await run('reach_channel', { metrics: 'videoThumbnailImpressions,videoThumbnailImpressionsClickRate' });
  await run('per_video', { dimensions: 'video', metrics: PER_VIDEO, sort: '-views', maxResults: '10' });
  await run('reach_per_video', { dimensions: 'video', metrics: 'videoThumbnailImpressions,videoThumbnailImpressionsClickRate', sort: '-videoThumbnailImpressions', maxResults: '10' });
  await run('traffic_sources', { dimensions: 'insightTrafficSourceType', metrics: 'views,estimatedMinutesWatched', sort: '-views' });
  const top = out.probes.per_video.ok ? out.probes.per_video.sample?.[0]?.[0] : null;
  if (top) {
    await run('traffic_one_video', { dimensions: 'insightTrafficSourceType', metrics: 'views', filters: `video==${top}`, sort: '-views' });
    await run('retention_one_video', { dimensions: 'elapsedVideoTimeRatio', metrics: 'audienceWatchRatio,relativeRetentionPerformance', filters: `video==${top}` });
  }
  await run('search_terms', { dimensions: 'insightTrafficSourceDetail', metrics: 'views', filters: 'insightTrafficSourceType==YT_SEARCH', sort: '-views', maxResults: '10' });
  await run('suggested_sources', { dimensions: 'insightTrafficSourceDetail', metrics: 'views', filters: 'insightTrafficSourceType==RELATED_VIDEO', sort: '-views', maxResults: '10' });
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(`\n[probe] ${slug} via ${source}; scopes: ${out.scopes.map((s) => s.replace('https://www.googleapis.com/auth/', '')).join(', ')}`);
};
main().catch((e) => { console.error(`[probe] failed: ${e.message}`); process.exit(1); });
