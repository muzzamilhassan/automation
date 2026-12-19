// #132 Phase 2 — the publisher with real Facebook rows (spec D3, D5, D7, D8,
// D11; EARS S2-9, S2-11, S2-13, S2-14, S2-15, S2-17). QA rows 9, 11, 13, 14, 15, 17.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runPublisher, MAX_LIVE_TRIES, BACKOFF_MS, STALE_MS } from '../social-publisher.mjs';
import { makeFacebookAdapter } from '../lib/social/adapters/facebook.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';
import { makeFakeMeta, PAGE_TOKEN } from './fixtures/fake-meta.mjs';

const PAGE = '114550268199751';
const T0 = new Date('2026-12-20T14:00:00Z');
const BYTES = Buffer.alloc(2048, 1);

async function world({ now = T0, meta = makeFakeMeta(), token = { ok: true, token: PAGE_TOKEN }, enabled = true, markUploading = null } = {}) {
  const db = makeSocialFakeDb();
  let clock = now;
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => clock });
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  const acc = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, tokenEnc: 'enc', displayName: 'Reliq North' });
  await store.linkDestinations({ platform: 'facebook', accountRef: PAGE, accountId: acc.account.id });
  if (enabled) await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'facebook', enabled: true });
  const loads = [];
  const fb = makeFacebookAdapter({
    fetch: meta.fetch,
    getPageToken: async () => token,
    loadMedia: async (pub) => { loads.push(pub.id); return { ok: true, bytes: BYTES }; },
    markUploading: markUploading || ((id, h, hash) => store.markUploading(id, h, hash)),
    sleep: async () => {}, pollTries: 4, pollMs: 0,
  });
  const alerts = [];
  const run = (extra = {}) => runPublisher({ store, adapters: { facebook: fb }, log: () => {}, now: () => clock, alert: async (f) => { alerts.push(f); }, mode: 'live', ...extra });
  const enqueue = (videoId, o = {}) => store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE, sourceKind: 'clip', sourceVideoId: videoId, title: `T ${videoId}`, caption: `T ${videoId}\n\nbody`, socialAccountId: acc.account.id, options: { shadow: false }, scheduledFor: clock, sourceAsset: { tag: 'archive-2026-12', name: `${videoId}.mp4` }, ...o });
  const row = (videoId) => db.tables.publications.find((p) => p.source_video_id === videoId);
  return { db, store, meta, run, enqueue, row, alerts, loads, accountId: acc.account.id, setClock: (d) => { clock = d; } };
}

test('S2-9: a shadow row never reaches the Facebook adapter — even with the real adapter wired', async () => {
  const w = await world();
  await w.enqueue('shadow1', { options: { shadow: true } });
  await w.enqueue('noopts', { options: {} });
  const r = await w.run();
  assert.deepEqual(r.byStatus, { held: 2 });
  assert.equal(w.row('shadow1').last_error_class, 'shadow');
  assert.equal(w.row('noopts').last_error_class, 'shadow', 'a row without an explicit shadow:false is treated as shadow');
  assert.deepEqual(w.meta.counts, { start: 0, upload: 0, finish: 0, status: 0 });
});

test('S2-12 end to end: a due real row is posted once, published with permalink + published_at', async () => {
  const w = await world();
  await w.enqueue('c1');
  const r = await w.run();
  assert.equal(r.byStatus.published, 1);
  const p = w.row('c1');
  assert.equal(p.status, 'published');
  assert.match(p.permalink, /^https:\/\/www\.facebook\.com\/reel\/\d+\/$/);
  assert.equal(p.published_at.toISOString(), T0.toISOString());
  assert.equal(w.meta.counts.start, 1);
  assert.deepEqual(w.db.tables.publication_attempts.map((a) => a.phase), ['poll']);
});

test('not due yet (scheduled after now) → untouched', async () => {
  const w = await world();
  await w.enqueue('later', { scheduledFor: new Date(T0.getTime() + 3_600_000) });
  assert.equal((await w.run()).claimed, 0);
});

