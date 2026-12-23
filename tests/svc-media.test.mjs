// #132 public service, slice S4 — video uploads (spec N2 Hobby, D1, D6, D10,
// D12; EARS SVC-17, SVC-18, SVC-19). QA: docs/qa/svc-s4-qa.md.
//
// The real svc media store (S3) runs on the in-memory social fake db; Blob is
// a spy that records every call and the options it got, so the tests prove
// that every call carries SVC_BLOB_READ_WRITE_TOKEN and never the panel's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { generateClientTokenFromReadWriteToken, getPayloadFromClientToken } from '@vercel/blob/client';
import {
  makeSvcMedia, makeMediaGuards, svcBlobToken, mediaBudgets, SVC_VIDEO_TYPES, PREVIEW_CHUNK_BYTES,
  UPLOAD_STALE_MS, UPLOAD_TOKEN_TTL_MS, UPLOAD_OPS_BUDGET_DEFAULT,
} from '../studio/lib/svc/svc-media.mjs';
import { makeSvcMediaStore, mediaPathname, MEDIA_MAX_BYTES } from '../studio/lib/svc/svc-store-media.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const T0 = new Date('2026-12-23T10:00:00Z');
const C1 = 'c1111111-1111-4111-8111-111111111111';
const C2 = 'c2222222-2222-4222-8222-222222222222';
const A1 = 'b1111111-1111-4111-8111-111111111111';
const SVC_TOKEN = 'vercel_blob_rw_SvcStore123_svcsecretvalue';
const PANEL_TOKEN = 'vercel_blob_rw_PanelStore9_panelsecretvalue';
const ENV = { SVC_BLOB_READ_WRITE_TOKEN: SVC_TOKEN, BLOB_READ_WRITE_TOKEN: PANEL_TOKEN, SVC_STORE_BUDGET_GB: '0.3', SVC_TRANSFER_BUDGET_GB: '8' };
const MB = 1_000_000;
const active = (id) => ({ id, status: 'active', email: 'secret-person@example.com' });

const UPLOADING_SQL = "SELECT id, creator_id, blob_pathname, created_at FROM svc_media WHERE status = 'uploading'";
const MONTH_SQL = 'SELECT count(*)::int AS n FROM svc_media WHERE created_at >= $1';

function fakeBlob() {
  const files = new Map(); // pathname -> { bytes: Buffer, contentType }
  const calls = [];
  const notFound = () => Object.assign(new Error('Vercel Blob: The requested blob does not exist'), { name: 'BlobNotFoundError' });
  return {
    files,
    calls,
    put: (pathname, size, contentType = 'video/mp4') => files.set(pathname, { bytes: Buffer.alloc(size, 7), contentType }),
    api: {
      async generateClientToken(opts) {
        calls.push({ fn: 'generateClientToken', pathname: opts.pathname, opts });
        return generateClientTokenFromReadWriteToken(opts);
      },
      async head(pathname, opts) {
        calls.push({ fn: 'head', pathname, opts });
        const f = files.get(pathname);
        if (!f) throw notFound();
        return { pathname, size: f.bytes.length, contentType: f.contentType, url: `https://svcstore123.private.blob.vercel-storage.com/${pathname}` };
      },
      async get(pathname, opts) {
        calls.push({ fn: 'get', pathname, opts });
        const f = files.get(pathname);
        if (!f) return null;
        const total = f.bytes.length;
        const range = opts?.headers?.range;
        let start = 0;
        let end = total - 1;
        const headers = new Headers({ 'content-type': f.contentType, etag: '"e1"' });
        if (range) {
          const m = /^bytes=(\d+)-(\d*)$/.exec(range);
          start = Number(m[1]);
          end = Math.min(total - 1, m[2] ? Number(m[2]) : total - 1);
          if (start >= total) throw new Error('Vercel Blob: Failed to fetch blob: 416 Range Not Satisfiable');
          headers.set('content-range', `bytes ${start}-${end}/${total}`);
        }
        const part = f.bytes.subarray(start, end + 1);
        headers.set('content-length', String(part.length));
        let cancelled = false;
        const stream = new ReadableStream({
          start(c) { c.enqueue(new Uint8Array(part)); c.close(); },
          cancel() { cancelled = true; },
        });
        const out = { statusCode: 200, stream, headers, blob: { pathname, size: part.length, contentType: f.contentType } };
        Object.defineProperty(out, 'cancelled', { get: () => cancelled });
        calls.push({ fn: 'get:result', out });
        return out;
      },
      async del(pathname, opts) {
        calls.push({ fn: 'del', pathname, opts });
        files.delete(pathname);
      },
    },
  };
}

