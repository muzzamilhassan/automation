// #132 Phase 3 — Instagram Reels adapter (spec D6, D7, D8; EARS S3-3..S3-6,
// S3-8, S3-9). QA rows 3, 4, 5, 6, 8, 9.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeInstagramAdapter, classifyInstagramError, checkInstagramReelSpec, igRuploadUrl, RESUME_POLL_MS } from '../lib/social/adapters/instagram.mjs';
import { makeFakeInstagram, PAGE_TOKEN, IG_RUPLOAD_BASE } from './fixtures/fake-meta.mjs';

const BYTES = Buffer.alloc(4096, 7);
const IG = '17841400000000001';
const basePub = { id: 'pub-1', platform: 'instagram', account_ref: IG, social_account_id: 'acc-ig', channel_slug: 'quotequarry', source_kind: 'clip', source_video_id: 'yt1', title: 'Rule 7', caption: 'Rule 7\n\nBody line. https://example.com\nSubscribe!', external_handle: null, options: { shadow: false }, attempts: 1, created_at: new Date(Date.now() - 60_000) };

function setup({ ig = makeFakeInstagram(), media = { ok: true, bytes: BYTES, sha256: 'abc' }, token = { ok: true, token: PAGE_TOKEN }, pollTries = 5, markFails = false, aiLabel = () => false } = {}) {
  const order = [];
  const rows = new Map(); // id → { handle, options }
  const adapter = makeInstagramAdapter({
    fetch: async (url, init) => { order.push(String(url).includes('rupload') ? 'upload' : /media_publish$/.test(String(url)) ? 'publish' : 'graph'); return ig.fetch(url, init); },
    getToken: async () => token,
    loadMedia: async () => { order.push('loadMedia'); return media; },
    markUploading: async (id, handle) => {
      order.push('markUploading');
      if (markFails) return { ok: false, error: 'connection' };
      if (rows.has(id)) return { ok: false, error: 'handle_already_set' };
      rows.set(id, { handle, options: { shadow: false } });
      return { ok: true };
    },
    replaceHandle: async (id, oldH, newH) => {
      order.push('replaceHandle');
      const r = rows.get(id);
      if (!r || r.handle !== oldH) return { ok: false, error: 'handle_changed' };
      r.options = { ...r.options, replaced_handles: [...(r.options.replaced_handles || []), oldH] };
      r.handle = newH;
      return { ok: true };
    },
    aiLabel,
    sleep: async () => {},
    pollTries,
    pollMs: 0,
  });
  const resumePub = (id = 'pub-1') => ({ ...basePub, id, external_handle: rows.get(id).handle, options: rows.get(id).options });
  return { adapter, ig, rows, order, resumePub };
}

test('the rupload address is built from the pinned Graph version and the container id (never stored)', () => {
  assert.equal(igRuploadUrl('123'), `${IG_RUPLOAD_BASE}/123`);
});

test('S3-5: happy path — container (REELS, resumable), id saved, bytes uploaded, FINISHED, media_publish once, published with an instagram.com permalink', async () => {
  const s = setup();
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.status, 'published');
  assert.match(out.permalink, /^https:\/\/www\.instagram\.com\//);
  assert.equal(out.externalHandle, s.rows.get('pub-1').handle);
  assert.ok(out.externalPostId && out.externalPostId !== out.externalHandle);
  assert.equal(s.ig.counts.create, 1);
  assert.equal(s.ig.counts.publish, 1);
  const c = s.ig.containers.get(s.rows.get('pub-1').handle);
  assert.equal(c.params.media_type, 'REELS');
  assert.equal(c.params.upload_type, 'resumable');
  assert.ok(!('share_to_feed' in c.params) && !('trial_params' in c.params), 'unconfirmed resumable fields are not sent');
  assert.equal(c.bytes, BYTES.length);
});

test('S3-3: the container id is saved before a single byte is sent', async () => {
  const s = setup();
  await s.adapter.process({ ...basePub });
  assert.ok(s.order.indexOf('markUploading') < s.order.indexOf('upload'), s.order.join(' → '));
});

test('S3-3: if the container id cannot be saved, nothing is uploaded or published', async () => {
  const s = setup({ markFails: true });
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.errorClass, 'retryable');
  assert.equal(s.ig.counts.upload, 0);
  assert.equal(s.ig.counts.publish, 0);
});

test('S3-3: another run already saved a container for this row → skipped, nothing sent', async () => {
  const s = setup();
  s.rows.set('pub-1', { handle: 'other', options: {} });
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.skip, true);
  assert.equal(s.ig.counts.upload, 0);
});

