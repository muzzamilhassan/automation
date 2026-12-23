// #132 public service S6 — creator TikTok connect / callback / accounts /
// disconnect / creator-info (spec D3, D4/D5, D7, D11, D12; interface
// contracts /api/svc/tiktok/**; EARS SVC-11..SVC-15). Real social-store on the
// in-memory DB + fake TikTok. QA: docs/qa/svc-s6-qa.md rows 1–5, 9, 12, 17, 18.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  tiktokConfig, startTikTokConnect, completeTikTokConnect, listTikTokAccounts, disconnectTikTok, tiktokCreatorInfo,
  TT_STATE_COOKIE, NOT_SET_UP, isTikTokAudited,
} from '../studio/lib/svc/svc-tiktok-connect.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { decryptToken, tokenAad, encryptToken } from '../lib/social/social-vault.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';
import { makeFakeTikTok } from './fixtures/fake-tiktok.mjs';

const SAVED = process.env.MASTER_KEY;
beforeEach(() => { process.env.MASTER_KEY = 'svc-tiktok-connect-test-' + 'm'.repeat(32); });
afterEach(() => { if (SAVED === undefined) delete process.env.MASTER_KEY; else process.env.MASTER_KEY = SAVED; });

const C1 = { id: 'c1111111-1111-4111-8111-111111111111', status: 'active' };
const C2 = { id: 'c2222222-2222-4222-8222-222222222222', status: 'active' };
const ORIGIN = 'https://quarry-studio.vercel.app';
const T0 = new Date('2026-12-23T10:00:00Z');

function rig({ keys = true, pkce = undefined } = {}) {
  const tt = makeFakeTikTok();
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => T0 });
  const env = keys ? { SVC_TIKTOK_CLIENT_KEY: tt.clientKey, SVC_TIKTOK_CLIENT_SECRET: tt.clientSecret, SVC_TIKTOK_ENV: 'sandbox' } : {};
  if (pkce !== undefined) env.SVC_TIKTOK_PKCE = pkce;
  const logs = [];
  const log = (...a) => logs.push(a.join(' '));
  const limits = [];
  const deps = { store, env, fetchImpl: tt.fetch, now: () => T0, log, warn: log, allowFn: async (s) => { limits.push(s); return { ok: true }; } };
  return { tt, db, store, env, deps, logs, limits };
}

/** Run start → TikTok consent (fake) → callback for a creator. */
async function connect(r, creator, openId, { scopes, mutateCookie, stateOverride, declined } = {}) {
  const s = startTikTokConnect({ creatorId: creator.id, env: r.env });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  const u = new URL(s.body.url);
  const cookieVal = /qs_svc_tt=([^;]*)/.exec(s.setCookie)[1];
  const code = r.tt.issueCode(openId, { scopes, challenge: u.searchParams.get('code_challenge') });
  const cb = new URL(`${ORIGIN}/api/svc/tiktok/callback`);
  if (declined) { cb.searchParams.set('error', 'access_denied'); cb.searchParams.set('error_description', 'user cancelled'); } else cb.searchParams.set('code', code);
  cb.searchParams.set('scopes', (scopes || ['user.info.basic', 'video.publish']).join(','));
  cb.searchParams.set('state', stateOverride ?? u.searchParams.get('state'));
  const out = await completeTikTokConnect({ url: cb.href, cookieHeader: `${TT_STATE_COOKIE}=${mutateCookie ? mutateCookie(cookieVal) : cookieVal}`, creator }, r.deps);
  return { out, start: s, url: u };
}
const reasonOf = (loc) => { const u = new URL(loc); return { path: u.pathname, tiktok: u.searchParams.get('tiktok'), reason: u.searchParams.get('reason') }; };
const tokenCalls = (tt) => tt.st.calls.filter((c) => c.path === '/v2/oauth/token/').length;