function mk({ env = ENV, allow = { ok: true } } = {}) {
  const db = makeSocialFakeDb({ svcCreators: true });
  db.tables.svc_creators.push({ id: C1, status: 'active' }, { id: C2, status: 'active' });
  let now = T0;
  const clock = () => now;
  const failOn = new Set();
  const sqlLog = [];
  const client = async (sqlText, params = []) => {
    const sql = sqlText.replace(/\s+/g, ' ').trim();
    sqlLog.push(sql);
    for (const f of failOn) if (sql.includes(f)) throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
    if (sql.startsWith(UPLOADING_SQL)) {
      assert.match(sql, /ORDER BY created_at LIMIT \$1$/);
      return db.tables.svc_media.filter((m) => m.status === 'uploading').sort((a, b) => a.created_at - b.created_at)
        .slice(0, params[0]).map(({ id, creator_id, blob_pathname, created_at }) => ({ id, creator_id, blob_pathname, created_at }));
    }
    if (sql.startsWith(MONTH_SQL)) return [{ n: db.tables.svc_media.filter((m) => m.created_at >= params[0]).length }];
    return db.client(sqlText, params);
  };
  const store = makeSvcMediaStore({ dbClient: client, warn: () => {}, now: clock });
  const blob = fakeBlob();
  const logs = [];
  const allowCalls = [];
  let n = 0;
  const media = makeSvcMedia({
    store,
    guards: makeMediaGuards({ dbClient: client }),
    blob: blob.api,
    env,
    now: clock,
    allowFn: async (o) => { allowCalls.push(o); return allow; },
    log: (...a) => logs.push(a.join(' ')),
    randomUUID: () => `d${String(++n).padStart(7, '0')}-0000-4000-8000-000000000000`,
  });
  return { db, store, blob, media, logs, failOn, sqlLog, allowCalls, setNow: (d) => { now = d; } };
}

const body = (o = {}) => ({ size: 5 * MB, type: 'video/mp4', durationS: 30, ...o });

async function uploaded(w, creator = active(C1), size = 5 * MB, type = 'video/mp4') {
  const t = await w.media.issueUploadToken(creator, body({ size, type }));
  assert.equal(t.status, 200, JSON.stringify(t.body));
  w.blob.put(t.body.pathname, size, type);
  const c = await w.media.completeUpload(creator, { id: t.body.mediaId, durationS: 30, width: 1080, height: 1920 });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  return t.body.mediaId;
}

// ---------------------------------------------------------------- token: what may be uploaded
test('SVC-17: a token is issued for an MP4 or MOV: path svc/<creator>/<server id>.mp4, private, capped at the declared size, video types only, 30 min', async () => {
  const w = mk();
  for (const type of SVC_VIDEO_TYPES) {
    const r = await w.media.issueUploadToken(active(C1), body({ type, size: 7 * MB }));
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const { mediaId, pathname, clientToken } = r.body;
    assert.equal(pathname, mediaPathname(C1, mediaId));
    assert.match(pathname, /^svc\/c1111111-1111-4111-8111-111111111111\/d\d{7}-0000-4000-8000-000000000000\.mp4$/);
    const p = getPayloadFromClientToken(clientToken);
    assert.equal(p.pathname, pathname);
    assert.equal(p.maximumSizeInBytes, 7 * MB);
    assert.deepEqual(p.allowedContentTypes, [type]);
    assert.equal(p.addRandomSuffix, false);
    assert.equal(p.allowOverwrite, false);
    assert.equal(p.validUntil, T0.getTime() + UPLOAD_TOKEN_TTL_MS);
    assert.equal(p.onUploadCompleted, undefined, 'no Vercel callback: the proxy would 401 it');
    assert.ok(clientToken.startsWith('vercel_blob_client_SvcStore123_'), 'signed for the svc store, not the panel store');
    const row = w.db.tables.svc_media.find((m) => m.id === mediaId);
    assert.deepEqual([row.creator_id, row.status, row.blob_pathname], [C1, 'uploading', pathname]);
    // finish it so the one-in-flight rule does not refuse the second type
    w.blob.put(pathname, 7 * MB, type);
    assert.equal((await w.media.completeUpload(active(C1), { id: mediaId })).status, 200);
  }
});

