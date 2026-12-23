// #132 public service S7 — the publisher for CREATOR rows (spec D6, D7, D8,
// D10, D12; EARS SVC-19, SVC-24, SVC-26..SVC-32, SVC-39). Real social store
// and svc media store on the in-memory Neon stand-in, S6's real TikTok
// adapter and token manager against the fake TikTok. Nothing reaches the
// network. QA: docs/qa/svc-s7-qa.md rows 4–17.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPublisher, liveAdapters, ADAPTERS } from '../social-publisher.mjs';
import dryrun from '../lib/social/adapters/dryrun.mjs';
import { makeTiktokAdapter, checkTikTokSpec } from '../lib/social/adapters/tiktok.mjs';
import { makeTikTokTokens } from '../lib/social/tiktok-token.mjs';
import { makeLoadMedia } from '../lib/social/media.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { encryptToken, tokenAad } from '../lib/social/social-vault.mjs';
import { makeSvcMediaStore, mediaPathname } from '../studio/lib/svc/svc-store-media.mjs';
import { svcConfig, svcOutcome, makeSvcPublishDb, makeTikTokLoadMedia, SVC_LATE_MS, TOO_LATE_TEXT, PAUSED_TEXT } from '../lib/social/svc-publish.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';
import { makeFakeTikTok } from './fixtures/fake-tiktok.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T0 = new Date('2026-12-24T10:00:00Z');
const C1 = '11111111-1111-4111-8111-111111111111';
const C2 = '22222222-2222-4222-8222-222222222222';
const OPEN1 = 'open-creator-one-0001';
const OPEN2 = 'open-creator-two-0002';
const CAPTION = 'My private caption #secret';
const EMAIL = 'creator.one@example.com';
const BLOB_TOKEN = 'vercel_blob_rw_TESTSTORE_' + 'x'.repeat(24);
const SAVED = { ...process.env };
beforeEach(() => { process.env.MASTER_KEY = 'svc-publisher-test-' + 'k'.repeat(32); });
afterEach(() => { for (const k of ['MASTER_KEY', 'SVC_BLOB_READ_WRITE_TOKEN']) { if (SAVED[k] === undefined) delete process.env[k]; else process.env[k] = SAVED[k]; } });

const mp4 = (n = 2048) => Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), crypto.randomBytes(n)]);

// The publisher's own svc statements, on top of the shared fake (they are
// matched by their exact heads so a changed statement fails the test).
function withSvcSql(db) {
  const inner = db.client;
  const calls = [];
  db.svcCalls = calls;
  db.client = async (sqlText, params = []) => {
    const sql = sqlText.replace(/\s+/g, ' ').trim();
    if (sql === 'SELECT status FROM svc_creators WHERE id = $1') {
      calls.push('creatorStatus');
      if (db.creatorDown) throw new Error('connect ECONNREFUSED');
      return db.tables.svc_creators.filter((c) => c.id === params[0]).map((c) => ({ status: c.status }));
    }
    if (sql.startsWith("UPDATE publications SET status = 'queued', next_attempt_at = NULL, last_error_class = NULL, last_error = NULL, updated_at = $1 WHERE origin = 'svc' AND status = 'held' AND last_error_class = 'paused'")) {
      calls.push('releasePaused');
      const hit = db.tables.publications.filter((p) => p.origin === 'svc' && p.status === 'held' && p.last_error_class === 'paused');
      for (const p of hit) Object.assign(p, { status: 'queued', next_attempt_at: null, last_error_class: null, last_error: null, updated_at: params[0] });
      return hit.map((p) => ({ id: p.id }));
    }
    if (sql.startsWith('SELECT m.blob_pathname FROM svc_media m WHERE m.id = $1 AND m.creator_id = $2 AND m.status <> \'deleted\' AND NOT EXISTS')) {
      calls.push('freeMedia');
      const free = ['draft', 'published', 'failed', 'cancelled'];
      return db.tables.svc_media.filter((m) => m.id === params[0] && m.creator_id === params[1] && m.status !== 'deleted'
        && !db.tables.publications.some((p) => p.media_id === m.id && p.creator_id === m.creator_id && !free.includes(p.status)))
        .map((m) => ({ blob_pathname: m.blob_pathname }));
    }
    return inner(sqlText, params);
  };
  return db;
}

