// #132 Phase 2 — social store additions (spec D1-D3, D7, D8, D12; EARS S2-3,
// S2-4, S2-10, S2-11, S2-13, S2-18). QA rows 3, 4, 10, 11, 13, 18.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const PAGE = '114550268199751';
const T0 = new Date('2026-12-20T10:00:00Z');
const mk = (opts = {}) => {
  const db = makeSocialFakeDb();
  let now = opts.now || T0;
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => now });
  return { db, store, setNow: (d) => { now = d; } };
};
const pub = { channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE, sourceKind: 'clip', sourceVideoId: 'vid1', options: { shadow: false } };

test('schema: publications gains published_at (additive ALTER, IF NOT EXISTS)', async () => {
  const { db, store } = mk();
  await store.ensureSchema();
  assert.ok(db.calls.some((c) => /^ALTER TABLE publications ADD COLUMN IF NOT EXISTS published_at timestamptz/.test(c.sql)));
});

test('S2-3: upsertAccount stores one row per (platform, external_id); reconnect updates, never duplicates', async () => {
  const { db, store } = mk();
  const a = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, displayName: 'Reliq North', accountType: 'page', tokenEnc: 'enc-1', scopes: ['pages_manage_posts', 'pages_show_list'], connectedBy: 'owner@x' });
  assert.equal(a.ok, true);
  const b = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, displayName: 'Reliq North 2', accountType: 'page', tokenEnc: 'enc-2', scopes: ['pages_manage_posts'], connectedBy: 'owner@x' });
  assert.equal(b.account.id, a.account.id);
  assert.equal(db.tables.social_accounts.length, 1);
  const row = db.tables.social_accounts[0];
  assert.equal(row.token_enc, 'enc-2');
  assert.equal(row.display_name, 'Reliq North 2');
  assert.equal(row.status, 'connected');
  assert.deepEqual(row.scopes, ['pages_manage_posts']);
  assert.equal(row.token_rev, 1);
});

test('S2-3: listAccounts never returns token material', async () => {
  const { store } = mk();
  await store.upsertAccount({ platform: 'facebook', externalId: PAGE, displayName: 'Reliq North', tokenEnc: 'secret-enc' });
  const r = await store.listAccounts();
  assert.equal(r.ok, true);
  assert.equal(r.accounts.length, 1);
  assert.ok(!('token_enc' in r.accounts[0]));
  assert.ok(!JSON.stringify(r).includes('secret-enc'));
  const t = await store.getAccountToken(r.accounts[0].id);
  assert.equal(t.account.token_enc, 'secret-enc');
});

test('S2-3 / D2: linkDestinations sets social_account_id on matching (platform, account_ref) rows only', async () => {
  const { db, store } = mk();
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  await store.seedDestination({ channelSlug: 'money-rulebook', platform: 'facebook', accountRef: '1077306835630491' });
  const a = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, tokenEnc: 'e' });
  const l = await store.linkDestinations({ platform: 'facebook', accountRef: PAGE, accountId: a.account.id });
  assert.deepEqual(l.linked, ['quotequarry']);
  const d = await store.destinationsWithAccounts('quotequarry');
  assert.equal(d.destinations[0].social_account_id, a.account.id);
  assert.equal(d.destinations[0].account_status, 'connected');
  assert.equal(db.tables.channel_destinations.find((x) => x.channel_slug === 'money-rulebook').social_account_id, null);
});

test('D3: setDestinationEnabled flips the switch and records who', async () => {
  const { store } = mk();
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  const r = await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'facebook', enabled: true, updatedBy: 'owner@x' });
  assert.equal(r.ok, true);
  assert.equal(r.destination.enabled, true);
  const d = await store.destinationsWithAccounts('quotequarry');
  assert.equal(d.destinations[0].enabled, true);
  assert.equal(d.destinations[0].updated_by, 'owner@x');
  const missing = await store.setDestinationEnabled({ channelSlug: 'nope', platform: 'facebook', enabled: true });
  assert.equal(missing.ok, false);
  assert.equal(missing.error, 'not_found');
});