test('SVC-18: the browser cannot choose the path or the id — anything it sends is ignored', async () => {
  const w = mk();
  const r = await w.media.issueUploadToken(active(C1), body({ pathname: `svc/${C2}/x.mp4`, id: 'a1111111-1111-4111-8111-111111111111', creatorId: C2 }));
  assert.equal(r.status, 200);
  assert.ok(r.body.pathname.startsWith(`svc/${C1}/`));
  assert.notEqual(r.body.mediaId, 'a1111111-1111-4111-8111-111111111111');
});

test('SVC-17: non-video types, a missing size, files over 100 MB and videos over 10 minutes are refused (422) before anything is created', async () => {
  const w = mk();
  const cases = [
    [body({ type: 'image/png' }), /MP4 or MOV/],
    [body({ type: 'video/webm' }), /MP4 or MOV/],
    [body({ type: undefined }), /MP4 or MOV/],
    [body({ size: MEDIA_MAX_BYTES + 1 }), /100 MB/],
    [body({ size: 0 }), /size/i],
    [body({ size: '5000' }), /size/i],
    [body({ durationS: 601 }), /10 minutes/],
    [body({ durationS: -1 }), /length/i],
    [null, /MP4 or MOV|size/i],
  ];
  for (const [b, re] of cases) {
    const r = await w.media.issueUploadToken(active(C1), b);
    assert.equal(r.status, 422, JSON.stringify(b));
    assert.match(r.body.error, re);
  }
  assert.equal(w.db.tables.svc_media.length, 0);
  assert.equal(w.blob.calls.length, 0);
  // exactly 100 MB is fine; an unknown length (browser could not read it) is fine
  assert.equal((await w.media.issueUploadToken(active(C1), body({ size: MEDIA_MAX_BYTES, durationS: null }))).status, 200);
});

test('D3: only an active creator gets a token; waitlisted / suspended / deleting / no creator are refused without touching anything', async () => {
  const w = mk();
  for (const c of [{ id: C1, status: 'waitlisted' }, { id: C1, status: 'suspended' }, { id: C1, status: 'deleting' }, null, { status: 'active' }]) {
    const r = await w.media.issueUploadToken(c, body());
    assert.ok([401, 403].includes(r.status), JSON.stringify(c));
  }
  assert.equal(w.db.tables.svc_media.length, 0);
  assert.equal(w.blob.calls.length, 0);
});

test('D10: the svc-api rate limit (60/min per creator) is asked, keyed svc:<id>; a refusal is 429', async () => {
  const w = mk({ allow: { ok: false, retryAfterSec: 30 } });
  const r = await w.media.issueUploadToken(active(C1), body());
  assert.equal(r.status, 429);
  assert.deepEqual(w.allowCalls[0], { bucket: 'svc-api', key: `svc:${C1}`, limit: 60, windowSec: 60 });
  assert.equal(w.db.tables.svc_media.length, 0);
});

// ---------------------------------------------------------------- token: quotas and Hobby guards
test('SVC-17 / N6: 10 waiting videos, or 30 uploads in 30 days, is a 429', async () => {
  const w = mk();
  for (let i = 0; i < 10; i++) await uploaded(w, active(C1), 1 * MB);
  let r = await w.media.issueUploadToken(active(C1), body({ size: 1 * MB }));
  assert.equal(r.status, 429);
  assert.match(r.body.error, /10 videos waiting/);
  // another creator is not affected
  assert.equal((await w.media.issueUploadToken(active(C2), body({ size: 1 * MB }))).status, 200);

  const w2 = mk();
  for (let i = 0; i < 30; i++) {
    w2.db.tables.svc_media.push({ id: `e${String(i).padStart(7, '0')}-0000-4000-8000-000000000000`, creator_id: C1, blob_pathname: 'x', bytes: null, status: 'deleted', created_at: new Date(T0.getTime() - 86_400_000), delete_after: null });
  }
  r = await w2.media.issueUploadToken(active(C1), body({ size: 1 * MB }));
  assert.equal(r.status, 429);
  assert.match(r.body.error, /30 uploads/);
});