async function world({ live = true, keys = true, dailyLimit = 5, creatorInfo = {}, audited = false, duration = 30, probe = null, killAfter = null } = {}) {
  const db = withSvcSql(makeSocialFakeDb({ svcCreators: true }));
  let clock = T0;
  const now = () => clock;
  const warns = [];
  const warn = (m) => warns.push(String(m));
  const store = makeSocialStore({ dbClient: (s, p) => db.client(s, p), warn, now });
  const media = makeSvcMediaStore({ dbClient: (s, p) => db.client(s, p), warn, now });
  db.tables.svc_creators.push({ id: C1, email: EMAIL, status: 'active' }, { id: C2, email: 'two@example.com', status: 'active' });
  const tt = makeFakeTikTok();
  tt.addUser(OPEN1, { creatorInfo });
  tt.addUser(OPEN2);
  const accounts = {};
  for (const [creatorId, openId] of [[C1, OPEN1], [C2, OPEN2]]) {
    const pair = tt.seedPair(openId);
    const id = crypto.randomUUID();
    const tokenEnc = encryptToken({ access_token: pair.access_token, refresh_token: pair.refresh_token, open_id: openId }, { aad: tokenAad(id) });
    const up = await store.upsertCreatorAccount({ creatorId, id, platform: 'tiktok', externalId: openId, displayName: 'TT ' + openId, tokenEnc, scopes: ['user.info.basic', 'video.publish'],
      accessExpiresAt: new Date(T0.getTime() + 20 * 3_600_000), refreshExpiresAt: new Date(T0.getTime() + 100 * 86_400_000) });
    assert.equal(up.ok, true, JSON.stringify(up));
    accounts[creatorId] = { id, openId, pair };
  }
  // fake private Blob store
  const blobs = new Map();
  const blobCalls = { get: [], del: [] };
  const get = async (pathname, opts) => {
    blobCalls.get.push({ pathname, token: opts.token, access: opts.access });
    const b = blobs.get(pathname);
    if (!b) return { statusCode: 404 };
    return { statusCode: 200, headers: new Headers({ 'content-length': String(b.length) }), stream: { async *[Symbol.asyncIterator]() { yield b; }, cancel: async () => {} } };
  };
  const reads = [];
  const deleteBlob = async (pathname) => {
    blobCalls.del.push(pathname);
    if (db.blobDeleteFails) return { ok: false, error: 'boom' };
    blobs.delete(pathname);
    return { ok: true };
  };
  const tokens = makeTikTokTokens({ store, clientKey: tt.clientKey, clientSecret: tt.clientSecret, fetchImpl: tt.fetch, now, warn, sleep: async () => {} });
  let killed = false;
  const fetch = async (url, init = {}) => {
    if (killAfter && !killed && killAfter(new URL(String(url)), init)) { killed = true; throw new Error('runner killed'); }
    return tt.fetch(url, init);
  };
  const loadMedia = makeTikTokLoadMedia({
    check: checkTikTokSpec,
    recordRead: (n) => { reads.push(n); return media.recordBlobRead(n); },
    loader: (o) => makeLoadMedia({ ...o, probe: probe || (async () => ({ width: 1080, height: 1920, duration })), svcBlob: o.svcBlob ? { ...o.svcBlob, token: BLOB_TOKEN, get } : null }),
  });
  const tiktok = makeTiktokAdapter({
    fetch, getToken: (pub, { force = false } = {}) => tokens.getAccessToken(pub.social_account_id, { force }), loadMedia,
    markUploading: (id, h, hash) => store.markUploading(id, h, hash), replaceHandle: (id, o, n, hash) => store.replaceHandle(id, o, n, hash),
    audited: () => audited, sleep: async () => {}, pollTries: 2, pollMs: 0,
  });
  const svcDb = makeSvcPublishDb({ dbClient: (s, p) => db.client(s, p), mediaStore: media, deleteBlob, now });
  const svc = { live, keys, dailyLimit, db: svcDb };
  const alerts = [];
  const lines = [];
  const run = (extra = {}) => runPublisher({ store, adapters: { tiktok }, log: (m) => lines.push(m), now, alert: async (f) => alerts.push(f), mode: 'live', svc, ...extra });

  const tiktokChoice = { privacy_level: 'SELF_ONLY', disable_comment: true, disable_duet: true, disable_stitch: true, brand_content_toggle: false, brand_organic_toggle: false, is_aigc: false };
  /** upload → draft → (confirm) — the creator-zone path S3/S4 built. */
  async function post(creatorId = C1, { confirm = true, scheduledFor = null, tiktok: choice = {}, bytes = mp4() } = {}) {
    const mediaId = crypto.randomUUID();
    const pathname = mediaPathname(creatorId, mediaId);
    assert.equal((await media.createMedia(creatorId, { id: mediaId, pathname })).ok, true);
    assert.equal((await media.markMediaReady(creatorId, mediaId, { bytes: bytes.length, durationS: duration })).ok, true);
    blobs.set(pathname, bytes);
    const d = await media.createDraft(creatorId, { mediaId, accountId: accounts[creatorId].id });
    assert.equal(d.ok, true, JSON.stringify(d));
    if (confirm) {
      const c = await media.confirmPost(creatorId, d.id, { caption: CAPTION, tiktok: { ...tiktokChoice, ...choice }, scheduledFor: scheduledFor || clock });
      assert.equal(c.ok, true, JSON.stringify(c));
    }
    return { id: d.id, mediaId, pathname };
  }
  const row = (id) => db.tables.publications.find((p) => p.id === id);
  const mediaRow = (id) => db.tables.svc_media.find((m) => m.id === id);
  return { db, store, media, tt, accounts, blobs, blobCalls, reads, run, post, row, mediaRow, lines, alerts, warns, svc, setClock: (d) => { clock = d; } };
}

