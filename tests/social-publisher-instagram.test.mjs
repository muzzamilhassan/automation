// #132 Phase 3 — the publisher with real Instagram rows (spec D1, D5, D7, D8,
// D10; EARS S3-5, S3-7, S3-9, S3-11). QA rows 5, 7, 9, 11.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runPublisher, DAILY_LIMIT, STALE_MS, makeAiLabel } from '../social-publisher.mjs';
import { containsSyntheticMediaFor } from '../lib/synthetic-media.mjs';
import { makeInstagramKeyResolver, probeInstagram, IG_KEY_SOURCE } from '../lib/social/instagram-keys.mjs';
import { makeInstagramAdapter } from '../lib/social/adapters/instagram.mjs';
import { makeFacebookAdapter } from '../lib/social/adapters/facebook.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';
import { makeFakeInstagram, makeFakeMeta, PAGE_TOKEN } from './fixtures/fake-meta.mjs';

const PAGE = '114550268199751';
const IG = '17841400000000001';
const T0 = new Date('2026-12-22T14:00:00Z');
const BYTES = Buffer.alloc(2048, 1);

async function world({ ig = makeFakeInstagram(), meta = makeFakeMeta(), token = { ok: true, token: PAGE_TOKEN }, igEnabled = true } = {}) {
  const db = makeSocialFakeDb();
  let clock = T0;
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => clock });
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  const page = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, accountType: 'page', tokenEnc: 'enc', displayName: 'Reliq North' });
  await store.linkDestinations({ platform: 'facebook', accountRef: PAGE, accountId: page.account.id });
  const igAcc = await store.upsertAccount({ platform: 'instagram', externalId: IG, handle: 'quotequarry8', accountType: 'ig_business', parentAccountId: page.account.id });
  await store.seedInstagramDestinations();
  await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'facebook', enabled: true });
  if (igEnabled) await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'instagram', enabled: true });
  const order = [];
  const instagram = makeInstagramAdapter({
    fetch: async (u, i) => { order.push('ig'); return ig.fetch(u, i); },
    getToken: async () => token,
    loadMedia: async () => ({ ok: true, bytes: BYTES, sha256: 'h' }),
    markUploading: (id, h, hash) => store.markUploading(id, h, hash),
    replaceHandle: (id, o, n, hash) => store.replaceHandle(id, o, n, hash),
    sleep: async () => {}, pollTries: 3, pollMs: 0,
  });
  const facebook = makeFacebookAdapter({
    fetch: async (u, i) => { order.push('fb'); return meta.fetch(u, i); },
    getPageToken: async () => ({ ok: true, token: PAGE_TOKEN }),
    loadMedia: async () => ({ ok: true, bytes: BYTES }),
    markUploading: (id, h, hash) => store.markUploading(id, h, hash),
    sleep: async () => {}, pollTries: 4, pollMs: 0,
  });
  const alerts = [];
  const run = (extra = {}) => runPublisher({ store, adapters: { facebook, instagram }, log: () => {}, now: () => clock, alert: async (f) => { alerts.push(f); }, mode: 'live', ...extra });
  const enqueue = (videoId, o = {}) => store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'instagram', accountRef: IG, sourceKind: 'clip', sourceVideoId: videoId, title: `T ${videoId}`, caption: `T ${videoId}\n\nbody`, socialAccountId: igAcc.account.id, options: { shadow: false }, scheduledFor: clock, sourceAsset: { tag: 'archive-2026-12', name: `${videoId}.mp4` }, ...o });
  const enqueueFb = (videoId) => store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE, sourceKind: 'clip', sourceVideoId: videoId, title: `T ${videoId}`, caption: 'x', socialAccountId: page.account.id, options: { shadow: false }, scheduledFor: clock });
  const row = (videoId, platform = 'instagram') => db.tables.publications.find((p) => p.source_video_id === videoId && p.platform === platform);
  return { db, store, ig, meta, run, enqueue, enqueueFb, row, alerts, order, igId: igAcc.account.id, pageId: page.account.id, setClock: (d) => { clock = d; } };
}

