// #132 public service S6 — the REAL /api/svc/tiktok/** route files (loaded
// through the studio alias hooks), with no database and no TikTok keys:
//   - every route except the webhook needs a creator session (401 JSON, or a
//     redirect to sign-in for the browser-facing callback); a panel
//     qs_session cookie does not count (D1, SVC-2);
//   - the webhook needs no cookie and answers 200 even with keys unset
//     (harmless while off); the proxy keeps it public (tests/svc-proxy.test.mjs);
//   - each route reads the creator only from the session, never the request.
// QA: docs/qa/svc-s6-qa.md rows 18, 19.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerStudioProxyHooks } from './fixtures/studio-proxy-hooks.mjs';

registerStudioProxyHooks();

// only so a panel cookie can be signed for the "panel cookie does not count" case
process.env.STUDIO_PASSWORD = process.env.STUDIO_PASSWORD || 'panel-password-for-tests';
process.env.MASTER_KEY = process.env.MASTER_KEY || 'master-key-for-tests';

const BASE = 'https://quarry-studio.vercel.app';
const DIR = 'studio/app/api/svc/tiktok';
const ROUTES = ['start', 'callback', 'accounts', 'disconnect', 'creator-info', 'webhook'];
let mods = {};
let signSessionCookie;

before(async () => {
  for (const k of ['SVC_TIKTOK_CLIENT_KEY', 'SVC_TIKTOK_CLIENT_SECRET', 'SVC_TIKTOK_ENV', 'SVC_TIKTOK_AUDITED']) delete process.env[k];
  for (const r of ROUTES) mods[r] = await import(`../${DIR}/${r}/route.js`);
  ({ signSessionCookie } = await import('../studio/lib/session.js'));
});

const req = (path, { method = 'GET', cookie = '', body, headers = {} } = {}) =>
  new Request(BASE + path, { method, headers: { ...(cookie ? { cookie } : {}), ...headers }, body });

test('the six routes exist with the right verbs and are force-dynamic', () => {
  const verbs = { start: 'GET', callback: 'GET', accounts: 'GET', disconnect: 'POST', 'creator-info': 'GET', webhook: 'POST' };
  for (const [r, v] of Object.entries(verbs)) {
    assert.equal(typeof mods[r][v], 'function', `${r} exports ${v}`);
    assert.equal(mods[r].dynamic, 'force-dynamic', r);
  }
});

test('row 19: signed out (or only a panel cookie) → 401 on the JSON routes, sign-in redirect on the callback', async () => {
  const panel = `qs_session=${await signSessionCookie({ t: 'o'.repeat(64), e: 'owner@example.com', r: 'owner', n: 'o', x: Date.now() + 86400000 })}`;
  for (const cookie of ['', panel]) {
    for (const [r, method, path] of [['start', 'GET', '/api/svc/tiktok/start'], ['accounts', 'GET', '/api/svc/tiktok/accounts'],
      ['disconnect', 'POST', '/api/svc/tiktok/disconnect'], ['creator-info', 'GET', '/api/svc/tiktok/creator-info?account=x']]) {
      const res = await mods[r][method](req(path, { method, cookie, body: method === 'POST' ? '{"accountId":"x"}' : undefined }));
      assert.equal(res.status, 401, `${r} with ${cookie ? 'panel cookie' : 'no cookie'}`);
      assert.deepEqual(await res.json(), { error: 'sign in at /app/sign-in' });
    }
    const cb = await mods.callback.GET(req('/api/svc/tiktok/callback?code=c&state=' + 'a'.repeat(32), { cookie }));
    assert.equal(cb.status, 302);
    assert.equal(cb.headers.get('location'), `${BASE}/app/sign-in?next=/app/accounts`);
  }
});

test('row 18/19: the webhook needs no cookie and answers 200 with keys unset (nothing is done)', async () => {
  const body = JSON.stringify({ client_key: 'k', event: 'authorization.removed', create_time: 1, user_openid: 'u', content: '{"reason":1}' });
  const res = await mods.webhook.POST(req('/api/svc/tiktok/webhook', { method: 'POST', body, headers: { 'TikTok-Signature': 't=1,s=' + 'a'.repeat(64) } }));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
});

test('the creator comes from the session only: no route reads a creator id from the request', () => {
  for (const r of ROUTES) {
    const src = fs.readFileSync(`${DIR}/${r}/route.js`, 'utf8');
    assert.doesNotMatch(src, /creatorId\s*:\s*(body|searchParams|req)/, r);
    if (r !== 'webhook') assert.match(src, /(requireCreator|resolveCreator)\(req\)/, `${r} checks the session`);
    if (r === 'webhook') assert.doesNotMatch(src, /requireCreator|resolveCreator/, 'webhook is sessionless');
  }
});

test('row 3: the callback sends a waitlisted or suspended creator back with reason=account before any exchange', () => {
  const src = fs.readFileSync(`${DIR}/callback/route.js`, 'utf8');
  const gate = src.indexOf("if (who.creator.status !== 'active') return redirect(`${origin}/app/accounts?tiktok=error&reason=account`);");
  assert.ok(gate > 0, 'non-active creator → reason=account');
  assert.ok(gate < src.indexOf('completeTikTokConnect({'), 'checked before the connect runs');
});