test('row 18: keys unset → start answers 503 "TikTok isn\'t set up yet"; the rejected app\'s TIKTOK_CLIENT_KEY is never read', () => {
  const s = startTikTokConnect({ creatorId: C1.id, env: { TIKTOK_CLIENT_KEY: 'old-autoposts-key', TIKTOK_CLIENT_SECRET: 'old' } });
  assert.equal(s.status, 503);
  assert.deepEqual(s.body, { error: NOT_SET_UP });
  assert.equal(NOT_SET_UP, "TikTok isn't set up yet");
  assert.equal(tiktokConfig({ TIKTOK_CLIENT_KEY: 'x', TIKTOK_CLIENT_SECRET: 'y' }).configured, false);
  assert.equal(tiktokConfig({ SVC_TIKTOK_CLIENT_KEY: 'x', SVC_TIKTOK_CLIENT_SECRET: 'y', SVC_TIKTOK_ENV: 'staging' }).configured, false, 'a typo in SVC_TIKTOK_ENV is not silently production');
  assert.equal(tiktokConfig({ SVC_TIKTOK_CLIENT_KEY: 'x', SVC_TIKTOK_CLIENT_SECRET: 'y' }).env, 'sandbox');
  assert.equal(isTikTokAudited({}), false);
  assert.equal(isTikTokAudited({ SVC_TIKTOK_AUDITED: 'on' }), true);
});

test('row 1 (SVC-11): start → exact scopes, disable_auto_auth=1, random state, PKCE, fixed redirect, scoped HttpOnly cookie', () => {
  const r = rig();
  const a = startTikTokConnect({ creatorId: C1.id, env: r.env });
  const b = startTikTokConnect({ creatorId: C1.id, env: r.env });
  const u = new URL(a.body.url);
  assert.equal(u.origin + u.pathname, 'https://www.tiktok.com/v2/auth/authorize/');
  assert.equal(u.searchParams.get('client_key'), r.tt.clientKey);
  assert.equal(u.searchParams.get('scope'), 'user.info.basic,video.publish');
  assert.equal(u.searchParams.get('disable_auto_auth'), '1');
  assert.equal(u.searchParams.get('redirect_uri'), 'https://quarry-studio.vercel.app/api/svc/tiktok/callback');
  assert.match(u.searchParams.get('state'), /^[0-9a-f]{32}$/);
  assert.notEqual(u.searchParams.get('state'), new URL(b.body.url).searchParams.get('state'));
  assert.match(u.searchParams.get('code_challenge'), /^[0-9a-f]{64}$/);
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  assert.match(a.setCookie, /^qs_svc_tt=[A-Za-z0-9_-]+; Path=\/api\/svc\/tiktok; HttpOnly; Secure; SameSite=Lax; Max-Age=600$/);
  assert.ok(!a.setCookie.includes(r.tt.clientSecret));
  assert.ok(!a.body.url.includes(r.tt.clientSecret));
  const off = startTikTokConnect({ creatorId: C1.id, env: { ...r.env, SVC_TIKTOK_PKCE: 'off' } });
  assert.equal(new URL(off.body.url).searchParams.has('code_challenge'), false);
});

test('rows 1, 5: a full connect saves one v2 row bound to its id, redirects to connected, the browser never sees a token', async () => {
  const r = rig();
  r.tt.addUser('open-c1', { displayName: 'Ana TT' });
  const { out } = await connect(r, C1, 'open-c1');
  assert.deepEqual(reasonOf(out.location), { path: '/app/accounts', tiktok: 'connected', reason: null });
  assert.ok(out.setCookies.some((c) => /^qs_svc_tt=; .*Max-Age=0/.test(c)), 'state cookie cleared');
  const rows = r.db.tables.social_accounts;
  assert.equal(rows.length, 1);
  const a = rows[0];
  assert.equal(a.creator_id, C1.id);
  assert.equal(a.platform, 'tiktok');
  assert.equal(a.external_id, 'open-c1');
  assert.equal(a.display_name, 'Ana TT');
  assert.deepEqual(a.scopes, ['user.info.basic', 'video.publish']);
  assert.match(a.token_enc, /^v2\./);
  const tok = decryptToken(a.token_enc, { aad: tokenAad(a.id), requireV2: true });
  assert.match(tok.access_token, /^act\./);
  assert.match(tok.refresh_token, /^rft\./);
  assert.equal(decryptToken(a.token_enc, { aad: tokenAad(crypto.randomUUID()) }), null, 'SVC-13: copied to another row it does not decrypt');
  assert.equal(new Date(a.access_expires_at).getTime(), T0.getTime() + 86400_000);
  assert.equal(new Date(a.refresh_expires_at).getTime(), T0.getTime() + 31536000_000);
  const list = await listTikTokAccounts(C1.id, r.deps);
  assert.equal(list.status, 200);
  assert.equal(list.body.accounts.length, 1);
  const s = JSON.stringify(list.body);
  assert.doesNotMatch(s, /act\.|rft\.|token|open-c1/);
  assert.equal(list.body.accounts[0].displayName, 'Ana TT');
  assert.equal(list.body.configured, true);
  assert.equal(list.body.audited, false);
  // reconnect updates the same row, never a duplicate
  const again = await connect(r, C1, 'open-c1');
  assert.equal(reasonOf(again.out.location).tiktok, 'connected');
  assert.equal(r.db.tables.social_accounts.length, 1);
  assert.equal(r.db.tables.social_accounts[0].token_rev, 1);
});

