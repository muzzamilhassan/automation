// #132 public service S6 — POST /api/svc/tiktok/webhook (spec D11, D12;
// EARS SVC-16). Signed per https://developers.tiktok.com/docs/en/webhooks-verification
// (TikTok-Signature: t=<unix s>,s=<hex HMAC-SHA256(client_secret, t + "." + body)>).
// Real social-store on the in-memory DB + fake TikTok. QA: docs/qa/svc-s6-qa.md rows 11, 17, 18.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  handleTikTokWebhook, verifyTikTokSignature, startTikTokConnect, completeTikTokConnect, TT_STATE_COOKIE, WEBHOOK_MAX_AGE_SEC,
} from '../studio/lib/svc/svc-tiktok-connect.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { decryptToken, tokenAad } from '../lib/social/social-vault.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';
import { makeFakeTikTok } from './fixtures/fake-tiktok.mjs';

const SAVED = process.env.MASTER_KEY;
beforeEach(() => { process.env.MASTER_KEY = 'svc-tiktok-webhook-test-' + 'w'.repeat(32); });
afterEach(() => { if (SAVED === undefined) delete process.env.MASTER_KEY; else process.env.MASTER_KEY = SAVED; });

const C1 = { id: 'c1111111-1111-4111-8111-111111111111', status: 'active' };
const T0 = new Date('2026-12-23T10:00:00Z');
const T0S = Math.floor(T0.getTime() / 1000);

function rig({ keys = true } = {}) {
  const tt = makeFakeTikTok();
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => T0 });
  const env = keys ? { SVC_TIKTOK_CLIENT_KEY: tt.clientKey, SVC_TIKTOK_CLIENT_SECRET: tt.clientSecret } : {};
  const logs = [];
  const log = (...a) => logs.push(a.join(' '));
  const deps = { store, env, fetchImpl: tt.fetch, now: () => T0, log, warn: log, allowFn: async () => ({ ok: true }) };
  return { tt, db, store, env, deps, logs };
}

async function connect(r, openId) {
  const s = startTikTokConnect({ creatorId: C1.id, env: r.env, now: T0 });
  const u = new URL(s.body.url);
  const code = r.tt.issueCode(openId, { challenge: u.searchParams.get('code_challenge') });
  const cookie = `${TT_STATE_COOKIE}=${/qs_svc_tt=([^;]*)/.exec(s.setCookie)[1]}`;
  const out = await completeTikTokConnect({ url: `https://quarry-studio.vercel.app/api/svc/tiktok/callback?code=${code}&state=${u.searchParams.get('state')}`, cookieHeader: cookie, creator: C1 }, r.deps);
  assert.match(out.location, /tiktok=connected/);
  const acc = r.db.tables.social_accounts.find((a) => a.external_id === openId);
  return { acc, tok: decryptToken(acc.token_enc, { aad: tokenAad(acc.id) }) };
}

