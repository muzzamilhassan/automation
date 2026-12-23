// #132 public service S9 — enqueue for the OWNER's TikTok (spec D9, D12; EARS
// SVC-33, SVC-34, SVC-35). QA docs/qa/svc-s9-qa.md rows 4–9.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enqueueSafe, enqueueForVideo, composeLink, COMPOSE_BASE } from '../lib/social/enqueue.mjs';
import { buildCaption, TIKTOK_CAPTION_MAX } from '../lib/social/caption.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const LIVE = { SOCIAL_V2: 'live', NTFY_TOPIC: 'owner-topic' };
const PAGE = '114550268199751';
const IG = '17841400000000001';
const OPEN_ID = '-000OPENIDtiktokS9test';
const OPERATOR = '0b0b0b0b-0000-4000-8000-000000000001';
const TT_ACC = '0c0c0c0c-0000-4000-8000-000000000002';
const AT = new Date('2026-12-23T02:00:00Z');
const PUBLISH_AT = '2026-12-23T22:35:00.000Z';
const INPUT = {
  slug: 'quotequarry', videoId: 'clip1', kind: 'clip', title: 'Why stoics wake early',
  description: 'Why stoics wake early\nDiscipline starts before sunrise.\nRead more: https://example.com/x\nhttps://youtu.be/abc\nSubscribe for more\n#shorts #stoic',
  archived: true, publishAt: PUBLISH_AT, jobId: 'job-1',
};

async function world({ status = 'connected', creatorId = OPERATOR, enabled = true, linked = true } = {}) {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => AT });
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  const page = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, accountType: 'page', tokenEnc: 'e', displayName: 'Reliq North' });
  await store.linkDestinations({ platform: 'facebook', accountRef: PAGE, accountId: page.account.id });
  await store.upsertAccount({ platform: 'instagram', externalId: IG, handle: 'quotequarry8', accountType: 'ig_business', parentAccountId: page.account.id });
  await store.seedInstagramDestinations();
  await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'facebook', enabled: true });
  await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'instagram', enabled: true });
  db.tables.social_accounts.push({ id: TT_ACC, platform: 'tiktok', external_id: OPEN_ID, display_name: 'QQ TikTok', status, creator_id: creatorId, token_enc: 'v2.a.b.c', account_type: 'user' });
  db.tables.channel_destinations.push({ channel_slug: 'quotequarry', platform: 'tiktok', account_ref: OPEN_ID, social_account_id: linked ? TT_ACC : null, enabled, mode: 'auto', config: {}, updated_by: 'owner', updated_at: AT });
  const pushes = [];
  const lines = [];
  const deps = {
    log: (m) => lines.push(m), warn: (m) => lines.push(m), env: LIVE, now: () => AT,
    getStore: async () => store, destinationsFor: () => ({ fbPageId: PAGE }),
    notify: async (p) => { pushes.push(p); return { channel: 'ntfy', ok: true }; },
  };
  return { db, store, deps, pushes, lines };
}
const ttRows = (db) => db.tables.publications.filter((p) => p.platform === 'tiktok');

test('SVC-33: live + clip + TikTok on and linked to the operator\'s connected account → ONE awaiting_confirm row, no consent', async () => {
  const w = await world();
  const r = await enqueueSafe(INPUT, w.deps);
  assert.equal(r.ok, true);
  assert.equal(r.confirm, 1);
  const rows = ttRows(w.db);
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(row.status, 'awaiting_confirm');
  assert.equal(row.origin, 'pipeline');
  assert.equal(row.creator_id, OPERATOR);
  assert.equal(row.consented_at, null);
  assert.deepEqual(row.options, { shadow: false });
  assert.equal(row.social_account_id, TT_ACC);
  assert.equal(row.account_ref, OPEN_ID);
  assert.equal(row.dedupe_key, `tiktok:${OPEN_ID}:clip1:default`);
  assert.equal(new Date(row.scheduled_for).toISOString(), PUBLISH_AT);
  assert.deepEqual(row.source_asset, { tag: 'archive-2026-12', name: 'clip1.mp4' });
  assert.equal(row.source_kind, 'clip');
  assert.equal(row.title, 'Why stoics wake early');
  assert.equal(row.caption, buildCaption({ title: INPUT.title, description: INPUT.description }, { platform: 'tiktok' }));
  assert.equal(row.caption, 'Why stoics wake early\n\nDiscipline starts before sunrise.\n#stoic');
  // Facebook and Instagram exactly as without TikTok
  const fbIg = w.db.tables.publications.filter((p) => p.platform !== 'tiktok').map((p) => [p.platform, p.status, p.options.shadow, p.creator_id, p.caption]);
  assert.deepEqual(fbIg, [
    ['facebook', 'queued', false, null, `${INPUT.title}\n\n${INPUT.description}`],
    ['instagram', 'queued', false, null, `${INPUT.title}\n\n${INPUT.description}`],
  ]);
  assert.equal(r.live, 2, 'the TikTok row is not counted as "to post"');
});