test('row 2 (SVC-11): wrong/missing state, or another creator\'s state cookie → zero TikTok calls, nothing saved', async () => {
  const r = rig();
  const bad1 = await connect(r, C1, 'open-s1', { stateOverride: 'f'.repeat(32) });
  const bad2 = await connect(r, C1, 'open-s1', { mutateCookie: () => '' });
  const bad3 = await connect(r, C1, 'open-s1', { stateOverride: 'not-hex' });
  // C2 finishes a flow C1 started (login CSRF): the cookie names C1
  const s = startTikTokConnect({ creatorId: C1.id, env: r.env });
  const st = new URL(s.body.url).searchParams.get('state');
  const cookie = `${TT_STATE_COOKIE}=${/qs_svc_tt=([^;]*)/.exec(s.setCookie)[1]}`;
  const bad4 = await completeTikTokConnect({ url: `${ORIGIN}/api/svc/tiktok/callback?code=${r.tt.issueCode('open-s1')}&state=${st}`, cookieHeader: cookie, creator: C2 }, r.deps);
  for (const b of [bad1.out, bad2.out, bad3.out, bad4]) assert.deepEqual(reasonOf(b.location), { path: '/app/accounts', tiktok: 'error', reason: 'state' });
  assert.equal(tokenCalls(r.tt), 0);
  assert.equal(r.db.tables.social_accounts.length, 0);
});

test('row 3: declined → declined; missing video.publish → scopes (nothing saved); exchange failure → exchange; database failure → database', async () => {
  const r = rig();
  assert.equal(reasonOf((await connect(r, C1, 'open-d', { declined: true })).out.location).reason, 'declined');
  assert.equal(tokenCalls(r.tt), 0);
  assert.equal(reasonOf((await connect(r, C1, 'open-d', { scopes: ['user.info.basic'] })).out.location).reason, 'scopes');
  assert.equal(r.db.tables.social_accounts.length, 0);
  r.tt.failNext('token', { status: 400, body: { error: 'invalid_grant' } });
  assert.equal(reasonOf((await connect(r, C1, 'open-d')).out.location).reason, 'exchange');
  r.tt.failNext('userinfo', { status: 500, body: null });
  assert.equal(reasonOf((await connect(r, C1, 'open-d')).out.location).reason, 'exchange');
  assert.equal(r.db.tables.social_accounts.length, 0);
  const down = rig();
  const dead = makeSocialStore({ dbClient: async () => { throw new Error('connect ECONNREFUSED'); }, warn: () => {} });
  down.deps.store = dead;
  assert.equal(reasonOf((await connect(down, C1, 'open-d')).out.location).reason, 'database');
  const noKey = rig();
  delete process.env.MASTER_KEY;
  assert.equal(reasonOf((await connect(noKey, C1, 'open-d')).out.location).reason, 'database');
  const unset = rig();
  unset.env.SVC_TIKTOK_CLIENT_SECRET = '';
  // start refuses, so build the callback by hand with a valid cookie
  const s = startTikTokConnect({ creatorId: C1.id, env: { ...unset.env, SVC_TIKTOK_CLIENT_SECRET: 'x' } });
  const st = new URL(s.body.url).searchParams.get('state');
  const o = await completeTikTokConnect({ url: `${ORIGIN}/api/svc/tiktok/callback?code=abc&state=${st}`, cookieHeader: `${TT_STATE_COOKIE}=${/qs_svc_tt=([^;]*)/.exec(s.setCookie)[1]}`, creator: C1 }, unset.deps);
  assert.equal(reasonOf(o.location).reason, 'exchange');
});

