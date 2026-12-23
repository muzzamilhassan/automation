// #132 Phase 4 — the stats store (spec D2, D3; EARS S4-1, S4-5, S4-6). QA rows 1, 5, 6.
// The fake answers only the SQL shapes this store emits (unknown statements throw);
// the real statements are also run once against Neon inside a rolled-back
// transaction (QA results).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSocialMetricsStore, PROBE_OUTCOMES, READING_OUTCOMES } from '../lib/social/social-metrics-store.mjs';

function fakeDb({ fail = false } = {}) {
  const tables = { social_metrics: [], social_insights_probe: [] };
  const calls = [];
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const client = async (text, params = []) => {
    const sql = norm(text);
    calls.push({ sql, params });
    if (fail) throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
    if (sql.startsWith('CREATE ')) return [];
    if (sql.startsWith('INSERT INTO social_metrics')) {
      if (!/ON CONFLICT \(publication_id, captured_on\) DO UPDATE/.test(sql)) throw new Error('reading insert must upsert');
      const [publication_id, captured_on, platform, channel_slug, age_days, metrics, unavailableCsv, outcome] = params;
      const row = { publication_id, captured_on, platform, channel_slug, age_days, metrics, unavailable: unavailableCsv ? unavailableCsv.split(',') : [], outcome };
      const ex = tables.social_metrics.find((r) => r.publication_id === publication_id && r.captured_on === captured_on);
      if (ex) Object.assign(ex, row); else tables.social_metrics.push(row);
      return [{ publication_id }];
    }
    if (sql.startsWith('INSERT INTO social_insights_probe')) {
      if (!/ON CONFLICT \(social_account_id\) DO UPDATE/.test(sql)) throw new Error('probe insert must upsert');
      const [social_account_id, platform, checked_at, outcome, detail] = params;
      const row = { social_account_id, platform, checked_at, outcome, detail };
      const ex = tables.social_insights_probe.find((r) => r.social_account_id === social_account_id);
      if (ex) Object.assign(ex, row); else tables.social_insights_probe.push(row);
      return [{ social_account_id }];
    }
    if (sql.startsWith('SELECT p.id, p.channel_slug, p.platform, p.social_account_id, p.external_post_id, p.published_at FROM publications p')) return [];
    if (sql.startsWith('WITH old AS')) return [];
    if (sql.startsWith('SELECT publication_id, captured_on::text AS captured_on')) return tables.social_metrics.filter((r) => r.channel_slug === params[0]);
    if (sql.startsWith('SELECT d.channel_slug, d.platform')) return [];
    if (sql.startsWith('SELECT DISTINCT ON (publication_id)')) return [];
    if (sql.startsWith('SELECT id, channel_slug, platform, title, permalink, published_at FROM publications')) return [];
    if (sql.startsWith('SELECT publication_id, channel_slug, platform, captured_on::text AS captured_on, age_days, metrics FROM social_metrics WHERE age_days = 2')) return [];
    throw new Error(`fake db: unexpected SQL: ${sql.slice(0, 120)}`);
  };
  return { client, calls, tables };
}

const reading = { publicationId: '11111111-1111-1111-1111-111111111111', capturedOn: '2026-12-23', platform: 'facebook', channelSlug: 'reliq-north', ageDays: 4, metrics: { blue_reels_play_count: 10 }, unavailable: [], outcome: 'ok' };

