// #132 public service S6 — rotation-safe TikTok tokens (Phase 5 D2,
// S5-4/S5-5; EARS SVC-13, SVC-14). Real social-store on the in-memory DB,
// fake TikTok that kills a refresh token on first use.
// QA: docs/qa/svc-s6-qa.md rows 5–8, 17.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { encryptToken, decryptToken, tokenAad } from '../lib/social/social-vault.mjs';
import { makeTikTokTokens, MIN_VALID_MS } from '../lib/social/tiktok-token.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';
import { makeFakeTikTok } from './fixtures/fake-tiktok.mjs';

const SAVED = process.env.MASTER_KEY;
beforeEach(() => { process.env.MASTER_KEY = 'tiktok-token-test-' + 'k'.repeat(32); });
afterEach(() => { if (SAVED === undefined) delete process.env.MASTER_KEY; else process.env.MASTER_KEY = SAVED; });

const C1 = 'c1111111-1111-4111-8111-111111111111';
const T0 = new Date('2026-12-23T10:00:00Z').getTime();

async function setup({ accessLeftMs = 60_000, openId = 'open-tok-1' } = {}) {
  let nowMs = T0;
  const now = () => new Date(nowMs);
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now });
  const tt = makeFakeTikTok({ now: () => nowMs });
  const pair = tt.seedPair(openId);
  const r = await store.reserveAccountId('tiktok', openId, C1);
  const id = r.id;
  const tokenEnc = encryptToken({ access_token: pair.access_token, refresh_token: pair.refresh_token, open_id: openId }, { aad: tokenAad(id) });
  const up = await store.upsertCreatorAccount({ creatorId: C1, id, platform: 'tiktok', externalId: openId, tokenEnc, scopes: ['user.info.basic', 'video.publish'],
    accessExpiresAt: new Date(T0 + accessLeftMs), refreshExpiresAt: new Date(T0 + 180 * 86400_000) });
  assert.equal(up.ok, true);
  const logs = [];
  const log = (...a) => logs.push(a.join(' '));
  const mk = (extra = {}) => makeTikTokTokens({ store, clientKey: tt.clientKey, clientSecret: tt.clientSecret, fetchImpl: tt.fetch, now, sleep: async () => {}, warn: log, ...extra });
  const row = () => db.tables.social_accounts.find((a) => a.id === id);
  return { db, store, tt, pair, id, mk, row, logs, advance: (ms) => { nowMs += ms; } };
}

const refreshCalls = (tt) => tt.st.calls.filter((c) => c.path === '/v2/oauth/token/' && /grant_type=refresh_token/.test(String(c.body))).length;

test('row 6: a token valid for more than 10 minutes is used as is, no refresh', async () => {
  const s = await setup({ accessLeftMs: MIN_VALID_MS + 60_000 });
  const r = await s.mk().getAccessToken(s.id);
  assert.equal(r.ok, true);
  assert.equal(r.accessToken, s.pair.access_token);
  assert.equal(r.openId, 'open-tok-1');
  assert.equal(refreshCalls(s.tt), 0);
});

test('row 6: near expiry → refresh, the new pair is saved (v2, compare-and-set) BEFORE it is returned', async () => {
  const s = await setup({ accessLeftMs: 5 * 60_000 });
  const before = s.row().token_rev;
  const r = await s.mk().getAccessToken(s.id);
  assert.equal(r.ok, true);
  assert.notEqual(r.accessToken, s.pair.access_token);
  assert.equal(s.row().token_rev, before + 1);
  assert.match(s.row().token_enc, /^v2\./);
  const stored = decryptToken(s.row().token_enc, { aad: tokenAad(s.id), requireV2: true });
  assert.equal(stored.access_token, r.accessToken, 'what we use is what is stored');
  assert.notEqual(stored.refresh_token, s.pair.refresh_token);
  assert.equal(new Date(s.row().access_expires_at).getTime(), T0 + 86400_000);
  assert.equal(s.row().refresh_lease_until, null, 'the lease is released by the save');
  // SVC-13: the stored token is bound to this row
  assert.equal(decryptToken(s.row().token_enc, { aad: tokenAad('00000000-0000-4000-8000-000000000000') }), null);
  // the saved refresh token is the live one: a second forced refresh works
  const r2 = await s.mk().getAccessToken(s.id, { force: true });
  assert.equal(r2.ok, true);
  assert.equal(refreshCalls(s.tt), 2);
});

test('row 7: two concurrent refreshers — TikTok is asked once, one token stored, both get it, account stays connected', async () => {
  const s = await setup({ accessLeftMs: 0 });
  s.tt.st.refreshDelayMs = 20;
  const realSleep = (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 15)));
  const a = s.mk({ sleep: realSleep });
  const b = s.mk({ sleep: realSleep });
  const [ra, rb] = await Promise.all([a.getAccessToken(s.id), b.getAccessToken(s.id)]);
  assert.equal(ra.ok, true, JSON.stringify(ra));
  assert.equal(rb.ok, true, JSON.stringify(rb));
  assert.equal(ra.accessToken, rb.accessToken);
  assert.equal(refreshCalls(s.tt), 1);
  assert.equal(s.row().status, 'connected');
  assert.equal(s.row().token_rev, 1);
});