// ---------------------------------------------------------------- rows 4, 5, 17
test('row 4: a creator row never reaches the dry run; with no svc wiring it is held paused and nothing is sent', async () => {
  const w = await world();
  const p = await w.post();
  const r = await w.run({ svc: null, adapters: { dryrun: { process: async () => { throw new Error('dry run must not see a creator row'); } } } });
  assert.deepEqual(r.byStatus, { held: 1 });
  assert.equal(w.row(p.id).status, 'held');
  assert.equal(w.row(p.id).last_error_class, 'paused');
  assert.equal(w.row(p.id).last_error, PAUSED_TEXT);
  assert.equal(w.row(p.id).attempts, 0, 'waiting is not an attempt');
  assert.equal(w.tt.st.calls.length, 0);
  assert.equal(w.blobCalls.get.length, 0);
});

test('row 5 (SVC-31): SVC_PUBLISH off → held paused; on again → released and posted; SOCIAL_V2 never releases a creator row, the svc switch never releases a pipeline row', async () => {
  const w = await world({ live: false });
  const p = await w.post();
  // an owner's pipeline row paused by SOCIAL_V2
  await w.store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: '114550268199751' });
  await w.store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: '114550268199751', sourceKind: 'clip', sourceVideoId: 'fbv1', options: { shadow: false }, scheduledFor: T0 });
  const facebook = { process: async () => ({ phase: 'poll', status: 'published', externalHandle: 'h' }) };
  const both = { tiktok: (await liveAdapters(w.store, { env: {} })).tiktok, facebook };
  await w.run({ mode: 'shadow', adapters: { ...both } });
  const fb = w.db.tables.publications.find((x) => x.source_video_id === 'fbv1');
  assert.deepEqual([w.row(p.id).status, w.row(p.id).last_error_class], ['held', 'paused']);
  assert.deepEqual([fb.status, fb.last_error_class], ['held', 'paused']);
  // SOCIAL_V2 live, svc still off: only the pipeline row is released
  await w.run({ mode: 'live', adapters: { ...both } });
  assert.equal(w.row(p.id).status, 'held', 'SOCIAL_V2 does not release a creator row');
  assert.ok(!w.db.svcCalls.includes('releasePaused'));
  // SOCIAL_V2 off, svc on: only the creator row is released, and it posts
  fb.status = 'held'; fb.last_error_class = 'paused';
  w.svc.live = true;
  w.lines.length = 0;
  await w.run({ mode: 'shadow' });
  assert.equal(w.row(p.id).status, 'published', JSON.stringify(w.row(p.id)));
  assert.deepEqual([fb.status, fb.last_error_class], ['held', 'paused'], 'the svc switch does not release a pipeline row');
  assert.equal(w.lines[0], '[social-publisher] creator posting is on: 1 paused creator post(s) back in the queue');
  assert.equal(w.tt.st.posts.length, 1);
});