test('D3: the Page switch turned off after queueing → held switched_off, nothing posted', async () => {
  const w = await world();
  await w.enqueue('c1');
  await w.store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'facebook', enabled: false });
  await w.run();
  assert.equal(w.row('c1').status, 'held');
  assert.equal(w.row('c1').last_error_class, 'switched_off');
  assert.equal(w.meta.counts.start, 0);
});

test('S2-13: one Reel per Page per UTC day — the second waits until the next UTC day starts (review #4), no attempt used', async () => {
  const w = await world();
  await w.enqueue('first');
  await w.enqueue('second');
  await w.run();
  assert.equal(w.row('first').status, 'published');
  const s = w.row('second');
  assert.equal(s.status, 'queued');
  assert.equal(s.last_error_class, 'daily_limit');
  assert.equal(s.next_attempt_at.toISOString(), '2026-12-21T00:00:00.000Z');
  assert.equal(s.attempts, 0, 'waiting for tomorrow is not an attempt');
  assert.equal(w.meta.counts.start, 1);
  w.setClock(new Date('2026-12-21T00:00:00Z'));
  await w.run();
  assert.equal(w.row('second').status, 'published');
});

test('review #4: the backlog goes first — an older deferred clip beats a newer one on the next day', async () => {
  const w = await world();
  await w.enqueue('A');
  await w.enqueue('B', { scheduledFor: new Date('2026-12-20T13:00:00Z') });
  await w.run(); // B is older (13:00) → B posts, A waits
  assert.equal(w.row('B').status, 'published');
  w.setClock(new Date('2026-12-21T00:00:00Z'));
  await w.enqueue('C', { scheduledFor: new Date('2026-12-21T00:00:00Z') });
  await w.run();
  assert.equal(w.row('A').status, 'published', 'yesterday\'s A goes before today\'s C');
  assert.equal(w.row('C').last_error_class, 'daily_limit');
});

test('S2-13: a row still unposted 3 days after its time is cancelled stale_backlog, not posted', async () => {
  const w = await world();
  await w.enqueue('old', { scheduledFor: new Date(T0.getTime() - STALE_MS - 60_000) });
  await w.run();
  assert.equal(w.row('old').status, 'cancelled');
  assert.equal(w.row('old').last_error_class, 'stale_backlog');
  assert.equal(w.meta.counts.start, 0);
  assert.equal(STALE_MS, 3 * 86_400_000);
});

test('S2-14 (review #1): a real post is retried after 5 min, 30 min and 2 h, then fails (4 tries)', async () => {
  const w = await world();
  await w.enqueue('c1');
  assert.deepEqual(BACKOFF_MS, [5 * 60_000, 30 * 60_000, 2 * 3_600_000]);
  assert.equal(MAX_LIVE_TRIES, 4);
  for (let i = 1; i <= MAX_LIVE_TRIES; i++) {
    w.meta.failNext('start', { status: 500, body: { error: { code: 2, message: 'Service temporarily unavailable' } } });
    await w.run();
    const p = w.row('c1');
    if (i < MAX_LIVE_TRIES) {
      assert.equal(p.status, 'queued', `attempt ${i}`);
      assert.equal(p.last_error_class, 'retryable');
      assert.equal(p.next_attempt_at.toISOString(), new Date(T0.getTime() + BACKOFF_MS[i - 1]).toISOString());
      p.next_attempt_at = null; // make it due again
    } else {
      assert.equal(p.status, 'failed');
      assert.match(p.last_error, /gave up after 4 attempts/);
    }
  }
  assert.equal(w.meta.counts.start, 0);
});