test('S2-10: markUploading saves the handle once; a second handle for the same row is refused', async () => {
  const { db, store } = mk();
  const e = await store.enqueuePublication(pub);
  const id = e.publication.id;
  const a = await store.markUploading(id, 'fbvid-1');
  assert.equal(a.ok, true);
  const row = db.tables.publications[0];
  assert.equal(row.status, 'uploading');
  assert.equal(row.external_handle, 'fbvid-1');
  const b = await store.markUploading(id, 'fbvid-2');
  assert.equal(b.ok, false);
  assert.equal(b.error, 'handle_already_set');
  assert.equal(row.external_handle, 'fbvid-1');
});

test('S2-11: claimDue re-takes stuck uploading/processing rows and waiting polls, clears next_attempt_at, counts attempts only for queued rows', async () => {
  const { db, store } = mk();
  await store.enqueuePublication({ ...pub, sourceVideoId: 'stuck' });
  await store.enqueuePublication({ ...pub, sourceVideoId: 'poll' });
  await store.enqueuePublication({ ...pub, sourceVideoId: 'active' });
  const [stuck, poll, active] = db.tables.publications;
  Object.assign(stuck, { status: 'uploading', external_handle: 'h1', attempts: 1, updated_at: new Date(T0 - 31 * 60_000) });
  Object.assign(poll, { status: 'processing', external_handle: 'h2', attempts: 1, next_attempt_at: new Date(T0 - 1000), updated_at: new Date(T0 - 5 * 60_000) });
  Object.assign(active, { status: 'processing', external_handle: null, attempts: 1, next_attempt_at: null, updated_at: new Date(T0 - 5 * 60_000) });
  const r = await store.claimDue({ limit: 10 });
  assert.deepEqual(r.claimed.map((x) => x.source_video_id).sort(), ['poll', 'stuck']);
  assert.equal(stuck.attempts, 1, 'a resume is not a new attempt');
  assert.equal(poll.next_attempt_at, null);
  assert.equal(stuck.status, 'processing');
  assert.equal(active.status, 'processing', 'a row another run is working on is left alone');
});

test('S2-13: countPostedOnDay counts published_at inside the UTC day plus rows in flight at Meta, never the row itself', async () => {
  const { db, store } = mk();
  for (const v of ['a', 'b', 'c', 'd', 'e']) await store.enqueuePublication({ ...pub, sourceVideoId: v });
  const [a, b, c, d, e] = db.tables.publications;
  a.published_at = new Date('2026-12-20T03:00:00Z'); a.status = 'published';
  b.published_at = new Date('2026-12-19T23:59:00Z'); b.status = 'published'; // yesterday
  Object.assign(c, { status: 'processing', external_handle: 'h', updated_at: T0 }); // in flight
  Object.assign(d, { status: 'processing', external_handle: null }); // merely claimed — not at Meta
  const dayStart = new Date('2026-12-20T00:00:00Z');
  const dayEnd = new Date('2026-12-21T00:00:00Z');
  const r = await store.countPostedOnDay({ platform: 'facebook', accountRef: PAGE, dayStart, dayEnd, excludeId: e.id });
  assert.equal(r.ok, true);
  assert.equal(r.count, 2);
  const self = await store.countPostedOnDay({ platform: 'facebook', accountRef: PAGE, dayStart, dayEnd, excludeId: c.id });
  assert.equal(self.count, 1);
  const other = await store.countPostedOnDay({ platform: 'facebook', accountRef: 'other', dayStart, dayEnd, excludeId: e.id });
  assert.equal(other.count, 0);
});

test('finishPublication: published sets published_at once; attemptsDelta refunds an attempt (never below 0)', async () => {
  const { db, store, setNow } = mk();
  const e = await store.enqueuePublication(pub);
  const row = db.tables.publications[0];
  row.attempts = 1;
  await store.finishPublication(e.publication.id, { status: 'queued', attemptsDelta: -1, nextAttemptAt: new Date(T0.getTime() + 60_000) });
  assert.equal(row.attempts, 0);
  await store.finishPublication(e.publication.id, { status: 'queued', attemptsDelta: -1 });
  assert.equal(row.attempts, 0);
  await store.finishPublication(e.publication.id, { status: 'published', permalink: 'https://www.facebook.com/reel/1' });
  assert.equal(row.published_at.toISOString(), T0.toISOString());
  setNow(new Date(T0.getTime() + 3_600_000));
  await store.finishPublication(e.publication.id, { status: 'published' });
  assert.equal(row.published_at.toISOString(), T0.toISOString(), 'first publish time is kept');
});

