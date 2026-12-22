// #132 Phase 2 — Facebook Reels adapter (spec D8, D11; EARS S2-10, S2-11,
// S2-12, S2-14, S2-17). QA rows 10, 11, 12, 14, 17.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeFacebookAdapter, classifyMetaError, checkReelSpec, ruploadUrl, RESUME_POLL_MS } from '../lib/social/adapters/facebook.mjs';
import { makeFakeMeta, PAGE_TOKEN, RUPLOAD_BASE } from './fixtures/fake-meta.mjs';

const BYTES = Buffer.alloc(4096, 7);
const PAGE = '114550268199751';
const basePub = { id: 'pub-1', platform: 'facebook', account_ref: PAGE, social_account_id: 'acc-1', source_kind: 'clip', source_video_id: 'yt1', title: 'Rule 7', caption: 'Rule 7\n\nBody line.\nSubscribe!', external_handle: null, attempts: 1 };

function setup({ meta = makeFakeMeta(), handles = new Map(), media = { ok: true, bytes: BYTES, sha256: 'abc' }, token = { ok: true, token: PAGE_TOKEN }, pollTries = 5, markFails = false } = {}) {
  const order = [];
  const adapter = makeFacebookAdapter({
    fetch: async (url, init) => { order.push(String(url).includes('rupload') ? 'upload' : 'graph'); return meta.fetch(url, init); },
    getPageToken: async () => token,
    loadMedia: async () => { order.push('loadMedia'); return media; },
    markUploading: async (id, handle) => {
      order.push('markUploading');
      if (markFails) return { ok: false, error: 'connection' };
      if (handles.has(id)) return { ok: false, error: 'handle_already_set' };
      handles.set(id, handle);
      return { ok: true };
    },
    sleep: async () => {},
    pollTries,
    pollMs: 0,
  });
  return { adapter, meta, handles, order };
}

test('rupload URL is built from the pinned Graph version and the handle (never stored)', () => {
  assert.equal(ruploadUrl('123'), `${RUPLOAD_BASE}/123`);
});

test('S2-12: happy path — start, save handle, upload, finish PUBLISHED with the built caption, published + https permalink', async () => {
  const { adapter, meta, handles, order } = setup();
  const out = await adapter.process({ ...basePub });
  assert.equal(out.status, 'published');
  assert.equal(out.permalink, `https://www.facebook.com/reel/${handles.get('pub-1')}/`);
  assert.equal(out.externalHandle, handles.get('pub-1'));
  assert.deepEqual(meta.counts, { start: 1, upload: 1, finish: 1, status: 2 });
  const v = meta.videos.get(handles.get('pub-1'));
  assert.equal(v.videoState, 'PUBLISHED');
  assert.equal(v.description, 'Rule 7\n\nBody line.');
  assert.equal(v.bytes, BYTES.length);
  // S2-10: the handle is saved BEFORE any byte goes out
  assert.ok(order.indexOf('markUploading') < order.indexOf('upload'), `order: ${order.join(' → ')}`);
});

test('S2-10: a row that already has a handle never calls start again', async () => {
  const s = setup();
  const first = await s.adapter.process({ ...basePub });
  assert.equal(first.status, 'published');
  const again = await s.adapter.process({ ...basePub, external_handle: s.handles.get('pub-1') });
  assert.equal(again.status, 'published');
  assert.equal(s.meta.counts.start, 1);
  assert.equal(s.meta.counts.upload, 1, 'no re-upload of a published video');
  assert.equal(s.meta.counts.finish, 1);
});

test('S2-11: died mid-upload → the next run resumes at bytes_transfered on the SAME video and publishes it', async () => {
  const s = setup();
  s.meta.failNext('upload', 'partial');
  const first = await s.adapter.process({ ...basePub });
  assert.equal(first.errorClass, 'retryable');
  assert.equal(first.externalHandle, s.handles.get('pub-1'));
  const v = s.meta.videos.get(s.handles.get('pub-1'));
  assert.ok(v.bytes > 0 && v.bytes < BYTES.length, 'half the bytes arrived');
  const second = await s.adapter.process({ ...basePub, external_handle: s.handles.get('pub-1') });
  assert.equal(second.status, 'published');
  assert.equal(v.bytes, BYTES.length);
  assert.equal(s.meta.counts.start, 1);
});

