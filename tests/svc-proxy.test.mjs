// Public service S1 (spec docs/superpowers/specs/2026-12-23-quarry-studio-public-service-design.md,
// D2 + SVC-1/SVC-2). The proxy grows a second, separate front door for the
// creator zone (/app, /app/*, /api/svc/*) that honours ONLY the qs_svc cookie;
// the panel zone keeps honouring ONLY qs_session. These tests run the REAL
// studio/proxy.js (module hooks resolve '@/…' and stub next/server).
// QA: docs/qa/svc-s1-qa.md.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { registerStudioProxyHooks, fakeRequest, outcome } from './fixtures/studio-proxy-hooks.mjs';

registerStudioProxyHooks();

process.env.STUDIO_PASSWORD = 'panel-password-for-tests';
process.env.MASTER_KEY = 'master-key-for-tests';
delete process.env.VERCEL;
delete process.env.SVC_OPEN;
delete process.env.SVC_VERIFY_FILES;

let proxy, paths, safeNext, signSvcCookie, signSessionCookie;
const CREATOR = '6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b';
const TOKEN = 'a'.repeat(64);
let svcCookie, ownerCookie, clientCookie;

before(async () => {
  proxy = (await import('../studio/proxy.js')).default;
  paths = await import('../studio/lib/svc/svc-paths.mjs');
  safeNext = await import('../studio/lib/safe-next.mjs');
  ({ signSvcCookie } = await import('../studio/lib/svc/svc-session.mjs'));
  ({ signSessionCookie } = await import('../studio/lib/session.js'));
  const x = Date.now() + 86400000;
  svcCookie = await signSvcCookie({ t: TOKEN, c: CREATOR, x });
  ownerCookie = await signSessionCookie({ t: 'b'.repeat(64), e: 'owner@example.com', r: 'owner', n: 'Owner', x });
  clientCookie = await signSessionCookie({ t: 'c'.repeat(64), e: 'client@example.com', r: 'client', n: 'Client', x });
});

const run = async (p, cookies = {}) => outcome(await proxy(fakeRequest(p, cookies)));

// ---------------------------------------------------------------- svc-paths
test('D2: isSvcZone is exactly /app, /app/* and /api/svc/*', () => {
  for (const p of ['/app', '/app/', '/app/sign-in', '/app/compose/123', '/api/svc/me', '/api/svc/auth/google/start']) {
    assert.equal(paths.isSvcZone(p), true, p);
  }
  for (const p of ['/', '/apps', '/application', '/api/svc', '/api/svcx/me', '/api/me', '/api/app/x', '/welcome', '', null, undefined]) {
    assert.equal(paths.isSvcZone(p), false, String(p));
  }
});

test('D2: isSvcPublicPath lists only the spec public paths', () => {
  for (const p of ['/welcome', '/privacy', '/terms', '/data-deletion', '/data-deletion/status/ABCD1234EFGH5678',
    '/app/sign-in', '/api/svc/auth/google/start', '/api/svc/auth/google/callback',
    '/api/svc/tiktok/webhook', '/api/svc/meta/data-deletion']) {
    assert.equal(paths.isSvcPublicPath(p, {}), true, p);
  }
  for (const p of ['/', '/app', '/app/', '/app/sign-in/x', '/api/svc/me', '/api/svc/logout', '/api/svc/auth/google',
    '/api/svc/tiktok/start', '/data-deletion/status', '/data-deletion/status/', '/data-deletion/status/a/b',
    '/welcome/x', '/privacy/../settings', '/login', '/settings', '', null]) {
    assert.equal(paths.isSvcPublicPath(p, {}), false, String(p));
  }
});

