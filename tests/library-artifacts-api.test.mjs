// Creator City Phase 2 item 5 — /api/library/artifacts (+ /[id]) wiring and
// the /videos tab shell. Studio route files import through the '@/lib' alias,
// which plain node --test cannot resolve, so the wiring is pinned by SOURCE
// SCAN (house pattern: tests/stations-api.test.mjs). The behaviour behind it
// is proven in tests/library-artifacts.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { allowedRoles } from '../studio/lib/route-roles.js';

const read = (p) => fs.readFileSync(p, 'utf8');
// strip comments so prose never trips a sentinel
const code = (src) => src.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const list = read('studio/app/api/library/artifacts/route.js');
const one = read('studio/app/api/library/artifacts/[id]/route.js');

for (const [name, src] of [['artifacts', list], ['artifacts/[id]', one]]) {
  test(`${name}: WHEN no user resolves THEN 401 before any data loads (fail-closed)`, () => {
    assert.match(src, /getUser\(req\)\.catch\(\(\) => null\)/);
    const gate = src.indexOf("if (!user) return Response.json({ ok: false, error: 'not signed in' }, { status: 401 })");
    assert.ok(gate > 0, 'unknown user → 401');
    assert.ok(gate < src.indexOf('makeArtifactsRead(adaptPostgres'), '401 fires before the DB is touched');
  });

  test(`${name}: Neon via the house client; force-dynamic; GET only; studio-local imports`, () => {
    assert.match(src, /from '@\/lib\/db\.mjs'/);
    assert.match(src, /export const dynamic = 'force-dynamic'/);
    assert.doesNotMatch(src, /export async function (POST|PUT|PATCH|DELETE)/, 'read-only route');
    assert.doesNotMatch(src, /from '\.\.\//, 'never reaches the repo-root lib/ (Vercel deploys studio/ alone)');
  });

  test(`${name}: never leaks a blob url or token into a response`, () => {
    const c = code(src);
    assert.doesNotMatch(c, /BLOB_READ_WRITE_TOKEN/);
    for (const m of c.matchAll(/Response\.json\(([\s\S]*?)\)\s*;/g)) {
      assert.doesNotMatch(m[1], /blob_url|blobUrl|content_hash/, `response body exposes storage: ${m[1].slice(0, 80)}`);
    }
  });
}

test('artifacts: unknown role 403, bad query 400 before the DB, client scope error = EMPTY, DB down 503', () => {
  assert.match(list, /if \(!ROLES\.includes\(user\.role\)\)/);
  assert.match(list, /status: 403/);
  assert.ok(list.indexOf('status: 400') > 0 && list.indexOf('status: 400') < list.indexOf('makeArtifactsRead(adaptPostgres'));
  assert.match(list, /slugsForUser\(user\)\.catch\(\(\) => \[\]\)/);
  assert.doesNotMatch(list, /slugsForUser\(user\)\.catch\(\(\) => null\)/);
  assert.match(list, /if \(!dbReady \|\| !db\)/);
  assert.match(list, /status: 503/);
});

test('artifacts: a client with no channels gets an empty answer without touching the DB', () => {
  assert.match(list, /if \(Array\.isArray\(owned\) && !owned\.length\)/);
  assert.ok(list.indexOf('!owned.length') < list.indexOf('makeArtifactsRead(adaptPostgres'));
  assert.match(list, /scope: owned/);
  assert.match(list, /return Response\.json\(\{ ok: true, items: page\.items, counts, nextBefore: page\.nextBefore \}\)/);
});

test('artifacts: counts run on the first page only (a before=… page skips the GROUP BYs)', () => {
  assert.match(list, /query\.before \? Promise\.resolve\(null\) : read\.counts\(\{ scope: owned \}\)/);
});

test('artifacts/[id]: every decision is artifactResponse (behaviour-tested); the route wires real deps only', () => {
  assert.match(one, /const \{ id \} = await ctx\.params;/, 'Next 16: params is a Promise');
  assert.match(one, /await artifactResponse\(\{/);
  assert.match(one, /scopeFor: \(u\) => slugsForUser\(u\)/, 'the handler turns a scope throw into [] (tested)');
  assert.match(one, /read: dbReady && db \? makeArtifactsRead\(adaptPostgres\(db\)\) : null/, 'DB off → handler 503 (tested)');
  assert.match(one, /bytesCache\.get\(opts\.expectedHash, \(\) => makeArtifactStore\(\)\.getBytes\(url, opts\)\)/, 'hash-verified read, cached by content hash');
  assert.match(one, /rangeHeader: req\.headers\.get\('range'\)/);
  assert.match(one, /if \(result\.json\) return Response\.json\(result\.json, \{ status: result\.status \}\)/);
  assert.match(one, /new Response\(result\.bytes, \{ status: result\.status, headers: result\.headers \}\)/);
});

test('route-roles: /api/library/artifacts is open to every signed-in role (the route scopes clients itself)', () => {
  assert.equal(allowedRoles('/api/library/artifacts'), null);
  assert.equal(allowedRoles('/api/library/artifacts/a-1'), null);
});

/* --------------------------------- the page --------------------------------- */