test('S3-5 end to end: a due real Instagram row is posted once — published, instagram.com permalink, published_at', async () => {
  const w = await world();
  await w.enqueue('c1');
  const r = await w.run();
  assert.equal(r.byStatus.published, 1);
  const p = w.row('c1');
  assert.equal(p.status, 'published');
  assert.match(p.permalink, /^https:\/\/www\.instagram\.com\//);
  assert.ok(p.external_post_id);
  assert.equal(w.ig.counts.published, 1);
});

test('S3-7: one Instagram Reel per account per UTC day — the second waits until 00:00 UTC, no attempt used', async () => {
  assert.equal(DAILY_LIMIT.instagram, 1);
  assert.equal(DAILY_LIMIT.facebook, 1);
  const w = await world();
  await w.enqueue('first');
  await w.enqueue('second');
  await w.run();
  assert.equal(w.row('first').status, 'published');
  const s = w.row('second');
  assert.equal(s.status, 'queued');
  assert.equal(s.last_error_class, 'daily_limit');
  assert.equal(s.next_attempt_at.toISOString(), '2026-12-23T00:00:00.000Z');
  assert.equal(s.attempts, 0);
  w.setClock(new Date('2026-12-23T00:00:00Z'));
  await w.run();
  assert.equal(w.row('second').status, 'published');
});

test('S3-7: a row 3 days stale is cancelled, not posted', async () => {
  const w = await world();
  await w.enqueue('old', { scheduledFor: new Date(T0.getTime() - STALE_MS - 60_000) });
  await w.run();
  assert.equal(w.row('old').status, 'cancelled');
  assert.equal(w.row('old').last_error_class, 'stale_backlog');
  assert.equal(w.ig.counts.create, 0);
});

test('S3-7: Instagram\'s publish-limit answer waits until the next UTC day without using an attempt; the same container is published then', async () => {
  const w = await world();
  await w.enqueue('c1');
  w.ig.failNext('publish', { status: 400, body: { error: { code: 9, error_subcode: 2207042, message: 'max posts reached' } } });
  await w.run();
  const p = w.row('c1');
  assert.equal(p.status, 'queued');
  assert.equal(p.last_error_class, 'quota');
  assert.equal(p.attempts, 0);
  assert.equal(p.next_attempt_at.toISOString(), '2026-12-23T00:00:00.000Z');
  w.setClock(new Date('2026-12-23T00:00:00Z'));
  await w.run();
  assert.equal(w.row('c1').status, 'published');
  assert.equal(w.ig.counts.create, 1, 'the same container');
});

test('D3: the Instagram switch off after queueing → held switched_off, nothing sent to Instagram', async () => {
  const w = await world({ igEnabled: false });
  await w.enqueue('c1');
  await w.run();
  assert.equal(w.row('c1').status, 'held');
  assert.equal(w.row('c1').last_error_class, 'switched_off');
  assert.equal(w.ig.seen.length, 0);
});

test('S3-9: an Instagram auth failure → the IG account needs_relogin, its rows held, ONE Instagram alert; the Facebook Page is untouched', async () => {
  const w = await world();
  for (const v of ['a', 'b']) await w.enqueue(v);
  w.ig.failNext('create', { status: 400, body: { error: { code: 190, message: 'Error validating access token' } } });
  await w.run();
  for (const v of ['a', 'b']) assert.equal(w.row(v).last_error_class, 'auth', v);
  const accs = w.db.tables.social_accounts;
  assert.equal(accs.find((a) => a.id === w.igId).status, 'needs_relogin');
  assert.equal(accs.find((a) => a.id === w.pageId).status, 'connected');
  assert.equal(w.alerts.length, 1);
  assert.match(w.alerts[0].title, /^Instagram needs reconnecting/);
  assert.match(w.alerts[0].recommended_action, /Reconnect Facebook/);
});

test('S3-11: a failing Instagram row never delays or blocks a Facebook row — Facebook goes first in the run and is posted', async () => {
  const w = await world();
  await w.enqueue('ig1', { scheduledFor: new Date(T0.getTime() - 60_000) }); // older: claimed first
  await w.enqueueFb('fb1');
  w.ig.failNext('create', { status: 500, body: { error: { code: 2, message: 'Service temporarily unavailable' } } });
  await w.run();
  assert.equal(w.row('fb1', 'facebook').status, 'published');
  assert.equal(w.row('ig1').status, 'queued');
  assert.equal(w.row('ig1').last_error_class, 'retryable');
  assert.equal(w.order[0], 'fb', 'Facebook rows are processed before Instagram rows');
});

test('S3-9: publisher log lines and rows never carry the token on an Instagram failure', async () => {
  const w = await world();
  await w.enqueue('c1');
  w.ig.failNext('create', { status: 500, body: { error: { message: `bad access_token=${PAGE_TOKEN}` } } });
  const lines = [];
  await w.run({ log: (m) => lines.push(m) });
  const text = lines.join('\n') + JSON.stringify(w.db.tables.publication_attempts) + JSON.stringify(w.db.tables.publications);
  assert.ok(!text.includes(PAGE_TOKEN));
});

test('a stuck Instagram upload is failed after 3 days with Instagram wording', async () => {
  const w = await world({ ig: makeFakeInstagram({ processingPolls: 1e9 }) });
  await w.enqueue('c1');
  await w.run();
  assert.equal(w.row('c1').status, 'processing');
  w.setClock(new Date(T0.getTime() + STALE_MS + 60_000));
  await w.run();
  assert.equal(w.row('c1').status, 'failed');
  assert.match(w.row('c1').last_error, /Instagram never confirmed this Reel within 3 days/);
});

// --------------------------------------------------------------- key resolver
async function keyWorld() {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  const user = await store.upsertAccount({ platform: 'facebook', externalId: '9001', accountType: 'user', tokenEnc: 'enc:user' });
  const page = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, accountType: 'page', tokenEnc: 'enc:page' });
  const ig = await store.upsertAccount({ platform: 'instagram', externalId: IG, accountType: 'ig_business', parentAccountId: page.account.id });
  const decrypt = (s) => (s ? { access_token: s.replace('enc:', 'tok-') } : null);
  return { db, store, decrypt, userId: user.account.id, pageId: page.account.id, igId: ig.account.id };
}