test('D2: TikTok signature files are public only when listed exactly in SVC_VERIFY_FILES', () => {
  const env = { SVC_VERIFY_FILES: ' /tiktokAbC123.txt , /tiktok2.txt ' };
  assert.equal(paths.isSvcPublicPath('/tiktokAbC123.txt', env), true);
  assert.equal(paths.isSvcPublicPath('/tiktok2.txt', env), true);
  assert.equal(paths.isSvcPublicPath('/tiktokAbC123.txt', {}), false, 'not listed → not public');
  assert.equal(paths.isSvcPublicPath('/tiktok3.txt', env), false);
  // a mis-set list can never open a panel route or the creator zone
  const bad = { SVC_VERIFY_FILES: '/settings,/api/me,/app,/api/svc/me,/x/y.txt,,/' };
  for (const p of ['/settings', '/api/me', '/app', '/api/svc/me', '/x/y.txt', '/']) {
    assert.equal(paths.isSvcPublicPath(p, bad), false, p);
  }
});

test('D2/N7: sign-up is open only when SVC_OPEN is exactly on', () => {
  assert.equal(paths.isSvcOpen({}), false, 'unset → closed (off by default)');
  for (const v of ['off', 'OFF', '', '0', 'false', 'yes']) assert.equal(paths.isSvcOpen({ SVC_OPEN: v }), false, v);
  for (const v of ['on', 'ON', ' on ']) assert.equal(paths.isSvcOpen({ SVC_OPEN: v }), true, v);
});

test('D2: safeSvcNext keeps only creator pages; everything else becomes /app', () => {
  for (const p of ['/app', '/app/compose/0a1b2c3d-0000-4000-8000-000000000000', '/app/accounts', '/app/new']) {
    assert.equal(paths.safeSvcNext(p), p, p);
  }
  for (const p of ['/', '/settings', '/app/sign-in', '/app//evil.example', '//evil.example', '/app/../settings',
    '/app/%2F%2Fevil', '/app?x=1', 'https://evil.example/app', '/api/svc/me', '/apps', '', null, 42, '/app/' + 'a'.repeat(300)]) {
    assert.equal(paths.safeSvcNext(p), '/app', JSON.stringify(p));
  }
});

test('D2: isBarePath is also true for the creator zone and the public pages (no panel AppShell for creators)', () => {
  for (const p of ['/login', '/proof', '/client', '/app', '/app/sign-in', '/app/compose/1', '/welcome', '/privacy', '/terms',
    '/data-deletion', '/data-deletion/status/ABC']) {
    assert.equal(safeNext.isBarePath(p), true, p);
  }
  for (const p of ['/', '/channels', '/settings', '/apps', '/login/x', '/clients', '/proofs', '', null]) {
    assert.equal(safeNext.isBarePath(p), false, String(p));
  }
});

// ---------------------------------------------------------------- proxy: creator zone
test('SVC-2: a valid qs_svc opens creator pages and APIs', async () => {
  for (const p of ['/app', '/app/compose/abc', '/api/svc/me', '/api/svc/logout']) {
    assert.deepEqual(await run(p, { qs_svc: svcCookie }), { kind: 'next' }, p);
  }
});

test('SVC-2: with ONLY a panel qs_session (any role) the creator zone is signed out', async () => {
  for (const c of [ownerCookie, clientCookie]) {
    assert.deepEqual(await run('/api/svc/me', { qs_session: c }), { kind: 'json', status: 401, error: 'sign in at /app/sign-in' });
    assert.deepEqual(await run('/app/compose/abc', { qs_session: c }),
      { kind: 'redirect', status: 307, to: '/app/sign-in', next: '/app/compose/abc' });
    assert.deepEqual(await run('/app', { qs_session: c }), { kind: 'redirect', status: 307, to: '/app/sign-in', next: '/app' });
  }
});

test('SVC-2: the creator zone decides on qs_svc alone even when a panel cookie rides along', async () => {
  assert.deepEqual(await run('/api/svc/me', { qs_session: ownerCookie, qs_svc: svcCookie }), { kind: 'next' });
  assert.equal((await run('/api/svc/me', { qs_session: ownerCookie, qs_svc: 'junk' })).status, 401);
});