test('SVC-17: stored bytes + uploads in flight + this file must stay within SVC_STORE_BUDGET_GB (0.3 GB)', async () => {
  const w = mk();
  await uploaded(w, active(C1), 90 * MB);
  await uploaded(w, active(C2), 90 * MB);
  // 180 MB stored; a third creator in flight holds a 100 MB reservation
  const C3 = 'c3333333-3333-4333-8333-333333333333';
  w.db.tables.svc_creators.push({ id: C3, status: 'active' });
  assert.equal((await w.media.issueUploadToken(active(C3), body({ size: 10 * MB }))).status, 200); // 180 + 10 = 190 ≤ 300
  // C1: 180 stored + 100 reserved (C3's in-flight token, counted at the 100 MB cap) + 30 = 310 > 300
  const r = await w.media.issueUploadToken(active(C1), body({ size: 30 * MB }));
  assert.equal(r.status, 429);
  assert.match(r.body.error, /storage is full/i);
  assert.equal((await w.media.issueUploadToken(active(C1), body({ size: 15 * MB }))).status, 200); // 180 + 100 + 15 = 295
  // a lower env budget is honoured; junk falls back to the 0.3 default
  assert.equal(mediaBudgets({ SVC_STORE_BUDGET_GB: '0.1' }).storeBytes, 100 * MB);
  assert.equal(mediaBudgets({ SVC_STORE_BUDGET_GB: 'lots' }).storeBytes, 300 * MB);
  assert.equal(mediaBudgets({}).transferBytes, 8000 * MB);
  assert.equal(mediaBudgets({}).uploadsPerMonth, UPLOAD_OPS_BUDGET_DEFAULT);
});

test('SVC-17: when this month\'s Blob reads reach SVC_TRANSFER_BUDGET_GB, uploads are refused', async () => {
  const w = mk({ env: { ...ENV, SVC_TRANSFER_BUDGET_GB: '0.05' } });
  assert.equal((await w.store.recordBlobRead(50 * MB)).ok, true);
  const r = await w.media.issueUploadToken(active(C1), body());
  assert.equal(r.status, 429);
  assert.match(r.body.error, /monthly limit/i);
  assert.equal(w.db.tables.svc_media.length, 0);
});

test('Hobby advanced operations: uploads this calendar month across all creators are capped (SVC_UPLOAD_OPS_BUDGET)', async () => {
  const w = mk({ env: { ...ENV, SVC_UPLOAD_OPS_BUDGET: '2' } });
  await uploaded(w, active(C1), 1 * MB);
  await uploaded(w, active(C2), 1 * MB);
  const r = await w.media.issueUploadToken(active(C1), body({ size: 1 * MB }));
  assert.equal(r.status, 429);
  assert.match(r.body.error, /this month/i);
  // the month start is UTC midnight on the 1st
  const monthSql = w.sqlLog.find((s) => s.startsWith(MONTH_SQL));
  assert.ok(monthSql);
});

test('D6 fail closed: if quota, store total, uploads in flight, uploads this month or Blob reads cannot be read, no token (503) and no row', async () => {
  for (const frag of ['FILTER (WHERE status IN', 'COALESCE(sum(bytes), 0)', UPLOADING_SQL, MONTH_SQL, 'FROM svc_blob_reads WHERE month']) {
    const w = mk();
    w.failOn.add(frag);
    const r = await w.media.issueUploadToken(active(C1), body());
    assert.equal(r.status, 503, frag);
    assert.equal(w.db.tables.svc_media.length, 0, frag);
    assert.ok(!w.blob.calls.some((c) => c.fn === 'generateClientToken'), frag);
  }
});

test('one upload in flight per creator: a second token while one is uploading is a 429', async () => {
  const w = mk();
  assert.equal((await w.media.issueUploadToken(active(C1), body())).status, 200);
  const r = await w.media.issueUploadToken(active(C1), body());
  assert.equal(r.status, 429);
  assert.match(r.body.error, /other upload/i);
  assert.equal((await w.media.issueUploadToken(active(C2), body())).status, 200);
});

test('D6: an upload left half-done for 2 hours is settled at the next token request — an existing file becomes ready with its real size, a missing one is rejected', async () => {
  const w = mk();
  const a = await w.media.issueUploadToken(active(C1), body({ size: 40 * MB })); // file lands, "finished" never called
  w.blob.put(a.body.pathname, 40 * MB);
  const b = await w.media.issueUploadToken(active(C2), body({ size: 40 * MB })); // nothing lands
  w.setNow(new Date(T0.getTime() + UPLOAD_STALE_MS + 1000));
  const r = await w.media.issueUploadToken(active(C1), body({ size: 5 * MB }));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const rowA = w.db.tables.svc_media.find((m) => m.id === a.body.mediaId);
  const rowB = w.db.tables.svc_media.find((m) => m.id === b.body.mediaId);
  assert.deepEqual([rowA.status, Number(rowA.bytes)], ['ready', 40 * MB]);
  assert.deepEqual([rowB.status, rowB.reject_reason], ['rejected', 'upload_not_finished']);
  assert.ok(w.blob.calls.filter((c) => c.fn === 'head').every((c) => c.opts.token === SVC_TOKEN));
});