test('row 17: keys missing → svcConfig not live; liveAdapters keeps TikTok on the dry run; creator rows wait; pipeline still posts', async () => {
  assert.deepEqual(svcConfig({}), { publish: false, keys: false, blob: false, clientKey: '', clientSecret: '', audited: false, dailyLimit: 5, live: false });
  assert.equal(svcConfig({ SVC_PUBLISH: 'on', SVC_TIKTOK_CLIENT_KEY: 'k', SVC_TIKTOK_CLIENT_SECRET: 's' }).live, false, 'no svc Blob token → not live');
  assert.equal(svcConfig({ SVC_PUBLISH: 'on', SVC_TIKTOK_CLIENT_KEY: 'k', SVC_TIKTOK_CLIENT_SECRET: 's', SVC_BLOB_READ_WRITE_TOKEN: BLOB_TOKEN }).live, true);
  assert.equal(svcConfig({ SVC_DAILY_LIMIT_TIKTOK: '9' }).dailyLimit, 9);
  assert.equal(svcConfig({ SVC_DAILY_LIMIT_TIKTOK: 'lots' }).dailyLimit, 5);
  const w = await world();
  const off = await liveAdapters(w.store, { env: {} });
  assert.equal(off.tiktok, dryrun, 'no keys → no TikTok adapter');
  assert.equal(off.tiktok, ADAPTERS.tiktok);
  assert.equal(typeof off.facebook.process, 'function');
  const on = await liveAdapters(w.store, { env: { SVC_TIKTOK_CLIENT_KEY: 'k', SVC_TIKTOK_CLIENT_SECRET: 's' } });
  assert.equal(on.tiktok.name, 'tiktok');
  // the production map with keys unset: creator row held paused, no TikTok/Blob call
  const p = await w.post();
  await w.run({ adapters: off, svc: { ...w.svc, live: false, keys: false } });
  assert.deepEqual([w.row(p.id).status, w.row(p.id).last_error_class], ['held', 'paused']);
  assert.equal(w.tt.st.calls.length, 0);
  assert.equal(w.blobCalls.get.length, 0);
});

test('row 17: the workflow only adds env lines — schedule, triggers, permissions and the run command are unchanged', () => {
  const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/social-publish.yml'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(yml, /schedule:\n {4}- cron: '10,30,50 \* \* \* \*'   # every 20 min\n {2}workflow_dispatch:/);
  assert.match(yml, /permissions:\n {2}contents: read\n/);
  assert.match(yml, /if \[ "\$PROBE" = "instagram" \]; then\n {12}node social-publisher\.mjs --probe-instagram\n {10}else\n {12}node social-publisher\.mjs --limit "\$\{LIMIT:-20\}"\n {10}fi/);
  for (const name of ['SVC_BLOB_READ_WRITE_TOKEN', 'SVC_TIKTOK_CLIENT_KEY', 'SVC_TIKTOK_CLIENT_SECRET']) {
    assert.match(yml, new RegExp(`${name}: \\$\\{\\{ secrets\\.${name} \\}\\}`), name);
  }
  assert.match(yml, /SVC_PUBLISH: \$\{\{ vars\.SVC_PUBLISH \|\| 'off' \}\}/);
  assert.match(yml, /SVC_TIKTOK_AUDITED: \$\{\{ vars\.SVC_TIKTOK_AUDITED \|\| 'off' \}\}/);
  assert.match(yml, /SVC_DAILY_LIMIT_TIKTOK: \$\{\{ vars\.SVC_DAILY_LIMIT_TIKTOK \|\| '5' \}\}/);
  assert.match(yml, /SOCIAL_V2: \$\{\{ vars\.SOCIAL_V2 \|\| 'shadow' \}\}/);
});

// ---------------------------------------------------------------- rows 6, 7, 8
test('row 6 (SVC-26, SVC-39): suspended → held creator_suspended (S8 Reactivate releases it); deleted → cancelled; waitlisted → held; creator unreadable → waits, nothing sent', async () => {
  const w = await world();
  const p = await w.post();
  w.db.tables.svc_creators[0].status = 'suspended';
  await w.run();
  assert.deepEqual([w.row(p.id).status, w.row(p.id).last_error_class], ['held', 'creator_suspended']);
  w.db.tables.svc_creators[0].status = 'waitlisted';
  w.row(p.id).status = 'queued';
  await w.run();
  assert.deepEqual([w.row(p.id).status, w.row(p.id).last_error_class], ['held', 'creator_not_active']);
  w.db.creatorDown = true;
  w.row(p.id).status = 'queued';
  await w.run();
  assert.deepEqual([w.row(p.id).status, w.row(p.id).last_error_class], ['queued', 'retryable']);
  assert.ok(w.row(p.id).next_attempt_at > T0);
  w.db.creatorDown = false;
  w.db.tables.svc_creators.splice(0, 1);
  w.row(p.id).next_attempt_at = null;
  await w.run();
  assert.deepEqual([w.row(p.id).status, w.row(p.id).last_error_class], ['cancelled', 'creator_not_active']);
  assert.equal(w.tt.st.calls.length, 0, 'TikTok never asked');
  assert.equal(w.blobCalls.get.length, 0);
});

