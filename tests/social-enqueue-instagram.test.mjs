// #132 Phase 3 — enqueue for Instagram in SOCIAL_V2=live (spec D2, D4; EARS S3-2). QA row 2.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enqueueSafe } from '../lib/social/enqueue.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const LIVE = { SOCIAL_V2: 'live' };
const SHADOW = { SOCIAL_V2: 'shadow' };
const quiet = { log: () => {}, warn: () => {} };
const PAGE = '114550268199751';
const IG = '17841400000000001';
const AT = new Date('2026-12-22T02:00:00Z');
const PUBLISH_AT = '2026-12-22T22:35:00.000Z';

/** quotequarry: Facebook Page (channel list) + its Instagram account (database only). */
async function setup({ igEnabled = true, igStatus = 'connected', fbEnabled = true, seedIg = true } = {}) {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => AT });
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  const page = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, accountType: 'page', tokenEnc: 'e' });
  await store.linkDestinations({ platform: 'facebook', accountRef: PAGE, accountId: page.account.id });
  const ig = await store.upsertAccount({ platform: 'instagram', externalId: IG, handle: 'quotequarry8', displayName: '@quotequarry8', accountType: 'ig_business', parentAccountId: page.account.id });
  if (seedIg) await store.seedInstagramDestinations();
  if (igStatus !== 'connected') await store.setAccountStatus(ig.account.id, { status: igStatus });
  if (fbEnabled) await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'facebook', enabled: true });
  if (igEnabled && seedIg) await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'instagram', enabled: true });
  const deps = { ...quiet, getStore: async () => store, destinationsFor: () => ({ fbPageId: PAGE }), now: () => AT };
  return { db, store, deps, igId: ig.account.id };
}
const igRows = (db) => db.tables.publications.filter((p) => p.platform === 'instagram');

test('S3-2: live + Instagram switched on + connected + a clip → one REAL instagram row at the YouTube go-public time, linked to the IG account', async () => {
  const { db, deps, igId } = await setup();
  const r = await enqueueSafe({ slug: 'quotequarry', videoId: 'clip1', kind: 'clip', title: 'T', archived: true, publishAt: PUBLISH_AT }, { ...deps, env: LIVE });
  assert.equal(r.ok, true);
  assert.equal(r.live, 2, 'Facebook and Instagram');
  const rows = igRows(db);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].options, { shadow: false });
  assert.equal(rows[0].account_ref, IG);
  assert.equal(rows[0].social_account_id, igId);
  assert.equal(new Date(rows[0].scheduled_for).toISOString(), PUBLISH_AT);
  assert.deepEqual(rows[0].source_asset, { tag: 'archive-2026-12', name: 'clip1.mp4' });
});

test('S3-2: re-enqueueing keeps one instagram row', async () => {
  const { db, deps } = await setup();
  const input = { slug: 'quotequarry', videoId: 's1', kind: 'short', archived: true, publishAt: PUBLISH_AT };
  await enqueueSafe(input, { ...deps, env: LIVE });
  const again = await enqueueSafe(input, { ...deps, env: LIVE });
  assert.equal(again.existing, 2);
  assert.equal(igRows(db).length, 1);
});

for (const [name, opts] of [['switch off', { igEnabled: false }], ['account needs relogin', { igStatus: 'needs_relogin' }]]) {
  test(`S3-2: live but Instagram ${name} → a shadow instagram row, as for Facebook in Phase 2`, async () => {
    const { db, deps } = await setup(opts);
    const r = await enqueueSafe({ slug: 'quotequarry', videoId: 'c', kind: 'clip', archived: true, publishAt: PUBLISH_AT }, { ...deps, env: LIVE });
    assert.equal(r.ok, true);
    assert.equal(r.live, 1, 'Facebook only');
    assert.deepEqual(igRows(db)[0].options, { shadow: true });
  });
}

test('S3-2: no Instagram destination in the database → no instagram row (Facebook unchanged)', async () => {
  const { db, deps } = await setup({ seedIg: false });
  await enqueueSafe({ slug: 'quotequarry', videoId: 'c', kind: 'clip', archived: true }, { ...deps, env: LIVE });
  assert.equal(igRows(db).length, 0);
  assert.equal(db.tables.publications.length, 1);
});

test('S3-2: a documentary is held kind_not_published for Instagram too — never postable', async () => {
  const { db, deps } = await setup();
  await enqueueSafe({ slug: 'quotequarry', videoId: 'doc1', kind: 'doc' }, { ...deps, env: LIVE });
  const row = igRows(db)[0];
  assert.equal(row.status, 'held');
  assert.equal(row.last_error_class, 'kind_not_published');
});

test('S3-2: shadow mode is exactly Phase 1/2 — channel-list destinations only, no instagram row, no account lookup', async () => {
  const { db, deps } = await setup();
  const before = db.calls.length;
  await enqueueSafe({ slug: 'quotequarry', videoId: 'c', kind: 'clip', archived: true, publishAt: PUBLISH_AT }, { ...deps, env: SHADOW });
  assert.ok(!db.calls.slice(before).some((c) => /social_accounts/.test(c.sql)));
  assert.equal(igRows(db).length, 0);
  assert.equal(db.tables.publications.length, 1);
});

test('S3-2: live with no channel-list destination but an Instagram one in the database → still enqueued', async () => {
  const { db, store, deps } = await setup();
  await enqueueSafe({ slug: 'quotequarry', videoId: 'c', kind: 'clip', archived: true }, { ...deps, destinationsFor: () => ({}), env: LIVE, getStore: async () => store });
  assert.deepEqual(db.tables.publications.map((p) => p.platform), ['instagram'], 'Instagram comes from the database; Facebook still only from the channel list (Phase 2 unchanged)');
});
