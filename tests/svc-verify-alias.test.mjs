// docs/qa/tiktok-verify-root-prefix-qa.md — TikTok stores a host-only URL prefix as
// "https://host/ /" and requests "/%20/<file>.txt"; serve the listed file there (V1–V3).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { registerStudioProxyHooks, fakeRequest, outcome } from './fixtures/studio-proxy-hooks.mjs';

registerStudioProxyHooks();
process.env.STUDIO_PASSWORD = 'panel-password-for-tests';
process.env.MASTER_KEY = 'master-key-for-tests';
delete process.env.VERCEL;
delete process.env.SVC_OPEN;
delete process.env.SVC_VERIFY_FILES;

let proxy;
let paths;
before(async () => {
  proxy = (await import('../studio/proxy.js')).default;
  paths = await import('../studio/lib/svc/svc-paths.mjs');
});
const run = async (p) => outcome(await proxy(fakeRequest(p, {})));
const ENV = { SVC_VERIFY_FILES: '/tiktokA1.txt,/tiktok_b-2.txt' };

test('V1: /%20/<listed file> maps to the listed top-level file (encoded or raw space)', () => {
  assert.equal(paths.svcVerifyAlias('/%20/tiktokA1.txt', ENV), '/tiktokA1.txt');
  assert.equal(paths.svcVerifyAlias('/ /tiktok_b-2.txt', ENV), '/tiktok_b-2.txt');
});

test('V2: anything else is not an alias', () => {
  for (const p of ['/%20/tiktokZZ.txt', '/%20/x/tiktokA1.txt', '/%2520/tiktokA1.txt', '/%20/../tiktokA1.txt',
    '/x/tiktokA1.txt', '/%20%20/tiktokA1.txt', '/%20/tiktokA1.txt/', '/%20/tiktokA1.TXT', '/tiktokA1.txt', '', null]) {
    assert.equal(paths.svcVerifyAlias(p, ENV), null, String(p));
  }
  assert.equal(paths.svcVerifyAlias('/%20/tiktokA1.txt', {}), null, 'nothing listed → nothing served');
});

test('V1: the proxy rewrites /%20/<listed file> to the file with no cookie; V2: an unlisted one still goes to /login', async () => {
  process.env.SVC_VERIFY_FILES = ENV.SVC_VERIFY_FILES;
  try {
    assert.deepEqual(await run('/%20/tiktokA1.txt'), { kind: 'rewrite', to: '/tiktokA1.txt' });
    assert.deepEqual(await run('/ /tiktok_b-2.txt'), { kind: 'rewrite', to: '/tiktok_b-2.txt' });
    const unlisted = await run('/%20/tiktokZZ.txt');
    assert.equal(unlisted.kind, 'redirect');
    assert.equal(unlisted.to, '/login');
    assert.deepEqual(await run('/tiktokA1.txt'), { kind: 'next' }, 'V3: the top-level file stays public as before');
  } finally {
    delete process.env.SVC_VERIFY_FILES;
  }
});

// V4 (same QA file): a host-only prefix stays literal in TikTok ("https://host/ /" covers nothing), so the
// app's URLs are verified as PATH prefixes, each with its own signature file inside that path.
test('V4: listed signature files are public in exactly /terms/, /privacy/, /welcome/ and /api/svc/tiktok/', () => {
  const env = { SVC_VERIFY_FILES: '/terms/tiktokT1.txt,/privacy/tiktokP1.txt,/welcome/tiktokW1.txt,/api/svc/tiktok/tiktokA1.txt' };
  for (const p of ['/terms/tiktokT1.txt', '/privacy/tiktokP1.txt', '/welcome/tiktokW1.txt', '/api/svc/tiktok/tiktokA1.txt']) {
    assert.equal(paths.isSvcPublicPath(p, env), true, p);
  }
  // unlisted names, other folders, deeper nesting and dot-segments stay closed — even when someone lists them
  const bad = { SVC_VERIFY_FILES: '/settings/tiktokX.txt,/app/tiktokX.txt,/api/svc/me/tiktokX.txt,/terms/a/tiktokX.txt,/terms/../tiktokX.txt,/api/svc/tiktok/x/tiktokX.txt' };
  assert.deepEqual(paths.verifyFiles(bad), [], 'only the four fixed folders may be listed');
  for (const p of ['/terms/tiktokZZ.txt', '/settings/tiktokX.txt', '/app/tiktokX.txt', '/api/svc/me/tiktokX.txt']) {
    assert.equal(paths.isSvcPublicPath(p, { ...env, ...bad }), false, p);
  }
});

test('V4: the proxy lets a listed /api/svc/tiktok/ file through with no creator cookie (not the 401 creator gate)', async () => {
  process.env.SVC_VERIFY_FILES = '/api/svc/tiktok/tiktokA1.txt,/terms/tiktokT1.txt';
  try {
    assert.deepEqual(await run('/api/svc/tiktok/tiktokA1.txt'), { kind: 'next' });
    assert.deepEqual(await run('/terms/tiktokT1.txt'), { kind: 'next' });
    const other = await run('/api/svc/tiktok/tiktokNOPE.txt');
    assert.equal(other.kind, 'json');
    assert.equal(other.status, 401);
  } finally {
    delete process.env.SVC_VERIFY_FILES;
  }
});