test('D3: creates social_metrics and social_insights_probe once, with IF NOT EXISTS and the D3 checks', async () => {
  const db = fakeDb();
  const store = makeSocialMetricsStore({ dbClient: db.client, warn: () => {} });
  await store.upsertReading(reading);
  await store.upsertReading(reading);
  const ddl = db.calls.filter((c) => c.sql.startsWith('CREATE'));
  assert.equal(ddl.filter((c) => c.sql.startsWith('CREATE TABLE')).length, 2);
  const metricsDdl = ddl.find((c) => c.sql.includes('TABLE IF NOT EXISTS social_metrics')).sql;
  assert.match(metricsDdl, /PRIMARY KEY \(publication_id, captured_on\)/);
  assert.match(metricsDdl, /CHECK \(outcome IN \('ok','partial','empty','gone'\)\)/);
  const probeDdl = ddl.find((c) => c.sql.includes('social_insights_probe')).sql;
  assert.match(probeDdl, /'needs_permission','token_unreadable','token_invalid','rate_limited','error'/);
  assert.ok(ddl.some((c) => /CREATE INDEX IF NOT EXISTS social_metrics_channel_idx ON social_metrics \(channel_slug, platform, captured_on DESC\)/.test(c.sql)));
  assert.deepEqual(READING_OUTCOMES, ['ok', 'partial', 'empty', 'gone']);
  assert.deepEqual(PROBE_OUTCOMES, ['ok', 'needs_permission', 'token_unreadable', 'token_invalid', 'rate_limited', 'error']);
});

test('S4-5: a second reading on the same UTC day updates that row — never a second one', async () => {
  const db = fakeDb();
  const store = makeSocialMetricsStore({ dbClient: db.client, warn: () => {} });
  assert.equal((await store.upsertReading(reading)).ok, true);
  assert.equal((await store.upsertReading({ ...reading, metrics: { blue_reels_play_count: 25 }, unavailable: ['post_impressions_unique'], outcome: 'partial' })).ok, true);
  assert.equal(db.tables.social_metrics.length, 1);
  assert.deepEqual(db.tables.social_metrics[0].metrics, { blue_reels_play_count: 25 });
  assert.deepEqual(db.tables.social_metrics[0].unavailable, ['post_impressions_unique']);
  assert.equal(db.tables.social_metrics[0].outcome, 'partial');
  await store.upsertReading({ ...reading, capturedOn: '2026-12-24', ageDays: 5 });
  assert.equal(db.tables.social_metrics.length, 2, 'the next day is a new row');
});

test('validation: bad readings and probes are refused without throwing; metric names are cleaned', async () => {
  const db = fakeDb();
  const store = makeSocialMetricsStore({ dbClient: db.client, warn: () => {} });
  for (const bad of [{ ...reading, platform: 'tiktok' }, { ...reading, outcome: 'great' }, { ...reading, capturedOn: '23/12/2026' }, { ...reading, publicationId: '' }, { ...reading, ageDays: -1 }]) {
    assert.equal((await store.upsertReading(bad)).ok, false);
  }
  assert.equal((await store.recordProbe({ socialAccountId: 'a', platform: 'facebook', outcome: 'fine' })).ok, false);
  await store.upsertReading({ ...reading, metrics: { blue_reels_play_count: 3, 'bad name; drop': 5, junk: 'x' }, unavailable: ['ok_name', 'bad name'] });
  assert.deepEqual(db.tables.social_metrics[0].metrics, { blue_reels_play_count: 3 });
  assert.deepEqual(db.tables.social_metrics[0].unavailable, ['ok_name']);
});

test('D3: a probe is one row per account (latest wins) and its detail never carries a token', async () => {
  const db = fakeDb();
  const store = makeSocialMetricsStore({ dbClient: db.client, warn: () => {}, now: () => new Date('2026-12-23T05:20:00Z') });
  await store.recordProbe({ socialAccountId: 'acc-1', platform: 'facebook', outcome: 'needs_permission', detail: 'scope read_insights missing' });
  await store.recordProbe({ socialAccountId: 'acc-1', platform: 'facebook', outcome: 'ok', detail: 'key=page access_token=EAAB1234567890abcdefghijklmnop' });
  assert.equal(db.tables.social_insights_probe.length, 1);
  assert.equal(db.tables.social_insights_probe[0].outcome, 'ok');
  assert.doesNotMatch(db.tables.social_insights_probe[0].detail, /EAAB/);
});