function event(r, openId, { event: name = 'authorization.removed', clientKey = r.tt.clientKey } = {}) {
  return JSON.stringify({ client_key: clientKey, event: name, create_time: T0S, user_openid: openId, content: JSON.stringify({ reason: 1 }) });
}
function sign(body, { secret, t = T0S } = {}) {
  return `t=${t},s=${crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
}
/** The user removed the app in TikTok: every token of theirs dies at TikTok. */
function removeAtTikTok(r, openId) {
  for (const v of r.tt.st.access.values()) if (v.openId === openId) v.revoked = true;
  for (const v of r.tt.st.refresh.values()) if (v.openId === openId) v.used = true;
}

test('signature check follows TikTok\'s doc: right secret + fresh t → ok; tampered, wrong secret, stale or future → refused', () => {
  const secret = 's'.repeat(32);
  const body = '{"a":1}';
  const now = T0.getTime();
  assert.equal(verifyTikTokSignature({ header: sign(body, { secret }), rawBody: body, clientSecret: secret, nowMs: now }).ok, true);
  assert.equal(verifyTikTokSignature({ header: sign(body, { secret }), rawBody: body + ' ', clientSecret: secret, nowMs: now }).why, 'mismatch');
  assert.equal(verifyTikTokSignature({ header: sign(body, { secret: 'x'.repeat(32) }), rawBody: body, clientSecret: secret, nowMs: now }).why, 'mismatch');
  assert.equal(verifyTikTokSignature({ header: sign(body, { secret, t: T0S - WEBHOOK_MAX_AGE_SEC - 1 }), rawBody: body, clientSecret: secret, nowMs: now }).why, 'stale');
  assert.equal(verifyTikTokSignature({ header: sign(body, { secret, t: T0S - 72 * 3600 }), rawBody: body, clientSecret: secret, nowMs: now }).ok, true, 'TikTok\'s 72 h of retries still verify');
  assert.equal(verifyTikTokSignature({ header: sign(body, { secret, t: T0S + 3600 }), rawBody: body, clientSecret: secret, nowMs: now }).why, 'stale');
  for (const h of ['', 'garbage', 't=abc,s=' + 'a'.repeat(64), `t=${T0S},s=zz`, `t=${T0S}`]) {
    assert.equal(verifyTikTokSignature({ header: h, rawBody: body, clientSecret: secret, nowMs: now }).ok, false, h);
  }
});

test('row 11 (SVC-16): a signed authorization.removed whose token TikTok refuses → account disconnected, posts cancelled; a repeat is harmless', async () => {
  const r = rig();
  const { acc } = await connect(r, 'open-wh-1');
  r.db.tables.publications.push(
    { id: 'p1', dedupe_key: 'p1', platform: 'tiktok', social_account_id: acc.id, status: 'queued', external_handle: null, creator_id: C1.id, origin: 'svc' },
    { id: 'p2', dedupe_key: 'p2', platform: 'tiktok', social_account_id: acc.id, status: 'published', external_handle: 'v_pub_9', creator_id: C1.id, origin: 'svc' },
  );
  removeAtTikTok(r, 'open-wh-1');
  const body = event(r, 'open-wh-1');
  const a = await handleTikTokWebhook({ rawBody: body, signature: sign(body, { secret: r.tt.clientSecret }) }, r.deps);
  assert.equal(a.status, 200);
  assert.equal(a.outcome, 'disconnected');
  assert.equal(r.db.tables.social_accounts.length, 0);
  assert.deepEqual(r.db.tables.publications.map((p) => p.status), ['cancelled', 'published']);
  const callsBefore = r.tt.st.calls.length;
  const b = await handleTikTokWebhook({ rawBody: body, signature: sign(body, { secret: r.tt.clientSecret }) }, r.deps);
  assert.equal(b.status, 200);
  assert.equal(b.outcome, 'unknown_account');
  assert.equal(r.tt.st.calls.length, callsBefore, 'a repeat makes no TikTok call');
});

test('row 11: forged, unsigned, stale, wrong-app, other events and garbage change nothing — and still answer 200', async () => {
  const r = rig();
  await connect(r, 'open-wh-2');
  removeAtTikTok(r, 'open-wh-2');
  const body = event(r, 'open-wh-2');
  const cases = [
    [body, ''],
    [body, sign(body, { secret: 'forged-' + 'q'.repeat(30) })],
    [body, sign(body, { secret: r.tt.clientSecret, t: T0S - WEBHOOK_MAX_AGE_SEC - 60 })],
    [body.replace('open-wh-2', 'open-wh-X'), sign(body, { secret: r.tt.clientSecret })],
    [event(r, 'open-wh-2', { clientKey: 'another-app' }), null],
    [event(r, 'open-wh-2', { event: 'video.publish.completed' }), null],
    ['not json', null],
    ['x'.repeat(70 * 1024), null],
  ];
  const outcomes = [];
  for (const [raw, sig] of cases) {
    const res = await handleTikTokWebhook({ rawBody: raw, signature: sig === null ? sign(raw, { secret: r.tt.clientSecret }) : sig }, r.deps);
    assert.equal(res.status, 200);
    outcomes.push(res.outcome);
  }
  assert.deepEqual(outcomes, ['bad_signature:malformed', 'bad_signature:mismatch', 'bad_signature:stale', 'bad_signature:mismatch', 'wrong_app', 'ignored_event', 'bad_json', 'too_large']);
  assert.equal(r.db.tables.social_accounts.length, 1);
  assert.equal(r.db.tables.social_accounts[0].status, 'connected');
});

test('row 11: TikTok still accepts the token (forged hint, or an expired access token that refreshes) → nothing deleted', async () => {
  const r = rig();
  const { tok } = await connect(r, 'open-wh-3');
  const body = event(r, 'open-wh-3');
  const sig = sign(body, { secret: r.tt.clientSecret });
  assert.equal((await handleTikTokWebhook({ rawBody: body, signature: sig }, r.deps)).outcome, 'token_alive');
  // access token expired at TikTok, but the grant is alive: the refresh works → keep
  r.tt.st.access.get(tok.access_token).exp = 0;
  assert.equal((await handleTikTokWebhook({ rawBody: body, signature: sig }, r.deps)).outcome, 'token_alive');
  assert.equal(r.db.tables.social_accounts.length, 1);
  assert.equal(r.db.tables.social_accounts[0].status, 'connected');
  assert.equal(r.db.tables.social_accounts[0].token_rev, 1, 'the refreshed pair was saved');
});

test('row 11: TikTok unreachable during the re-check → account held as needs_relogin, not deleted', async () => {
  const r = rig();
  await connect(r, 'open-wh-4');
  const body = event(r, 'open-wh-4');
  r.tt.failNext('userinfo', 'network');
  const res = await handleTikTokWebhook({ rawBody: body, signature: sign(body, { secret: r.tt.clientSecret }) }, r.deps);
  assert.equal(res.outcome, 'held');
  assert.equal(r.db.tables.social_accounts.length, 1);
  assert.equal(r.db.tables.social_accounts[0].status, 'needs_relogin');
  // refresh fails with 5xx after user/info says invalid → also held
  const r2 = rig();
  const { tok } = await connect(r2, 'open-wh-5');
  r2.tt.st.access.get(tok.access_token).revoked = true;
  r2.tt.failNext('refresh', { status: 503, body: { error: 'temporarily_unavailable' } });
  const b2 = event(r2, 'open-wh-5');
  assert.equal((await handleTikTokWebhook({ rawBody: b2, signature: sign(b2, { secret: r2.tt.clientSecret }) }, r2.deps)).outcome, 'held');
  assert.equal(r2.db.tables.social_accounts.length, 1);
});

test('row 11: a panel-owned TikTok row (creator_id NULL) is never touched by the creator webhook', async () => {
  const r = rig();
  const { acc } = await connect(r, 'open-wh-6');
  acc.creator_id = null;
  removeAtTikTok(r, 'open-wh-6');
  const body = event(r, 'open-wh-6');
  const res = await handleTikTokWebhook({ rawBody: body, signature: sign(body, { secret: r.tt.clientSecret }) }, r.deps);
  assert.equal(res.outcome, 'panel_account_ignored');
  assert.equal(r.db.tables.social_accounts.length, 1);
});

test('row 18: keys unset → the webhook ignores every event and makes no call; database down → still 200', async () => {
  const r = rig({ keys: false });
  const body = event(r, 'open-x');
  const res = await handleTikTokWebhook({ rawBody: body, signature: sign(body, { secret: r.tt.clientSecret }) }, r.deps);
  assert.deepEqual([res.status, res.outcome], [200, 'not_configured']);
  assert.equal(r.tt.st.calls.length, 0);
  const d = rig();
  d.deps.store = makeSocialStore({ dbClient: async () => { throw new Error('connect ECONNREFUSED'); }, warn: () => {} });
  const b = event(d, 'open-x');
  const out = await handleTikTokWebhook({ rawBody: b, signature: sign(b, { secret: d.tt.clientSecret }) }, d.deps);
  assert.deepEqual([out.status, out.outcome], [200, 'database_unavailable']);
});

test('row 17 (D12): webhook logs carry no open_id, token or secret', async () => {
  const r = rig();
  const { tok } = await connect(r, 'open-wh-log');
  removeAtTikTok(r, 'open-wh-log');
  const body = event(r, 'open-wh-log');
  await handleTikTokWebhook({ rawBody: body, signature: sign(body, { secret: r.tt.clientSecret }) }, r.deps);
  await handleTikTokWebhook({ rawBody: body, signature: 't=1,s=' + 'b'.repeat(64) }, r.deps);
  const all = r.logs.join('\n');
  assert.match(all, /disconnected/);
  assert.ok(!all.includes('open-wh-log'));
  assert.ok(!all.includes(tok.access_token) && !all.includes(tok.refresh_token));
  assert.ok(!all.includes(r.tt.clientSecret));
});

test('state cookie: tampered (other creator, edited state) or expired → reason=state, zero TikTok calls', async () => {
  const r = rig();
  const s = startTikTokConnect({ creatorId: C1.id, env: r.env, now: T0 });
  const st = new URL(s.body.url).searchParams.get('state');
  const raw = /qs_svc_tt=([^;]*)/.exec(s.setCookie)[1];
  const o = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  const forged = Buffer.from(JSON.stringify({ ...o, c: 'c2222222-2222-4222-8222-222222222222' })).toString('base64url');
  const cb = (cookie, creator, now = T0) => completeTikTokConnect({ url: `https://quarry-studio.vercel.app/api/svc/tiktok/callback?code=abc&state=${st}`, cookieHeader: `${TT_STATE_COOKIE}=${cookie}`, creator }, { ...r.deps, now: () => now });
  assert.match((await cb(forged, { id: 'c2222222-2222-4222-8222-222222222222' })).location, /reason=state/);
  assert.match((await cb(raw, C1, new Date(T0.getTime() + 11 * 60_000))).location, /reason=state/, 'older than 10 min');
  assert.equal(r.tt.st.calls.length, 0);
});
