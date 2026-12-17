// docs/qa/script-intelligence-qa.md — A1–A4 (spec §11.4, §13, §14).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PER_VIDEO_METRICS, UNAVAILABLE, rowsFromReport, collectPerVideo, observations, observedTypeOrder } from '../lib/performance.mjs';

test('metrics: only what the Phase 0 probe confirmed; refused reach metrics are recorded, never requested', () => {
  assert.equal(PER_VIDEO_METRICS, 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,shares,subscribersGained');
  assert.ok(!PER_VIDEO_METRICS.includes('Impressions'));
  assert.deepEqual(UNAVAILABLE.map((u) => u.metric), ['videoThumbnailImpressions', 'videoThumbnailImpressionsClickRate']);
});

test('rowsFromReport: column headers → one object per video', () => {
  const rows = rowsFromReport({ columnHeaders: [{ name: 'video' }, { name: 'views' }, { name: 'likes' }], rows: [['a', 10, 1], ['b', 5, 0]] });
  assert.deepEqual(rows, [{ video: 'a', views: 10, likes: 1 }, { video: 'b', views: 5, likes: 0 }]);
});

test('A1/A2: collectPerVideo stores metrics + traffic per video with as_of; a refused call is recorded, not estimated', async () => {
  const stored = [];
  const report = async (params) => {
    if (params.dimensions === 'video') return { columnHeaders: [{ name: 'video' }, ...PER_VIDEO_METRICS.split(',').map((name) => ({ name }))], rows: [['v1', 100, 50, 30, 40.5, 3, 1, 2]] };
    if (params.dimensions === 'insightTrafficSourceType') return { columnHeaders: [{ name: 'insightTrafficSourceType' }, { name: 'views' }], rows: [['YT_SEARCH', 60], ['RELATED_VIDEO', 40]] };
    if (params.dimensions === 'elapsedVideoTimeRatio') throw new Error('HTTP 400 not supported');
    return { rows: [] };
  };
  const r = await collectPerVideo({ slug: 'demo', report, save: async (rows) => { stored.push(...rows); return rows.length; }, today: '2026-12-17', published: { v1: '2026-12-10' } });
  assert.equal(r.videos, 1);
  assert.equal(stored[0].video_id, 'v1');
  assert.equal(stored[0].as_of, '2026-12-17');
  assert.equal(stored[0].age_days, 7);
  assert.equal(stored[0].metrics.views, 100);
  assert.deepEqual(stored[0].traffic, { YT_SEARCH: 60, RELATED_VIDEO: 40 });
  assert.ok(stored[0].unavailable.includes('retention'));
  assert.ok(stored[0].unavailable.includes('videoThumbnailImpressions'));
  assert.equal(stored[0].retention, null);
});

const vid = (group, views, age = 7) => ({ group, age_days: age, metrics: { views, averageViewPercentage: 40 } });

test('A3: groups are compared at the same age, with n and spread; small groups say "not enough data"', () => {
  const rows = [...[10, 20, 30, 40, 50].map((v) => vid('curiosity', v)), ...[5, 6, 7].map((v) => vid('search', v)), vid('curiosity', 9999, 30)];
  const o = observations(rows, { groupBy: (r) => r.group, ageDays: 7, minN: 5 });
  const cur = o.groups.find((g) => g.group === 'curiosity');
  assert.equal(cur.n, 5, 'the day-30 video is not compared with day-7 videos');
  assert.equal(cur.median_views, 30);
  assert.deepEqual(cur.views_p25_p75, [20, 40]);
  assert.equal(cur.kind, 'observed');
  const s = o.groups.find((g) => g.group === 'search');
  assert.equal(s.kind, 'not enough data');
  assert.equal(s.n, 3);
  assert.match(o.note, /not a rule/i);
});

test('A4: an observed title-type order only when every compared type has n ≥ 5', () => {
  const big = [...[10, 20, 30, 40, 50].map((v) => vid('curiosity', v)), ...[60, 70, 80, 90, 99].map((v) => vid('search', v))];
  assert.deepEqual(observedTypeOrder(observations(big, { groupBy: (r) => r.group })), ['search', 'curiosity']);
  const small = [...big, vid('story', 1000)];
  assert.deepEqual(observedTypeOrder(observations(small, { groupBy: (r) => r.group })), []);
});

test('published may be an async lookup; a failing lookup leaves age unknown instead of guessing', async () => {
  const report = async (p) => (p.dimensions === 'video' ? { columnHeaders: [{ name: 'video' }, { name: 'views' }], rows: [['v9', 3]] } : { rows: [] });
  const saved = [];
  await collectPerVideo({ slug: 's', report, save: async (r) => { saved.push(...r); return r.length; }, today: '2026-12-17', published: async () => { throw new Error('x'); } });
  assert.equal(saved[0].age_days, null);
});

test('wiring: the nightly job collects per-video results only when ANALYTICS_PER_VIDEO=1, and the workflow sets it (owner 2026-12-17)', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../scripts/analytics-nightly.mjs', import.meta.url), 'utf8');
  assert.match(src, /if \(process\.env\.ANALYTICS_PER_VIDEO === '1'\)/);
  const wf = fs.readFileSync(new URL('../.github/workflows/analytics-nightly.yml', import.meta.url), 'utf8');
  assert.match(wf, /ANALYTICS_PER_VIDEO: '1'/, 'the nightly workflow turns it on');
});
