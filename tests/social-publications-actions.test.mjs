// #132 Phase 2 — Distribution card data + controls (spec D3, D12; EARS S2-18,
// S2-19). QA rows 18, 19.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handlePublicationsGet, handlePublicationAction, handleDestinationToggle, shapePublications, reasonFor } from '../studio/lib/social/publications-view.mjs';
import { makeSocialStore } from '../studio/lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const PAGE = '114550268199751';
const owner = { email: 'o@x', role: 'owner' };
const staff = { email: 's@x', role: 'staff' };
const client = { email: 'c@x', role: 'client' };
const canAccess = async (u, slug) => u.role !== 'client' || slug === 'their-channel';

async function world({ connect = true } = {}) {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  let accountId = null;
  if (connect) {
    const a = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, accountType: 'page', displayName: 'Reliq North', tokenEnc: 'e' });
    accountId = a.account.id;
    await store.linkDestinations({ platform: 'facebook', accountRef: PAGE, accountId });
  }
  const add = (v, o = {}) => store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE, sourceKind: 'clip', sourceVideoId: v, socialAccountId: accountId, options: { shadow: false }, ...o });
  const row = (v) => db.tables.publications.find((p) => p.source_video_id === v);
  const audits = [];
  const audit = async (...a) => { audits.push(a); };
  return { db, store, add, row, audits, audit, getStore: async () => store };
}

test('S2-19: plain-words status + reason for every class; scheduled time and next try exposed', () => {
  const [q, posting, failed, held, cancelled, waiting] = shapePublications([
    { id: '1', platform: 'facebook', status: 'queued', options: { shadow: false }, scheduled_for: new Date('2026-12-20T22:35:00Z') },
    { id: '2', platform: 'facebook', status: 'uploading', options: { shadow: false } },
    { id: '3', platform: 'facebook', status: 'failed', options: { shadow: false }, last_error_class: 'terminal_media', last_error: 'Meta 400 error 100/1363040: Video aspect ratio not supported' },
    { id: '4', platform: 'facebook', status: 'held', options: { shadow: false }, last_error_class: 'kind_not_published' },
    { id: '5', platform: 'facebook', status: 'cancelled', options: { shadow: false }, last_error_class: 'stale_backlog' },
    { id: '6', platform: 'facebook', status: 'queued', options: { shadow: false }, last_error_class: 'daily_limit', next_attempt_at: new Date('2026-12-21T22:35:00Z') },
  ]);
  assert.equal(q.statusLabel, 'Queued');
  assert.equal(q.scheduledFor, '2026-12-20T22:35:00.000Z');
  assert.equal(posting.statusLabel, 'Posting');
  assert.equal(failed.statusLabel, 'Failed');
  assert.match(failed.reason, /Facebook refused this video: .*aspect ratio/);
  assert.equal(held.reason, 'Documentaries stay on YouTube');
  assert.match(cancelled.reason, /not posted within 3 days/);
  assert.match(waiting.reason, /already had a Reel today/);
  assert.equal(waiting.nextAttemptAt, '2026-12-21T22:35:00.000Z');
  assert.equal(q.canCancel, true);
  assert.equal(failed.canRetry, true);
  assert.equal(held.canCancel || held.canRetry, false);
  for (const cls of ['shadow', 'switched_off', 'auth', 'account_disconnected', 'cancelled_by_user', 'no_adapter', 'retryable', 'rate_limited', 'adapter_error']) {
    assert.ok(reasonFor(cls).length > 5, cls);
  }
});

test('S2-19: shadow rows keep Phase 1 wording and never offer controls', () => {
  const [s] = shapePublications([{ id: 'x', platform: 'facebook', status: 'queued', options: { shadow: true } }]);
  assert.equal(s.statusLabel, 'Shadow — queued');
  assert.equal(s.canCancel, false);
});

test('S2-18/19: GET adds the Page switch, the connection and what this user may do', async () => {
  const w = await world();
  const o = await handlePublicationsGet({ user: owner, slug: 'quotequarry', canAccess, getStore: w.getStore });
  assert.deepEqual(o.body.permissions, { canAct: true, canManage: true });
  assert.deepEqual(o.body.destinations, [{ platform: 'facebook', platformLabel: 'Facebook', enabled: false, linked: true, accountName: 'Reliq North', accountStatus: 'connected' }]);
  assert.deepEqual(o.body.connection, { facebook: { status: 'connected', pages: 1, pageList: [{ name: 'Reliq North', status: 'connected' }] } });
  const s = await handlePublicationsGet({ user: staff, slug: 'quotequarry', canAccess, getStore: w.getStore });
  assert.deepEqual(s.body.permissions, { canAct: true, canManage: false });
  assert.equal(s.body.connection, undefined, 'connection details are owner-only');
  const c = await handlePublicationsGet({ user: client, slug: 'their-channel', canAccess, getStore: w.getStore });
  assert.deepEqual(c.body.permissions, { canAct: false, canManage: false });
});

