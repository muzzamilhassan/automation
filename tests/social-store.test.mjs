// #132 Phase 1 — social store (spec D1/D5/D6; EARS S1-1, S1-2, S1-6, S1-8). QA rows 3, 7, 9.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSocialStore, publicationDedupeKey, redactSecrets } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const base = { channelSlug: 'quotequarry', platform: 'facebook', accountRef: '114550268199751', sourceKind: 'short', sourceVideoId: 'abc123XYZ' };

test('schema: creates the four tables once, with IF NOT EXISTS', async () => {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  await store.enqueuePublication(base);
  await store.enqueuePublication({ ...base, platform: 'instagram', accountRef: 'quotequarry8' });
  const ddl = db.calls.filter((c) => c.sql.startsWith('CREATE TABLE'));
  assert.deepEqual(ddl.map((c) => c.sql.match(/CREATE TABLE IF NOT EXISTS (\w+)/)[1]).sort(), ['channel_destinations', 'publication_attempts', 'publications', 'social_accounts']);
});

test('S1-1: enqueue writes a queued row with the dedupe key platform:account:video:variant', async () => {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  const r = await store.enqueuePublication({ ...base, sourceAsset: { tag: 'archive-2026-12', name: 'abc123XYZ.mp4' }, options: { shadow: true } });
  assert.equal(r.ok, true);
  assert.equal(r.created, true);
  assert.equal(r.publication.status, 'queued');
  assert.equal(r.publication.dedupe_key, 'facebook:114550268199751:abc123XYZ:default');
  assert.deepEqual(r.publication.source_asset, { tag: 'archive-2026-12', name: 'abc123XYZ.mp4' });
  assert.deepEqual(r.publication.options, { shadow: true });
  assert.equal(publicationDedupeKey({ platform: 'instagram', accountRef: 'h', sourceVideoId: 'v' }), 'instagram:h:v:default');
});

test('S1-2: the same video twice → one row, second call reports the existing row', async () => {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  const a = await store.enqueuePublication(base);
  const b = await store.enqueuePublication(base);
  assert.equal(a.created, true);
  assert.equal(b.ok, true);
  assert.equal(b.created, false);
  assert.equal(b.existing.id, a.publication.id);
  assert.equal(db.tables.publications.length, 1);
});

test('validation: bad input is refused without throwing', async () => {
  const store = makeSocialStore({ dbClient: makeSocialFakeDb().client, warn: () => {} });
  for (const bad of [{ ...base, platform: 'myspace' }, { ...base, sourceKind: 'reel' }, { ...base, accountRef: '' }, { ...base, sourceVideoId: '' }, { ...base, channelSlug: '' }]) {
    const r = await store.enqueuePublication(bad);
    assert.equal(r.ok, false);
  }
});

test('S1-6: claimDue takes only queued+due rows, atomically (SKIP LOCKED), and never twice', async () => {
  const db = makeSocialFakeDb();
  const t0 = new Date('2026-12-14T10:00:00Z');
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => t0 });
  await store.enqueuePublication(base);
  await store.enqueuePublication({ ...base, sourceVideoId: 'later', scheduledFor: new Date('2026-12-15T00:00:00Z') });
  const first = await store.claimDue({ limit: 10 });
  assert.equal(first.ok, true);
  assert.deepEqual(first.claimed.map((r) => r.source_video_id), ['abc123XYZ'], 'future-scheduled row is not due');
  assert.equal(first.claimed[0].status, 'processing');
  assert.equal(first.claimed[0].attempts, 1);
  const second = await store.claimDue({ limit: 10 });
  assert.deepEqual(second.claimed, [], 'an already-claimed row is never claimed again');
  assert.ok(db.calls.some((c) => /FOR UPDATE SKIP LOCKED/.test(c.sql)));
});

test('attempts + finish: one attempt row, terminal status, redacted error text', async () => {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  const { publication } = await store.enqueuePublication(base);
  const leak = 'POST https://rupload.facebook.com/video-upload/v25.0/123 failed: access_token=EAAsecret' + 'z'.repeat(30) + ' Authorization: OAuth EAAsecretTOKEN123456789012345';
  assert.equal((await store.recordAttempt({ publicationId: publication.id, phase: 'dryrun', errorClass: 'shadow', detail: leak })).ok, true);
  const fin = await store.finishPublication(publication.id, { status: 'held', lastErrorClass: 'shadow', lastError: leak });
  assert.equal(fin.ok, true);
  const att = db.tables.publication_attempts;
  assert.equal(att.length, 1);
  for (const stored of [att[0].detail, db.tables.publications[0].last_error]) {
    assert.ok(!/EAAsecret/.test(stored), 'token leaked: ' + stored);
    assert.ok(!/rupload\.facebook\.com/.test(stored), 'upload URL leaked: ' + stored);
  }
  assert.equal(db.tables.publications[0].status, 'held');
});

test('S1-8: redactSecrets covers query tokens, headers, raw tokens, upload URLs and JSON fields', () => {
  const s = redactSecrets('x access_token=abc&y=1 Bearer act.ABCDEFGHIJKLMNOPQRSTUV EAABBBBBBBBBBBBBBBBBBBBBBBBB https://open-upload.tiktokapis.com/upload/?id=9 {"refresh_token":"rft.zzzzzzzzzzzzzzzzzzzz"}', 1000);
  assert.ok(!/abc&/.test(s) && !/act\.ABC/.test(s) && !/EAAB/.test(s) && !/tiktokapis\.com\/upload/.test(s) && !/rft\.zzz/.test(s), s);
});

test('S1-3 (store level): dead DB → { ok:false } on every call, ONE warn per error class, no throw', async () => {
  const warns = [];
  const store = makeSocialStore({ dbClient: makeSocialFakeDb({ fail: true }).client, warn: (m) => warns.push(m) });
  for (let i = 0; i < 3; i++) {
    assert.equal((await store.enqueuePublication(base)).ok, false);
    assert.equal((await store.claimDue()).ok, false);
    assert.equal((await store.listForChannel('quotequarry')).ok, false);
  }
  assert.equal(warns.length, 1);
  assert.match(warns[0], /connection/);
});

test('destinations: seed is idempotent, disabled, no account; list returns them', async () => {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  assert.equal((await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: '114550268199751' })).created, true);
  assert.equal((await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: '114550268199751' })).created, false);
  const l = await store.listDestinations('quotequarry');
  assert.equal(l.destinations.length, 1);
  assert.equal(l.destinations[0].enabled, false);
  assert.equal(l.destinations[0].social_account_id, null);
});

test('listForChannel: newest first, bounded limit, only that channel', async () => {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  await store.enqueuePublication(base);
  await store.enqueuePublication({ ...base, sourceVideoId: 'second' });
  await store.enqueuePublication({ ...base, channelSlug: 'money-rulebook', accountRef: '1077306835630491' });
  const r = await store.listForChannel('quotequarry', { limit: 500 });
  assert.deepEqual(r.publications.map((p) => p.source_video_id), ['second', 'abc123XYZ']);
  assert.equal(db.calls.at(-1).params[1], 100, 'limit capped at 100');
});