// ---------------------------------------------------------------- complete
test('complete: checks the real file with head and marks it ready with the real size; repeating is harmless', async () => {
  const w = mk();
  const t = await w.media.issueUploadToken(active(C1), body({ size: 12 * MB }));
  let r = await w.media.completeUpload(active(C1), { id: t.body.mediaId });
  assert.equal(r.status, 409, 'nothing in Blob yet');
  assert.match(r.body.error, /not finished/i);
  w.blob.put(t.body.pathname, 12 * MB);
  r = await w.media.completeUpload(active(C1), { id: t.body.mediaId, durationS: 31.5, width: 1080, height: 1920 });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.media, { id: t.body.mediaId, status: 'ready', bytes: 12 * MB, durationS: 31.5 });
  const row = w.db.tables.svc_media.find((m) => m.id === t.body.mediaId);
  assert.deepEqual([row.status, Number(row.bytes), Number(row.duration_s), row.width, row.height], ['ready', 12 * MB, 31.5, 1080, 1920]);
  const heads = w.blob.calls.filter((c) => c.fn === 'head');
  assert.equal(heads.length, 2);
  assert.equal(heads[1].pathname, t.body.pathname, 'head by the stored path');
  assert.equal((await w.media.completeUpload(active(C1), { id: t.body.mediaId })).status, 200);
  assert.equal(w.blob.calls.filter((c) => c.fn === 'head').length, 2, 'an already-ready video needs no second head');
});

test('complete: another creator\'s id, junk ids and a deleted video are 404 — and Blob is not asked', async () => {
  const w = mk();
  const t = await w.media.issueUploadToken(active(C1), body());
  for (const [who, id] of [[active(C2), t.body.mediaId], [active(C1), 'nope'], [active(C1), undefined]]) {
    const r = await w.media.completeUpload(who, { id });
    assert.equal(r.status, 404);
  }
  assert.equal(w.blob.calls.filter((c) => c.fn === 'head').length, 0);
});

test('complete: a file bigger than 100 MB or not a video is deleted from Blob and the row rejected (422)', async () => {
  for (const [size, type] of [[MEDIA_MAX_BYTES + 1, 'video/mp4'], [1 * MB, 'text/html']]) {
    const w = mk();
    const t = await w.media.issueUploadToken(active(C1), body({ size: 1 * MB }));
    w.blob.put(t.body.pathname, size, type);
    const r = await w.media.completeUpload(active(C1), { id: t.body.mediaId });
    assert.equal(r.status, 422);
    assert.equal(w.blob.files.has(t.body.pathname), false);
    const del = w.blob.calls.find((c) => c.fn === 'del');
    assert.deepEqual([del.pathname, del.opts.token], [t.body.pathname, SVC_TOKEN]);
    assert.equal(w.db.tables.svc_media.find((m) => m.id === t.body.mediaId).status, 'rejected');
  }
});

// ---------------------------------------------------------------- list / delete
test('list: only the creator\'s own videos, newest first, in the contract shape', async () => {
  const w = mk();
  const m1 = await uploaded(w, active(C1), 3 * MB);
  w.setNow(new Date(T0.getTime() + 60_000));
  const m2 = await uploaded(w, active(C1), 4 * MB);
  await uploaded(w, active(C2), 5 * MB);
  const r = await w.media.listForCreator(active(C1));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.media.map((m) => m.id), [m2, m1]);
  assert.deepEqual(Object.keys(r.body.media[0]).sort(), ['bytes', 'createdAt', 'durationS', 'id', 'status']);
  assert.equal(r.body.media[0].bytes, 4 * MB);
  assert.ok(!JSON.stringify(r.body).includes('svc/'), 'no blob paths go to the browser');
});

test('delete: removes the blob by its stored path at once, marks it gone; another creator\'s id is 404; a queued post makes it 409', async () => {
  const w = mk();
  const m1 = await uploaded(w, active(C1));
  const path1 = mediaPathname(C1, m1);
  assert.equal((await w.media.deleteForCreator(active(C2), m1)).status, 404);
  assert.equal(w.blob.files.has(path1), true);
  const r = await w.media.deleteForCreator(active(C1), m1);
  assert.equal(r.status, 200);
  assert.equal(w.blob.files.has(path1), false);
  const del = w.blob.calls.find((c) => c.fn === 'del');
  assert.deepEqual([del.pathname, del.opts.token], [path1, SVC_TOKEN]);
  const row = w.db.tables.svc_media.find((m) => m.id === m1);
  assert.deepEqual([row.status, row.delete_after], ['deleted', null], 'blob gone → no cleanup needed');
  assert.equal((await w.media.deleteForCreator(active(C1), m1)).status, 404);

  const m2 = await uploaded(w, active(C1));
  w.db.tables.publications.push({ id: 'p1', media_id: m2, creator_id: C1, status: 'queued', origin: 'svc', social_account_id: A1 });
  const busy = await w.media.deleteForCreator(active(C1), m2);
  assert.equal(busy.status, 409);
  assert.equal(w.blob.files.has(mediaPathname(C1, m2)), true);
});

