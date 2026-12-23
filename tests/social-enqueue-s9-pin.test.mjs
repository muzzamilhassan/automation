// #132 public service S9 — CHARACTERISATION of enqueue (EARS SVC-35; QA
// docs/qa/svc-s9-qa.md rows 1–2). Written and recorded on the UNCHANGED
// lib/social/enqueue.mjs (origin/main 541a55e5) before S9 touched it: the
// golden file tests/fixtures/social-enqueue-s9-pin.json is what "with no
// TikTok destination linked, enqueue behaves exactly as today" means — the
// result object, every log/warn line, every SQL statement with its params, in
// order, and the rows written, for each scenario below.
//
// Re-record ONLY on purpose (and only on code you have proven unchanged):
//   UPDATE_S9_PINS=1 node --test tests/social-enqueue-s9-pin.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enqueueSafe } from '../lib/social/enqueue.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GOLDEN = path.join(HERE, 'fixtures', 'social-enqueue-s9-pin.json');
const PAGE = '114550268199751';
const IG = '17841400000000001';
const OPEN_ID = '-000OPENIDpinnedTikTok';
const OPERATOR = '0b0b0b0b-0000-4000-8000-000000000001';
const AT = new Date('2026-12-23T02:00:00Z');
const PUBLISH_AT = '2026-12-23T22:35:00.000Z';
const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Deterministic view: uuids numbered in order of appearance, Dates as ISO, the fake's wall-clock stamps dropped. */
function normaliser() {
  const ids = new Map();
  const id = (u) => { const k = u.toLowerCase(); if (!ids.has(k)) ids.set(k, `<uuid${ids.size + 1}>`); return ids.get(k); };
  const walk = (v, key = '') => {
    if (['created_at', 'updated_at'].includes(key)) return '<clock>';
    if (v instanceof Date) return v.toISOString();
    if (typeof v === 'string') return v.replace(UUID_RE, id);
    if (Array.isArray(v)) return v.map((x) => walk(x));
    if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, walk(v[k], k)]));
    return v;
  };
  return walk;
}

/**
 * The owner's world today: quotequarry has a Facebook Page (channel list) and
 * its Instagram (database), moneyrulebook a Facebook Page with the switch off.
 * `tiktok` adds a TikTok destination in one of the shapes that exist (or could)
 * BEFORE the owner links one with S9's picker.
 */
async function world({ tiktok = null, fbEnabled = true, fbStatus = 'connected' } = {}) {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => AT });
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  const page = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, accountType: 'page', tokenEnc: 'e', displayName: 'Reliq North' });
  await store.linkDestinations({ platform: 'facebook', accountRef: PAGE, accountId: page.account.id });
  await store.upsertAccount({ platform: 'instagram', externalId: IG, handle: 'quotequarry8', displayName: '@quotequarry8', accountType: 'ig_business', parentAccountId: page.account.id });
  await store.seedInstagramDestinations();
  if (fbEnabled) await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'facebook', enabled: true });
  await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'instagram', enabled: true });
  if (fbStatus !== 'connected') await store.setAccountStatus(page.account.id, { status: fbStatus });
  if (tiktok) {
    await store.seedDestination({ channelSlug: 'quotequarry', platform: 'tiktok', accountRef: tiktok.ref ?? null });
    const d = db.tables.channel_destinations.find((x) => x.channel_slug === 'quotequarry' && x.platform === 'tiktok');
    if (tiktok.account) {
      db.tables.social_accounts.push({ id: '0c0c0c0c-0000-4000-8000-000000000002', platform: 'tiktok', external_id: OPEN_ID, display_name: 'Quote Quarry TikTok', status: tiktok.account, creator_id: OPERATOR, token_enc: 'v2.x.y.z', account_type: 'user' });
      d.social_account_id = '0c0c0c0c-0000-4000-8000-000000000002';
    }
    if (tiktok.enabled) d.enabled = true;
  }
  return { db, store };
}

const REGISTRY = {
  fbOnly: () => ({ fbPageId: PAGE }),
  withTikTokHandle: () => ({ fbPageId: PAGE, tiktokHandle: 'quotequarry' }),
};