test('row 7 (SVC-26): another creator\'s account → failed tenant_mismatch; removed account → cancelled; revoked → held; needs reconnecting → held auth with no owner alert', async () => {
  const w = await world();
  const p = await w.post();
  w.row(p.id).social_account_id = w.accounts[C2].id; // a forged row: C1's post on C2's account
  await w.run();
  assert.deepEqual([w.row(p.id).status, w.row(p.id).last_error_class], ['failed', 'tenant_mismatch']);
  assert.equal(w.tt.st.calls.length, 0);
  const q = await w.post(C2);
  w.db.tables.social_accounts.find((a) => a.id === w.accounts[C2].id).status = 'revoked';
  await w.run();
  assert.deepEqual([w.row(q.id).status, w.row(q.id).last_error_class], ['held', 'account_disconnected']);
  w.db.tables.social_accounts.find((a) => a.id === w.accounts[C2].id).status = 'needs_relogin';
  w.row(q.id).status = 'queued';
  await w.run();
  assert.deepEqual([w.row(q.id).status, w.row(q.id).last_error_class], ['held', 'auth']);
  assert.equal(w.alerts.length, 0, 'a creator\'s reconnect is never an owner alert');
  w.db.tables.social_accounts = w.db.tables.social_accounts.filter((a) => a.id !== w.accounts[C2].id);
  w.row(q.id).status = 'queued';
  await w.run();
  assert.deepEqual([w.row(q.id).status, w.row(q.id).last_error_class], ['cancelled', 'account_disconnected']);
  assert.equal(w.tt.st.calls.length, 0);
});

test('row 8 (SVC-24): a queued row without consented_at → awaiting_confirm, nothing sent; a draft is never claimed', async () => {
  const w = await world();
  const draft = await w.post(C1, { confirm: false });
  const p = await w.post(C2);
  w.row(p.id).consented_at = null;
  const r = await w.run();
  assert.equal(r.claimed, 1, 'the draft is not claimable');
  assert.equal(w.row(draft.id).status, 'draft');
  assert.deepEqual([w.row(p.id).status, w.row(p.id).last_error_class], ['awaiting_confirm', 'consent_required']);
  assert.equal(w.row(p.id).attempts, 0);
  assert.equal(w.tt.st.calls.length, 0);
});

// ---------------------------------------------------------------- rows 9–12
test('row 9 (SVC-27): TikTok no longer offers the chosen privacy at post time → awaiting_confirm "TikTok settings changed", init never called, blob kept', async () => {
  const w = await world({ creatorInfo: { privacy_level_options: ['PUBLIC_TO_EVERYONE'] }, audited: true });
  const p = await w.post(C1, { tiktok: { privacy_level: 'SELF_ONLY' } });
  await w.run();
  assert.equal(w.row(p.id).status, 'awaiting_confirm');
  assert.equal(w.row(p.id).last_error_class, 'settings_changed');
  assert.match(w.row(p.id).last_error, /TikTok settings changed — open and confirm again/);
  assert.equal(w.tt.st.inits, 0);
  assert.ok(w.blobs.has(p.pathname), 'the creator can still confirm again');
  assert.equal(w.blobCalls.del.length, 0);
});

test('row 9: a video now longer than the account allows → awaiting_confirm, nothing sent', async () => {
  const w = await world({ creatorInfo: { max_video_post_duration_sec: 20 }, duration: 45 });
  const p = await w.post();
  await w.run();
  assert.equal(w.row(p.id).status, 'awaiting_confirm');
  assert.match(w.row(p.id).last_error, /too long for this TikTok account \(max 20 s\)/);
  assert.equal(w.tt.st.inits, 0);
});

test('row 10 (SVC-29): 5 posts per TikTok account per UTC day, then the next waits until 00:00 UTC without an attempt; env override', async () => {
  const w = await world({ dailyLimit: 2 });
  const ids = [];
  for (let i = 0; i < 3; i++) ids.push((await w.post(C1)).id);
  await w.run();
  assert.deepEqual(ids.map((id) => w.row(id).status), ['published', 'published', 'queued']);
  const third = w.row(ids[2]);
  assert.equal(third.last_error_class, 'daily_limit');
  assert.equal(third.next_attempt_at.toISOString(), '2026-12-25T00:00:00.000Z');
  assert.equal(third.attempts, 0);
  w.setClock(new Date('2026-12-25T00:10:00Z'));
  await w.run();
  assert.equal(w.row(ids[2]).status, 'published');
  assert.equal((await world()).svc.dailyLimit, 5, 'default 5');
});