test('S3-3: died mid-upload → the next run resumes at bytes_transferred on the SAME container and publishes once', async () => {
  const s = setup();
  s.ig.failNext('upload', 'partial');
  const first = await s.adapter.process({ ...basePub });
  assert.equal(first.errorClass, 'retryable');
  const c = s.ig.containers.get(s.rows.get('pub-1').handle);
  assert.ok(c.bytes > 0 && c.bytes < BYTES.length);
  const second = await s.adapter.process(s.resumePub());
  assert.equal(second.status, 'published');
  assert.equal(c.bytes, BYTES.length);
  assert.equal(s.ig.counts.create, 1);
  assert.equal(s.ig.counts.published, 1);
});

test('S3-3: a resume with a different archived file is refused (terminal_media), nothing spliced', async () => {
  const s = setup();
  s.ig.failNext('upload', 'partial');
  await s.adapter.process({ ...basePub });
  const c = s.ig.containers.get(s.rows.get('pub-1').handle);
  const before = c.bytes;
  const s2 = setup({ ig: s.ig, media: { ok: true, bytes: Buffer.alloc(4096, 9), sha256: 'different' } });
  const out = await s2.adapter.process({ ...s.resumePub(), content_hash: 'abc' });
  assert.equal(out.errorClass, 'terminal_media');
  assert.equal(c.bytes, before);
});

test('S3-4: the publish answer was lost → the next run sees PUBLISHED, finds the post among the newest, records it; media_publish called once', async () => {
  const s = setup();
  s.ig.failNext('publish', 'lost');
  const first = await s.adapter.process({ ...basePub });
  assert.ok(first.status === 'processing' || first.errorClass, 'no published claim without an answer');
  assert.equal(first.externalHandle, s.rows.get('pub-1').handle);
  const second = await s.adapter.process(s.resumePub());
  assert.equal(second.status, 'published');
  assert.match(second.permalink, /^https:\/\/www\.instagram\.com\/reel\//);
  assert.equal(s.ig.counts.publish, 1, 'media_publish never called again');
  assert.equal(s.ig.media.size, 1);
});

test('S3-4: a row already published never publishes again on a later run', async () => {
  const s = setup();
  await s.adapter.process({ ...basePub });
  const again = await s.adapter.process(s.resumePub());
  assert.equal(again.status, 'published');
  assert.equal(s.ig.counts.publish, 1);
  assert.equal(s.ig.counts.create, 1);
});

test('S3-4: an EXPIRED container (never published) → one fresh container, swapped in before any byte, then published', async () => {
  const s = setup({ ig: makeFakeInstagram({ processingPolls: 99 }), pollTries: 1 });
  const first = await s.adapter.process({ ...basePub });
  assert.equal(first.status, 'processing');
  const old = s.rows.get('pub-1').handle;
  s.ig.force(old, 'EXPIRED');
  const s2 = setup({ ig: s.ig, pollTries: 1 });
  s2.rows.set('pub-1', s.rows.get('pub-1'));
  const second = await s2.adapter.process(s2.resumePub());
  assert.equal(s.ig.counts.create, 2);
  const fresh = s2.rows.get('pub-1').handle;
  assert.notEqual(fresh, old);
  assert.deepEqual(s2.rows.get('pub-1').options.replaced_handles, [old]);
  assert.ok(s2.order.indexOf('replaceHandle') < s2.order.lastIndexOf('upload'));
  assert.equal(second.externalHandle, fresh);
  s.ig.containers.get(fresh).code = 'FINISHED';
  const third = await s2.adapter.process(s2.resumePub());
  assert.equal(third.status, 'published');
  assert.equal(s.ig.counts.published, 1);
});

test('S3-4: a second EXPIRED/ERROR after the one fresh container → terminal_media, no third container', async () => {
  const s = setup({ ig: makeFakeInstagram({ processingPolls: 99 }), pollTries: 1 });
  await s.adapter.process({ ...basePub });
  const h = s.rows.get('pub-1').handle;
  s.ig.force(h, 'ERROR');
  const pub = { ...s.resumePub(), options: { shadow: false, replaced_handles: ['an-earlier-one'] } };
  const out = await s.adapter.process(pub);
  assert.equal(out.errorClass, 'terminal_media');
  assert.equal(s.ig.counts.create, 1);
  assert.equal(s.ig.counts.publish, 0);
});

test('D8: a container ERROR Meta marks as bad media (unsupported format) is terminal at once — no fresh container', async () => {
  const s = setup({ ig: makeFakeInstagram({ processingPolls: 99 }), pollTries: 1 });
  await s.adapter.process({ ...basePub });
  s.ig.force(s.rows.get('pub-1').handle, 'ERROR', 'Error: Media upload has failed with error code 2207026');
  const out = await s.adapter.process(s.resumePub());
  assert.equal(out.errorClass, 'terminal_media');
  assert.equal(s.ig.counts.create, 1);
});

test('D6: still IN_PROGRESS after the in-run checks → processing with a re-check time, no publish', async () => {
  const s = setup({ ig: makeFakeInstagram({ processingPolls: 99 }), pollTries: 3 });
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.status, 'processing');
  assert.equal(out.retryInMs, RESUME_POLL_MS);
  assert.equal(s.ig.counts.publish, 0);
  assert.equal(s.ig.counts.status, 3);
});

