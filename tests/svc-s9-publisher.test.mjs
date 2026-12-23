// #132 public service S9 — the publisher for the OWNER's pipeline TikTok rows
// (spec D8, D9; EARS SVC-34, SVC-35). QA docs/qa/svc-s9-qa.md rows 10, 13, 18.
//
// A pipeline TikTok row (origin 'pipeline', the operator's account) takes the
// PIPELINE path (channel switch, 3-day stale, no daily limit) — S7. S9 adds,
// for platform 'tiktok' only: no consent → back to awaiting_confirm (nothing
// sent, no attempt used); the account's creator must be the row's creator
// (tenant_mismatch otherwise); the auth alert speaks TikTok. The Meta alert
// texts are pinned word for word (recorded on the unchanged publisher).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runPublisher } from '../social-publisher.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const PAGE = '114550268199751';
const IG = '17841400000000001';
const OPEN_ID = '-000OPENIDs9publisher';
const OPERATOR = '0b0b0b0b-0000-4000-8000-000000000001';
const OTHER = '0d0d0d0d-0000-4000-8000-000000000009';
const TT_ACC = '0c0c0c0c-0000-4000-8000-000000000002';
const T0 = new Date('2026-12-23T14:00:00Z');

async function world({ accountCreator = OPERATOR, ttEnabled = true } = {}) {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => T0 });
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  const page = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, accountType: 'page', tokenEnc: 'enc', displayName: 'Reliq North' });
  await store.linkDestinations({ platform: 'facebook', accountRef: PAGE, accountId: page.account.id });
  const ig = await store.upsertAccount({ platform: 'instagram', externalId: IG, handle: 'quotequarry8', accountType: 'ig_business', parentAccountId: page.account.id });
  await store.seedInstagramDestinations();
  await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'facebook', enabled: true });
  await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'instagram', enabled: true });
  db.tables.social_accounts.push({ id: TT_ACC, platform: 'tiktok', external_id: OPEN_ID, display_name: 'QQ TikTok', status: 'connected', creator_id: accountCreator, token_enc: 'v2.a.b.c', account_type: 'user' });
  db.tables.channel_destinations.push({ channel_slug: 'quotequarry', platform: 'tiktok', account_ref: OPEN_ID, social_account_id: TT_ACC, enabled: ttEnabled, mode: 'auto', config: {}, updated_by: null, updated_at: T0 });
  const calls = [];
  const adapters = {
    facebook: { process: async () => ({ phase: 'prepare', errorClass: 'auth', detail: 'token expired' }) },
    instagram: { process: async () => ({ phase: 'prepare', errorClass: 'auth', detail: 'token expired' }) },
    tiktok: { process: async (pub) => { calls.push(pub.id); return { phase: 'poll', status: 'published', externalHandle: 'v_pub_1', externalPostId: '7', permalink: 'https://www.tiktok.com/@qq/video/7' }; } },
  };
  const tt = async ({ consented = true, creator = OPERATOR } = {}) => {
    const r = await store.enqueuePublication({
      channelSlug: 'quotequarry', platform: 'tiktok', accountRef: OPEN_ID, sourceKind: 'clip', sourceVideoId: 'ttclip1',
      caption: 'c', socialAccountId: TT_ACC, options: { shadow: false, tiktok: { privacy_level: 'SELF_ONLY' } }, scheduledFor: T0, creatorId: creator,
    });
    const row = db.tables.publications.find((p) => p.id === r.publication.id);
    if (consented) row.consented_at = T0;
    return row;
  };
  return { db, store, adapters, calls, tt, page, ig };
}

test('SVC-35 pin (recorded on the unchanged publisher): the Facebook and Instagram auth alerts, word for word', async () => {
  const w = await world();
  await w.store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE, sourceKind: 'clip', sourceVideoId: 'f1', caption: 'c', socialAccountId: w.page.account.id, options: { shadow: false }, scheduledFor: T0 });
  await w.store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'instagram', accountRef: IG, sourceKind: 'clip', sourceVideoId: 'i1', caption: 'c', socialAccountId: w.ig.account.id, options: { shadow: false }, scheduledFor: T0 });
  const alerts = [];
  await runPublisher({ store: w.store, adapters: { ...w.adapters, tiktok: undefined }, log: () => {}, now: () => T0, mode: 'live', alert: async (f) => alerts.push(f) });
  assert.deepEqual(alerts.map((a) => ({ ...a, evidence: undefined })), [
    {
      channel_id: 'quotequarry', code: 'social_auth', severity: 'action_required', title: 'Facebook needs reconnecting',
      explanation: "Posting to this channel's facebook Page stopped: Meta no longer accepts the saved key. Queued posts are on hold — nothing is lost.",
      recommended_action: 'Open the channel in Studio and click Reconnect Facebook on the Distribution card.', evidence: undefined,
    },
    {
      channel_id: 'quotequarry', code: 'social_auth', severity: 'action_required', title: 'Instagram needs reconnecting',
      explanation: "Posting to this channel's Instagram account stopped: Meta no longer accepts the saved key. Queued posts are on hold — nothing is lost.",
      recommended_action: 'Open the channel in Studio and click Reconnect Facebook on the Distribution card.', evidence: undefined,
    },
  ]);
});

