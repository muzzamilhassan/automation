// #132 Phase 1 — publisher worker (spec D6; EARS S1-5, S1-6, S1-8). QA rows 6, 7, 9.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPublisher, ADAPTERS, MAX_ATTEMPTS } from '../social-publisher.mjs';
import dryrun from '../lib/social/adapters/dryrun.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = { channelSlug: 'quotequarry', platform: 'facebook', accountRef: '114550268199751', sourceKind: 'short', options: { shadow: true } };

test('S1-5: every platform maps to the dry-run adapter in Phase 1', () => {
  assert.deepEqual(Object.keys(ADAPTERS).sort(), ['facebook', 'instagram', 'tiktok']);
  for (const a of Object.values(ADAPTERS)) assert.equal(a, dryrun);
});

test('S1-5: no Phase 1 social module contains a publishing endpoint', () => {
  const files = ['social-publisher.mjs', 'lib/social/enqueue.mjs', 'lib/social/adapters/dryrun.mjs', 'studio/lib/social/social-store.mjs', 'studio/lib/social/social-vault.mjs'];
  const banned = /graph(-video)?\.facebook\.com|rupload\.facebook\.com|GRAPH_BASE|open\.tiktokapis\.com|\/video_reels|media_publish|fetch\(/;
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!banned.test(src), `${f} must not reach a platform in Phase 1`);
  }
});

test('S1-6: processes only claimed rows, one attempt each, shadow rows end held/shadow', async () => {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  await store.enqueuePublication({ ...base, sourceVideoId: 'v1' });
  await store.enqueuePublication({ ...base, sourceVideoId: 'v2', platform: 'instagram', accountRef: 'quotequarry8' });
  await store.enqueuePublication({ ...base, sourceVideoId: 'future', scheduledFor: new Date(Date.now() + 86_400_000) });
  const r = await runPublisher({ store, log: () => {} });
  assert.equal(r.ok, true);
  assert.equal(r.claimed, 2);
  assert.equal(r.processed, 2);
  assert.deepEqual(r.byStatus, { held: 2 });
  assert.equal(db.tables.publication_attempts.length, 2);
  assert.ok(db.tables.publication_attempts.every((a) => a.phase === 'dryrun' && a.error_class === 'shadow'));
  const byVid = Object.fromEntries(db.tables.publications.map((p) => [p.source_video_id, p]));
  assert.equal(byVid.v1.status, 'held');
  assert.equal(byVid.v1.last_error_class, 'shadow');
  assert.equal(byVid.future.status, 'queued', 'not due → untouched');
  const again = await runPublisher({ store, log: () => {} });
  assert.equal(again.claimed, 0, 'a second run never re-processes');
});

test('adapter crash → row goes back to the queue with a delay, error redacted, run continues', async () => {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  await store.enqueuePublication({ ...base, sourceVideoId: 'v1' });
  await store.enqueuePublication({ ...base, sourceVideoId: 'v2' });
  const boom = { process: async (p) => { if (p.source_video_id === 'v1') throw new Error('upload failed access_token=EAAsecret' + 'q'.repeat(30)); return dryrun.process(p); } };
  const r = await runPublisher({ store, adapters: { facebook: boom }, log: () => {} });
  assert.equal(r.processed, 2);
  const v1 = db.tables.publications.find((p) => p.source_video_id === 'v1');
  assert.equal(v1.status, 'queued');
  assert.equal(v1.last_error_class, 'adapter_error');
  assert.ok(v1.next_attempt_at instanceof Date && v1.next_attempt_at > new Date());
  assert.ok(!/EAAsecret/.test(v1.last_error) && !/EAAsecret/.test(db.tables.publication_attempts[0].detail));
});

test('adapter that always crashes → failed after MAX_ATTEMPTS, never an endless loop', async () => {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  await store.enqueuePublication({ ...base, sourceVideoId: 'v1' });
  const boom = { process: async () => { throw new Error('always'); } };
  const row = () => db.tables.publications[0];
  for (let i = 1; i <= MAX_ATTEMPTS; i++) {
    row().next_attempt_at = null; // make it due again
    await runPublisher({ store, adapters: { facebook: boom }, log: () => {} });
    assert.equal(row().status, i < MAX_ATTEMPTS ? 'queued' : 'failed', `after attempt ${i}`);
  }
  assert.match(row().last_error, /gave up after 3 attempts/);
});

test('no database / claim failure → returns cleanly, nothing processed', async () => {
  const lines = [];
  assert.equal((await runPublisher({ store: null, log: (m) => lines.push(m) })).error, 'db_unavailable');
  const dead = makeSocialStore({ dbClient: makeSocialFakeDb({ fail: true }).client, warn: () => {} });
  const r = await runPublisher({ store: dead, log: (m) => lines.push(m) });
  assert.equal(r.ok, false);
  assert.equal(r.processed, 0);
});
