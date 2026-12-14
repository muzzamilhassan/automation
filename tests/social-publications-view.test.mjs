// #132 Phase 1 — Distribution read view (spec D8, EARS S1-9). QA row 10.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handlePublicationsGet, shapePublications } from '../studio/lib/social/publications-view.mjs';
import { makeSocialStore } from '../studio/lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const owner = { email: 'o@x', role: 'owner' };
const client = { email: 'c@x', role: 'client' };
// access rule stand-in: owner sees all, client only 'their-channel'
const canAccess = async (u, slug) => u.role !== 'client' || slug === 'their-channel';

async function seededStore() {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  for (const slug of ['quotequarry', 'their-channel']) {
    await store.enqueuePublication({ channelSlug: slug, platform: 'facebook', accountRef: '1', sourceKind: 'short', sourceVideoId: `v-${slug}`, options: { shadow: true } });
  }
  return store;
}

test('S1-9: signed out → 401', async () => {
  const r = await handlePublicationsGet({ user: null, slug: 'quotequarry', canAccess, getStore: async () => null });
  assert.equal(r.status, 401);
});

test('S1-9: bad slug → 400; channel the client does not own → 403', async () => {
  assert.equal((await handlePublicationsGet({ user: owner, slug: '../etc', canAccess, getStore: async () => null })).status, 400);
  assert.equal((await handlePublicationsGet({ user: client, slug: 'quotequarry', canAccess, getStore: async () => null })).status, 403);
});

test('S1-9: owner sees the channel rows; client sees only their own channel', async () => {
  const store = await seededStore();
  const o = await handlePublicationsGet({ user: owner, slug: 'quotequarry', canAccess, getStore: async () => store });
  assert.equal(o.status, 200);
  assert.deepEqual(o.body.publications.map((p) => p.sourceVideoId), ['v-quotequarry']);
  const c = await handlePublicationsGet({ user: client, slug: 'their-channel', canAccess, getStore: async () => store });
  assert.equal(c.status, 200);
  assert.deepEqual(c.body.publications.map((p) => p.sourceVideoId), ['v-their-channel']);
});

test('S1-9: no DB / dead DB → honest "not available", never a crash', async () => {
  const none = await handlePublicationsGet({ user: owner, slug: 'quotequarry', canAccess, getStore: async () => null });
  assert.equal(none.body.available, false);
  const dead = makeSocialStore({ dbClient: makeSocialFakeDb({ fail: true }).client, warn: () => {} });
  const d = await handlePublicationsGet({ user: owner, slug: 'quotequarry', canAccess, getStore: async () => dead });
  assert.equal(d.status, 200);
  assert.equal(d.body.ok, false);
  assert.match(d.body.error, /Can't read/);
});

test('shape: shadow rows are labelled honestly; only whitelisted fields; https permalinks only', () => {
  const [held, queued, pub] = shapePublications([
    { id: 'a', platform: 'facebook', status: 'held', last_error_class: 'shadow', options: { shadow: true }, account_ref: '1', caption: 'c' },
    { id: 'b', platform: 'instagram', status: 'queued', options: { shadow: true } },
    { id: 'c', platform: 'facebook', status: 'published', options: {}, permalink: 'javascript:alert(1)' },
  ]);
  assert.equal(held.statusLabel, 'Shadow — not posted');
  assert.equal(queued.statusLabel, 'Shadow — queued');
  assert.equal(pub.statusLabel, 'Published');
  assert.equal(pub.permalink, null);
  assert.ok(!('caption' in held) && !('account_ref' in held) && !('options' in held));
});
