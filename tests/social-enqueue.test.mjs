// #132 Phase 1 — fail-open enqueue (spec D3/D4/D5; EARS S1-1..S1-4). QA rows 1-5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enqueueSafe, enqueueForVideo, socialMode, destinationTargets, archiveAssetFor } from '../lib/social/enqueue.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const SHADOW = { SOCIAL_V2: 'shadow' };
const quiet = { log: () => {}, warn: () => {} };
const fbAndIg = () => ({ fbPageId: '114550268199751', igHandle: 'quotequarry8' });
const at = new Date('2026-12-14T10:00:00Z');

function storeOn(db) { return makeSocialStore({ dbClient: db.client, warn: () => {} }); }

test('S1-4: SOCIAL_V2 unset or off → no DB calls at all', async () => {
  let storeAsked = 0;
  for (const env of [{}, { SOCIAL_V2: 'off' }, { SOCIAL_V2: 'banana' }]) {
    const r = await enqueueSafe({ slug: 'quotequarry', videoId: 'v1' }, { ...quiet, env, getStore: async () => { storeAsked++; return null; }, destinationsFor: fbAndIg });
    assert.equal(r.skipped, 'off');
  }
  assert.equal(storeAsked, 0);
  assert.equal(socialMode({}), 'off');
  assert.equal(socialMode({ SOCIAL_V2: ' Shadow ' }), 'shadow');
});

test('S1-1: a recorded Short → one queued shadow row per destination, with archive asset + dedupe key', async () => {
  const db = makeSocialFakeDb();
  const r = await enqueueSafe(
    { slug: 'quotequarry', videoId: 'mmuXdgKKxi0', kind: 'short', title: 'Integration', description: 'line', archived: true, jobId: 'job-1' },
    { ...quiet, env: SHADOW, getStore: async () => storeOn(db), destinationsFor: fbAndIg, now: () => at },
  );
  assert.equal(r.ok, true);
  assert.equal(r.created, 2);
  const rows = db.tables.publications;
  assert.deepEqual(rows.map((x) => x.dedupe_key).sort(), ['facebook:114550268199751:mmuXdgKKxi0:default', 'instagram:quotequarry8:mmuXdgKKxi0:default']);
  for (const row of rows) {
    assert.equal(row.status, 'queued');
    assert.deepEqual(row.options, { shadow: true });
    assert.deepEqual(row.source_asset, { tag: 'archive-2026-12', name: 'mmuXdgKKxi0.mp4' });
    assert.equal(row.source_video_id, 'mmuXdgKKxi0');
    assert.equal(row.job_id, 'job-1');
    assert.equal(row.caption, 'Integration\n\nline');
  }
  assert.equal(db.tables.channel_destinations.length, 2, 'destinations seeded (disabled)');
  assert.ok(db.tables.channel_destinations.every((d) => d.enabled === false));
});

test('S1-1: no destinations → no rows; a doc that was not archived → source_asset null', async () => {
  const db = makeSocialFakeDb();
  const none = await enqueueSafe({ slug: 'yt-bot', videoId: 'v' }, { ...quiet, env: SHADOW, getStore: async () => storeOn(db), destinationsFor: () => ({}) });
  assert.equal(none.skipped, 'no_destinations');
  assert.equal(db.calls.length, 0);
  await enqueueSafe({ slug: 'quotequarry', videoId: 'doc1', kind: 'doc', archived: false }, { ...quiet, env: SHADOW, getStore: async () => storeOn(db), destinationsFor: () => ({ fbPageId: '1' }) });
  assert.equal(db.tables.publications[0].source_asset, null);
  assert.equal(db.tables.publications[0].source_kind, 'doc');
});

test('S1-2: enqueueing the same video twice keeps one row per destination', async () => {
  const db = makeSocialFakeDb();
  const deps = { ...quiet, env: SHADOW, getStore: async () => storeOn(db), destinationsFor: fbAndIg };
  const a = await enqueueSafe({ slug: 'quotequarry', videoId: 'v1' }, deps);
  const b = await enqueueSafe({ slug: 'quotequarry', videoId: 'v1' }, deps);
  assert.deepEqual([a.created, a.existing], [2, 0]);
  assert.deepEqual([b.created, b.existing], [0, 2]);
  assert.equal(b.ok, true);
  assert.equal(db.tables.publications.length, 2);
});

test('S1-3: dead DB, throwing store, missing store and a hung DB all return normally', async () => {
  const warns = [];
  const deps = { log: () => {}, warn: (m) => warns.push(m), env: SHADOW, destinationsFor: fbAndIg };
  const dead = await enqueueSafe({ slug: 'quotequarry', videoId: 'v' }, { ...deps, getStore: async () => makeSocialStore({ dbClient: makeSocialFakeDb({ fail: true }).client, warn: (m) => warns.push(m) }) });
  assert.equal(dead.ok, false);
  const throwing = await enqueueSafe({ slug: 'quotequarry', videoId: 'v' }, { ...deps, getStore: async () => { throw new Error('boom'); } });
  assert.equal(throwing.ok, false);
  const missing = await enqueueSafe({ slug: 'quotequarry', videoId: 'v' }, { ...deps, getStore: async () => null });
  assert.equal(missing.error, 'db_unavailable');
  const t0 = Date.now();
  const hung = await enqueueSafe({ slug: 'quotequarry', videoId: 'v' }, { ...deps, timeoutMs: 200, getStore: async () => makeSocialStore({ dbClient: makeSocialFakeDb({ hang: true }).client }) });
  assert.equal(hung.error, 'timeout');
  assert.ok(Date.now() - t0 < 2000, 'bounded wait');
  const storeWarns = warns.filter((w) => w.startsWith('[social-store]'));
  assert.equal(storeWarns.length, 1, 'one store warn per error class');
});

test('helpers: destination mapping and archive asset name', () => {
  assert.deepEqual(destinationTargets({ fbPageId: 1, igHandle: 'h', tiktokHandle: 't', threadsHandle: 'x' }).map((t) => t.platform), ['facebook', 'instagram', 'tiktok']);
  assert.deepEqual(archiveAssetFor('abc', at), { tag: 'archive-2026-12', name: 'abc.mp4' });
});

test('input guard: missing slug/videoId → ok:false, no store', async () => {
  let asked = 0;
  const r = await enqueueForVideo({ slug: 'quotequarry' }, { env: SHADOW, destinationsFor: fbAndIg, getStore: async () => { asked++; } });
  assert.equal(r.ok, false);
  assert.equal(asked, 0);
});
