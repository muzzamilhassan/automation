// Weekly performance report (owner 2026-12-19: "build the weekly performance report").
// Pure builder: data in → markdown + a short phone summary out. Observations only, with n; no invented metrics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWeeklyReport, retentionAt, trafficMix } from '../lib/performance-report.mjs';

const vid = (id, views, extra = {}) => ({
  id, title: `Video ${id}`, publishedAt: '2026-12-01T00:00:00Z', age_days: 10,
  metrics: { views, averageViewPercentage: 50, averageViewDuration: 30, likes: 2, shares: 1, subscribersGained: 1 },
  traffic: null, retention: null, prevViews: null, script: null, ...extra,
});

test('retentionAt: the watch ratio nearest each point, as a share', () => {
  const curve = [[0.24, 0.9], [0.26, 0.8], [0.5, 0.5], [0.75, 0.31]];
  assert.deepEqual(retentionAt(curve, [0.25, 0.5, 0.75]), [0.9, 0.5, 0.31]);
  assert.deepEqual(retentionAt(null, [0.5]), [null]);
});

test('trafficMix: shares by source with readable names, biggest first', () => {
  const mix = trafficMix([{ traffic: { SHORTS: 80, YT_SEARCH: 15 } }, { traffic: { YT_SEARCH: 5 } }, { traffic: null }]);
  assert.deepEqual(mix.map((m) => [m.label, m.share]), [['Shorts feed', 0.8], ['YouTube search', 0.2]]);
});

test('report: headline, first-week note, top videos, traffic, retention, honest notes; summary per channel', () => {
  const channels = [{
    slug: 'demo', label: 'Demo Channel',
    videos: [
      vid('a', 1000, { traffic: { SHORTS: 900, YT_SEARCH: 100 }, retention: [[0.25, 0.8], [0.5, 0.6], [0.75, 0.4]] }),
      vid('b', 300), vid('c', 50),
    ],
  }];
  const { markdown, summary } = buildWeeklyReport({ today: '2026-12-21', channels });
  assert.match(markdown, /# Weekly performance — 2026-12-21/);
  assert.match(markdown, /## Demo Channel/);
  assert.match(markdown, /1,350 views/);
  assert.match(markdown, /first week of tracking/i);
  assert.match(markdown, /Video a.*1,000/);
  assert.match(markdown, /Shorts feed \| 90%/);
  assert.match(markdown, /YouTube search \| 10%/);
  assert.match(markdown, /80% · 60% · 40%/);
  assert.match(markdown, /Impressions and click-through rate are not available/);
  assert.match(markdown, /not rules/i);
  assert.equal(summary.length, 1);
  assert.match(summary[0], /Demo Channel: 1,350 views/);
});

test('report: week-over-week gain and risers when last week\'s numbers exist', () => {
  const channels = [{ slug: 'd', label: 'D', videos: [vid('a', 500, { prevViews: 400 }), vid('b', 90, { prevViews: 10 }), vid('c', 20)] }];
  const { markdown, summary } = buildWeeklyReport({ today: '2026-12-28', channels });
  assert.match(markdown, /\+180 views this week/);
  assert.match(markdown, /Video a \(\+100\)/);
  assert.match(summary[0], /\+180 this week/);
});

test('report: the new-system table and an honest same-age comparison', () => {
  const sys = (id, views) => vid(id, views, { age_days: 7, script: { kind: 'doc', decision: 'pass', score: 2.6, titleType: 'search', originalTitle: `Old ${id}`, research: true } });
  const old = (id, views) => vid(id, views, { age_days: 7 });
  const channels = [{ slug: 'd', label: 'D', videos: [sys('n1', 40), sys('n2', 60), old('o1', 10), old('o2', 20), old('o3', 30), old('o4', 40), old('o5', 50)] }];
  const { markdown } = buildWeeklyReport({ today: '2026-12-21', channels });
  assert.match(markdown, /Made with the new script system/);
  assert.match(markdown, /Video n1 \| search \| Old n1 \| 2\.6 \(pass\) \| yes \| 40/);
  assert.match(markdown, /new system \| 2 \| not enough data/);
  assert.match(markdown, /before \| 5 \| 30/);
});

test('report: a channel with no data says so', () => {
  const { markdown, summary } = buildWeeklyReport({ today: '2026-12-21', channels: [{ slug: 'x', label: 'X', videos: [] }] });
  assert.match(markdown, /No per-video data yet/);
  assert.match(summary[0], /X: no data yet/);
});

test('report: a title with "|" never breaks a table; a video with no known title becomes a YouTube link', () => {
  const channels = [{ slug: 'd', label: 'D', videos: [vid('a', 9, { title: 'Dress Codes | Old Money' }), vid('xyz123', 5, { title: null })] }];
  const { markdown } = buildWeeklyReport({ today: '2026-12-21', channels });
  assert.match(markdown, /\| Dress Codes \\\| Old Money \| 9 \|/);
  assert.match(markdown, /\| \[youtu\.be\/xyz123\]\(https:\/\/youtu\.be\/xyz123\) \| 5 \|/);
});

test('toChannels: titles from the census, then saved scripts, then the channel state history', async () => {
  const { toChannels } = await import('../scripts/performance-report.mjs');
  const row = (id) => ({ video_id: id, channel_id: 'd', as_of: '2026-12-18', age_days: 5, metrics: { views: 1 }, traffic: null, retention: null });
  const ch = toChannels({
    latest: [row('a'), row('b'), row('c'), row('z')], prev: [],
    census: [{ channel_id: 'd', per_video: JSON.stringify({ a: { title: 'From census' } }) }],
    scripts: [{ video_id: 'b', kind: 'doc', title: 'From script' }],
  }, (s) => s, new Map([['c', 'From history']]));
  assert.deepEqual(ch[0].videos.map((v) => v.title), ['From census', 'From script', 'From history', null]);
});

test('wiring: the reports workflow builds and sends it on Sundays (PKT) and keeps it in the 30-day reports artifact', async () => {
  const fs = await import('node:fs');
  const wf = fs.readFileSync(new URL('../.github/workflows/reporting-daily.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(wf, /if \[ "\$PKTDOW" = "0" \]; then node scripts\/performance-report\.mjs --send \|\| echo/);
  assert.match(wf, /DATABASE_URL: \$\{\{ secrets\.DATABASE_URL \}\}/);
  assert.match(wf, /reports\/\*\.md/);
});
