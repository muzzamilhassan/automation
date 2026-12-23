// Public service S1 — SVC-1 / SVC-2 proven against EVERY real route.
// Enumerates every studio/app/**/route.js and page.js, turns each into a URL
// and runs it through the REAL studio/proxy.js with each kind of cookie:
//   SVC-1  only a valid qs_svc → every path outside the creator zone and the
//          public lists is 401 (API) or a redirect to /login (page)
//   SVC-2  only a valid qs_session (owner/staff/client) → every creator-zone
//          path is signed out (401 / redirect to /app/sign-in)
//   parity every panel path answers EXACTLY as the frozen pre-S1 proxy did
//          (tests/fixtures/proxy-pre-svc.js) for every cookie mix — the
//          panel's front door did not change.
// QA: docs/qa/svc-s1-qa.md.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerStudioProxyHooks, fakeRequest, outcome } from './fixtures/studio-proxy-hooks.mjs';

registerStudioProxyHooks();

process.env.STUDIO_PASSWORD = 'panel-password-for-tests';
process.env.MASTER_KEY = 'master-key-for-tests';
delete process.env.VERCEL;
delete process.env.SVC_OPEN;
delete process.env.SVC_VERIFY_FILES;

const APP = path.join('studio', 'app');

// studio/app/a/(group)/[id]/[...rest]/page.js → /a/x1/a/b
function urlFor(file) {
  const segs = path.relative(APP, path.dirname(file)).split(path.sep).filter(Boolean);
  const out = [];
  for (const s of segs) {
    if (/^\(.*\)$/.test(s) || s.startsWith('@')) continue; // route groups, parallel slots
    if (/^\[\[\.\.\..+\]\]$/.test(s)) out.push('a');
    else if (/^\[\.\.\..+\]$/.test(s)) out.push('a', 'b');
    else if (/^\[.+\]$/.test(s)) out.push('x1');
    else out.push(s);
  }
  return '/' + out.join('/');
}

function routeFiles(dir = APP, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name.startsWith('_') || e.name === 'node_modules') continue; // private folders are not routes
      routeFiles(p, acc);
    } else if (/^(route|page)\.(js|jsx|ts|tsx|mjs)$/.test(e.name)) {
      acc.push(p);
    }
  }
  return acc;
}

const ROUTES = [...new Set(routeFiles().map(urlFor))].sort();

let proxy, oracle, paths, isPublicPath, signSvcCookie, signSessionCookie;
const C = {};

before(async () => {
  proxy = (await import('../studio/proxy.js')).default;
  oracle = (await import('./fixtures/proxy-pre-svc.js')).default;
  paths = await import('../studio/lib/svc/svc-paths.mjs');
  ({ isPublicPath } = await import('../studio/lib/public-paths.js'));
  ({ signSvcCookie } = await import('../studio/lib/svc/svc-session.mjs'));
  ({ signSessionCookie } = await import('../studio/lib/session.js'));
  const x = Date.now() + 86400000;
  C.svc = await signSvcCookie({ t: 'a'.repeat(64), c: '6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b', x });
  for (const r of ['owner', 'staff', 'client']) {
    C[r] = await signSessionCookie({ t: r[0].repeat(64), e: `${r}@example.com`, r, n: r, x });
  }
});

const run = async (fn, p, cookies) => outcome(await fn(fakeRequest(p, cookies)));
const isPublic = (p) => isPublicPath(p) || paths.isSvcPublicPath(p);
const isApi = (p) => p.startsWith('/api/');

test('the enumeration sees the real app: panel routes AND the creator zone', () => {
  assert.ok(ROUTES.length > 100, `found ${ROUTES.length} routes`);
  for (const p of ['/', '/settings', '/api/me', '/api/accounts', '/login',
    '/app', '/app/sign-in', '/api/svc/me', '/api/svc/logout', '/api/svc/auth/google/start', '/api/svc/auth/google/callback']) {
    assert.ok(ROUTES.includes(p), `${p} is a real route file`);
  }
});

test('SVC-1: with ONLY a valid qs_svc, every route outside the creator zone and the public lists is 401 or → /login', async () => {
  let checked = 0;
  for (const p of ROUTES) {
    const got = await run(proxy, p, { qs_svc: C.svc });
    if (paths.isSvcZone(p) || isPublic(p)) {
      assert.deepEqual(got, { kind: 'next' }, p);
      continue;
    }
    checked++;
    if (isApi(p)) assert.deepEqual(got, { kind: 'json', status: 401, error: 'locked — sign in at /login first' }, p);
    else assert.deepEqual(got, { kind: 'redirect', status: 307, to: '/login', next: p }, p);
  }
  assert.ok(checked > 80, `panel routes checked: ${checked}`);
});

test('SVC-2: with ONLY a panel qs_session (owner, staff or client), every creator-zone route is signed out', async () => {
  const zone = ROUTES.filter((p) => paths.isSvcZone(p) && !paths.isSvcPublicPath(p));
  assert.ok(zone.length >= 3, `creator-zone routes: ${zone.join(', ')}`);
  for (const role of ['owner', 'staff', 'client']) {
    for (const p of zone) {
      const got = await run(proxy, p, { qs_session: C[role] });
      if (isApi(p)) assert.deepEqual(got, { kind: 'json', status: 401, error: 'sign in at /app/sign-in' }, `${role} ${p}`);
      else assert.deepEqual(got, { kind: 'redirect', status: 307, to: '/app/sign-in', next: p }, `${role} ${p}`);
    }
  }
});

const MIXES = () => [
  {}, { qs_svc: C.svc },
  { qs_session: C.owner }, { qs_session: C.staff }, { qs_session: C.client },
  { qs_session: C.owner, qs_svc: C.svc }, { qs_session: 'forged.cookie' },
];

async function assertParity(label, skip = () => false) {
  let n = 0;
  for (const p of ROUTES) {
    if (paths.isSvcZone(p) || paths.isSvcPublicPath(p) || skip(p)) continue;
    for (const cookies of MIXES()) {
      assert.deepEqual(await run(proxy, p, cookies), await run(oracle, p, cookies), `${label} ${p} ${Object.keys(cookies).join('+') || 'no cookie'}`);
      n++;
    }
  }
  return n;
}

test('parity: every panel route answers exactly as before S1, for every cookie mix (SVC_OPEN off)', async () => {
  const n = await assertParity('off');
  assert.ok(n > 500, `comparisons: ${n}`);
});

test('parity: the panel dev convenience (no STUDIO_PASSWORD, not on Vercel) is unchanged', async () => {
  const saved = process.env.STUDIO_PASSWORD;
  delete process.env.STUDIO_PASSWORD;
  try {
    await assertParity('dev');
  } finally {
    process.env.STUDIO_PASSWORD = saved;
  }
});

test('parity: with SVC_OPEN=on the ONLY panel change is a signed-out / → /welcome', async () => {
  process.env.SVC_OPEN = 'on';
  try {
    await assertParity('on', (p) => p === '/');
    for (const cookies of [{}, { qs_svc: C.svc }, { qs_session: 'forged.cookie' }]) {
      assert.deepEqual(await run(proxy, '/', cookies), { kind: 'redirect', status: 307, to: '/welcome', next: null });
    }
    for (const r of ['owner', 'staff', 'client']) {
      assert.deepEqual(await run(proxy, '/', { qs_session: C[r] }), await run(oracle, '/', { qs_session: C[r] }), r);
    }
  } finally {
    delete process.env.SVC_OPEN;
  }
});