test('S2-18: owner and staff can cancel a queued row and retry a failed one; audited', async () => {
  const w = await world();
  await w.add('q'); await w.add('f');
  Object.assign(w.row('f'), { status: 'failed', attempts: 3 });
  for (const [user, id, action] of [[owner, w.row('q').id, 'cancel'], [staff, w.row('f').id, 'retry']]) {
    const r = await handlePublicationAction({ user, body: { id, action }, canAccess, getStore: w.getStore, audit: w.audit });
    assert.equal(r.status, 200, `${user.role} ${action}`);
  }
  assert.equal(w.row('q').status, 'cancelled');
  assert.equal(w.row('f').status, 'queued');
  assert.deepEqual(w.audits.map((a) => [a[0], a[1]]), [['o@x', 'social.cancel'], ['s@x', 'social.retry']]);
});

test('S2-18: clients, signed-out users, wrong states, shadow rows and bad input are refused; nothing audited', async () => {
  const w = await world();
  await w.add('q'); await w.add('sh', { options: { shadow: true } });
  const q = w.row('q').id;
  const cases = [
    [null, { id: q, action: 'cancel' }, 401],
    [client, { id: q, action: 'cancel' }, 403],
    [owner, { id: q, action: 'retry' }, 409],
    [owner, { id: w.row('sh').id, action: 'cancel' }, 409],
    [owner, { id: q, action: 'delete' }, 400],
    [owner, { id: 'nope', action: 'cancel' }, 404],
  ];
  for (const [user, body, status] of cases) {
    const r = await handlePublicationAction({ user, body, canAccess, getStore: w.getStore, audit: w.audit });
    assert.equal(r.status, status, JSON.stringify(body));
  }
  assert.equal(w.row('q').status, 'queued');
  assert.equal(w.audits.length, 0);
});

test('D3 / S2-18: only the owner flips the Post to Facebook switch; audited', async () => {
  const w = await world();
  assert.equal((await handleDestinationToggle({ user: staff, body: { slug: 'quotequarry', platform: 'facebook', enabled: true }, getStore: w.getStore, audit: w.audit })).status, 403);
  assert.equal((await handleDestinationToggle({ user: null, body: {}, getStore: w.getStore, audit: w.audit })).status, 401);
  const on = await handleDestinationToggle({ user: owner, body: { slug: 'quotequarry', platform: 'facebook', enabled: true }, getStore: w.getStore, audit: w.audit });
  assert.equal(on.status, 200);
  assert.equal(w.db.tables.channel_destinations[0].enabled, true);
  assert.equal(w.db.tables.channel_destinations[0].updated_by, 'o@x');
  const off = await handleDestinationToggle({ user: owner, body: { slug: 'quotequarry', platform: 'facebook', enabled: false }, getStore: w.getStore, audit: w.audit });
  assert.equal(off.status, 200);
  assert.deepEqual(w.audits.map((a) => a[1]), ['social.switch', 'social.switch']);
  assert.match(w.audits[0][2], /quotequarry facebook on/);
});

test('D3: switching ON needs a connected linked Page (409 otherwise); switching OFF always works; bad input → 400', async () => {
  const w = await world({ connect: false });
  const on = await handleDestinationToggle({ user: owner, body: { slug: 'quotequarry', platform: 'facebook', enabled: true }, getStore: w.getStore, audit: w.audit });
  assert.equal(on.status, 409);
  assert.match(on.body.error, /Connect Facebook first/);
  assert.equal((await handleDestinationToggle({ user: owner, body: { slug: 'quotequarry', platform: 'facebook', enabled: false }, getStore: w.getStore, audit: w.audit })).status, 200);
  for (const body of [{ slug: '../x', platform: 'facebook', enabled: true }, { slug: 'quotequarry', platform: 'myspace', enabled: true }, { slug: 'quotequarry', platform: 'facebook', enabled: 'yes' }]) {
    assert.equal((await handleDestinationToggle({ user: owner, body, getStore: w.getStore, audit: w.audit })).status, 400);
  }
  assert.equal((await handleDestinationToggle({ user: owner, body: { slug: 'nochannel', platform: 'facebook', enabled: false }, getStore: w.getStore, audit: w.audit })).status, 404);
});

test('review #12: switching ON re-queues this Page\'s posts held while it was off (only those)', async () => {
  const w = await world();
  await w.add('held1', { status: 'held', lastErrorClass: 'switched_off' });
  await w.add('doc1', { sourceKind: 'doc', status: 'held', lastErrorClass: 'kind_not_published' });
  const r = await handleDestinationToggle({ user: owner, body: { slug: 'quotequarry', platform: 'facebook', enabled: true }, getStore: w.getStore, audit: w.audit });
  assert.equal(r.body.released, 1);
  assert.equal(w.row('held1').status, 'queued');
  assert.equal(w.row('doc1').status, 'held');
  assert.match(w.audits[0][2], /1 held post\(s\) re-queued/);
});

test('review #13: no Cancel button once Facebook has the video', () => {
  const [p] = shapePublications([{ id: '1', platform: 'facebook', status: 'queued', options: { shadow: false }, external_handle: 'h' }]);
  assert.equal(p.canCancel, false);
});