test('SVC-2: a tampered, expired, or panel-signed qs_svc is signed out', async () => {
  const expired = await signSvcCookie({ t: TOKEN, c: CREATOR, x: Date.now() - 1000 });
  const [body, mac] = svcCookie.split('.');
  const flipped = `${body}.${mac.slice(0, -1)}${mac.endsWith('0') ? '1' : '0'}`;
  for (const v of [expired, flipped, ownerCookie, '', 'x.y', `${body}.`]) {
    assert.equal((await run('/api/svc/me', { qs_svc: v })).status, 401, JSON.stringify(v).slice(0, 40));
  }
});

test('D2: the creator zone has no dev bypass — locked even with no STUDIO_PASSWORD off Vercel', async () => {
  const saved = process.env.STUDIO_PASSWORD;
  delete process.env.STUDIO_PASSWORD;
  try {
    assert.equal((await run('/api/svc/me')).status, 401);
    assert.deepEqual(await run('/settings'), { kind: 'next' }, 'the panel keeps its dev convenience unchanged');
  } finally {
    process.env.STUDIO_PASSWORD = saved;
  }
});

test('D2: with no MASTER_KEY every qs_svc fails closed', async () => {
  const saved = process.env.MASTER_KEY;
  delete process.env.MASTER_KEY;
  try {
    assert.equal((await run('/api/svc/me', { qs_svc: svcCookie })).status, 401);
  } finally {
    process.env.MASTER_KEY = saved;
  }
});

test('D2: svc public paths pass with no cookie at all', async () => {
  for (const p of ['/welcome', '/privacy', '/terms', '/data-deletion', '/data-deletion/status/ABC123', '/app/sign-in',
    '/api/svc/auth/google/start', '/api/svc/auth/google/callback', '/api/svc/tiktok/webhook', '/api/svc/meta/data-deletion']) {
    assert.deepEqual(await run(p), { kind: 'next' }, p);
  }
  process.env.SVC_VERIFY_FILES = '/tiktokXYZ.txt';
  try {
    assert.deepEqual(await run('/tiktokXYZ.txt'), { kind: 'next' });
  } finally {
    delete process.env.SVC_VERIFY_FILES;
  }
});

// ---------------------------------------------------------------- proxy: panel zone + home
test('SVC-1: a qs_svc cookie never opens a panel page or API', async () => {
  assert.deepEqual(await run('/settings', { qs_svc: svcCookie }), { kind: 'redirect', status: 307, to: '/login', next: '/settings' });
  assert.deepEqual(await run('/api/me', { qs_svc: svcCookie }), { kind: 'json', status: 401, error: 'locked — sign in at /login first' });
  assert.deepEqual(await run('/api/settings', { qs_svc: svcCookie }), { kind: 'json', status: 401, error: 'locked — sign in at /login first' });
});

test('D2.2: signed-out / is unchanged (→ /login) while SVC_OPEN is off', async () => {
  assert.deepEqual(await run('/'), { kind: 'redirect', status: 307, to: '/login', next: '/' });
  assert.deepEqual(await run('/', { qs_svc: svcCookie }), { kind: 'redirect', status: 307, to: '/login', next: '/' });
});

test('D2.2: with SVC_OPEN=on a signed-out / goes to the product site /welcome; a panel session still gets the panel', async () => {
  process.env.SVC_OPEN = 'on';
  try {
    assert.deepEqual(await run('/'), { kind: 'redirect', status: 307, to: '/welcome', next: null });
    assert.deepEqual(await run('/', { qs_svc: svcCookie }), { kind: 'redirect', status: 307, to: '/welcome', next: null });
    assert.deepEqual(await run('/', { qs_session: ownerCookie }), { kind: 'next' });
    assert.deepEqual(await run('/settings'), { kind: 'redirect', status: 307, to: '/login', next: '/settings' }, 'only / changes');
  } finally {
    delete process.env.SVC_OPEN;
  }
});

test('panel sessions behave exactly as before on panel routes', async () => {
  assert.deepEqual(await run('/settings', { qs_session: ownerCookie }), { kind: 'next' });
  assert.deepEqual(await run('/api/accounts', { qs_session: clientCookie }), { kind: 'json', status: 403, error: 'your role does not allow this' });
});
