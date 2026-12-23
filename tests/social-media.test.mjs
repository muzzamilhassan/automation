// #132 Phase 2 — clip loading for the publisher: archive download + Reels
// check (spec D8, D11; EARS S2-12, S2-17). QA rows 12, 17.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { downloadArchiveAsset, makeLoadMedia, parseProbe } from '../lib/social/media.mjs';

const REPO = 'muzzamilhassan/automation';
const BYTES = Buffer.from('fake-mp4-bytes');
const ASSET = { tag: 'archive-2026-12', name: 'abc123XYZ.mp4' };

function fakeGithub({ release = true, asset = true, assetStatus = 200, releaseStatus = 200, net = false } = {}) {
  const seen = [];
  const fetch = async (url, init = {}) => {
    seen.push({ url: String(url), headers: init.headers || {} });
    if (net) throw new Error('getaddrinfo ENOTFOUND api.github.com');
    if (String(url) === `https://api.github.com/repos/${REPO}/releases/tags/${ASSET.tag}`) {
      if (!release) return new Response('{"message":"Not Found"}', { status: 404 });
      if (releaseStatus !== 200) return new Response('{}', { status: releaseStatus });
      return Response.json({ assets: asset ? [{ name: ASSET.name, url: `https://api.github.com/repos/${REPO}/releases/assets/77`, size: BYTES.length }] : [] });
    }
    if (String(url) === `https://api.github.com/repos/${REPO}/releases/assets/77`) {
      return assetStatus === 200 ? new Response(BYTES, { status: 200 }) : new Response('x', { status: assetStatus });
    }
    return new Response('no route', { status: 404 });
  };
  return { fetch, seen };
}

