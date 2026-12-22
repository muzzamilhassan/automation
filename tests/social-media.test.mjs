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