test('row 7/8: lease expired and both called TikTok — the loser sees token_rev moved and uses the stored token (no needs_relogin)', async () => {
  const s = await setup({ accessLeftMs: 0 });
  // A refreshes for real; B is simulated as having read rev 0 and hit TikTok after A: invalid_grant
  const a = s.mk();
  const ra = await a.getAccessToken(s.id);
  assert.equal(ra.ok, true);
  // B: its own refresh with the OLD refresh token (stale read) → TikTok refuses → B re-reads, rev changed → uses A's
  const stale = { ...s.row(), token_rev: 0, token_enc: encryptToken({ access_token: s.pair.access_token, refresh_token: s.pair.refresh_token, open_id: 'open-tok-1' }, { aad: tokenAad(s.id) }), access_expires_at: new Date(T0) };
  let reads = 0;
  const storeB = { ...s.store, getAccountToken: async (id) => (reads++ === 0 ? { ok: true, account: stale } : s.store.getAccountToken(id)), takeRefreshLease: async () => ({ ok: true, leased: true }) };
  const b = makeTikTokTokens({ store: storeB, clientKey: s.tt.clientKey, clientSecret: s.tt.clientSecret, fetchImpl: s.tt.fetch, now: () => new Date(T0), sleep: async () => {}, warn: () => {} });
  const rb = await b.getAccessToken(s.id);
  assert.equal(rb.ok, true, JSON.stringify(rb));
  assert.equal(rb.accessToken, ra.accessToken);
  assert.equal(s.row().status, 'connected');
});

test('row 8: refresh refused and token_rev unchanged → needs_relogin (one status change), auth class', async () => {
  const s = await setup({ accessLeftMs: 0 });
  s.tt.st.refresh.get(s.pair.refresh_token).used = true; // TikTok no longer knows it
  const r = await s.mk().getAccessToken(s.id);
  assert.equal(r.ok, false);
  assert.equal(r.errorClass, 'auth');
  assert.equal(r.needsRelogin, true);
  assert.equal(s.row().status, 'needs_relogin');
  assert.match(s.row().last_error, /reconnect/i);
  // a needs_relogin account is not refreshed again
  const again = await s.mk().getAccessToken(s.id);
  assert.equal(again.errorClass, 'auth');
  assert.equal(refreshCalls(s.tt), 1);
});

test('row 8: network/5xx on refresh → retryable, account untouched; invalid_client → config, account untouched', async () => {
  const s = await setup({ accessLeftMs: 0 });
  s.tt.failNext('refresh', 'network');
  const r = await s.mk().getAccessToken(s.id);
  assert.equal(r.errorClass, 'retryable');
  assert.equal(s.row().status, 'connected');
  s.advance(120_000); // past the lease
  s.tt.failNext('refresh', { status: 401, body: { error: 'invalid_client', error_description: 'x' } });
  const c = await s.mk().getAccessToken(s.id);
  assert.equal(c.errorClass, 'config');
  assert.equal(s.row().status, 'connected');
  s.advance(120_000);
  const ok = await s.mk().getAccessToken(s.id);
  assert.equal(ok.ok, true, 'the refresh token was never burnt by the failures');
});

test('lease held by someone else and never released → retryable after a few waits, no TikTok call', async () => {
  const s = await setup({ accessLeftMs: 0 });
  await s.store.takeRefreshLease(s.id, s.row().token_rev);
  let slept = 0;
  const r = await s.mk({ sleep: async () => { slept++; } }).getAccessToken(s.id);
  assert.equal(r.ok, false);
  assert.equal(r.errorClass, 'retryable');
  assert.ok(slept >= 3);
  assert.equal(refreshCalls(s.tt), 0);
});

test('account states: revoked → account_disconnected; missing → account_disconnected; undecryptable → auth + needs_relogin; v1 on a creator row refused', async () => {
  const s = await setup({ accessLeftMs: 3600_000 });
  s.row().status = 'revoked';
  assert.equal((await s.mk().getAccessToken(s.id)).errorClass, 'account_disconnected');
  assert.equal((await s.mk().getAccessToken('00000000-0000-4000-8000-000000000000')).errorClass, 'account_disconnected');
  s.row().status = 'connected';
  s.row().token_enc = encryptToken({ access_token: 'act.' + 'v'.repeat(30) }); // v1: not allowed on a creator row
  const v1 = await s.mk().getAccessToken(s.id);
  assert.equal(v1.errorClass, 'auth');
  assert.equal(s.row().status, 'needs_relogin');
});

test('save of the refreshed token fails → retried, then retryable (never returns an unsaved token)', async () => {
  const s = await setup({ accessLeftMs: 0 });
  let tries = 0;
  const store = { ...s.store, rotateToken: async () => { tries++; return { ok: false, error: 'connection' }; } };
  const r = await makeTikTokTokens({ store, clientKey: s.tt.clientKey, clientSecret: s.tt.clientSecret, fetchImpl: s.tt.fetch, now: () => new Date(T0), sleep: async () => {}, warn: () => {} }).getAccessToken(s.id);
  assert.equal(r.ok, false);
  assert.equal(r.errorClass, 'retryable');
  assert.equal(tries, 3);
});

test('row 17: nothing secret in warnings or results', async () => {
  const s = await setup({ accessLeftMs: 0 });
  s.tt.failNext('refresh', 'network');
  const r1 = await s.mk().getAccessToken(s.id);
  s.advance(120_000);
  const r2 = await s.mk().getAccessToken(s.id);
  const all = JSON.stringify([s.logs, r1, { ...r2, accessToken: undefined, openId: undefined }]);
  for (const secret of [s.pair.access_token, s.pair.refresh_token, s.tt.clientSecret, 'open-tok-1']) assert.ok(!all.includes(secret), `leaked ${secret.slice(0, 6)}`);
  assert.doesNotMatch(all, /act\.|rft\./);
});