test('row 4 (SVC-12): an account another creator — or the panel — owns is refused; its row is untouched', async () => {
  const r = rig();
  await connect(r, C1, 'open-own');
  const before = { ...r.db.tables.social_accounts[0] };
  const { out } = await connect(r, C2, 'open-own');
  assert.deepEqual(reasonOf(out.location), { path: '/app/accounts', tiktok: 'error', reason: 'owned_by_other' });
  assert.equal(r.db.tables.social_accounts.length, 1);
  assert.deepEqual(r.db.tables.social_accounts[0], before);
  // a panel-owned row (creator_id NULL)
  r.db.tables.social_accounts.push({ ...before, id: crypto.randomUUID(), external_id: 'open-panel', creator_id: null, token_rev: 0 });
  assert.equal(reasonOf((await connect(r, C1, 'open-panel')).out.location).reason, 'owned_by_other');
  assert.equal(r.db.tables.social_accounts.find((a) => a.external_id === 'open-panel').creator_id, null);
});

test('row 9 (SVC-15): disconnect revokes at TikTok, deletes the row, cancels only posts that never reached TikTok', async () => {
  const r = rig();
  await connect(r, C1, 'open-x');
  const acc = r.db.tables.social_accounts[0];
  const pub = (id, status, handle = null) => ({ id, dedupe_key: id, platform: 'tiktok', social_account_id: acc.id, status, external_handle: handle, creator_id: C1.id, origin: 'svc' });
  r.db.tables.publications.push(pub('p1', 'queued'), pub('p2', 'draft'), pub('p3', 'uploading', 'v_pub_1'), pub('p4', 'published', 'v_pub_2'));
  // another creator cannot disconnect it
  const other = await disconnectTikTok({ creatorId: C2.id, accountId: acc.id }, r.deps);
  assert.equal(other.status, 404);
  assert.equal(r.db.tables.social_accounts.length, 1);
  assert.equal(r.tt.st.revoked.length, 0);
  const d = await disconnectTikTok({ creatorId: C1.id, accountId: acc.id }, r.deps);
  assert.equal(d.status, 200);
  assert.deepEqual(d.body, { ok: true, revokedAtTikTok: true, cancelledPosts: 2 });
  assert.deepEqual(r.tt.st.revoked, ['open-x']);
  assert.equal(r.db.tables.social_accounts.length, 0);
  assert.deepEqual(r.db.tables.publications.map((p) => p.status), ['cancelled', 'cancelled', 'uploading', 'published']);
  assert.equal((await disconnectTikTok({ creatorId: C1.id, accountId: acc.id }, r.deps)).status, 404, 'twice → not found');
  assert.equal((await disconnectTikTok({ creatorId: C1.id, accountId: 'not-a-uuid' }, r.deps)).status, 404);
});

test('row 9: expired access token → one refresh, then revoke; keys unset → row still deleted, revokedAtTikTok false', async () => {
  const r = rig();
  await connect(r, C1, 'open-e');
  const acc = r.db.tables.social_accounts[0];
  const tok = decryptToken(acc.token_enc, { aad: tokenAad(acc.id) });
  r.tt.st.access.get(tok.access_token).exp = 0; // expired at TikTok
  const d = await disconnectTikTok({ creatorId: C1.id, accountId: acc.id }, r.deps);
  assert.deepEqual(d.body, { ok: true, revokedAtTikTok: true, cancelledPosts: 0 });
  const u = rig({ keys: false });
  const s2 = rig();
  await connect(s2, C1, 'open-k');
  u.deps.store = s2.store;
  const d2 = await disconnectTikTok({ creatorId: C1.id, accountId: s2.db.tables.social_accounts[0].id }, u.deps);
  assert.deepEqual(d2.body, { ok: true, revokedAtTikTok: false, cancelledPosts: 0 });
  assert.equal(s2.db.tables.social_accounts.length, 0);
  assert.equal(u.tt.st.calls.length, 0);
});