test('S2-14: rate_limited defers to Meta\'s time without using an attempt', async () => {
  const w = await world();
  await w.enqueue('c1');
  w.meta.failNext('start', { status: 400, body: { error: { code: 80001, message: 'too many calls' } }, headers: { 'x-business-use-case-usage': JSON.stringify({ [PAGE]: [{ estimated_time_to_regain_access: 30 }] }) } });
  await w.run();
  const p = w.row('c1');
  assert.equal(p.status, 'queued');
  assert.equal(p.last_error_class, 'rate_limited');
  assert.equal(p.attempts, 0);
  assert.equal(p.next_attempt_at.toISOString(), new Date(T0.getTime() + 30 * 60_000).toISOString());
});

test('S2-14: terminal_media fails at once with the reason', async () => {
  const w = await world();
  await w.enqueue('c1');
  w.meta.failNext('start', { status: 400, body: { error: { code: 100, error_subcode: 1363040, message: 'Video aspect ratio not supported' } } });
  await w.run();
  const p = w.row('c1');
  assert.equal(p.status, 'failed');
  assert.equal(p.last_error_class, 'terminal_media');
  assert.match(p.last_error, /aspect ratio/);
});

test('S2-15: an auth failure → account needs_relogin, its rows held, ONE alert per account, no further Meta calls this run', async () => {
  const w = await world();
  for (const v of ['a', 'b', 'c']) await w.enqueue(v);
  w.meta.failNext('start', { status: 400, body: { error: { code: 190, message: 'Error validating access token' } } });
  await w.run();
  for (const v of ['a', 'b', 'c']) {
    assert.equal(w.row(v).status, 'held', v);
    assert.equal(w.row(v).last_error_class, 'auth', v);
  }
  assert.equal(w.db.tables.social_accounts[0].status, 'needs_relogin');
  assert.equal(w.alerts.length, 1);
  assert.equal(w.alerts[0].code, 'social_auth');
  assert.equal(w.alerts[0].channel_id, 'quotequarry');
  assert.equal(w.alerts[0].severity, 'action_required');
  assert.match(w.alerts[0].recommended_action, /Reconnect/);
  assert.equal(w.meta.seen.filter((s) => /video_reels/.test(s.url)).length, 1, 'only the first row reached Meta');
  // reconnect releases the holds
  await w.store.releaseAuthHolds(w.accountId);
  assert.equal(w.row('a').status, 'queued');
});

test('S2-11 through the publisher: a run that dies mid-upload leaves the row uploading; after STUCK it resumes the same video', async () => {
  const w = await world();
  await w.enqueue('c1');
  w.meta.failNext('upload', 'partial');
  await w.run();
  const p = w.row('c1');
  assert.ok(p.external_handle, 'handle saved');
  // simulate a hard crash instead of a recorded retry: the row is left uploading
  Object.assign(p, { status: 'uploading', next_attempt_at: null, updated_at: new Date(T0.getTime() - 31 * 60_000) });
  await w.run();
  assert.equal(w.row('c1').status, 'published');
  assert.equal(w.meta.counts.start, 1);
});

test('S2-11: a recorded retry after a partial upload also resumes (queued + handle), and still counts for the daily limit', async () => {
  const w = await world();
  await w.enqueue('c1');
  await w.enqueue('c2');
  w.meta.failNext('upload', 'partial');
  await w.run();
  assert.equal(w.row('c1').status, 'queued');
  assert.ok(w.row('c1').external_handle);
  assert.equal(w.row('c2').last_error_class, 'daily_limit', 'c1 is in flight at Meta, so c2 waits');
  w.row('c1').next_attempt_at = null;
  await w.run();
  assert.equal(w.row('c1').status, 'published');
  assert.equal(w.meta.counts.start, 1);
});

test('processing at Meta after the poll budget → processing with a re-check time; the next run publishes without a new start', async () => {
  const w = await world({ meta: makeFakeMeta({ processingPolls: 6 }) });
  await w.enqueue('c1');
  await w.run();
  const p = w.row('c1');
  assert.equal(p.status, 'processing');
  assert.ok(p.next_attempt_at > T0);
  // review #5: each later run checks Meta ONCE (no 10 × 30 s poll per stuck row)
  for (let i = 0; i < 5 && w.row('c1').status !== 'published'; i++) {
    const before = w.meta.counts.status;
    w.setClock(new Date(w.row('c1').next_attempt_at.getTime() + 1000));
    await w.run();
    assert.equal(w.meta.counts.status - before, 1, 'one status check per run');
  }
  assert.equal(w.row('c1').status, 'published');
  assert.equal(w.meta.counts.start, 1);
});