test('download: release tag → named asset → bytes + sha256, with the token as a header (never in the URL)', async () => {
  const gh = fakeGithub();
  const r = await downloadArchiveAsset(ASSET, { fetch: gh.fetch, repo: REPO, token: 'ghs_secret_token_value' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.bytes, BYTES);
  assert.match(r.sha256, /^[a-f0-9]{64}$/);
  assert.ok(gh.seen.every((s) => !s.url.includes('ghs_secret')));
  assert.equal(gh.seen[1].headers.Accept, 'application/octet-stream');
  assert.equal(gh.seen[0].headers.Authorization, 'Bearer ghs_secret_token_value');
});

test('download: missing source_asset / release / asset → terminal_media; bad names refused before any request', async () => {
  for (const [asset, opts] of [[null, {}], [ASSET, { release: false }], [ASSET, { asset: false }]]) {
    const gh = fakeGithub(opts);
    const r = await downloadArchiveAsset(asset, { fetch: gh.fetch, repo: REPO });
    assert.equal(r.ok, false);
    assert.equal(r.errorClass, 'terminal_media', JSON.stringify(opts));
  }
  for (const bad of [{ tag: '../../x', name: 'a.mp4' }, { tag: 'archive-2026-12', name: '../secret.mp4' }, { tag: 'archive-2026-12', name: 'a.mov' }]) {
    const gh = fakeGithub();
    const r = await downloadArchiveAsset(bad, { fetch: gh.fetch, repo: REPO });
    assert.equal(r.errorClass, 'terminal_media');
    assert.equal(gh.seen.length, 0);
  }
});

test('download: network trouble or GitHub 5xx → retryable', async () => {
  assert.equal((await downloadArchiveAsset(ASSET, { fetch: fakeGithub({ net: true }).fetch, repo: REPO })).errorClass, 'retryable');
  assert.equal((await downloadArchiveAsset(ASSET, { fetch: fakeGithub({ releaseStatus: 502 }).fetch, repo: REPO })).errorClass, 'retryable');
  assert.equal((await downloadArchiveAsset(ASSET, { fetch: fakeGithub({ assetStatus: 503 }).fetch, repo: REPO })).errorClass, 'retryable');
});

test('parseProbe: reads width/height/duration from ffprobe JSON', () => {
  const out = JSON.stringify({ streams: [{ width: 1080, height: 1920 }], format: { duration: '41.233' } });
  assert.deepEqual(parseProbe(out), { width: 1080, height: 1920, duration: 41.233 });
  assert.deepEqual(parseProbe('garbage'), { width: NaN, height: NaN, duration: NaN });
});

test('S2-12: loadMedia — a clip outside Reels rules is terminal_media; a good one returns bytes; the temp file is removed', async () => {
  const gh = fakeGithub();
  const files = [];
  const mkLoad = (probe) => makeLoadMedia({ fetch: gh.fetch, repo: REPO, probe: async (file) => { files.push(file); assert.ok(fs.existsSync(file)); return probe; } });
  const good = await mkLoad({ width: 1080, height: 1920, duration: 41 })({ source_asset: ASSET });
  assert.equal(good.ok, true);
  assert.deepEqual(good.bytes, BYTES);
  const long = await mkLoad({ width: 1080, height: 1920, duration: 95 })({ source_asset: ASSET });
  assert.equal(long.ok, false);
  assert.equal(long.errorClass, 'terminal_media');
  assert.match(long.detail, /3–90 s/);
  for (const f of files) assert.equal(fs.existsSync(f), false, 'temp file cleaned up');
});

test('loadMedia: ffprobe unavailable → retryable (a setup problem, not a bad clip)', async () => {
  const load = makeLoadMedia({ fetch: fakeGithub().fetch, repo: REPO, probe: async () => { throw new Error('spawn ffprobe ENOENT'); } });
  const r = await load({ source_asset: ASSET });
  assert.equal(r.ok, false);
  assert.equal(r.errorClass, 'retryable');
});

// #132 Phase 3 (spec D6.1; EARS S3-6) — QA row 6: the platform's own rule.
test('S3-6: loadMedia with Instagram\'s rule — a 2-minute vertical MP4 passes, a non-MP4 file fails terminal_media; Facebook\'s rule stays the default', async () => {
  const { checkInstagramReelSpec } = await import('../lib/social/adapters/instagram.mjs');
  const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(32)]);
  const gh = (bytes) => ({ fetch: async (url) => (String(url).endsWith(`/tags/${ASSET.tag}`) ? Response.json({ assets: [{ name: ASSET.name, url: 'https://api.github.com/a/1' }] }) : new Response(bytes, { status: 200 })) });
  const probe = async () => ({ width: 1080, height: 1920, duration: 120 });
  const ig = await makeLoadMedia({ fetch: gh(MP4).fetch, repo: REPO, probe, check: checkInstagramReelSpec })({ source_asset: ASSET });
  assert.equal(ig.ok, true, ig.detail);
  const notMp4 = await makeLoadMedia({ fetch: gh(BYTES).fetch, repo: REPO, probe, check: checkInstagramReelSpec })({ source_asset: ASSET });
  assert.equal(notMp4.errorClass, 'terminal_media');
  assert.match(notMp4.detail, /not an MP4/);
  const fb = await makeLoadMedia({ fetch: gh(MP4).fetch, repo: REPO, probe })({ source_asset: ASSET });
  assert.match(fb.detail, /3–90 s/, 'Facebook rule (90 s) when no check is given');
});

// #132 public service S4 (spec D6, D8; EARS SVC-17, SVC-18) — QA docs/qa/svc-s4-qa.md row 18:
// a creator's uploaded video (source_asset {kind:'blob', pathname}) comes from the
// PRIVATE svc Blob store with SVC_BLOB_READ_WRITE_TOKEN, and every read is counted
// (the Hobby transfer guard) before the bytes are taken.
const SVC_TOKEN = 'vercel_blob_rw_SvcStore123_svcsecretvalue';
const BLOB_PATH = 'svc/c1111111-1111-4111-8111-111111111111/d0000001-0000-4000-8000-000000000000.mp4';
const BLOB_ASSET = { kind: 'blob', pathname: BLOB_PATH };

function fakeSvcBlob({ bytes = BYTES, missing = false, boom = false } = {}) {
  const calls = [];
  let cancelled = false;
  const get = async (pathname, opts) => {
    calls.push({ pathname, opts });
    if (boom) throw new Error('Vercel Blob: Failed to fetch blob: 503 https://svcstore123.private.blob.vercel-storage.com/' + pathname);
    if (missing) return null;
    const stream = new ReadableStream({ start(c) { c.enqueue(new Uint8Array(bytes)); c.close(); }, cancel() { cancelled = true; } });
    return { statusCode: 200, stream, headers: new Headers({ 'content-length': String(bytes.length) }), blob: { pathname, size: bytes.length, contentType: 'video/mp4' } };
  };
  return { get, calls, get cancelled() { return cancelled; } };
}