test('S3-6: a clip outside Instagram\'s rules fails terminal_media without contacting Meta', async () => {
  const s = setup({ media: { ok: false, errorClass: 'terminal_media', detail: 'clip is 2.0 s; Instagram Reels allow 3 s–15 min' } });
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.errorClass, 'terminal_media');
  assert.equal(s.ig.seen.length, 0);
});

test('S3-6: checkInstagramReelSpec — 3 s–15 min, at most 300 MB, MP4, vertical', () => {
  const ok = (o) => checkInstagramReelSpec({ duration: 30, width: 1080, height: 1920, size: 5_000_000, isMp4: true, ...o }).ok;
  assert.equal(ok({}), true);
  assert.equal(ok({ duration: 3 }), true);
  assert.equal(ok({ duration: 900 }), true);
  assert.equal(ok({ duration: 2.9 }), false);
  assert.equal(ok({ duration: 900.5 }), false);
  assert.equal(ok({ size: 300 * 1024 * 1024 }), true);
  assert.equal(ok({ size: 300 * 1024 * 1024 + 1 }), false);
  assert.equal(ok({ isMp4: false }), false);
  assert.equal(ok({ width: 1920, height: 1080 }), false, 'landscape');
  assert.equal(ok({ width: 1080, height: 1080 }), false, 'square');
  assert.equal(ok({ duration: NaN }), false);
});

test('S3-8: the Instagram caption (no links, title once) goes on the container; is_ai_generated only when the channel\'s YouTube setting says so', async () => {
  const s = setup();
  await s.adapter.process({ ...basePub });
  const c = [...s.ig.containers.values()][0];
  assert.equal(c.caption, 'Rule 7\n\nBody line.');
  assert.ok(!('is_ai_generated' in c.params));
  const s2 = setup({ aiLabel: (pub) => pub.channel_slug === 'quotequarry' });
  await s2.adapter.process({ ...basePub });
  assert.equal([...s2.ig.containers.values()][0].params.is_ai_generated, true);
});

test('S3-7 / D8: Instagram\'s publish limit answer → quota (wait for the next day), container kept', async () => {
  const s = setup();
  s.ig.failNext('publish', { status: 400, body: { error: { code: 9, error_subcode: 2207042, message: 'You have reached the maximum number of posts' } } });
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.errorClass, 'quota');
  assert.equal(out.externalHandle, s.rows.get('pub-1').handle);
});

test('D8: classifyInstagramError — auth, rate limit (incl. 9 and 80002), quota, bad media, not-ready, unknown', () => {
  const c = (code, sub, http = 400) => classifyInstagramError({ httpStatus: http, body: { error: { code, error_subcode: sub, message: 'x' } } });
  assert.equal(c(190).errorClass, 'auth');
  assert.equal(c(10).errorClass, 'auth');
  assert.equal(c(200).errorClass, 'auth');
  for (const code of [4, 9, 17, 32, 613, 80002]) {
    const r = c(code);
    assert.equal(r.errorClass, 'rate_limited', String(code));
    assert.ok(r.retryInMs >= 5 * 60_000);
  }
  assert.equal(classifyInstagramError({ httpStatus: 429, body: null }).errorClass, 'rate_limited');
  assert.equal(c(9, 2207042).errorClass, 'quota');
  assert.equal(c(9004, 2207026).errorClass, 'terminal_media');
  assert.equal(c(9007, 2207027).notReady, true);
  assert.equal(c(1).errorClass, 'retryable');
  assert.equal(classifyInstagramError({ networkError: new Error('boom') }).errorClass, 'retryable');
});

test('S3-9: no token, upload address or raw Meta message leaks into an outcome', async () => {
  const leaky = `Invalid token ${PAGE_TOKEN} at ${IG_RUPLOAD_BASE}/123 access_token=${PAGE_TOKEN}`;
  for (const kind of ['create', 'upload', 'status', 'publish']) {
    const s = setup();
    s.ig.failNext(kind, { status: 500, body: { error: { code: 1, message: leaky } } });
    const out = await s.adapter.process(kind === 'create' ? { ...basePub } : { ...basePub });
    const text = JSON.stringify(out);
    assert.ok(!text.includes(PAGE_TOKEN), `${kind}: token leaked`);
    assert.ok(!text.includes('rupload.facebook.com'), `${kind}: upload address leaked`);
    assert.ok(!out.detail || out.detail.length <= 300);
  }
});

test('S3-9: no usable key → auth, nothing sent', async () => {
  const s = setup({ token: { ok: false, errorClass: 'auth', detail: 'the saved key could not be decrypted' } });
  const out = await s.adapter.process({ ...basePub });
  assert.equal(out.errorClass, 'auth');
  assert.equal(s.ig.seen.length, 0);
});