test('enqueuePublication: accepts held + a reason (D4 doc rows); refuses any other initial status', async () => {
  const { db, store } = mk();
  const r = await store.enqueuePublication({ ...pub, sourceKind: 'doc', status: 'held', lastErrorClass: 'kind_not_published' });
  assert.equal(r.ok, true);
  assert.equal(db.tables.publications[0].status, 'held');
  assert.equal(db.tables.publications[0].last_error_class, 'kind_not_published');
  const bad = await store.enqueuePublication({ ...pub, sourceVideoId: 'x', status: 'published' });
  assert.equal(bad.ok, false);
});

test('S2-15 / S2-4: holdAccountRows holds only that account\'s queued rows; releaseAuthHolds puts auth holds back', async () => {
  const { db, store } = mk();
  await store.enqueuePublication({ ...pub, sourceVideoId: 'q1', socialAccountId: 'acc-1' });
  await store.enqueuePublication({ ...pub, sourceVideoId: 'q2', socialAccountId: 'acc-2' });
  await store.enqueuePublication({ ...pub, sourceVideoId: 'p1', socialAccountId: 'acc-1' });
  db.tables.publications[2].status = 'published';
  const h = await store.holdAccountRows('acc-1', 'auth');
  assert.equal(h.held, 1);
  assert.equal(db.tables.publications[0].status, 'held');
  assert.equal(db.tables.publications[0].last_error_class, 'auth');
  assert.equal(db.tables.publications[1].status, 'queued');
  assert.equal(db.tables.publications[2].status, 'published');
  const r = await store.releaseAuthHolds('acc-1');
  assert.equal(r.released, 1);
  assert.equal(db.tables.publications[0].status, 'queued');
  assert.equal(db.tables.publications[0].last_error_class, null);
});

test('S2-4: setAccountStatus / revokeMetaAccounts — revoke wipes token_enc for every Meta account', async () => {
  const { db, store } = mk();
  const a = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, tokenEnc: 'e1' });
  await store.upsertAccount({ platform: 'instagram', externalId: 'ig1', tokenEnc: null });
  await store.setAccountStatus(a.account.id, { status: 'needs_relogin', lastError: 'auth (190)' });
  assert.equal(db.tables.social_accounts[0].status, 'needs_relogin');
  const r = await store.revokeMetaAccounts({ reason: 'disconnected by owner' });
  assert.deepEqual(r.revoked.length, 2);
  for (const acc of db.tables.social_accounts) { assert.equal(acc.status, 'revoked'); assert.equal(acc.token_enc, null); }
});

test('S2-18: cancel only queued rows, retry only failed rows; both report not_allowed otherwise', async () => {
  const { db, store } = mk();
  await store.enqueuePublication({ ...pub, sourceVideoId: 'q' });
  await store.enqueuePublication({ ...pub, sourceVideoId: 'f' });
  const [q, f] = db.tables.publications;
  Object.assign(f, { status: 'failed', attempts: 3, last_error_class: 'retryable', last_error: 'boom' });
  assert.equal((await store.cancelPublication(q.id)).ok, true);
  assert.equal(q.status, 'cancelled');
  assert.equal(q.last_error_class, 'cancelled_by_user');
  assert.equal((await store.cancelPublication(f.id)).error, 'not_allowed');
  assert.equal((await store.retryPublication(q.id)).error, 'not_allowed');
  assert.equal((await store.retryPublication(f.id)).ok, true);
  assert.deepEqual([f.status, f.attempts, f.last_error_class, f.last_error], ['queued', 0, null, null]);
  const g = await store.getPublication(f.id);
  assert.equal(g.publication.channel_slug, 'quotequarry');
  assert.equal((await store.getPublication('missing')).error, 'not_found');
});