test('SVC-33: ONE ntfy push with the channel, the title and the composer link; a repeat makes no second row and no second push', async () => {
  const w = await world();
  await enqueueSafe(INPUT, w.deps);
  const again = await enqueueSafe(INPUT, w.deps);
  assert.equal(again.confirm || 0, 0);
  assert.equal(ttRows(w.db).length, 1);
  assert.equal(w.pushes.length, 1);
  const p = w.pushes[0];
  const id = ttRows(w.db)[0].id;
  assert.equal(p.channel, 'quotequarry');
  assert.equal(p.url, `https://quarry-studio.vercel.app/app/compose/${id}`);
  assert.equal(composeLink(id), p.url);
  assert.equal(COMPOSE_BASE, 'https://quarry-studio.vercel.app/app/compose/');
  assert.equal(p.topic, 'owner-topic');
  assert.match(p.title, /TikTok/);
  assert.ok(!p.title.includes(INPUT.title), 'the push title (logged by sendAlert) has no video title');
  assert.ok(JSON.stringify(p.message).includes(INPUT.title), 'the video title is in the push body');
  assert.match(JSON.stringify(p.message), /7 days/);
});

test('SVC-33: the composer link is only ever built from a uuid', () => {
  assert.equal(composeLink('not-a-uuid/../x'), null);
});

test('D12: the enqueue log lines and the push title carry no open_id, caption or account name', async () => {
  const w = await world();
  await enqueueSafe(INPUT, w.deps);
  const all = w.lines.join('\n') + '\n' + w.pushes.map((p) => p.title).join('\n');
  for (const bad of [OPEN_ID, 'Discipline', 'QQ TikTok', '@']) assert.ok(!all.includes(bad), `no ${bad} in public text`);
  assert.match(w.lines.join('\n'), /1 waiting for you on TikTok/);
});

test('SVC-33: a failing or hanging push never fails enqueue (bounded wait)', async () => {
  const w = await world();
  const r1 = await enqueueSafe(INPUT, { ...w.deps, notify: async () => { throw new Error('ntfy down'); } });
  assert.equal(r1.ok, true);
  const w2 = await world();
  const t0 = Date.now();
  const r2 = await enqueueForVideo(INPUT, { ...w2.deps, notifyTimeoutMs: 50, notify: () => new Promise(() => {}) });
  assert.equal(r2.ok, true);
  assert.equal(r2.confirm, 1);
  assert.ok(Date.now() - t0 < 2000);
});

for (const [name, opts, input] of [
  ['a documentary', {}, { kind: 'doc', archived: false }],
  ['the account needs reconnecting', { status: 'needs_relogin' }, {}],
  ['a panel account (no creator) is linked', { creatorId: null }, {}],
  ['the switch is off', { enabled: false }, {}],
  ['no account is linked', { linked: false }, {}],
]) {
  test(`SVC-33: no TikTok row and no push when ${name}`, async () => {
    const w = await world(opts);
    const r = await enqueueSafe({ ...INPUT, ...input }, w.deps);
    assert.equal(r.ok, true);
    assert.equal(ttRows(w.db).length, 0);
    assert.equal(w.pushes.length, 0);
  });
}

test('SVC-33: shadow mode never writes a real TikTok row (nor reads the account)', async () => {
  const w = await world();
  const r = await enqueueSafe(INPUT, { ...w.deps, env: { SOCIAL_V2: 'shadow' } });
  assert.equal(r.ok, true);
  assert.equal(ttRows(w.db).length, 0);
  assert.equal(w.pushes.length, 0);
});

test('SVC-34: the awaiting_confirm row is never claimed by the publisher', async () => {
  const w = await world();
  await enqueueSafe(INPUT, w.deps);
  const later = makeSocialStore({ dbClient: w.db.client, warn: () => {}, now: () => new Date('2027-01-05T00:00:00Z') });
  const c = await later.claimDue({ limit: 50 });
  assert.equal(c.ok, true);
  assert.ok(!c.claimed.some((p) => p.platform === 'tiktok'));
  assert.equal(ttRows(w.db)[0].status, 'awaiting_confirm');
});

test('D9: TikTok caption rules — title once, no YouTube lines, #shorts or web links, at most 2,200 characters', () => {
  assert.equal(TIKTOK_CAPTION_MAX, 2200);
  const long = buildCaption({ title: 'T', description: 'x'.repeat(5000) }, { platform: 'tiktok' });
  assert.ok(long.length <= 2200);
  const c = buildCaption({ title: 'T', description: 'T\nsee www.example.com now\nhttps://youtu.be/1\n#shorts' }, { platform: 'tiktok' });
  assert.equal(c, 'T\n\nsee now');
  // the defaults are unchanged
  assert.equal(buildCaption({ title: 'T', description: 'see https://x.y' }), 'T\n\nsee https://x.y');
});