test('row 10 (SVC-29): at most 3 creator rows per creator per run, oldest first — another creator still gets a turn', async () => {
  const w = await world({ dailyLimit: 50 });
  const c1 = [];
  for (let i = 0; i < 5; i++) c1.push((await w.post(C1)).id);
  const c2 = (await w.post(C2)).id;
  const r = await w.run({ limit: 4 });
  assert.equal(r.claimed, 4);
  assert.deepEqual(c1.map((id) => w.row(id).status), ['published', 'published', 'published', 'queued', 'queued'], 'the 3 oldest of C1');
  assert.equal(w.row(c2).status, 'published', 'C2 was not starved');
});

test('row 11 (D8): no 3-day stale cancel for creator rows — more than 24 h late → failed too_late; 23 h late still posts', async () => {
  const w = await world();
  const late = await w.post(C1, { scheduledFor: new Date(T0.getTime() - SVC_LATE_MS - 60_000) });
  const ok = await w.post(C2, { scheduledFor: new Date(T0.getTime() - 23 * 3_600_000) });
  await w.run();
  assert.deepEqual([w.row(late.id).status, w.row(late.id).last_error_class, w.row(late.id).last_error], ['failed', 'too_late', TOO_LATE_TEXT]);
  assert.equal(w.row(ok.id).status, 'published');
  assert.equal(w.tt.st.posts.length, 1);
});

test('row 12 (SVC-28): end to end — publish_id saved before the first byte; killed after init and re-run → one TikTok post', async () => {
  const w = await world({ killAfter: (u, init) => String(init.method).toUpperCase() === 'PUT' });
  const p = await w.post();
  await w.run();
  const after = w.row(p.id);
  assert.ok(after.external_handle, 'the handle was saved before the upload was attempted');
  assert.equal(w.tt.st.posts.length, 0);
  assert.notEqual(after.status, 'published');
  // next run: the row is due again (retry delay passed)
  after.next_attempt_at = null;
  if (after.status === 'uploading') after.updated_at = new Date(T0.getTime() - 3_600_000);
  w.setClock(new Date(T0.getTime() + 3_600_000));
  await w.run();
  assert.equal(w.row(p.id).status, 'published', JSON.stringify(w.row(p.id)));
  assert.equal(w.tt.st.posts.length, 1, 'exactly one post reached the profile');
  assert.equal(w.tt.st.inits, 2, 'one re-init, only because the first upload never completed');
});

// ---------------------------------------------------------------- row 13
test('row 13: adapter outcomes → states (unaudited text, quota, rate limit, auth, blocked, config)', async () => {
  // unaudited (SVC-30)
  let w = await world();
  let p = await w.post();
  w.tt.failNext('init', { status: 403, body: { data: {}, error: { code: 'unaudited_client_can_only_post_to_private_accounts', message: '', log_id: 'L' } } });
  await w.run();
  assert.equal(w.row(p.id).status, 'failed');
  assert.equal(w.row(p.id).last_error, "TikTok only allows private accounts until our app's audit is done");
  // quota → next UTC day, no attempt
  w = await world(); p = await w.post();
  w.tt.failNext('init', { status: 403, body: { data: {}, error: { code: 'spam_risk_too_many_posts', message: '', log_id: 'L' } } });
  await w.run();
  assert.deepEqual([w.row(p.id).status, w.row(p.id).last_error_class, w.row(p.id).attempts], ['queued', 'quota', 0]);
  assert.equal(w.row(p.id).next_attempt_at.toISOString(), '2026-12-25T00:00:00.000Z');
  // rate limited → TikTok's wait, no attempt
  w = await world(); p = await w.post();
  w.tt.failNext('init', { status: 429, body: { data: {}, error: { code: 'rate_limit_exceeded', message: '', log_id: 'L' } } });
  await w.run();
  assert.deepEqual([w.row(p.id).status, w.row(p.id).last_error_class, w.row(p.id).attempts], ['queued', 'rate_limited', 0]);
  // banned → failed
  w = await world(); p = await w.post();
  w.tt.failNext('init', { status: 403, body: { data: {}, error: { code: 'spam_risk_user_banned_from_posting', message: '', log_id: 'L' } } });
  await w.run();
  assert.deepEqual([w.row(p.id).status, w.row(p.id).last_error_class], ['failed', 'account_blocked']);
  // 5xx → retry with backoff (an attempt used)
  w = await world(); p = await w.post();
  w.tt.failNext('init', { status: 500, body: { data: {}, error: { code: 'internal_error', message: '', log_id: 'L' } } });
  await w.run();
  assert.deepEqual([w.row(p.id).status, w.row(p.id).last_error_class, w.row(p.id).attempts], ['queued', 'retryable', 1]);
  assert.equal(w.row(p.id).next_attempt_at.toISOString(), new Date(T0.getTime() + 5 * 60_000).toISOString());
  // dead token twice → auth: account needs_relogin, its queued rows held, no alert
  w = await world(); p = await w.post(); const p2 = await w.post();
  w.tt.failNext('creatorinfo', { status: 401, body: { data: {}, error: { code: 'access_token_invalid', message: '', log_id: 'L' } } }, 2);
  w.tt.failNext('refresh', { status: 400, body: { error: 'invalid_grant', error_description: 'x', log_id: 'L' } });
  await w.run();
  assert.equal(w.row(p.id).status, 'held');
  assert.equal(w.row(p2.id).status, 'held');
  assert.equal(w.db.tables.social_accounts.find((a) => a.id === w.accounts[C1].id).status, 'needs_relogin');
  assert.equal(w.alerts.length, 0);
  // our own keys refused → waits an hour, no attempt, account untouched
  assert.deepEqual(svcOutcome({ phase: 'prepare', errorClass: 'config', detail: 'x' }), { phase: 'prepare', errorClass: 'config', detail: 'x', status: 'queued', retryInMs: 3_600_000, attemptsDelta: -1 });
  assert.equal(svcOutcome({ errorClass: 'settings_changed' }).status, 'awaiting_confirm');
  assert.equal(svcOutcome({ errorClass: 'terminal_content' }).status, 'failed');
  assert.deepEqual(svcOutcome({ skip: true }), { skip: true });
});

