// #132 public service, slice S4 — the /api/svc/media/** routes, the upload box
// and the creator home (spec D1, D6, Interface contracts; EARS SVC-17/18).
// QA: docs/qa/svc-s4-qa.md.
//
// The route layer (makeMediaRoutes) runs with the real media logic on the
// in-memory fake db; the real route files are imported through the studio
// alias hooks and must answer 401 without a creator cookie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerStudioProxyHooks } from './fixtures/studio-proxy-hooks.mjs';
import { makeSvcMedia, makeMediaGuards, makeMediaRoutes } from '../studio/lib/svc/svc-media.mjs';
import { makeSvcMediaStore, mediaPathname } from '../studio/lib/svc/svc-store-media.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

registerStudioProxyHooks();

const C1 = 'c1111111-1111-4111-8111-111111111111';
const SVC_TOKEN = 'vercel_blob_rw_SvcStore123_svcsecretvalue';
const ENV = { SVC_BLOB_READ_WRITE_TOKEN: SVC_TOKEN, SVC_STORE_BUDGET_GB: '0.3', SVC_TRANSFER_BUDGET_GB: '8' };
const MB = 1_000_000;
const STUDIO = path.resolve('studio');
const ORIGIN = 'https://quarry-studio.vercel.app';

function world({ creator = { id: C1, status: 'active' } } = {}) {
  const db = makeSocialFakeDb({ svcCreators: true });
  db.tables.svc_creators.push({ id: C1, status: 'active' });
  const client = async (sqlText, params = []) => {
    const sql = sqlText.replace(/\s+/g, ' ').trim();
    if (sql.startsWith("SELECT id, creator_id, blob_pathname, created_at FROM svc_media WHERE status = 'uploading'")) {
      return db.tables.svc_media.filter((m) => m.status === 'uploading').map(({ id, creator_id, blob_pathname, created_at }) => ({ id, creator_id, blob_pathname, created_at }));
    }
    if (sql.startsWith('SELECT count(*)::int AS n FROM svc_media WHERE created_at >= $1')) return [{ n: db.tables.svc_media.length }];
    return db.client(sqlText, params);
  };
  const files = new Map();
  const blobCalls = [];
  const blob = {
    async generateClientToken(o) { blobCalls.push(['token', o.token]); return 'vercel_blob_client_fake'; },
    async head(p, o) { blobCalls.push(['head', o.token]); const f = files.get(p); if (!f) throw Object.assign(new Error('does not exist'), { name: 'BlobNotFoundError' }); return { size: f.length, contentType: 'video/mp4' }; },
    async get(p, o) {
      blobCalls.push(['get', o.token, o.headers?.range || null]);
      const f = files.get(p);
      if (!f) return null;
      const part = o.headers?.range ? f.subarray(0, 100) : f;
      const headers = new Headers({ 'content-length': String(part.length), 'content-type': 'video/mp4' });
      if (o.headers?.range) headers.set('content-range', `bytes 0-99/${f.length}`);
      return { statusCode: 200, headers, blob: { size: part.length, contentType: 'video/mp4' }, stream: new ReadableStream({ start(c) { c.enqueue(new Uint8Array(part)); c.close(); } }) };
    },
    async del(p, o) { blobCalls.push(['del', o.token]); files.delete(p); },
  };
  const store = makeSvcMediaStore({ dbClient: client, warn: () => {} });
  const media = makeSvcMedia({ store, guards: makeMediaGuards({ dbClient: client }), blob, env: ENV, allowFn: async () => ({ ok: true }), log: () => {} });
  const authCalls = [];
  const auth = async (req) => {
    authCalls.push(req);
    if (!creator) return { error: Response.json({ error: 'sign in at /app/sign-in' }, { status: 401 }) };
    return { creator };
  };
  return { db, files, blobCalls, routes: makeMediaRoutes({ auth, media }), authCalls };
}

const post = (url, body, raw) => new Request(ORIGIN + url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: raw ?? JSON.stringify(body) });