test('S2-11: died after start (nothing uploaded) → resume uploads from 0 on the same video', async () => {
  const s = setup();
  s.meta.failNext('upload', 'network');
  const first = await s.adapter.process({ ...basePub });
  assert.equal(first.errorClass, 'retryable');
  const second = await s.adapter.process({ ...basePub, external_handle: s.handles.get('pub-1') });
  assert.equal(second.status, 'published');
  assert.equal(s.meta.counts.start, 1);
});

test('S2-11: died after finish (status check failed) → resume only checks status, no upload, no second finish', async () => {
  const s = setup();
  s.meta.failNext('status', 'network');
  const first = await s.adapter.process({ ...basePub });
  assert.equal(first.errorClass, 'retryable');
  const counts = { ...s.meta.counts };
  // review #5: each resume checks Meta once; a later run confirms the publish
  let second;
  for (let i = 0; i < 3; i++) {
    second = await s.adapter.process({ ...basePub, external_handle: s.handles.get('pub-1') });
    if (second.status === 'published') break;
    assert.equal(second.status, 'processing');
  }
  assert.equal(second.status, 'published');
  assert.equal(s.meta.counts.start, 1);
  assert.equal(s.meta.counts.upload, counts.upload);
  assert.equal(s.meta.counts.finish, counts.finish);
});

test('S2-11: upload complete but finish never sent → resume sends finish (publishing not_started)', async () => {
  const s = setup();
  s.meta.failNext('finish', 'network');
  const first = await s.adapter.process({ ...basePub });
  assert.equal(first.errorClass, 'retryable');
  const second = await s.adapter.process({ ...basePub, external_handle: s.handles.get('pub-1') });
  assert.equal(second.status, 'published');
  assert.equal(s.meta.counts.start, 1);
  assert.equal(s.meta.counts.finish, 1);
});

test('still processing after the poll budget → processing, handle kept, re-check later', async () => {
  const s = setup({ meta: makeFakeMeta({ processingPolls: 99 }), pollTries: 3 });
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.status, 'processing');
  assert.equal(out.externalHandle, s.handles.get('pub-1'));
  assert.equal(out.retryInMs, RESUME_POLL_MS);
});

test('S2-10: if the handle cannot be saved, nothing is uploaded', async () => {
  const s = setup({ markFails: true });
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.errorClass, 'retryable');
  assert.equal(s.meta.counts.upload, 0);
  assert.equal(s.meta.counts.finish, 0);
});

test('S2-12: a file outside Reels rules fails terminal_media without contacting Meta', async () => {
  const s = setup({ media: { ok: false, errorClass: 'terminal_media', detail: 'clip is 95.0 s; Reels allow 3–90 s' } });
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.errorClass, 'terminal_media');
  assert.match(out.detail, /95\.0 s/);
  assert.deepEqual(s.meta.counts, { start: 0, upload: 0, finish: 0, status: 0 });
});

test('S2-12: checkReelSpec — 3–90 s, vertical, at least 540×960', () => {
  const ok = (d, w, h) => checkReelSpec({ duration: d, width: w, height: h }).ok;
  assert.equal(ok(3, 1080, 1920), true);
  assert.equal(ok(90, 1080, 1920), true);
  assert.equal(ok(2.9, 1080, 1920), false);
  assert.equal(ok(90.5, 1080, 1920), false);
  assert.equal(ok(30, 1920, 1080), false, 'landscape');
  assert.equal(ok(30, 1080, 1080), false, 'square');
  assert.equal(ok(30, 540, 960), true);
  assert.equal(ok(30, 539, 960), false);
  assert.equal(ok(NaN, 1080, 1920), false);
});

test('S2-15: no usable page token → auth, and Meta is never called', async () => {
  const s = setup({ token: { ok: false, errorClass: 'auth', detail: 'token could not be decrypted' } });
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.errorClass, 'auth');
  assert.deepEqual(s.meta.counts, { start: 0, upload: 0, finish: 0, status: 0 });
});

test('S2-15: Meta answers 190 → auth', async () => {
  const s = setup();
  s.meta.failNext('start', { status: 400, body: { error: { code: 190, error_subcode: 463, message: 'Error validating access token: Session has expired', type: 'OAuthException' } } });
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.errorClass, 'auth');
  assert.equal(out.errorCode, '190/463');
});