test('row 13: still processing at TikTok → processing, checked again later; another run owns the row → skipped and left alone', async () => {
  const w = await world();
  const p = await w.post();
  // TikTok keeps answering PROCESSING_DOWNLOAD
  w.tt.st.statusScript = new Map();
  const realSet = w.tt.st.uploads.set.bind(w.tt.st.uploads);
  w.tt.st.uploads.set = (k, v) => { w.tt.st.statusScript.set(k, [{ status: 'PROCESSING_DOWNLOAD' }, { status: 'PROCESSING_DOWNLOAD' }]); return realSet(k, v); };
  await w.run();
  assert.equal(w.row(p.id).status, 'processing');
  assert.ok(w.row(p.id).next_attempt_at > T0);
  assert.ok(w.blobs.has(p.pathname), 'blob kept while TikTok is still working');
  // a second run that finds the handle already set by someone else → skip
  const q = await w.post(C2);
  w.row(q.id).external_handle = null;
  const store = w.store;
  const mark = store.markUploading;
  store.markUploading = async () => ({ ok: false, error: 'handle_already_set' });
  w.lines.length = 0;
  await w.run();
  store.markUploading = mark;
  assert.ok(w.lines.includes(`[social-publisher] svc ${q.id.replace(/-/g, '').slice(0, 8)} → skipped`), w.lines.join('\n'));
});

// ---------------------------------------------------------------- rows 14, 15
test('row 14 (SVC-19): the last post of a video ends → blob deleted by its stored path, media marked deleted; a failed post frees it too', async () => {
  const w = await world();
  const p = await w.post();
  await w.run();
  assert.equal(w.row(p.id).status, 'published');
  assert.deepEqual(w.blobCalls.del, [p.pathname]);
  assert.equal(w.mediaRow(p.mediaId).status, 'deleted');
  const late = await w.post(C1, { scheduledFor: new Date(T0.getTime() - SVC_LATE_MS - 1000) });
  await w.run();
  assert.equal(w.row(late.id).status, 'failed');
  assert.deepEqual(w.blobCalls.del, [p.pathname, late.pathname]);
});