test('routes: the signed-out answer from the session check is passed straight through, and nothing else runs', async () => {
  const w = world({ creator: null });
  for (const r of [
    await w.routes.uploadToken(post('/api/svc/media/upload-token', { size: 1, type: 'video/mp4' })),
    await w.routes.complete(post('/api/svc/media/complete', { id: C1 })),
    await w.routes.list(new Request(ORIGIN + '/api/svc/media')),
    await w.routes.remove(new Request(ORIGIN + '/api/svc/media?id=' + C1, { method: 'DELETE' })),
    await w.routes.preview(new Request(ORIGIN + '/api/svc/media/x/preview'), C1),
  ]) assert.equal(r.status, 401);
  assert.equal(w.blobCalls.length, 0);
  assert.equal(w.db.tables.svc_media.length, 0);
});

test('routes: upload-token → complete → list → preview → delete, every answer private and uncached', async () => {
  const w = world();
  const t = await w.routes.uploadToken(post('/api/svc/media/upload-token', { size: 2 * MB, type: 'video/mp4', durationS: 12 }));
  assert.equal(t.status, 200);
  assert.equal(t.headers.get('cache-control'), 'private, no-store');
  const tok = await t.json();
  assert.equal(tok.pathname, mediaPathname(C1, tok.mediaId));
  assert.equal(tok.clientToken, 'vercel_blob_client_fake');
  w.files.set(tok.pathname, Buffer.alloc(2 * MB, 1));

  const c = await w.routes.complete(post('/api/svc/media/complete', { id: tok.mediaId, durationS: 12 }));
  assert.equal(c.status, 200);
  assert.equal((await c.json()).media.status, 'ready');

  const l = await w.routes.list(new Request(ORIGIN + '/api/svc/media'));
  assert.equal(l.headers.get('cache-control'), 'private, no-store');
  const list = await l.json();
  assert.deepEqual(Object.keys(list.media[0]).sort(), ['bytes', 'createdAt', 'durationS', 'id', 'status']);

  const p = await w.routes.preview(new Request(ORIGIN + `/api/svc/media/${tok.mediaId}/preview`, { headers: { range: 'bytes=0-' } }), tok.mediaId);
  assert.equal(p.status, 206);
  assert.equal(p.headers.get('cache-control'), 'private, no-store');
  assert.equal(p.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(p.headers.get('content-range'), `bytes 0-99/${2 * MB}`);
  assert.equal((await p.arrayBuffer()).byteLength, 100);
  assert.ok(w.blobCalls.some(([fn, , range]) => fn === 'get' && /^bytes=0-\d+$/.test(range)), 'the Range header reached Blob, capped');

  const d = await w.routes.remove(new Request(ORIGIN + `/api/svc/media?id=${tok.mediaId}`, { method: 'DELETE' }));
  assert.equal(d.status, 200);
  assert.equal(w.files.size, 0);
  for (const [, token] of w.blobCalls) assert.equal(token, SVC_TOKEN);
});

test('routes: bad JSON is 422; a missing ?id= on delete is 404; the creator id is never read from the request', async () => {
  const w = world();
  assert.equal((await w.routes.uploadToken(post('/api/svc/media/upload-token', null, '{not json'))).status, 422);
  assert.equal((await w.routes.complete(post('/api/svc/media/complete', null, 'nope'))).status, 422);
  assert.equal((await w.routes.remove(new Request(ORIGIN + '/api/svc/media', { method: 'DELETE' }))).status, 404);
  // a creatorId in the body is ignored: the path is built from the session's creator
  const t = await (await w.routes.uploadToken(post('/api/svc/media/upload-token', { size: MB, type: 'video/mp4', creatorId: 'c2222222-2222-4222-8222-222222222222' }))).json();
  assert.ok(t.pathname.startsWith(`svc/${C1}/`), t.pathname);
});

// ---------------------------------------------------------------- the real route files
const ROUTE_FILES = {
  'upload-token/route.js': ['POST'],
  'complete/route.js': ['POST'],
  'route.js': ['GET', 'DELETE'],
  '[id]/preview/route.js': ['GET'],
};

test('the real route files exist, export only their methods, and answer 401 with no creator cookie (never touching Blob)', async () => {
  for (const [rel, methods] of Object.entries(ROUTE_FILES)) {
    const file = path.join(STUDIO, 'app/api/svc/media', rel);
    assert.ok(fs.existsSync(file), rel);
    const mod = await import(pathToFileURL(file).href);
    for (const m of methods) {
      assert.equal(typeof mod[m], 'function', `${rel} exports ${m}`);
      const req = new Request(ORIGIN + '/api/svc/media/x', { method: m, ...(m === 'POST' ? { body: '{}', headers: { 'content-type': 'application/json' } } : {}) });
      const res = await mod[m](req, { params: Promise.resolve({ id: C1 }) });
      assert.equal(res.status, 401, `${m} ${rel}`);
      assert.deepEqual(await res.json(), { error: 'sign in at /app/sign-in' });
    }
    for (const k of Object.keys(mod)) assert.ok([...methods, 'dynamic'].includes(k), `${rel}: unexpected export ${k}`);
  }
});

test('the route files are thin: each only hands the request to mediaRoutes() (session check inside, waitlisted refused)', () => {
  for (const rel of Object.keys(ROUTE_FILES)) {
    const src = fs.readFileSync(path.join(STUDIO, 'app/api/svc/media', rel), 'utf8');
    assert.match(src, /from '@\/lib\/svc\/svc-media\.mjs'/, rel);
    assert.match(src, /mediaRoutes\(\)/, rel);
    assert.doesNotMatch(src, /allowWaitlisted/, rel);
    assert.match(src, /export const dynamic = 'force-dynamic'/, rel);
  }
  const lib = fs.readFileSync(path.join(STUDIO, 'lib/svc/svc-media.mjs'), 'utf8');
  assert.match(lib, /requireCreator\(req\)/, 'production routes use the creator session guard with no options (waitlisted → 403)');
});

// ---------------------------------------------------------------- the upload box
const BOX = path.join(STUDIO, 'components/svc/UploadBox.js');

test('UploadBox: imports only allowlisted modules (react, lucide-react, @vercel/blob/client) and calls only /api/svc/media', () => {
  const src = fs.readFileSync(BOX, 'utf8');
  // (tests/svc-boundary.test.mjs checks the whole zone; this pins the box's own short list)
  const specs = [...src.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  for (const s of specs) assert.ok(['react', 'lucide-react', '@vercel/blob/client'].includes(s) || s.startsWith('@/lib/svc/') || s.startsWith('@/components/svc/'), s);
  assert.doesNotMatch(src, /\bimport\s*\(/, 'no dynamic imports');
  assert.match(src, /^'use client';/);
  const urls = [...src.matchAll(/['"`](\/api\/[^'"`$?]*)/g)].map((m) => m[1]);
  assert.ok(urls.length >= 3, urls.join(','));
  for (const u of urls) assert.ok(u.startsWith('/api/svc/media'), u);
});

test('UploadBox: one private put with the server\'s token, the file\'s own type, multipart off; checks type/size first; cleans up a failed upload', () => {
  const src = fs.readFileSync(BOX, 'utf8');
  assert.match(src, /import \{ put \} from '@vercel\/blob\/client'/);
  assert.match(src, /put\(\s*\w+\.pathname,\s*file,\s*\{[^}]*access:\s*'private'/);
  assert.match(src, /token:\s*\w+\.clientToken/);
  assert.match(src, /contentType:\s*\w+\.contentType/);
  assert.match(src, /multipart:\s*false/);
  assert.match(src, /104_857_600|MAX_BYTES/);
  assert.match(src, /video\/mp4/);
  assert.match(src, /video\/quicktime/);
  assert.match(src, /method:\s*'DELETE'/);
  assert.doesNotMatch(src, /BLOB_READ_WRITE_TOKEN/);
});

test('UploadBox: a preview is fetched only when the creator asks (no autoplay, preload none), so the transfer budget is not spent by just opening the page', () => {
  const src = fs.readFileSync(BOX, 'utf8');
  assert.match(src, /preload="none"|preload=\{'none'\}/);
  assert.doesNotMatch(src, /autoPlay/);
  assert.match(src, /\/preview/);
});

test('creator home: the upload box is mounted only for a creator who is not waitlisted', () => {
  const src = fs.readFileSync(path.join(STUDIO, 'app/app/page.js'), 'utf8');
  assert.match(src, /import UploadBox from '@\/components\/svc\/UploadBox'/);
  const i = src.indexOf("me.status === 'waitlisted'");
  const j = src.indexOf('<UploadBox');
  assert.ok(i > 0 && j > i, 'UploadBox sits in the not-waitlisted branch');
});
