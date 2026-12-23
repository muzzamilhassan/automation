// #132 public service S7 — CHARACTERISATION of the owner's pipeline posting
// (EARS SVC-35; QA docs/qa/svc-s7-qa.md rows 1–3). Written and run green on
// the publisher BEFORE S7 changed it: these pins are what "Facebook and
// Instagram posting unchanged" means — claim order, adapter choice, the
// channel switch, the 3-day stale cancel, the daily limit, the SOCIAL_V2
// pause, attempts, the exact log lines and the exact SQL a run sends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runPublisher } from '../social-publisher.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const PAGE = '114550268199751';
const PAGE2 = '114550268199752';
const IG = '17841400000000001';
const T0 = new Date('2026-12-22T14:00:00Z');
const DAY = 86_400_000;

async function world() {
  const db = makeSocialFakeDb();
  const clock = T0;
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => clock });
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  await store.seedDestination({ channelSlug: 'moneyrulebook', platform: 'facebook', accountRef: PAGE2 });
  const page = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, accountType: 'page', tokenEnc: 'enc', displayName: 'Reliq North' });
  const page2 = await store.upsertAccount({ platform: 'facebook', externalId: PAGE2, accountType: 'page', tokenEnc: 'enc', displayName: 'Money Rulebook' });
  await store.linkDestinations({ platform: 'facebook', accountRef: PAGE, accountId: page.account.id });
  await store.linkDestinations({ platform: 'facebook', accountRef: PAGE2, accountId: page2.account.id });
  const igAcc = await store.upsertAccount({ platform: 'instagram', externalId: IG, handle: 'quotequarry8', accountType: 'ig_business', parentAccountId: page.account.id });
  await store.seedInstagramDestinations();
  await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'facebook', enabled: true });
  await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'instagram', enabled: true });
  // moneyrulebook's Facebook switch stays OFF
  const calls = [];
  const fake = (name) => ({
    name,
    process: async (pub) => {
      calls.push(`${name}:${pub.source_video_id}`);
      return { phase: 'poll', status: 'published', externalHandle: `h-${pub.source_video_id}`, externalPostId: `p-${pub.source_video_id}`, permalink: `https://example.test/${pub.source_video_id}` };
    },
  });
  const adapters = { facebook: fake('facebook'), instagram: fake('instagram'), dryrun: { process: async (pub) => { calls.push(`dryrun:${pub.source_video_id}`); return { phase: 'dryrun', status: 'held', errorClass: 'shadow', detail: 'shadow' }; } } };
  const fb = (vid, o = {}) => store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE, sourceKind: 'clip', sourceVideoId: vid, caption: 'c', socialAccountId: page.account.id, options: { shadow: false }, scheduledFor: clock, ...o });
  const ig = (vid, o = {}) => store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'instagram', accountRef: IG, sourceKind: 'clip', sourceVideoId: vid, caption: 'c', socialAccountId: igAcc.account.id, options: { shadow: false }, scheduledFor: clock, ...o });
  const row = (vid, platform) => db.tables.publications.find((p) => p.source_video_id === vid && (!platform || p.platform === platform));
  return { db, store, adapters, calls, fb, ig, row, page2, clock };
}

async function seedMixed(w) {
  // created in this order (claim orders by created_at, then the store sorts by scheduled_for)
  await w.ig('ig1');                                                      // IG real → published
  await w.fb('fb1');                                                      // FB real → published (goes before ig1: Facebook first)
  await w.fb('fb2');                                                      // FB real, same Page, same day → daily_limit
  await w.fb('sh1', { options: { shadow: true } });                       // shadow → dry run, held
  await w.fb('old1', { scheduledFor: new Date(T0.getTime() - 3 * DAY - 60_000) }); // stale → cancelled
  await w.store.enqueuePublication({ channelSlug: 'moneyrulebook', platform: 'facebook', accountRef: PAGE2, sourceKind: 'clip', sourceVideoId: 'off1', caption: 'c', socialAccountId: w.page2.account.id, options: { shadow: false }, scheduledFor: w.clock }); // switch off → held
  await w.store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'tiktok', accountRef: 'tt-open-id', sourceKind: 'clip', sourceVideoId: 'tt1', caption: 'c', options: { shadow: false }, scheduledFor: w.clock }); // no TikTok adapter → held
  await w.fb('doc1', { sourceKind: 'doc' });                              // documentary → held kind_not_published
  await w.fb('later', { scheduledFor: new Date(T0.getTime() + 3_600_000) }); // not due
}