test('row 14: another post still needs the video → blob kept; a failed Blob delete leaves the media row for the cleanup job; a path mismatch never deletes', async () => {
  const w = await world();
  const p = await w.post();
  // a second post (other account) of the same video, still queued for later
  w.db.tables.publications.push({ ...w.row(p.id), id: crypto.randomUUID(), dedupe_key: 'other', status: 'queued', scheduled_for: new Date(T0.getTime() + 86_400_000), social_account_id: w.accounts[C2].id });
  await w.run();
  assert.equal(w.row(p.id).status, 'published');
  assert.equal(w.blobCalls.del.length, 0);
  assert.equal(w.mediaRow(p.mediaId).status, 'ready');
  // delete fails → row stays for cleanup
  const w2 = await world();
  w2.db.blobDeleteFails = true;
  const q = await w2.post();
  await w2.run();
  assert.equal(w2.row(q.id).status, 'published');
  assert.deepEqual(w2.blobCalls.del, [q.pathname]);
  assert.equal(w2.mediaRow(q.mediaId).status, 'ready', 'left for svc-cleanup');
  // the row's source_asset names another path → never deleted
  const db = makeSvcPublishDb({ dbClient: (s, prm) => w2.db.client(s, prm), mediaStore: w2.media, deleteBlob: async () => { throw new Error('must not delete'); } });
  w2.db.blobDeleteFails = false;
  const r = await db.freeMedia({ ...w2.row(q.id), source_asset: { kind: 'blob', pathname: 'svc/x/y.mp4' } });
  assert.deepEqual(r, { ok: true, deleted: false, reason: 'path_mismatch' });
});

test('row 15 (S4): the Blob read is counted before the bytes are taken; a video the media rule refuses → media rejected (and its blob freed)', async () => {
  const w = await world();
  const p = await w.post();
  await w.run();
  assert.equal(w.reads.length, 1);
  assert.equal(w.reads[0], 2060, 'the whole file size, counted once');
  assert.equal(w.db.tables.svc_blob_reads[0].bytes > 0, true);
  assert.equal(w.blobCalls.get[0].token, BLOB_TOKEN);
  assert.equal(w.blobCalls.get[0].access, 'private');
  assert.equal(w.blobCalls.get[0].pathname, p.pathname);
  const w2 = await world({ probe: async () => ({ width: 100, height: 100, duration: 30 }) });
  const q = await w2.post();
  await w2.run();
  assert.deepEqual([w2.row(q.id).status, w2.row(q.id).last_error_class], ['failed', 'terminal_media']);
  assert.equal(w2.mediaRow(q.mediaId).reject_reason.includes('360'), true);
  assert.equal(w2.tt.st.inits, 0);
  // without the read counter, a blob load waits (S4 Hobby guard)
  const lm = makeTikTokLoadMedia({ check: checkTikTokSpec, recordRead: null });
  const r = await lm({ source_asset: { kind: 'blob', pathname: q.pathname } });
  assert.equal(r.errorClass, 'retryable');
});

// ---------------------------------------------------------------- row 16
test('row 16 (SVC-32): log spy — creator rows log only "svc <8> → <status>"; no token, upload_url, blob path, caption, email or open_id anywhere', async () => {
  const w = await world({ dailyLimit: 1 });
  const out = [];
  const origLog = console.log; const origWarn = console.warn; const origErr = console.error;
  console.log = (...a) => out.push(a.join(' ')); console.warn = (...a) => out.push(a.join(' ')); console.error = (...a) => out.push(a.join(' '));
  try {
    const a = await w.post(C1);
    const b = await w.post(C1);           // daily limit
    const c = await w.post(C2, { scheduledFor: new Date(T0.getTime() - SVC_LATE_MS - 1) }); // too late
    w.tt.failNext('init', { status: 500, body: { data: {}, error: { code: 'internal_error', message: 'upload_url=https://open-upload.tiktokapis.com/upload/?x', log_id: 'L' } } });
    await w.run();
    await w.run({ svc: null });
    void a; void b; void c;
  } finally { console.log = origLog; console.warn = origWarn; console.error = origErr; }
  const lines = w.lines.filter((l) => !l.startsWith('[social-publisher] done:'));
  assert.ok(lines.length >= 3);
  for (const l of lines) assert.match(l, /^\[social-publisher\] svc [0-9a-f]{8} → [a-z_]+$/, l);
  const everything = [...w.lines, ...out, ...w.warns,
    ...w.db.tables.publication_attempts.map((x) => `${x.detail} ${x.error_code}`),
    ...w.db.tables.publications.map((x) => `${x.last_error}`)].join('\n');
  const secrets = [CAPTION, EMAIL, OPEN1, OPEN2, 'svc/' + C1, BLOB_TOKEN, 'open-upload.tiktokapis.com', 'upload_token', 'blob.vercel-storage.com',
    w.accounts[C1].pair.access_token, w.accounts[C1].pair.refresh_token, w.tt.clientSecret];
  for (const s of secrets) assert.ok(!everything.includes(s), `leaked: ${s.slice(0, 12)}…`);
  for (const p of w.db.tables.publications) assert.ok(!w.lines.join('\n').includes(p.id), 'never the full publication id');
});