test('SVC-17/18: blob kind — downloads with the svc token (private), counts the read first, returns bytes + sha256', async () => {
  const { downloadSvcBlob } = await import('../lib/social/media.mjs');
  const b = fakeSvcBlob();
  const reads = [];
  const r = await downloadSvcBlob(BLOB_ASSET, { token: SVC_TOKEN, get: b.get, recordRead: async (n) => { reads.push(n); return { ok: true }; } });
  assert.equal(r.ok, true, r.detail);
  assert.deepEqual(r.bytes, BYTES);
  assert.match(r.sha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(reads, [BYTES.length]);
  assert.deepEqual([b.calls[0].pathname, b.calls[0].opts.access, b.calls[0].opts.token], [BLOB_PATH, 'private', SVC_TOKEN]);
});

test('blob kind: the token comes from SVC_BLOB_READ_WRITE_TOKEN only — the panel\'s BLOB_READ_WRITE_TOKEN is never used', async () => {
  const { downloadSvcBlob } = await import('../lib/social/media.mjs');
  const saved = { svc: process.env.SVC_BLOB_READ_WRITE_TOKEN, panel: process.env.BLOB_READ_WRITE_TOKEN };
  try {
    delete process.env.SVC_BLOB_READ_WRITE_TOKEN;
    process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_PanelStore9_panelsecretvalue';
    const b = fakeSvcBlob();
    const r = await downloadSvcBlob(BLOB_ASSET, { get: b.get, recordRead: async () => ({ ok: true }) });
    assert.deepEqual([r.ok, r.errorClass], [false, 'retryable']);
    assert.match(r.detail, /SVC_BLOB_READ_WRITE_TOKEN/);
    assert.equal(b.calls.length, 0);
    process.env.SVC_BLOB_READ_WRITE_TOKEN = SVC_TOKEN;
    const ok = await downloadSvcBlob(BLOB_ASSET, { get: b.get, recordRead: async () => ({ ok: true }) });
    assert.equal(ok.ok, true);
    assert.equal(b.calls[0].opts.token, SVC_TOKEN);
  } finally {
    if (saved.svc === undefined) delete process.env.SVC_BLOB_READ_WRITE_TOKEN; else process.env.SVC_BLOB_READ_WRITE_TOKEN = saved.svc;
    if (saved.panel === undefined) delete process.env.BLOB_READ_WRITE_TOKEN; else process.env.BLOB_READ_WRITE_TOKEN = saved.panel;
  }
});

test('blob kind fails closed on the counter: none wired, or it fails → retryable and the stream is cancelled', async () => {
  const { downloadSvcBlob } = await import('../lib/social/media.mjs');
  const none = fakeSvcBlob();
  const r1 = await downloadSvcBlob(BLOB_ASSET, { token: SVC_TOKEN, get: none.get });
  assert.deepEqual([r1.ok, r1.errorClass], [false, 'retryable']);
  assert.equal(none.calls.length, 0, 'no counter → no read at all');
  const b = fakeSvcBlob();
  const r2 = await downloadSvcBlob(BLOB_ASSET, { token: SVC_TOKEN, get: b.get, recordRead: async () => ({ ok: false, error: 'connection' }) });
  assert.deepEqual([r2.ok, r2.errorClass], [false, 'retryable']);
  assert.equal(b.cancelled, true);
  const b3 = fakeSvcBlob();
  const r3 = await downloadSvcBlob(BLOB_ASSET, { token: SVC_TOKEN, get: b3.get, recordRead: async () => { throw new Error('ECONNREFUSED'); } });
  assert.equal(r3.errorClass, 'retryable');
  assert.equal(b3.cancelled, true);
});

test('blob kind: a bad path is terminal before any request; a missing blob is terminal; Blob trouble is retryable with no URL in the detail', async () => {
  const { downloadSvcBlob } = await import('../lib/social/media.mjs');
  const rec = async () => ({ ok: true });
  for (const bad of [{ kind: 'blob' }, { kind: 'blob', pathname: '../x.mp4' }, { kind: 'blob', pathname: 'svc/abc/def.mp4' },
    { kind: 'blob', pathname: 'https://x.private.blob.vercel-storage.com/' + BLOB_PATH }, { kind: 'blob', pathname: BLOB_PATH + '?x=1' }]) {
    const b = fakeSvcBlob();
    const r = await downloadSvcBlob(bad, { token: SVC_TOKEN, get: b.get, recordRead: rec });
    assert.equal(r.errorClass, 'terminal_media', JSON.stringify(bad));
    assert.equal(b.calls.length, 0);
  }
  const gone = await downloadSvcBlob(BLOB_ASSET, { token: SVC_TOKEN, get: fakeSvcBlob({ missing: true }).get, recordRead: rec });
  assert.equal(gone.errorClass, 'terminal_media');
  const boom = await downloadSvcBlob(BLOB_ASSET, { token: SVC_TOKEN, get: fakeSvcBlob({ boom: true }).get, recordRead: rec });
  assert.equal(boom.errorClass, 'retryable');
  assert.doesNotMatch(boom.detail, /blob\.vercel-storage\.com/);
  const big = await downloadSvcBlob(BLOB_ASSET, { token: SVC_TOKEN, get: fakeSvcBlob({ bytes: Buffer.alloc(16) }).get, recordRead: rec, maxBytes: 8 });
  assert.equal(big.errorClass, 'terminal_media');
});

test('loadMedia: kind blob goes to the svc store and runs the same probe + rule; the archive path is untouched (no Blob call)', async () => {
  const b = fakeSvcBlob();
  const gh = fakeGithub();
  const reads = [];
  const load = makeLoadMedia({
    fetch: gh.fetch, repo: REPO, probe: async () => ({ width: 1080, height: 1920, duration: 41 }),
    svcBlob: { token: SVC_TOKEN, get: b.get, recordRead: async (n) => { reads.push(n); return { ok: true }; } },
  });
  const viaBlob = await load({ source_asset: BLOB_ASSET });
  assert.equal(viaBlob.ok, true, viaBlob.detail);
  assert.equal(gh.seen.length, 0, 'no GitHub call for an uploaded video');
  assert.deepEqual(reads, [BYTES.length]);
  const viaArchive = await load({ source_asset: ASSET });
  assert.equal(viaArchive.ok, true);
  assert.equal(b.calls.length, 1, 'the archive clip never touches Blob');
  const long = await makeLoadMedia({ probe: async () => ({ width: 1080, height: 1920, duration: 95 }), svcBlob: { token: SVC_TOKEN, get: fakeSvcBlob().get, recordRead: async () => ({ ok: true }) } })({ source_asset: BLOB_ASSET });
  assert.equal(long.errorClass, 'terminal_media');
});

test('deleteSvcBlob (for S7/S8): deletes by the stored pathname with the svc token; bad path or no token → refused without a call', async () => {
  const { deleteSvcBlob } = await import('../lib/social/media.mjs');
  const calls = [];
  const del = async (p, o) => { calls.push([p, o.token]); };
  assert.deepEqual(await deleteSvcBlob(BLOB_PATH, { token: SVC_TOKEN, del }), { ok: true });
  assert.deepEqual(calls, [[BLOB_PATH, SVC_TOKEN]]);
  assert.equal((await deleteSvcBlob('svc/../x.mp4', { token: SVC_TOKEN, del })).error, 'bad_pathname');
  assert.equal((await deleteSvcBlob(BLOB_PATH, { token: 'junk', del })).error, 'svc_blob_token_missing');
  assert.equal(calls.length, 1);
  const boom = await deleteSvcBlob(BLOB_PATH, { token: SVC_TOKEN, del: async () => { throw new Error('503 https://x.private.blob.vercel-storage.com/' + BLOB_PATH); } });
  assert.equal(boom.ok, false);
  assert.doesNotMatch(boom.error, /blob\.vercel-storage\.com/);
});