test('row 12 (D7): creator-info → the composer facts; SELF_ONLY only before the audit; 404 not yours; 409 needs_relogin; 429 at 20/min', async () => {
  const r = rig();
  r.tt.addUser('open-i', { displayName: 'Ina', creatorInfo: { comment_disabled: true, max_video_post_duration_sec: 120 } });
  await connect(r, C1, 'open-i');
  const acc = r.db.tables.social_accounts[0];
  const ci = await tiktokCreatorInfo({ creatorId: C1.id, accountId: acc.id }, r.deps);
  assert.equal(ci.status, 200);
  assert.deepEqual(Object.keys(ci.body).sort(), ['avatarUrl', 'canPost', 'commentDisabled', 'duetDisabled', 'maxDurationSec', 'nickname', 'privacyOptions', 'stitchDisabled', 'tiktokAudited'].sort());
  assert.equal(ci.body.nickname, 'Ina');
  assert.deepEqual(ci.body.privacyOptions, ['SELF_ONLY']);
  assert.equal(ci.body.commentDisabled, true);
  assert.equal(ci.body.maxDurationSec, 120);
  assert.equal(ci.body.canPost, true);
  assert.equal(ci.body.tiktokAudited, false);
  assert.deepEqual(r.limits.at(-1), { bucket: 'svc-tiktok-info', key: C1.id, limit: 20, windowSec: 60 });
  r.env.SVC_TIKTOK_AUDITED = 'on';
  const au = await tiktokCreatorInfo({ creatorId: C1.id, accountId: acc.id }, r.deps);
  assert.deepEqual(au.body.privacyOptions, ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'SELF_ONLY']);
  delete r.env.SVC_TIKTOK_AUDITED;
  assert.equal((await tiktokCreatorInfo({ creatorId: C2.id, accountId: acc.id }, r.deps)).status, 404);
  r.tt.failNext('creatorinfo', { status: 200, body: { data: {}, error: { code: 'spam_risk_too_many_posts' } } });
  const busy = await tiktokCreatorInfo({ creatorId: C1.id, accountId: acc.id }, r.deps);
  assert.equal(busy.status, 200);
  assert.equal(busy.body.canPost, false);
  assert.match(busy.body.reason, /try again later/i);
  r.deps.allowFn = async () => ({ ok: false, retryAfterSec: 30 });
  assert.equal((await tiktokCreatorInfo({ creatorId: C1.id, accountId: acc.id }, r.deps)).status, 429);
  r.deps.allowFn = async () => ({ ok: true });
  // the token is dead at TikTok and cannot be refreshed
  const tok = decryptToken(acc.token_enc, { aad: tokenAad(acc.id) });
  r.tt.st.access.get(tok.access_token).revoked = true;
  r.tt.st.refresh.get(tok.refresh_token).used = true;
  const dead = await tiktokCreatorInfo({ creatorId: C1.id, accountId: acc.id }, r.deps);
  assert.equal(dead.status, 409);
  assert.equal(dead.body.error, 'needs_relogin');
  assert.equal(r.db.tables.social_accounts[0].status, 'needs_relogin');
  assert.equal((await tiktokCreatorInfo({ creatorId: C1.id, accountId: acc.id }, r.deps)).status, 409);
});

test('accounts list: reconnect warning 14 days before the refresh token ends; needs_relogin flagged', async () => {
  const r = rig();
  await connect(r, C1, 'open-w');
  const a = r.db.tables.social_accounts[0];
  a.refresh_expires_at = new Date(T0.getTime() + 10 * 86400_000);
  let l = await listTikTokAccounts(C1.id, r.deps);
  assert.equal(l.body.accounts[0].reconnectBy, a.refresh_expires_at.toISOString());
  a.refresh_expires_at = new Date(T0.getTime() + 40 * 86400_000);
  l = await listTikTokAccounts(C1.id, r.deps);
  assert.equal(l.body.accounts[0].reconnectBy, null);
  a.status = 'needs_relogin';
  l = await listTikTokAccounts(C1.id, r.deps);
  assert.equal(l.body.accounts[0].needsReconnect, true);
  assert.equal((await listTikTokAccounts(C2.id, r.deps)).body.accounts.length, 0, 'SVC-4');
  const keyless = rig({ keys: false });
  keyless.deps.store = r.store;
  const k = await listTikTokAccounts(C1.id, keyless.deps);
  assert.equal(k.body.configured, false);
  assert.equal(k.body.notice, NOT_SET_UP);
});