test('S2-14: classifyMetaError — the D11 table', () => {
  const c = (httpStatus, error, headers) => classifyMetaError({ httpStatus, body: error ? { error } : null, headers }).errorClass;
  assert.equal(classifyMetaError({ networkError: new Error('ECONNRESET') }).errorClass, 'retryable');
  assert.equal(c(500, { code: 1, message: 'unknown' }), 'retryable');
  assert.equal(c(503), 'retryable');
  assert.equal(c(400, { code: 6000, type: 'ProcessingFailedError', message: 'ProcessingFailedError' }), 'retryable');
  for (const code of [4, 17, 32, 613, 80001]) assert.equal(c(400, { code }), 'rate_limited', `code ${code}`);
  assert.equal(c(429), 'rate_limited');
  for (const code of [190, 102, 10, 200, 299]) assert.equal(c(400, { code }), 'auth', `code ${code}`);
  assert.equal(c(400, { code: 1363040 }), 'terminal_media');
  assert.equal(c(400, { code: 100, error_subcode: 1363019 }), 'terminal_media');
  assert.equal(c(400, { code: 100, message: 'Invalid parameter' }), 'retryable', 'unknown 4xx is bounded by MAX_ATTEMPTS, not failed outright');
});

test('S2-14: rate_limited uses Meta\'s estimated_time_to_regain_access (minutes), at least 5 min', () => {
  const headers = { 'x-business-use-case-usage': JSON.stringify({ [PAGE]: [{ type: 'pages', estimated_time_to_regain_access: 42 }] }) };
  assert.equal(classifyMetaError({ httpStatus: 400, body: { error: { code: 80001 } }, headers }).retryInMs, 42 * 60_000);
  assert.equal(classifyMetaError({ httpStatus: 400, body: { error: { code: 4 } }, headers: {} }).retryInMs, 60 * 60_000);
  const tiny = { 'x-business-use-case-usage': JSON.stringify({ x: [{ estimated_time_to_regain_access: 0 }] }) };
  assert.equal(classifyMetaError({ httpStatus: 400, body: { error: { code: 4 } }, headers: tiny }).retryInMs, 5 * 60_000);
});

test('S2-12: a video Meta reports as error/expired/upload_failed → terminal_media', async () => {
  const s = setup();
  s.meta.failNext('status', 'network');
  await s.adapter.process({ ...basePub });
  s.meta.videos.get(s.handles.get('pub-1')).forcedStatus = 'error';
  const out = await s.adapter.process({ ...basePub, external_handle: s.handles.get('pub-1') });
  assert.equal(out.errorClass, 'terminal_media');
});

test('S2-17: no outcome ever carries the page token, an upload URL or a raw Meta body', async () => {
  const leaky = { status: 400, body: { error: { code: 1, message: `boom access_token=${PAGE_TOKEN} at ${RUPLOAD_BASE}/123 "upload_url":"${RUPLOAD_BASE}/123"` } } };
  const outcomes = [];
  for (const kind of ['start', 'finish', 'status']) {
    const s = setup();
    s.meta.failNext(kind, leaky);
    outcomes.push(await s.adapter.process({ ...basePub }));
  }
  const s = setup();
  s.meta.failNext('upload', { status: 500, body: { error: { message: `Bearer ${PAGE_TOKEN}` } } });
  outcomes.push(await s.adapter.process({ ...basePub }));
  const text = JSON.stringify(outcomes);
  assert.ok(!text.includes(PAGE_TOKEN), text);
  assert.ok(!text.includes('rupload.facebook.com'), text);
  for (const o of outcomes) assert.ok(String(o.detail || '').length <= 300);
});

test('review #5: Meta refusing to publish (publishing_phase error) is terminal, not an endless re-check', async () => {
  const s = setup();
  s.meta.failNext('status', 'network');
  await s.adapter.process({ ...basePub });
  const v = s.meta.videos.get(s.handles.get('pub-1'));
  const real = s.meta.fetch;
  const out = await makeFacebookAdapter({
    fetch: async (url, init) => {
      const r = await real(url, init);
      if (!String(url).includes('fields=status')) return r;
      const b = await r.json();
      b.status.publishing_phase = { status: 'error', publish_status: 'error' };
      return Response.json(b);
    },
    getPageToken: async () => ({ ok: true, token: PAGE_TOKEN }), loadMedia: async () => ({ ok: true, bytes: BYTES }), markUploading: async () => ({ ok: true }), sleep: async () => {}, pollTries: 2, pollMs: 0,
  }).process({ ...basePub, external_handle: v.id });
  assert.equal(out.errorClass, 'terminal_media');
  assert.match(out.detail, /refused to publish/);
});