test('row 18: TikTok keys unset (TikTok stays the dry run) → a confirmed pipeline row is held no_adapter, nothing sent', async () => {
  const w = await world();
  const row = await w.tt();
  await runPublisher({ store: w.store, adapters: { facebook: w.adapters.facebook, instagram: w.adapters.instagram }, log: () => {}, now: () => T0, mode: 'live' });
  assert.equal(row.status, 'held');
  assert.equal(row.last_error_class, 'no_adapter');
  assert.deepEqual(w.calls, []);
});

test('SVC-34: a pipeline TikTok row with no consent goes back to awaiting_confirm — nothing sent, no attempt used', async () => {
  const w = await world();
  const row = await w.tt({ consented: false });
  await runPublisher({ store: w.store, adapters: w.adapters, log: () => {}, now: () => T0, mode: 'live' });
  assert.deepEqual(w.calls, []);
  assert.equal(row.status, 'awaiting_confirm');
  assert.equal(row.last_error_class, 'consent_required');
  assert.equal(row.attempts, 0);
});

test('D4/D9: a pipeline TikTok row whose account belongs to another creator → failed tenant_mismatch, nothing sent', async () => {
  const w = await world({ accountCreator: OTHER });
  const row = await w.tt();
  await runPublisher({ store: w.store, adapters: w.adapters, log: () => {}, now: () => T0, mode: 'live' });
  assert.deepEqual(w.calls, []);
  assert.equal(row.status, 'failed');
  assert.equal(row.last_error_class, 'tenant_mismatch');
});

test('D9: a confirmed pipeline TikTok row on the operator\'s own account goes to the TikTok adapter and posts', async () => {
  const w = await world();
  const row = await w.tt();
  const lines = [];
  await runPublisher({ store: w.store, adapters: w.adapters, log: (m) => lines.push(m), now: () => T0, mode: 'live' });
  assert.deepEqual(w.calls, [row.id]);
  assert.equal(row.status, 'published');
  assert.ok(!lines.join('\n').includes(OPEN_ID), 'no open_id in the public log');
});

test('D9: the channel\'s TikTok switch off → held switched_off (the pipeline rule), nothing sent', async () => {
  const w = await world({ ttEnabled: false });
  const row = await w.tt();
  await runPublisher({ store: w.store, adapters: w.adapters, log: () => {}, now: () => T0, mode: 'live' });
  assert.deepEqual(w.calls, []);
  assert.equal(row.status, 'held');
  assert.equal(row.last_error_class, 'switched_off');
});

test('S7 fix: the auth alert for a pipeline TikTok row says TikTok, not Meta; its rows are held for auth', async () => {
  const w = await world();
  const row = await w.tt();
  w.adapters.tiktok = { process: async () => ({ phase: 'prepare', errorClass: 'auth', detail: 'TikTok no longer accepts the saved sign-in' }) };
  const alerts = [];
  await runPublisher({ store: w.store, adapters: w.adapters, log: () => {}, now: () => T0, mode: 'live', alert: async (f) => alerts.push(f) });
  assert.equal(row.status, 'held');
  assert.equal(alerts.length, 1);
  const a = alerts[0];
  assert.equal(a.title, 'TikTok needs reconnecting');
  assert.equal(a.explanation, "Posting to this channel's TikTok account stopped: TikTok no longer accepts the saved sign-in. Waiting posts are on hold — nothing is lost.");
  assert.equal(a.recommended_action, 'Open https://quarry-studio.vercel.app/app/accounts and connect TikTok again. Held posts go back in the queue by themselves.');
  assert.ok(!/Meta|Facebook/.test(JSON.stringify(a)), 'no Meta wording');
  assert.ok(!JSON.stringify(a).includes(OPEN_ID));
});