test('a real row for a platform with no live adapter → held no_adapter, never posted', async () => {
  const w = await world();
  await w.store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'instagram', accountRef: 'quotequarry8', sourceKind: 'clip', sourceVideoId: 'ig1', options: { shadow: false } });
  await w.run();
  const p = w.db.tables.publications.find((x) => x.source_video_id === 'ig1');
  assert.equal(p.status, 'held');
  assert.equal(p.last_error_class, 'no_adapter');
});

test('S2-17: publisher log lines and attempt rows never carry the token', async () => {
  const w = await world();
  await w.enqueue('c1');
  w.meta.failNext('start', { status: 500, body: { error: { message: `bad access_token=${PAGE_TOKEN}` } } });
  const lines = [];
  await w.run({ log: (m) => lines.push(m) });
  const text = lines.join('\n') + JSON.stringify(w.db.tables.publication_attempts) + JSON.stringify(w.db.tables.publications);
  assert.ok(!text.includes(PAGE_TOKEN));
});

test('review #2: when SOCIAL_V2 is not live, a new real post is held "paused" (nothing sent); the first live run puts it back and posts it', async () => {
  const w = await world();
  await w.enqueue('c1');
  await w.run({ mode: 'shadow' });
  assert.equal(w.row('c1').status, 'held');
  assert.equal(w.row('c1').last_error_class, 'paused');
  assert.equal(w.meta.counts.start, 0);
  await w.run({ mode: 'live' }); // releases, then the next claim posts
  await w.run({ mode: 'live' });
  assert.equal(w.row('c1').status, 'published');
});

test('review #2: a post already at Meta still finishes when posting is paused (no stranded upload)', async () => {
  const w = await world();
  await w.enqueue('c1');
  w.meta.failNext('upload', 'partial');
  await w.run();
  w.row('c1').next_attempt_at = null;
  await w.run({ mode: 'off' });
  assert.equal(w.row('c1').status, 'published');
  assert.equal(w.meta.counts.start, 1);
});

test('review #8: a Disconnected account holds its posts without "needs reconnecting" or a phone alert', async () => {
  const w = await world({ token: { ok: false, errorClass: 'account_disconnected', detail: 'Facebook was disconnected in Studio' } });
  await w.enqueue('c1');
  await w.run();
  assert.equal(w.row('c1').status, 'held');
  assert.equal(w.row('c1').last_error_class, 'account_disconnected');
  assert.equal(w.db.tables.social_accounts[0].status, 'connected', 'status not overwritten by the publisher');
  assert.equal(w.alerts.length, 0);
});

test('review #10: a row another run owns is skipped — not recorded, not overwritten', async () => {
  const w = await world({ markUploading: async () => ({ ok: false, error: 'handle_already_set' }) });
  await w.enqueue('c1');
  await w.run();
  assert.equal(w.row('c1').status, 'processing', 'left as the claim set it for the owning run');
  assert.equal(w.db.tables.publication_attempts.length, 0);
});

test('review #5: an upload Meta never confirms is failed after 3 days instead of being re-checked forever', async () => {
  const w = await world({ meta: makeFakeMeta({ processingPolls: 1e9 }) });
  await w.enqueue('c1');
  await w.run();
  assert.equal(w.row('c1').status, 'processing');
  w.setClock(new Date(T0.getTime() + STALE_MS + 60_000));
  await w.run();
  assert.equal(w.row('c1').status, 'failed');
  assert.match(w.row('c1').last_error, /never confirmed this Reel within 3 days/);
});