const snapshot = (db) => db.tables.publications
  .map((p) => ({ vid: p.source_video_id, platform: p.platform, status: p.status, cls: p.last_error_class, attempts: p.attempts, next: p.next_attempt_at ? new Date(p.next_attempt_at).toISOString() : null, handle: p.external_handle, published: p.published_at ? new Date(p.published_at).toISOString() : null }))
  .sort((a, b) => (a.vid + a.platform).localeCompare(b.vid + b.platform));

// What the unchanged publisher produced (captured 2026-12-23 on origin/main 4b1f5f0e).
const EXPECTED_LIVE_ROWS = [
  { vid: 'doc1', platform: 'facebook', status: 'held', cls: 'kind_not_published', attempts: 1, next: null, handle: null, published: null },
  { vid: 'fb1', platform: 'facebook', status: 'published', cls: null, attempts: 1, next: null, handle: 'h-fb1', published: T0.toISOString() },
  { vid: 'fb2', platform: 'facebook', status: 'queued', cls: 'daily_limit', attempts: 0, next: '2026-12-23T00:00:00.000Z', handle: null, published: null },
  { vid: 'ig1', platform: 'instagram', status: 'published', cls: null, attempts: 1, next: null, handle: 'h-ig1', published: T0.toISOString() },
  { vid: 'later', platform: 'facebook', status: 'queued', cls: null, attempts: 0, next: null, handle: null, published: null },
  { vid: 'off1', platform: 'facebook', status: 'held', cls: 'switched_off', attempts: 1, next: null, handle: null, published: null },
  { vid: 'old1', platform: 'facebook', status: 'cancelled', cls: 'stale_backlog', attempts: 1, next: null, handle: null, published: null },
  { vid: 'sh1', platform: 'facebook', status: 'held', cls: 'shadow', attempts: 1, next: null, handle: null, published: null },
  { vid: 'tt1', platform: 'tiktok', status: 'held', cls: 'no_adapter', attempts: 1, next: null, handle: null, published: null },
];

const EXPECTED_LIVE_LOG = [
  '[social-publisher] facebook old1 → cancelled (stale_backlog)',
  '[social-publisher] facebook fb1 → published',
  '[social-publisher] facebook fb2 → queued (daily_limit)',
  '[social-publisher] facebook sh1 → held (shadow)',
  '[social-publisher] facebook off1 → held (switched_off)',
  '[social-publisher] facebook doc1 → held (kind_not_published)',
  '[social-publisher] instagram ig1 → published',
  '[social-publisher] tiktok tt1 → held (no_adapter)',
  '[social-publisher] done: claimed 8, processed 8',
];


test('SVC-35 pin: a mixed live run — claim order (Facebook first), adapter choice, switch, stale, daily limit, documentary, shadow, no TikTok adapter', async () => {
  const w = await world();
  await seedMixed(w);
  const lines = [];
  const before = w.db.calls.length;
  const r = await runPublisher({ store: w.store, adapters: w.adapters, log: (m) => lines.push(m), now: () => T0, mode: 'live' });
  assert.deepEqual({ ok: r.ok, claimed: r.claimed, processed: r.processed, failed: r.failed }, { ok: true, claimed: 8, processed: 8, failed: 0 });
  assert.deepEqual(r.byStatus, { cancelled: 1, published: 2, queued: 1, held: 4 });
  assert.deepEqual(w.calls, ['facebook:fb1', 'dryrun:sh1', 'instagram:ig1'], 'adapters reached, in order');
  assert.deepEqual(snapshot(w.db), EXPECTED_LIVE_ROWS);
  assert.deepEqual(lines, EXPECTED_LIVE_LOG);
  assert.deepEqual(w.db.tables.publication_attempts.map((a) => [w.db.tables.publications.find((p) => p.id === a.publication_id).source_video_id, a.phase, a.error_class]), [
    ['old1', 'prepare', 'stale_backlog'], ['fb1', 'poll', null], ['fb2', 'prepare', 'daily_limit'], ['sh1', 'dryrun', 'shadow'],
    ['off1', 'prepare', 'switched_off'], ['doc1', 'prepare', 'kind_not_published'], ['ig1', 'poll', null], ['tt1', 'prepare', 'no_adapter'],
  ]);
  // the exact SQL a live run sends (statement heads), in order
  const run = w.db.calls.slice(before).map((c) => c.sql.slice(0, 48));
  assert.deepEqual(run, PIN_SQL_LIVE);
});