test('review #5/#13: in-flight rows count only for 24 h; failed/cancelled rows that reached Meta count too; published rows only by published_at', async () => {
  const { db, store } = mk();
  for (const v of ['old', 'failed', 'cancelled', 'x']) await store.enqueuePublication({ ...pub, sourceVideoId: v });
  const [old, failed, cancelled, x] = db.tables.publications;
  Object.assign(old, { status: 'processing', external_handle: 'h1', updated_at: new Date(T0 - 25 * 3_600_000) });
  Object.assign(failed, { status: 'failed', external_handle: 'h2', updated_at: new Date(T0 - 3_600_000) });
  Object.assign(cancelled, { status: 'cancelled', external_handle: null, updated_at: T0 });
  const day = { platform: 'facebook', accountRef: PAGE, dayStart: new Date('2026-12-20T00:00:00Z'), dayEnd: new Date('2026-12-21T00:00:00Z'), excludeId: x.id };
  assert.equal((await store.countPostedOnDay(day)).count, 1, 'only the failed-after-Meta row (the 25 h old one has aged out; no-handle cancel never reached Meta)');
});

test('review #13: a row Meta already has can no longer be cancelled', async () => {
  const { db, store } = mk();
  await store.enqueuePublication(pub);
  const r = db.tables.publications[0];
  r.external_handle = 'h';
  assert.equal((await store.cancelPublication(r.id)).error, 'not_allowed');
  assert.equal(r.status, 'queued');
});

test('review #9: Retry restarts the 3-day clock (scheduled_for = now)', async () => {
  const { db, store } = mk();
  await store.enqueuePublication({ ...pub, scheduledFor: new Date('2026-12-01T00:00:00Z') });
  const r = db.tables.publications[0];
  r.status = 'failed';
  await store.retryPublication(r.id);
  assert.equal(new Date(r.scheduled_for).toISOString(), T0.toISOString());
});

test('review #2/#12: releaseHeld puts back only real rows held for the given reasons, filtered by channel/platform', async () => {
  const { db, store } = mk();
  await store.enqueuePublication({ ...pub, sourceVideoId: 'a', status: 'held', lastErrorClass: 'switched_off' });
  await store.enqueuePublication({ ...pub, sourceVideoId: 'b', status: 'held', lastErrorClass: 'paused' });
  await store.enqueuePublication({ ...pub, sourceVideoId: 'c', status: 'held', lastErrorClass: 'kind_not_published' });
  await store.enqueuePublication({ ...pub, sourceVideoId: 'd', status: 'held', lastErrorClass: 'switched_off', options: { shadow: true } });
  await store.enqueuePublication({ ...pub, sourceVideoId: 'e', channelSlug: 'other', status: 'held', lastErrorClass: 'switched_off' });
  const r = await store.releaseHeld({ classes: ['switched_off'], channelSlug: 'quotequarry', platform: 'facebook' });
  assert.equal(r.released, 1);
  const st = Object.fromEntries(db.tables.publications.map((p) => [p.source_video_id, p.status]));
  assert.deepEqual(st, { a: 'queued', b: 'held', c: 'held', d: 'held', e: 'held' });
  assert.equal((await store.releaseHeld({ classes: ['paused'] })).released, 1);
  assert.equal((await store.releaseHeld({ classes: [] })).ok, false);
});

test('review #3: claimDue returns the oldest post first even though Postgres RETURNING order is arbitrary', async () => {
  const { store } = mk();
  await store.enqueuePublication({ ...pub, sourceVideoId: 'newer', scheduledFor: new Date(T0 - 1000) });
  await store.enqueuePublication({ ...pub, sourceVideoId: 'older', scheduledFor: new Date(T0 - 9000) });
  const c = await store.claimDue({ limit: 10 });
  assert.deepEqual(c.claimed.map((r) => r.source_video_id), ['older', 'newer']);
});

test('review #7: markUploading stores the clip hash with the handle', async () => {
  const { db, store } = mk();
  await store.enqueuePublication(pub);
  await store.markUploading(db.tables.publications[0].id, 'h', 'abc123');
  assert.equal(db.tables.publications[0].content_hash, 'abc123');
});