// Every scenario that exists before an owner links TikTok with the picker.
const SCENARIOS = [
  ['off: nothing at all', { env: {} }, { videoId: 'c1', kind: 'clip' }],
  ['shadow: Facebook from the channel list', { env: { SOCIAL_V2: 'shadow' } }, { videoId: 'c1', kind: 'clip' }],
  ['live: clip → Facebook + Instagram real rows', { env: { SOCIAL_V2: 'live' } }, { videoId: 'c1', kind: 'clip' }],
  ['live: short → real rows', { env: { SOCIAL_V2: 'live' } }, { videoId: 's1', kind: 'short' }],
  ['live: documentary → held', { env: { SOCIAL_V2: 'live' } }, { videoId: 'd1', kind: 'doc', archived: false }],
  ['live: Facebook switch off → shadow', { env: { SOCIAL_V2: 'live' }, fbEnabled: false }, { videoId: 'c1', kind: 'clip' }],
  ['live: Facebook needs relogin → shadow', { env: { SOCIAL_V2: 'live' }, fbStatus: 'needs_relogin' }, { videoId: 'c1', kind: 'clip' }],
  ['live: re-enqueue the same clip → existing', { env: { SOCIAL_V2: 'live' }, twice: true }, { videoId: 'c1', kind: 'clip' }],
  ['live: TikTok destination row, unlinked and off', { env: { SOCIAL_V2: 'live' }, tiktok: { ref: null } }, { videoId: 'c1', kind: 'clip' }],
  ['live: TikTok destination switched on but no account', { env: { SOCIAL_V2: 'live' }, tiktok: { ref: OPEN_ID, enabled: true } }, { videoId: 'c1', kind: 'clip' }],
  ['live: TikTok account linked but switched off', { env: { SOCIAL_V2: 'live' }, tiktok: { ref: OPEN_ID, account: 'connected' } }, { videoId: 'c1', kind: 'clip' }],
  ['live: TikTok linked + on but the account needs reconnecting', { env: { SOCIAL_V2: 'live' }, tiktok: { ref: OPEN_ID, account: 'needs_relogin', enabled: true } }, { videoId: 'c1', kind: 'clip' }],
  ['shadow: TikTok linked + on (shadow never posts)', { env: { SOCIAL_V2: 'shadow' }, tiktok: { ref: OPEN_ID, account: 'connected', enabled: true } }, { videoId: 'c1', kind: 'clip' }],
  ['live: TikTok handle in the channel list, nothing linked', { env: { SOCIAL_V2: 'live' }, registry: 'withTikTokHandle' }, { videoId: 'c1', kind: 'clip' }],
  ['shadow: TikTok handle in the channel list', { env: { SOCIAL_V2: 'shadow' }, registry: 'withTikTokHandle' }, { videoId: 'c1', kind: 'clip' }],
  ['live: TikTok handle in the list + a documentary', { env: { SOCIAL_V2: 'live' }, registry: 'withTikTokHandle' }, { videoId: 'd1', kind: 'doc', archived: false }],
];

async function record([, opts, input]) {
  const { db, store } = await world(opts);
  const lines = [];
  const before = db.calls.length;
  const deps = {
    log: (m) => lines.push(`log ${m}`), warn: (m) => lines.push(`warn ${m}`), env: opts.env,
    getStore: async () => store, destinationsFor: REGISTRY[opts.registry || 'fbOnly'], now: () => AT,
  };
  const full = { slug: 'quotequarry', title: 'Why stoics wake early', description: 'A short on discipline.\nhttps://youtu.be/x\n#shorts #stoic', archived: true, publishAt: PUBLISH_AT, jobId: 'job-1', ...input };
  const results = [await enqueueSafe(full, deps)];
  if (opts.twice) results.push(await enqueueSafe(full, deps));
  const n = normaliser();
  return n({
    results,
    lines,
    sql: db.calls.slice(before).map((c) => ({ sql: c.sql, params: c.params })),
    publications: db.tables.publications,
    destinations: db.tables.channel_destinations,
  });
}

test('SVC-35 pin: enqueue, scenario by scenario, matches the recording made on the unchanged code', async () => {
  const got = {};
  for (const s of SCENARIOS) got[s[0]] = await record(s);
  if (process.env.UPDATE_S9_PINS === '1') {
    fs.writeFileSync(GOLDEN, JSON.stringify(got, null, 1) + '\n');
    return;
  }
  const want = JSON.parse(fs.readFileSync(GOLDEN, 'utf8'));
  assert.deepEqual(Object.keys(got), Object.keys(want), 'same scenarios');
  for (const k of Object.keys(want)) assert.deepEqual(got[k], want[k], `scenario: ${k}`);
});

test('SVC-35 pin: the recording really covers each path (not an empty golden file)', () => {
  const want = JSON.parse(fs.readFileSync(GOLDEN, 'utf8'));
  assert.equal(want['off: nothing at all'].sql.length, 0, 'off makes zero DB calls');
  const live = want['live: clip → Facebook + Instagram real rows'];
  assert.deepEqual(live.publications.map((p) => [p.platform, p.status, p.options.shadow]), [['facebook', 'queued', false], ['instagram', 'queued', false]]);
  for (const k of Object.keys(want).filter((x) => /TikTok/.test(x))) {
    assert.ok(!want[k].publications.some((p) => p.platform === 'tiktok' && p.options.shadow === false), `${k}: no real TikTok row today`);
    assert.ok(!want[k].publications.some((p) => p.status === 'awaiting_confirm'), `${k}: nothing awaiting confirmation today`);
  }
});