test('SVC-35 pin: SOCIAL_V2 not live — new real posts are held paused, shadow still dry-runs, nothing released, nothing posted', async () => {
  const w = await world();
  await w.fb('fb1');
  await w.ig('ig1');
  await w.fb('sh1', { options: { shadow: true } });
  const lines = [];
  const before = w.db.calls.length;
  const r = await runPublisher({ store: w.store, adapters: w.adapters, log: (m) => lines.push(m), now: () => T0, mode: 'shadow' });
  assert.deepEqual(r.byStatus, { held: 3 });
  assert.deepEqual(w.calls, ['dryrun:sh1']);
  assert.deepEqual(snapshot(w.db).map((x) => [x.vid, x.status, x.cls]), [['fb1', 'held', 'paused'], ['ig1', 'held', 'paused'], ['sh1', 'held', 'shadow']]);
  assert.deepEqual(lines, [
    '[social-publisher] facebook fb1 → held (paused)',
    '[social-publisher] facebook sh1 → held (shadow)',
    '[social-publisher] instagram ig1 → held (paused)',
    '[social-publisher] done: claimed 3, processed 3',
  ]);
  const heads = w.db.calls.slice(before).map((c) => c.sql.slice(0, 48));
  assert.ok(!heads.some((s) => s.startsWith("UPDATE publications SET status = 'queued', last")), 'no release while paused');
  // live again: the paused rows are released by the first live run and post
  lines.length = 0;
  const again = await runPublisher({ store: w.store, adapters: w.adapters, log: (m) => lines.push(m), now: () => T0, mode: 'live' });
  assert.equal(lines[0], '[social-publisher] posting is live again: 2 paused post(s) back in the queue');
  assert.deepEqual(again.byStatus, { published: 2 });
});

test('SVC-35 pin: an in-flight Facebook upload older than 3 days is failed terminal_media with the Page wording; in-flight Instagram with the account wording', async () => {
  const w = await world();
  await w.fb('stuck', { scheduledFor: new Date(T0.getTime() - 4 * DAY) });
  await w.ig('stuckig', { scheduledFor: new Date(T0.getTime() - 4 * DAY) });
  for (const p of w.db.tables.publications) { p.status = 'processing'; p.external_handle = 'h-' + p.source_video_id; p.next_attempt_at = new Date(T0.getTime() - 1000); }
  const lines = [];
  await runPublisher({ store: w.store, adapters: w.adapters, log: (m) => lines.push(m), now: () => T0, mode: 'live' });
  assert.equal(w.row('stuck').status, 'failed');
  assert.match(w.row('stuck').last_error, /^Facebook never confirmed this Reel within 3 days — check the Page before retrying$/);
  assert.match(w.row('stuckig').last_error, /^Instagram never confirmed this Reel within 3 days — check the account before retrying$/);
  assert.deepEqual(w.calls, []);
  assert.deepEqual(lines.slice(0, 2), ['[social-publisher] facebook stuck → failed (terminal_media)', '[social-publisher] instagram stuckig → failed (terminal_media)']);
});