test('review #7: resuming mid-upload with a DIFFERENT archived file is refused (no spliced video)', async () => {
  const s = setup({ media: { ok: true, bytes: BYTES, sha256: 'hash-new' } });
  s.meta.failNext('upload', 'partial');
  await s.adapter.process({ ...basePub });
  const out = await s.adapter.process({ ...basePub, external_handle: s.handles.get('pub-1'), content_hash: 'hash-original' });
  assert.equal(out.errorClass, 'terminal_media');
  assert.match(out.detail, /changed/);
  assert.equal(s.meta.counts.upload, 0);
});

test('review #7: the clip hash is saved together with the handle', async () => {
  const saved = [];
  const meta = makeFakeMeta();
  const a = makeFacebookAdapter({ fetch: meta.fetch, getPageToken: async () => ({ ok: true, token: PAGE_TOKEN }), loadMedia: async () => ({ ok: true, bytes: BYTES, sha256: 'h1' }), markUploading: async (id, h, hash) => { saved.push(hash); return { ok: true }; }, sleep: async () => {}, pollTries: 3, pollMs: 0 });
  await a.process({ ...basePub });
  assert.deepEqual(saved, ['h1']);
});

test('review #10: another run already owns the row (handle_already_set) → skip, nothing uploaded', async () => {
  const handles = new Map([['pub-1', 'someone-else']]);
  const s = setup({ handles });
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.skip, true);
  assert.equal(s.meta.counts.upload, 0);
});

test('review #14: a repeated finish that Meta refuses falls back to one status check', async () => {
  const s = setup();
  s.meta.failNext('finish', 'network');
  await s.adapter.process({ ...basePub });
  const v = s.meta.videos.get(s.handles.get('pub-1'));
  // simulate: the first finish DID land at Meta (published) but its answer was lost, and Meta rejects a repeat
  Object.assign(v, { finished: true, published: true });
  const real = s.meta.fetch;
  let statusCalls = 0;
  const out = await makeFacebookAdapter({
    fetch: async (url, init) => {
      if (String(url).includes('fields=status')) {
        statusCalls++;
        if (statusCalls === 1) { // the resume's first look: pretend publishing has not started
          const b = await (await real(url, init)).json();
          b.status.publishing_phase = { status: 'not_started', publish_status: 'draft' };
          return Response.json(b);
        }
      }
      if (init && init.body && String(init.body).includes('"finish"')) return Response.json({ error: { code: 100, message: 'video already finished' } }, { status: 400 });
      return real(url, init);
    },
    getPageToken: async () => ({ ok: true, token: PAGE_TOKEN }), loadMedia: async () => ({ ok: true, bytes: BYTES }), markUploading: async () => ({ ok: true }), sleep: async () => {}, pollTries: 2, pollMs: 0,
  }).process({ ...basePub, external_handle: v.id });
  assert.equal(out.status, 'published');
});

const NOT_VISIBLE = { status: 400, body: { error: { code: 100, error_subcode: 33, message: "Unsupported get request. Object with ID '1' does not exist, cannot be loaded due to missing permissions" } } };

test('live fix (22 Dec): right after finish Meta may answer 100/33 for the new video — keep checking, it is not a failed try', async () => {
  const s = setup();
  s.meta.failNext('status', NOT_VISIBLE);
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.status, 'published', JSON.stringify(out));
  assert.equal(s.meta.counts.start, 1);
});

test('live fix: 100/33 for the whole check budget → processing (re-check later), never retryable/failed', async () => {
  const s = setup({ pollTries: 2 });
  s.meta.failNext('status', NOT_VISIBLE);
  s.meta.failNext('status', NOT_VISIBLE);
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.status, 'processing');
  assert.equal(out.errorClass, undefined);
  assert.equal(out.externalHandle, s.handles.get('pub-1'));
});

test('live fix: a resume that sees 100/33 waits (processing), it does not burn an attempt', async () => {
  const s = setup();
  s.meta.failNext('status', 'network');
  await s.adapter.process({ ...basePub });
  s.meta.failNext('status', NOT_VISIBLE);
  const out = await s.adapter.process({ ...basePub, external_handle: s.handles.get('pub-1') });
  assert.equal(out.status, 'processing');
  assert.equal(out.errorClass, undefined);
});