test('S4-1: due Reels come only from published, real (not shadow) rows with a Meta ID, minus gone Reels', async () => {
  const db = fakeDb();
  const store = makeSocialMetricsStore({ dbClient: db.client, warn: () => {} });
  const r = await store.dueReels({ since: new Date('2026-09-23T00:00:00Z') });
  assert.equal(r.ok, true);
  const q = db.calls.find((c) => c.sql.includes('FROM publications p')).sql;
  assert.match(q, /p\.status = 'published'/);
  assert.match(q, /p\.external_post_id IS NOT NULL/);
  assert.match(q, /p\.options->>'shadow' = 'false'/);
  assert.match(q, /p\.platform IN \('facebook', 'instagram'\)/);
  assert.match(q, /NOT EXISTS \(SELECT 1 FROM social_metrics m WHERE m\.publication_id = p\.id AND m\.outcome = 'gone'\)/);
});

test('owner decision 2: prune keeps the readings nearest day 2, 7, 28, 90 and the last one, only past day 90', async () => {
  const db = fakeDb();
  const store = makeSocialMetricsStore({ dbClient: db.client, warn: () => {} });
  const r = await store.prune({ today: '2026-12-23' });
  assert.equal(r.ok, true);
  const q = db.calls.find((c) => c.sql.startsWith('WITH old AS')).sql;
  for (const k of [2, 7, 28, 90]) assert.match(q, new RegExp(`abs\\(m\\.age_days - ${k}\\)`));
  assert.match(q, /min\(captured_on - age_days\) < \$1::date - 90/);
  assert.match(q, /rn_last > 1/);
  assert.deepEqual(db.calls.find((c) => c.sql.startsWith('WITH old AS')).params, ['2026-12-23']);
});

test('reads: channel readings, insights state, window data and recent Reels return { ok } shapes', async () => {
  const db = fakeDb();
  const store = makeSocialMetricsStore({ dbClient: db.client, warn: () => {} });
  await store.upsertReading(reading);
  const c = await store.readingsForChannel('reliq-north', { since: '2026-09-01' });
  assert.equal(c.ok, true);
  assert.equal(c.readings.length, 1);
  const s = await store.insightsStates({ channelSlug: 'reliq-north' });
  assert.deepEqual(s, { ok: true, states: [] });
  const w = await store.windowData({ windowStart: '2026-11-25' });
  assert.deepEqual(Object.keys(w).sort(), ['baseline', 'earliest', 'latest', 'ok']);
  const p = await store.reelsSince({ since: new Date('2026-12-09T00:00:00Z') });
  assert.deepEqual(p, { ok: true, reels: [] });
  const d2 = db.calls.filter((x) => x.sql.startsWith('SELECT DISTINCT ON (publication_id)'));
  assert.equal(d2.length, 3, 'latest, window-start and earliest readings');
  assert.ok(d2.every((x) => /outcome <> 'gone'/.test(x.sql)));
  const two = await store.dayTwoReadings({ since: '2026-12-09' });
  assert.deepEqual(two, { ok: true, readings: [] });
  assert.match(db.calls.at(-1).sql, /WHERE age_days = 2 AND outcome <> 'gone' AND captured_on >= \$1::date/);
  assert.equal((await store.dayTwoReadings({ since: 'soon' })).ok, false);
});

test('house pattern: a dead database degrades to { ok:false } with one warning, never a throw', async () => {
  const warns = [];
  const store = makeSocialMetricsStore({ dbClient: fakeDb({ fail: true }).client, warn: (m) => warns.push(m) });
  assert.equal((await store.upsertReading(reading)).ok, false);
  assert.equal((await store.dueReels({ since: new Date() })).ok, false);
  assert.equal((await store.windowData({ windowStart: '2026-12-01' })).ok, false);
  assert.equal(warns.length, 1);
  assert.throws(() => makeSocialMetricsStore({}), /dbClient/);
});

test('report mode: ensure:false never runs DDL (the weekly report reads inside a READ ONLY transaction)', async () => {
  const db = fakeDb();
  const store = makeSocialMetricsStore({ dbClient: db.client, warn: () => {}, ensure: false });
  await store.windowData({ windowStart: '2026-12-01' });
  assert.equal(db.calls.filter((c) => c.sql.startsWith('CREATE')).length, 0);
});