test('SVC-35 pin: auth failure → account needs_relogin, its queued rows held, ONE alert with the Meta wording', async () => {
  const w = await world();
  await w.fb('a1');
  await w.fb('a2', { scheduledFor: new Date(T0.getTime() - 60_000) });
  w.adapters.facebook = { process: async () => ({ phase: 'prepare', errorClass: 'auth', detail: 'token expired' }) };
  const alerts = [];
  await runPublisher({ store: w.store, adapters: w.adapters, log: () => {}, now: () => T0, mode: 'live', alert: async (f) => alerts.push(f) });
  assert.equal(alerts.length, 1);
  assert.deepEqual({ ...alerts[0], evidence: undefined }, {
    channel_id: 'quotequarry', code: 'social_auth', severity: 'action_required', title: 'Facebook needs reconnecting',
    explanation: "Posting to this channel's facebook Page stopped: Meta no longer accepts the saved key. Queued posts are on hold — nothing is lost.",
    recommended_action: 'Open the channel in Studio and click Reconnect Facebook on the Distribution card.', evidence: undefined,
  });
  assert.equal(w.db.tables.social_accounts.find((a) => a.external_id === PAGE).status, 'needs_relogin');
  assert.deepEqual(snapshot(w.db).map((x) => [x.vid, x.status, x.cls]), [['a1', 'held', 'auth'], ['a2', 'held', 'auth']]);
});

// Statement heads of the mixed live run (captured on the unchanged publisher).
const RELEASE = "UPDATE publications SET status = 'queued', last_";
const CLAIM = "UPDATE publications SET status = 'processing', a";
const DEST = "SELECT d.channel_slug, d.platform, d.social_acco";
const COUNT = "SELECT count(*)::int AS n FROM publications WHER";
const ATTEMPT = "INSERT INTO publication_attempts (publication_id";
const FINISH = "UPDATE publications SET status = $2, last_error_";
const PIN_SQL_LIVE = [
  RELEASE, CLAIM,              // release paused (live), claim
  DEST, ATTEMPT, FINISH,       // old1: switch read, stale → cancelled
  DEST, COUNT, ATTEMPT, FINISH, // fb1: switch, daily count, adapter → published
  DEST, COUNT, ATTEMPT, FINISH, // fb2: switch, daily count → daily_limit
  ATTEMPT, FINISH,             // sh1: shadow → dry run (no switch read)
  DEST, ATTEMPT, FINISH,       // off1: switch off
  ATTEMPT, FINISH,             // doc1: documentary (before the switch)
  DEST, COUNT, ATTEMPT, FINISH, // ig1
  ATTEMPT, FINISH,             // tt1: no TikTok adapter
];

// Row 3 (written with S7): the svc wiring changes nothing for pipeline rows.
test('SVC-35: with the svc wiring present (SVC_PUBLISH off) and no creator rows, a live run sends exactly the pinned SQL and never touches the svc helpers', async () => {
  const w = await world();
  await seedMixed(w);
  const used = [];
  const spy = new Proxy({}, { get: (_, k) => async () => { used.push(String(k)); return { ok: true, released: 0 }; } });
  const lines = [];
  const before = w.db.calls.length;
  await runPublisher({ store: w.store, adapters: w.adapters, log: (m) => lines.push(m), now: () => T0, mode: 'live', svc: { live: false, keys: false, dailyLimit: 5, db: spy } });
  assert.deepEqual(w.db.calls.slice(before).map((c) => c.sql.slice(0, 48)), PIN_SQL_LIVE);
  assert.deepEqual(lines, EXPECTED_LIVE_LOG);
  assert.deepEqual(snapshot(w.db), EXPECTED_LIVE_ROWS);
  assert.deepEqual(used, []);
});

test('SVC-35: with SVC_PUBLISH on and no creator rows, the only addition is the one release statement for creator rows', async () => {
  const w = await world();
  await seedMixed(w);
  const used = [];
  const spy = new Proxy({}, { get: (_, k) => async () => { used.push(String(k)); return { ok: true, released: 0 }; } });
  const lines = [];
  await runPublisher({ store: w.store, adapters: w.adapters, log: (m) => lines.push(m), now: () => T0, mode: 'live', svc: { live: true, keys: true, dailyLimit: 5, db: spy } });
  assert.deepEqual(used, ['releasePaused']);
  assert.deepEqual(lines, EXPECTED_LIVE_LOG);
  assert.deepEqual(snapshot(w.db), EXPECTED_LIVE_ROWS);
});