test('D1: the Instagram key comes from the parent Page (page) or the Facebook user (user); the IG row has no key of its own', async () => {
  const k = await keyWorld();
  const pub = { social_account_id: k.igId };
  assert.deepEqual(await makeInstagramKeyResolver({ store: k.store, decrypt: k.decrypt, source: 'page' })(pub), { ok: true, token: 'tok-page' });
  assert.deepEqual(await makeInstagramKeyResolver({ store: k.store, decrypt: k.decrypt, source: 'user' })(pub), { ok: true, token: 'tok-user' });
  assert.ok(['page', 'user'].includes(IG_KEY_SOURCE));
});

test('S3-9: key resolver — revoked → account_disconnected (no alert); needs_relogin / missing / undecryptable → auth', async () => {
  const k = await keyWorld();
  const r = (o = {}) => makeInstagramKeyResolver({ store: k.store, decrypt: k.decrypt, source: 'page', ...o })({ social_account_id: k.igId });
  await k.store.setAccountStatus(k.igId, { status: 'revoked' });
  assert.equal((await r()).errorClass, 'account_disconnected');
  await k.store.setAccountStatus(k.igId, { status: 'needs_relogin' });
  assert.equal((await r()).errorClass, 'auth');
  await k.store.setAccountStatus(k.igId, { status: 'connected' });
  assert.equal((await r({ decrypt: () => null })).errorClass, 'auth');
  await k.store.setAccountStatus(k.pageId, { status: 'needs_relogin' });
  assert.equal((await r()).errorClass, 'auth');
  assert.equal((await makeInstagramKeyResolver({ store: k.store, decrypt: k.decrypt })({ social_account_id: null })).errorClass, 'auth');
});

// ------------------------------------------------------------- step-B probe
test('step B probe: per IG account, tries a container with the Page key then the user key; never publishes; prints no token or container id', async () => {
  const k = await keyWorld();
  const seen = [];
  const fetch = async (url, init = {}) => {
    seen.push({ url: String(url), method: init.method, body: init.body });
    const body = JSON.parse(init.body || '{}');
    if (body.access_token === 'tok-page') return Response.json({ error: { code: 10, error_subcode: 2207050, message: `no ${body.access_token}` } }, { status: 400 });
    return Response.json({ id: '17999999999', uri: 'https://rupload.facebook.com/ig-api-upload/x/17999999999' });
  };
  const lines = [];
  const r = await probeInstagram({ store: k.store, decrypt: k.decrypt, fetch, log: (m) => lines.push(m) });
  assert.equal(r.ok, true);
  assert.deepEqual(r.results, [{ ig: IG, page: 'err 10/2207050', user: 'ok' }]);
  assert.ok(seen.every((s) => /\/media$/.test(s.url.split('?')[0]) && !/media_publish/.test(s.url)), 'container creation only');
  for (const s of seen) {
    const b = JSON.parse(s.body);
    assert.equal(b.media_type, 'REELS');
    assert.equal(b.upload_type, 'resumable');
  }
  const out = lines.join('\n');
  assert.match(out, new RegExp(`${IG}: page key: err 10/2207050`));
  assert.match(out, new RegExp(`${IG}: user key: ok`));
  for (const bad of ['tok-page', 'tok-user', '17999999999', 'rupload']) assert.ok(!out.includes(bad), bad);
});

test('S3-8 / owner decision 3: the "Made with AI" label follows the channel\'s YouTube setting (kit.syntheticMedia), cached per channel', () => {
  let reads = 0;
  const kits = { a: { syntheticMedia: true }, b: { syntheticMedia: false }, c: {} };
  const label = makeAiLabel({ resolveBrand: (slug) => { reads++; return kits[slug] || null; }, containsSyntheticMediaFor });
  assert.equal(label({ channel_slug: 'a' }), true);
  assert.equal(label({ channel_slug: 'b' }), false);
  assert.equal(label({ channel_slug: 'c' }), false);
  assert.equal(label({ channel_slug: 'unknown' }), false);
  assert.equal(label({ channel_slug: 'a' }), true);
  assert.equal(reads, 4);
  const broken = makeAiLabel({ resolveBrand: () => { throw new Error('bad registry'); }, containsSyntheticMediaFor });
  assert.equal(broken({ channel_slug: 'a' }), false);
});