test('delete: if Blob fails, the row stays marked for cleanup (delete_after set) and the creator still gets ok', async () => {
  const w = mk();
  const m1 = await uploaded(w, active(C1));
  w.blob.api.del = async () => { throw new Error('Vercel Blob: service unavailable'); };
  const r = await w.media.deleteForCreator(active(C1), m1);
  assert.equal(r.status, 200);
  const row = w.db.tables.svc_media.find((m) => m.id === m1);
  assert.equal(row.status, 'deleted');
  assert.ok(row.delete_after instanceof Date, 'cleanup will remove the blob');
});

// ---------------------------------------------------------------- preview
async function readAll(stream) {
  const chunks = [];
  for await (const c of stream) chunks.push(Buffer.from(c));
  return Buffer.concat(chunks);
}

test('SVC-18: preview streams only to the owner; another creator gets 404 and nothing is read from Blob', async () => {
  const w = mk();
  const m1 = await uploaded(w, active(C1), 3 * MB);
  const other = await w.media.preview(active(C2), m1, {});
  assert.equal(other.status, 404);
  assert.equal(w.blob.calls.filter((c) => c.fn === 'get').length, 0);
  const r = await w.media.preview(active(C1), m1, {});
  assert.equal(r.status, 200);
  assert.equal(r.headers['Cache-Control'], 'private, no-store');
  assert.equal(r.headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(r.headers['Content-Type'], 'video/mp4');
  assert.equal((await readAll(r.stream)).length, 3 * MB);
  const get = w.blob.calls.find((c) => c.fn === 'get');
  assert.deepEqual([get.pathname, get.opts.access, get.opts.token], [mediaPathname(C1, m1), 'private', SVC_TOKEN]);
  assert.equal(Number(w.db.tables.svc_blob_reads[0].bytes), 3 * MB, 'counted');
});

test('preview: a video player\'s open range is served in 8 MB pieces (206) and only the piece is counted', async () => {
  const w = mk();
  const m1 = await uploaded(w, active(C1), 20 * MB);
  const r = await w.media.preview(active(C1), m1, { range: 'bytes=0-' });
  assert.equal(r.status, 206);
  assert.equal(r.headers['Content-Range'], `bytes 0-${PREVIEW_CHUNK_BYTES - 1}/${20 * MB}`);
  assert.equal(r.headers['Content-Length'], String(PREVIEW_CHUNK_BYTES));
  assert.equal(r.headers['Accept-Ranges'], 'bytes');
  assert.equal(w.blob.calls.find((c) => c.fn === 'get').opts.headers.range, `bytes=0-${PREVIEW_CHUNK_BYTES - 1}`);
  assert.equal(Number(w.db.tables.svc_blob_reads[0].bytes), PREVIEW_CHUNK_BYTES);
  // a closed range inside one piece is passed as asked
  const r2 = await w.media.preview(active(C1), m1, { range: 'bytes=100-199' });
  assert.equal(r2.status, 206);
  assert.equal((await readAll(r2.stream)).length, 100);
  // junk and multi-ranges are refused, past the end is 416
  assert.equal((await w.media.preview(active(C1), m1, { range: 'bytes=0-1,5-9' })).status, 416);
  assert.equal((await w.media.preview(active(C1), m1, { range: 'items=1-2' })).status, 416);
  assert.equal((await w.media.preview(active(C1), m1, { range: `bytes=${30 * MB}-` })).status, 416);
});

test('SVC-17: at the monthly read budget previews are refused (429) before Blob is asked', async () => {
  const w = mk({ env: { ...ENV, SVC_TRANSFER_BUDGET_GB: '0.01' } });
  const m1 = await uploaded(w, active(C1), 3 * MB);
  await w.store.recordBlobRead(10 * MB);
  const r = await w.media.preview(active(C1), m1, {});
  assert.equal(r.status, 429);
  assert.equal(w.blob.calls.filter((c) => c.fn === 'get').length, 0);
});

test('fail closed: if the read counter cannot be read (or written) the preview is 503 and any started stream is cancelled', async () => {
  const w = mk();
  const m1 = await uploaded(w, active(C1), 3 * MB);
  w.failOn.add('FROM svc_blob_reads WHERE month');
  assert.equal((await w.media.preview(active(C1), m1, {})).status, 503);
  assert.equal(w.blob.calls.filter((c) => c.fn === 'get').length, 0);
  w.failOn.clear();
  w.failOn.add('INSERT INTO svc_blob_reads');
  const r = await w.media.preview(active(C1), m1, {});
  assert.equal(r.status, 503);
  const started = w.blob.calls.find((c) => c.fn === 'get:result');
  assert.equal(started.out.cancelled, true, 'the Blob stream is cancelled, so the bytes are not pulled');
});

test('preview: a video that is still uploading is 409; a blob missing in the store is 404', async () => {
  const w = mk();
  const t = await w.media.issueUploadToken(active(C1), body());
  assert.equal((await w.media.preview(active(C1), t.body.mediaId, {})).status, 409);
  const m1 = await uploaded(w, active(C2), 1 * MB);
  w.blob.files.clear();
  assert.equal((await w.media.preview(active(C2), m1, {})).status, 404);
});

// ---------------------------------------------------------------- the svc token, always
test('D6: with ONLY the panel\'s BLOB_READ_WRITE_TOKEN set, every action refuses (503) and Blob is never called', async () => {
  const w = mk({ env: { BLOB_READ_WRITE_TOKEN: PANEL_TOKEN, SVC_STORE_BUDGET_GB: '0.3' } });
  assert.equal(svcBlobToken({ BLOB_READ_WRITE_TOKEN: PANEL_TOKEN }), null);
  assert.equal(svcBlobToken({ SVC_BLOB_READ_WRITE_TOKEN: '  ' }), null);
  assert.equal(svcBlobToken({ SVC_BLOB_READ_WRITE_TOKEN: 'not-a-blob-token' }), null);
  assert.equal(svcBlobToken(ENV), SVC_TOKEN);
  const t = await w.media.issueUploadToken(active(C1), body());
  assert.equal(t.status, 503);
  // a ready row made directly, then preview / complete must still refuse
  const id = 'a1111111-1111-4111-8111-111111111111';
  await w.store.createMedia(C1, { id, pathname: mediaPathname(C1, id) });
  assert.equal((await w.media.completeUpload(active(C1), { id })).status, 503);
  await w.store.markMediaReady(C1, id, { bytes: 10 });
  assert.equal((await w.media.preview(active(C1), id, {})).status, 503);
  assert.equal(w.blob.calls.length, 0);
});

test('D6: every Blob call in a whole upload → preview → delete run carries SVC_BLOB_READ_WRITE_TOKEN', async () => {
  const w = mk();
  const m1 = await uploaded(w, active(C1), 2 * MB);
  await readAll((await w.media.preview(active(C1), m1, {})).stream);
  await w.media.deleteForCreator(active(C1), m1);
  const real = w.blob.calls.filter((c) => c.fn !== 'get:result');
  assert.deepEqual([...new Set(real.map((c) => c.fn))].sort(), ['del', 'generateClientToken', 'get', 'head']);
  for (const c of real) assert.equal(c.opts.token, SVC_TOKEN, `${c.fn} must pass the svc token`);
});

const STUDIO = path.resolve('studio');
const zoneFiles = () => {
  const out = [];
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(m?js|jsx)$/.test(e.name)) out.push(p);
    }
  };
  ['app/app', 'app/api/svc', 'lib/svc', 'components/svc'].forEach((d) => walk(path.join(STUDIO, d)));
  return out;
};
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/.*$/gm, '');

