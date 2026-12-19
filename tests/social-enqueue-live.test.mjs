// #132 Phase 2 — enqueue in SOCIAL_V2=live (spec D4, D6; EARS S2-5, S2-6, S2-7). QA rows 5, 6, 7.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enqueueSafe, socialMode, SOCIAL_V2_MODES } from '../lib/social/enqueue.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const LIVE = { SOCIAL_V2: 'live' };
const SHADOW = { SOCIAL_V2: 'shadow' };
const quiet = { log: () => {}, warn: () => {} };
const PAGE = '114550268199751';
const fbOnly = () => ({ fbPageId: PAGE });
const AT = new Date('2026-12-20T02:00:00Z');
const PUBLISH_AT = '2026-12-20T22:35:00.000Z';

async function setup({ enabled = true, connected = true, linked = true } = {}) {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => AT });
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  const acc = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, tokenEnc: 'e', displayName: 'Reliq North' });
  if (linked) await store.linkDestinations({ platform: 'facebook', accountRef: PAGE, accountId: acc.account.id });
  if (!connected) await store.setAccountStatus(acc.account.id, { status: 'needs_relogin' });
  if (enabled) await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'facebook', enabled: true });
  return { db, store, accountId: acc.account.id, deps: { ...quiet, getStore: async () => store, destinationsFor: fbOnly, now: () => AT } };
}

test('modes: live is accepted; anything else still means off', () => {
  assert.deepEqual(SOCIAL_V2_MODES, ['off', 'shadow', 'live']);
  assert.equal(socialMode({ SOCIAL_V2: 'LIVE' }), 'live');
  assert.equal(socialMode({ SOCIAL_V2: 'post-everything' }), 'off');
});

test('S2-5: live + enabled + connected + a clip → a REAL row, scheduled at the YouTube go-public time, linked to the account', async () => {
  const { db, deps, accountId } = await setup();
  const r = await enqueueSafe({ slug: 'quotequarry', videoId: 'clip1', kind: 'clip', title: 'T', archived: true, publishAt: PUBLISH_AT }, { ...deps, env: LIVE });
  assert.equal(r.ok, true);
  assert.equal(r.live, 1);
  const row = db.tables.publications[0];
  assert.deepEqual(row.options, { shadow: false });
  assert.equal(row.status, 'queued');
  assert.equal(new Date(row.scheduled_for).toISOString(), PUBLISH_AT);
  assert.equal(row.social_account_id, accountId);
  assert.deepEqual(row.source_asset, { tag: 'archive-2026-12', name: 'clip1.mp4' });
});

test('S2-5: a Short qualifies too; no publishAt (or a bad one) → scheduled now', async () => {
  const { db, deps } = await setup();
  await enqueueSafe({ slug: 'quotequarry', videoId: 's1', kind: 'short', archived: true }, { ...deps, env: LIVE });
  await enqueueSafe({ slug: 'quotequarry', videoId: 's2', kind: 'short', archived: true, publishAt: 'not a date' }, { ...deps, env: LIVE });
  for (const row of db.tables.publications) {
    assert.deepEqual(row.options, { shadow: false });
    assert.equal(new Date(row.scheduled_for).toISOString(), AT.toISOString());
  }
});

for (const [name, opts] of [['switch off', { enabled: false }], ['account needs relogin', { connected: false }], ['no linked account', { linked: false }]]) {
  test(`S2-5: live but ${name} → shadow row, exactly as Phase 1`, async () => {
    const { db, deps } = await setup(opts);
    const r = await enqueueSafe({ slug: 'quotequarry', videoId: 'c', kind: 'clip', archived: true, publishAt: PUBLISH_AT }, { ...deps, env: LIVE });
    assert.equal(r.ok, true);
    assert.equal(r.live, 0);
    const row = db.tables.publications[0];
    assert.deepEqual(row.options, { shadow: true });
    assert.equal(row.scheduled_for ?? null, null);
    assert.equal(row.social_account_id ?? null, null);
  });
}

test('S2-6: live + a documentary → held kind_not_published, never postable (even with the switch on)', async () => {
  const { db, deps } = await setup();
  const r = await enqueueSafe({ slug: 'quotequarry', videoId: 'doc1', kind: 'doc', archived: false }, { ...deps, env: LIVE });
  assert.equal(r.ok, true);
  const row = db.tables.publications[0];
  assert.equal(row.status, 'held');
  assert.equal(row.last_error_class, 'kind_not_published');
  assert.deepEqual(row.options, { shadow: false });
});

test('S2-7: shadow mode makes exactly the Phase 1 calls — no account lookup, shadow rows, no schedule', async () => {
  const { db, deps } = await setup();
  const before = db.calls.length;
  await enqueueSafe({ slug: 'quotequarry', videoId: 'c', kind: 'clip', archived: true, publishAt: PUBLISH_AT }, { ...deps, env: SHADOW });
  const sqls = db.calls.slice(before).map((c) => c.sql.split(' ').slice(0, 3).join(' '));
  assert.ok(!db.calls.slice(before).some((c) => /social_accounts/.test(c.sql)), 'no account lookup in shadow mode');
  assert.deepEqual(sqls, ['INSERT INTO channel_destinations', 'INSERT INTO publications', 'SELECT id, dedupe_key,']);
  assert.deepEqual(db.tables.publications[0].options, { shadow: true });
});

test('S2-5: re-enqueueing in live keeps one row (mutex unchanged)', async () => {
  const { db, deps } = await setup();
  const input = { slug: 'quotequarry', videoId: 'c', kind: 'clip', archived: true, publishAt: PUBLISH_AT };
  await enqueueSafe(input, { ...deps, env: LIVE });
  const again = await enqueueSafe(input, { ...deps, env: LIVE });
  assert.equal(again.existing, 1);
  assert.equal(db.tables.publications.length, 1);
});

test('S1-3 holds in live: a dead DB never throws and logs one warning', async () => {
  const warns = [];
  const r = await enqueueSafe({ slug: 'quotequarry', videoId: 'v', kind: 'clip' }, {
    log: () => {}, warn: (m) => warns.push(m), env: LIVE, destinationsFor: fbOnly,
    getStore: async () => makeSocialStore({ dbClient: makeSocialFakeDb({ fail: true }).client, warn: (m) => warns.push(m) }),
  });
  assert.equal(r.ok, false);
  assert.ok(warns.some((w) => /YouTube unaffected/.test(w)));
});
