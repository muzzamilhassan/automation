// #132 Phase 3 — social store additions for Instagram (spec D1, D2, D7;
// EARS S3-1, S3-4). QA rows 1, 4.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const PAGE = '114550268199751';
const IG = '17841400000000001';
const T0 = new Date('2026-12-22T10:00:00Z');
const mk = () => {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => T0 });
  return { db, store };
};

/** A channel with its Facebook destination linked to a Page that has an Instagram account. */
async function connected({ db, store }, { slug = 'quotequarry', page = PAGE, ig = IG, handle = 'quotequarry8' } = {}) {
  await store.seedDestination({ channelSlug: slug, platform: 'facebook', accountRef: page });
  const p = await store.upsertAccount({ platform: 'facebook', externalId: page, accountType: 'page', tokenEnc: 'enc' });
  await store.linkDestinations({ platform: 'facebook', accountRef: page, accountId: p.account.id });
  const i = ig ? await store.upsertAccount({ platform: 'instagram', externalId: ig, handle, displayName: `@${handle}`, accountType: 'ig_business', parentAccountId: p.account.id }) : null;
  return { pageId: p.account.id, igId: i && i.account.id };
}

test('S3-1: seedInstagramDestinations adds one disabled instagram destination per channel whose Page has an Instagram account, linked to the IG row', async () => {
  const w = mk();
  const a = await connected(w);
  await connected(w, { slug: 'money-rulebook', page: '1077306835630491', ig: null }); // Page without Instagram
  const r = await w.store.seedInstagramDestinations();
  assert.equal(r.ok, true);
  assert.equal(r.created, 1);
  const ig = w.db.tables.channel_destinations.filter((d) => d.platform === 'instagram');
  assert.equal(ig.length, 1);
  assert.equal(ig[0].channel_slug, 'quotequarry');
  assert.equal(ig[0].account_ref, IG);
  assert.equal(ig[0].social_account_id, a.igId);
  assert.equal(ig[0].enabled, false);
});

test('S3-1: seeding again never duplicates and never switches a destination on or off', async () => {
  const w = mk();
  await connected(w);
  await w.store.seedInstagramDestinations();
  await w.store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'instagram', enabled: true });
  const r = await w.store.seedInstagramDestinations();
  assert.equal(r.created, 0);
  const ig = w.db.tables.channel_destinations.filter((d) => d.platform === 'instagram');
  assert.equal(ig.length, 1);
  assert.equal(ig[0].enabled, true, 'the owner\'s switch is kept');
});

test('S3-1: if the Page\'s Instagram account changed, the destination follows it and is switched off', async () => {
  const w = mk();
  const a = await connected(w);
  await w.store.seedInstagramDestinations();
  await w.store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'instagram', enabled: true });
  w.db.tables.social_accounts = w.db.tables.social_accounts.filter((x) => x.id !== a.igId);
  const n = await w.store.upsertAccount({ platform: 'instagram', externalId: '17841400000000999', handle: 'new', accountType: 'ig_business', parentAccountId: a.pageId });
  await w.store.seedInstagramDestinations();
  const ig = w.db.tables.channel_destinations.filter((d) => d.platform === 'instagram');
  assert.equal(ig.length, 1);
  assert.equal(ig[0].account_ref, '17841400000000999');
  assert.equal(ig[0].social_account_id, n.account.id);
  assert.equal(ig[0].enabled, false, 'a switch set for another account never carries over');
});

test('getAccount returns the account (with its parent) and never token material', async () => {
  const w = mk();
  const a = await connected(w);
  const r = await w.store.getAccount(a.igId);
  assert.equal(r.ok, true);
  assert.equal(r.account.parent_account_id, a.pageId);
  assert.equal(r.account.platform, 'instagram');
  assert.equal(r.account.status, 'connected');
  assert.ok(!('token_enc' in r.account));
  assert.equal((await w.store.getAccount('00000000-0000-0000-0000-00000000dead')).error, 'not_found');
});

test('S3-4: replaceHandle swaps an expired container for one fresh one and records the old one; only from the expected handle', async () => {
  const w = mk();
  const e = await w.store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'instagram', accountRef: IG, sourceKind: 'clip', sourceVideoId: 'v1', options: { shadow: false } });
  const id = e.publication.id;
  assert.equal((await w.store.markUploading(id, 'c-old', 'h1')).ok, true);
  assert.equal((await w.store.replaceHandle(id, 'c-other', 'c-new')).error, 'handle_changed', 'a stale caller never overwrites');
  const r = await w.store.replaceHandle(id, 'c-old', 'c-new', 'h2');
  assert.equal(r.ok, true);
  const row = w.db.tables.publications[0];
  assert.equal(row.external_handle, 'c-new');
  assert.equal(row.status, 'uploading');
  assert.equal(row.content_hash, 'h2');
  assert.deepEqual(row.options, { shadow: false, replaced_handles: ['c-old'] });
});