test('D6 source scan: no creator-zone file (nor the publisher\'s blob download) reads BLOB_READ_WRITE_TOKEN or calls Blob list()', () => {
  const files = [...zoneFiles(), path.resolve('lib/social/media.mjs')];
  assert.ok(files.some((f) => f.endsWith('svc-media.mjs')));
  for (const f of files) {
    const code = stripComments(fs.readFileSync(f, 'utf8'));
    assert.doesNotMatch(code, /(?<!SVC_)BLOB_READ_WRITE_TOKEN/, `${f} must use SVC_BLOB_READ_WRITE_TOKEN only`);
    assert.doesNotMatch(code, /\blist\s*\(\s*\{/, `${f} must not list blobs`);
    assert.doesNotMatch(code, /\{[^}]*\blist\b[^}]*\}\s*=\s*await\s+import\(\s*['"]@vercel\/blob/, `${f} must not import list`);
  }
});

test('D6 source scan: in svc-media.mjs every Blob call goes through the one helper that adds the svc token', () => {
  const code = stripComments(fs.readFileSync(path.join(STUDIO, 'lib/svc/svc-media.mjs'), 'utf8'));
  // the raw SDK functions are only ever called via blobCall(...)
  for (const fn of ['head', 'get', 'del', 'generateClientToken']) {
    const direct = new RegExp(`\\bblob\\.${fn}\\s*\\(`, 'g');
    assert.equal((code.match(direct) || []).length, 0, `blob.${fn}( must not be called directly`);
  }
  assert.match(code, /token:\s*token\b|token\s*\}/);
});

// ---------------------------------------------------------------- logs (D12)
test('D12: logs name the creator as svc:<id> and never hold a token, a Blob URL, a path or an email', async () => {
  const w = mk();
  const m1 = await uploaded(w, active(C1), 2 * MB);
  await readAll((await w.media.preview(active(C1), m1, {})).stream);
  await w.media.deleteForCreator(active(C1), m1);
  assert.ok(w.logs.length >= 3, w.logs.join('\n'));
  const all = w.logs.join('\n');
  assert.match(all, new RegExp(`svc:${C1}`));
  for (const bad of [SVC_TOKEN, 'svcsecret', 'vercel_blob_client', 'blob.vercel-storage.com', 'svc/c1111111', 'secret-person@example.com']) {
    assert.ok(!all.includes(bad), `logs must not contain ${bad}`);
  }
});

// ---------------------------------------------------------------- added while finishing S4
test('preview requests are rate limited per creator (svc-preview, keyed svc:<id>) so a player cannot burn the shared Blob operations; a refusal is 429 before Blob', async () => {
  const w = mk({ allow: { ok: false } });
  const id = 'a2222222-2222-4222-8222-222222222222';
  await w.store.createMedia(C1, { id, pathname: mediaPathname(C1, id) });
  await w.store.markMediaReady(C1, id, { bytes: 10 });
  const r = await w.media.preview(active(C1), id, { range: 'bytes=0-' });
  assert.equal(r.status, 429);
  assert.equal(w.blob.calls.length, 0);
  const asked = w.allowCalls.find((c) => c.bucket === 'svc-preview');
  assert.ok(asked, JSON.stringify(w.allowCalls));
  assert.equal(asked.key, `svc:${C1}`);
});

test('delete while still uploading: the blob is deleted now AND stays marked for cleanup, because the browser\'s put may land after the delete', async () => {
  const w = mk();
  const t = await w.media.issueUploadToken(active(C1), body());
  const r = await w.media.deleteForCreator(active(C1), t.body.mediaId);
  assert.equal(r.status, 200);
  assert.equal(w.blob.calls.filter((c) => c.fn === 'del').length, 1);
  const row = w.db.tables.svc_media.find((m) => m.id === t.body.mediaId);
  assert.equal(row.status, 'deleted');
  assert.ok(row.delete_after instanceof Date, 'cleanup deletes it once more later');
  // and the creator can upload again straight away (nothing in flight)
  assert.equal((await w.media.issueUploadToken(active(C1), body())).status, 200);
});

test('SVC-18 across slices: an MP4 and a MOV upload both get exactly svc/<creatorId>/<mediaId>.mp4 (no random suffix), the only shape S8\'s deletion/cleanup and the publisher will touch', async () => {
  const { isCreatorBlobPath } = await import('../studio/lib/svc/svc-deletion.mjs');
  const { deleteSvcBlob } = await import('../lib/social/media.mjs');
  const w = mk();
  for (const type of ['video/mp4', 'video/quicktime']) {
    const t = await w.media.issueUploadToken(active(C1), body({ type }));
    assert.equal(t.status, 200);
    const { mediaId, pathname, clientToken } = t.body;
    assert.equal(pathname, `svc/${C1}/${mediaId}.mp4`, type);
    assert.equal(getPayloadFromClientToken(clientToken).addRandomSuffix, false);
    assert.equal(isCreatorBlobPath(C1, mediaId, pathname), true, `S8 deletes ${type} uploads`);
    assert.deepEqual(await deleteSvcBlob(pathname, { token: SVC_TOKEN, del: async () => {} }), { ok: true }, 'the publisher path guard accepts it');
    await w.media.deleteForCreator(active(C1), mediaId); // free the one-in-flight slot
  }
});
