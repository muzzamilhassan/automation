// #132 Phase 3 — the Distribution card for Instagram (spec D3; EARS S3-10). QA row 10.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { handlePublicationsGet, handlePublicationAction, handleDestinationToggle, shapePublications, reasonFor } from '../studio/lib/social/publications-view.mjs';
import { makeSocialStore } from '../studio/lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const PAGE = '114550268199751';
const IG = '17841400000000001';
const owner = { email: 'o@x', role: 'owner' };
const staff = { email: 's@x', role: 'staff' };
const client = { email: 'c@x', role: 'client' };
const canAccess = async (u, slug) => u.role !== 'client' || slug === 'their-channel';

async function world({ igStatus = 'connected' } = {}) {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  const page = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, accountType: 'page', displayName: 'Reliq North', tokenEnc: 'e' });
  await store.linkDestinations({ platform: 'facebook', accountRef: PAGE, accountId: page.account.id });
  const ig = await store.upsertAccount({ platform: 'instagram', externalId: IG, handle: 'quotequarry8', displayName: '@quotequarry8', accountType: 'ig_business', parentAccountId: page.account.id });
  await store.seedInstagramDestinations();
  if (igStatus !== 'connected') await store.setAccountStatus(ig.account.id, { status: igStatus });
  const add = (v, o = {}) => store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'instagram', accountRef: IG, sourceKind: 'clip', sourceVideoId: v, socialAccountId: ig.account.id, options: { shadow: false }, ...o });
  const row = (v) => db.tables.publications.find((p) => p.source_video_id === v);
  const audits = [];
  return { db, store, add, row, audits, audit: async (...a) => { audits.push(a); }, getStore: async () => store };
}
const igDest = (w) => w.db.tables.channel_destinations.find((d) => d.platform === 'instagram');

test('S3-10: GET shows the Instagram destination with its @account next to Facebook', async () => {
  const w = await world();
  const o = await handlePublicationsGet({ user: owner, slug: 'quotequarry', canAccess, getStore: w.getStore });
  const ig = o.body.destinations.find((d) => d.platform === 'instagram');
  assert.deepEqual(ig, { platform: 'instagram', platformLabel: 'Instagram', enabled: false, linked: true, accountName: '@quotequarry8', accountStatus: 'connected' });
});

test('S3-10: only the owner flips "Post to Instagram"; it is audited', async () => {
  const w = await world();
  const body = { slug: 'quotequarry', platform: 'instagram', enabled: true };
  assert.equal((await handleDestinationToggle({ user: staff, body, getStore: w.getStore, audit: w.audit })).status, 403);
  assert.equal((await handleDestinationToggle({ user: client, body, getStore: w.getStore, audit: w.audit })).status, 403);
  assert.equal(igDest(w).enabled, false);
  const on = await handleDestinationToggle({ user: owner, body, getStore: w.getStore, audit: w.audit });
  assert.equal(on.status, 200);
  assert.equal(igDest(w).enabled, true);
  assert.equal(igDest(w).updated_by, 'o@x');
  assert.deepEqual(w.audits.map((a) => [a[1], a[2]]), [['social.switch', 'quotequarry instagram on']]);
});

test('S3-10: switching Instagram ON needs a connected account (409 in Instagram words); OFF always works', async () => {
  const w = await world({ igStatus: 'needs_relogin' });
  const on = await handleDestinationToggle({ user: owner, body: { slug: 'quotequarry', platform: 'instagram', enabled: true }, getStore: w.getStore, audit: w.audit });
  assert.equal(on.status, 409);
  assert.match(on.body.error, /Instagram account is not connected/);
  assert.match(on.body.error, /Connect Facebook/);
  assert.equal((await handleDestinationToggle({ user: owner, body: { slug: 'quotequarry', platform: 'instagram', enabled: false }, getStore: w.getStore, audit: w.audit })).status, 200);
});

test('S3-10: there is no switch for a platform that cannot post yet (TikTok → 400)', async () => {
  const w = await world();
  const r = await handleDestinationToggle({ user: owner, body: { slug: 'quotequarry', platform: 'tiktok', enabled: true }, getStore: w.getStore, audit: w.audit });
  assert.equal(r.status, 400);
});

test('S3-10: owner and staff can Cancel and Retry Instagram rows; a client cannot; all audited', async () => {
  const w = await world();
  await w.add('q'); await w.add('f');
  Object.assign(w.row('f'), { status: 'failed', attempts: 4 });
  assert.equal((await handlePublicationAction({ user: staff, body: { id: w.row('q').id, action: 'cancel' }, canAccess, getStore: w.getStore, audit: w.audit })).status, 200);
  assert.equal((await handlePublicationAction({ user: owner, body: { id: w.row('f').id, action: 'retry' }, canAccess, getStore: w.getStore, audit: w.audit })).status, 200);
  assert.equal((await handlePublicationAction({ user: client, body: { id: w.row('f').id, action: 'cancel' }, canAccess, getStore: w.getStore, audit: w.audit })).status, 403);
  assert.equal(w.row('q').status, 'cancelled');
  assert.equal(w.row('f').status, 'queued');
  assert.deepEqual(w.audits.map((a) => a[2]), ['quotequarry instagram q', 'quotequarry instagram f']);
});

test('S3-10: a client sees only their own channel', async () => {
  const w = await world();
  const r = await handlePublicationsGet({ user: client, slug: 'quotequarry', canAccess, getStore: w.getStore });
  assert.equal(r.status, 403);
});

test('S3-9 / S3-10: Instagram rows get Instagram words; quota has a plain reason; Facebook wording is unchanged', () => {
  const [ig] = shapePublications([{ id: '1', platform: 'instagram', status: 'held', last_error_class: 'auth', options: { shadow: false } }]);
  assert.match(ig.reason, /^Instagram needs reconnecting/);
  assert.equal(reasonFor('terminal_media', 'instagram'), 'Instagram refused this video');
  assert.match(reasonFor('quota', 'instagram'), /posting limit/);
  assert.match(reasonFor('daily_limit', 'instagram'), /account already had a Reel today/);
  assert.equal(reasonFor('auth'), 'Facebook needs reconnecting');
  assert.equal(reasonFor('auth', 'facebook'), 'Facebook needs reconnecting');
  assert.equal(reasonFor('terminal_media', 'facebook'), 'Facebook refused this video');
});

test('S3-10: the Distribution card shows the owner switch for Instagram as well as Facebook', () => {
  const src = fs.readFileSync(new URL('../studio/components/DistributionPanel.js', import.meta.url), 'utf8');
  assert.match(src, /SWITCHABLE = \['facebook', 'instagram'\]/);
  assert.match(src, /canManage && SWITCHABLE\.includes\(d\.platform\)/);
});