test('row 17 (D12): no token, secret, open_id or code in any log line or redirect', async () => {
  const r = rig();
  await connect(r, C1, 'open-log-1');
  const acc = r.db.tables.social_accounts[0];
  await tiktokCreatorInfo({ creatorId: C1.id, accountId: acc.id }, r.deps);
  const { out } = await connect(r, C2, 'open-log-1');
  await disconnectTikTok({ creatorId: C1.id, accountId: acc.id }, r.deps);
  const all = JSON.stringify([r.logs, out]);
  assert.ok(r.logs.length >= 2, 'the flow does log (by creator id)');
  assert.match(all, /svc:c1111111/);
  assert.doesNotMatch(all, /act\.|rft\.|open-log-1|code_|fake-client-secret/);
});

test('mutating routes are rate limited (svc-api, 60/min per creator)', async () => {
  const r = rig();
  await connect(r, C1, 'open-rl');
  const acc = r.db.tables.social_accounts[0];
  r.limits.length = 0;
  await disconnectTikTok({ creatorId: C1.id, accountId: acc.id }, r.deps);
  assert.deepEqual(r.limits[0], { bucket: 'svc-api', key: C1.id, limit: 60, windowSec: 60 });
  r.deps.allowFn = async () => ({ ok: false, retryAfterSec: 9 });
  const d = await disconnectTikTok({ creatorId: C1.id, accountId: acc.id }, r.deps);
  assert.equal(d.status, 429);
  // v1 token planted on a creator row is never used for revoke
  const v1 = rig();
  await connect(v1, C1, 'open-v1');
  const row = v1.db.tables.social_accounts[0];
  row.token_enc = encryptToken({ access_token: 'act.' + 'p'.repeat(30) });
  const dd = await disconnectTikTok({ creatorId: C1.id, accountId: row.id }, v1.deps);
  assert.deepEqual(dd.body, { ok: true, revokedAtTikTok: false, cancelledPosts: 0 });
  assert.equal(v1.tt.st.calls.filter((c) => c.path === '/v2/oauth/revoke/').length, 0);
});

// S9 fix (QA docs/qa/svc-s9-qa.md row 12): a reconnect never released the
// posts the publisher held for 'auth', so they stayed held (and My posts can't
// cancel a held post). A successful reconnect now puts them back in the queue.
test('S9 fix: a TikTok reconnect puts the account\'s posts held for auth back in the queue; a refused connect releases nothing', async () => {
  const r = rig();
  r.tt.addUser('open-c1', { displayName: 'Ana TT' });
  await connect(r, C1, 'open-c1');
  const acc = r.db.tables.social_accounts[0];
  const mk = (vid, status, cls) => r.db.tables.publications.push({ id: crypto.randomUUID(), platform: 'tiktok', social_account_id: acc.id, source_video_id: vid, status, last_error_class: cls, creator_id: C1.id, origin: 'svc', options: {} });
  mk('a', 'held', 'auth');
  mk('b', 'held', 'account_disconnected');
  mk('c', 'held', 'paused');
  mk('d', 'published', null);
  await r.store.setAccountStatus(acc.id, { status: 'needs_relogin' });
  // C2 trying to take C1's account is refused → nothing released
  const refused = await connect(r, C2, 'open-c1');
  assert.equal(reasonOf(refused.out.location).reason, 'owned_by_other');
  assert.deepEqual(r.db.tables.publications.map((p) => p.status), ['held', 'held', 'held', 'published']);
  const again = await connect(r, C1, 'open-c1');
  assert.equal(reasonOf(again.out.location).tiktok, 'connected');
  assert.deepEqual(r.db.tables.publications.map((p) => [p.source_video_id, p.status]), [['a', 'queued'], ['b', 'queued'], ['c', 'held'], ['d', 'published']]);
  assert.equal(r.db.tables.social_accounts[0].status, 'connected');
});
