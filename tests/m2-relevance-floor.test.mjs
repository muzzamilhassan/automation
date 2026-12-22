// M2 step 1 (docs/superpowers/specs/2026-12-22-m2-step1-relevance-floor.md, QA docs/qa/m2-step1-qa.md):
// a relevance floor for stock video clips and the Pixabay tags that feed the anachronism check —
// both behind STOCK_RELEVANCE_FLOOR, off by default. Every search answer here is a fake: no network,
// no stock-media API, no database, no AI call. ffmpeg is pointed at a missing file so the
// "display version" step fails fast and the fetcher returns the downloaded original.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { relevanceFloor, effectiveFloor } from '../explainer/relevance-floor.mjs';
import { chooseBroll, fetchBestBroll } from '../explainer/broll-fetch.mjs';
import { fetchBroll } from '../explainer/broll-pixabay.mjs';
import { findStockClip } from '../lib/scene-media.mjs';

// ---- fakes -------------------------------------------------------------------------------------
const pexelsVideo = (id, slug, duration = 20, width = 1920) => ({
  url: `https://www.pexels.com/video/${slug.replace(/ /g, '-')}-${id}/`,
  duration,
  video_files: [{ file_type: 'video/mp4', width, height: Math.round(width * 9 / 16), link: `https://cdn.test/pexels-${id}.mp4` }],
});
const pixabayHit = (id, tags, duration = 20, width = 1920, size = 5_000_000) => ({
  id, tags, duration,
  videos: { large: { url: `https://cdn.test/pixabay-${id}.mp4`, width, height: Math.round(width * 9 / 16), size } },
});

/** Replace fetch for one test: the search APIs answer with the fakes, every other URL is a "download". */
function fakeNetwork({ pexels = [], pixabay = [] } = {}) {
  const asked = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    asked.push(u);
    if (u.includes('api.pexels.com')) return new Response(JSON.stringify({ videos: pexels }), { status: 200 });
    if (u.includes('pixabay.com/api')) return new Response(JSON.stringify({ hits: pixabay }), { status: 200 });
    return new Response(Buffer.alloc(120 * 1024, 7), { status: 200 });
  };
  return { asked, downloads: () => asked.filter((u) => u.startsWith('https://cdn.test/')), restore: () => { globalThis.fetch = real; } };
}

/** Run `fn` with env vars set (undefined = removed), then put them back. */
async function withEnv(vars, fn) {
  const saved = {};
  for (const [k, v] of Object.entries(vars)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
  try { return await fn(); } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}
const NO_FFMPEG = { FFMPEG_PATH: path.join(os.tmpdir(), 'no-such-ffmpeg-m2.exe') };

async function quietWarn(fn) {
  const warns = [];
  const real = console.warn;
  const realLog = console.log;
  console.warn = (...a) => warns.push(a.join(' '));
  console.log = () => {};
  try { return { value: await fn(), warns }; } finally { console.warn = real; console.log = realLog; }
}

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'm2-floor-'));

// ---- today's choice, copied verbatim from origin/main explainer/broll-fetch.mjs (the R1 oracle) -----
const avoidHitToday = (text, avoid) => {
  if (!text || !Array.isArray(avoid) || !avoid.length) return false;
  const have = new Set(String(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  return avoid.some((w) => have.has(String(w).toLowerCase()));
};
function todayChoice(cands, { minDurationSec = 10, excludeUrls, avoid }) {
  if (!cands.length) throw new Error('no candidates from any provider');
  if (excludeUrls && excludeUrls.size) cands = cands.filter((c) => !excludeUrls.has(c.url));
  if (!cands.length) throw new Error('all candidates already used');
  if (Array.isArray(avoid) && avoid.length) {
    cands = cands.filter((c) => !avoidHitToday(c.text, avoid));
    if (!cands.length) throw new Error('all candidates avoided');
  }
  const minDur = Math.max((minDurationSec || 10) * 0.8, 6);
  const scored = cands
    .map((c) => ({ ...c, fits: c.duration >= minDur ? 1 : 0 }))
    .sort((a, b) => (b.relevance - a.relevance) || (b.fits - a.fits) || (a.size - b.size));
  return scored.find((c) => c.fits) || scored.sort((a, b) => b.duration - a.duration)[0];
}
const outcome = (fn) => { try { return { pick: fn() }; } catch (e) { return { error: e.message }; } };

// a small fixed-seed generator so the "many candidate lists" are the same on every run
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

// ---- R6 / R5: the switch and the floor ----------------------------------------------------------
test('R6: only a whole number 1 or more turns the switch on; anything else is off (0)', () => {
  for (const [v, want] of [[undefined, 0], [null, 0], ['', 0], ['0', 0], ['-1', 0], ['1.5', 0], ['on', 0], ['true', 0], [' 2 ', 2], ['1', 1], ['3', 3], [2, 2]]) {
    assert.equal(relevanceFloor(v), want, `relevanceFloor(${JSON.stringify(v)})`);
  }
});

test('R5: the floor never asks for more words than the search has; a search with no scorable word gets floor 0', () => {
  assert.equal(effectiveFloor(2, 'ocean'), 1, 'one scorable word: the floor is 1');
  assert.equal(effectiveFloor(1, 'AI'), 0, '"AI" has no word longer than 2 letters');
  assert.equal(effectiveFloor(1, 'ocean waves'), 1);
  assert.equal(effectiveFloor(0, 'ocean waves'), 0, 'off stays off');
});

// ---- R1: switch off = today's choice ------------------------------------------------------------
test('R1: with the switch off, chooseBroll picks exactly what today\'s code picks, over 400 fake candidate lists', () => {
  const r = rng(20261222);
  let compared = 0;
  for (let n = 0; n < 400; n++) {
    const count = Math.floor(r() * 7); // 0..6, including the empty list
    const cands = Array.from({ length: count }, (_, i) => ({
      provider: r() < 0.5 ? 'pexels' : 'pixabay',
      url: `https://cdn.test/c-${n}-${i}.mp4`,
      width: 1920, height: 1080,
      duration: Math.floor(r() * 30),
      relevance: Math.floor(r() * 3), // 0, 1 or 2 — relevance 0 is common on purpose
      size: Math.floor(r() * 4) + 1,
      text: ['city traffic', 'ocean waves beach', 'office desk laptop', 'car road'][Math.floor(r() * 4)],
    }));
    const opts = {
      minDurationSec: [undefined, 6, 10, 20][Math.floor(r() * 4)],
      excludeUrls: r() < 0.3 && count ? new Set([cands[0].url]) : undefined,
      avoid: r() < 0.3 ? ['car'] : undefined,
    };
    const want = outcome(() => todayChoice(cands.map((c) => ({ ...c })), opts));
    for (const minRelevance of [undefined, 0]) {
      const got = outcome(() => chooseBroll(cands.map((c) => ({ ...c })), { ...opts, query: 'ocean waves', minRelevance }));
      assert.deepEqual(got, want, `list ${n}, minRelevance ${minRelevance}`);
      compared++;
    }
  }
  assert.equal(compared, 800);
});

test('R1: with the switch off (env not set), fetchBestBroll still downloads a clip that matches no search word', async () => {
  const dir = tmp();
  const net = fakeNetwork({ pexels: [pexelsVideo(11, 'city traffic night')], pixabay: [pixabayHit(22, 'office, desk', 20)] });
  try {
    const { value } = await quietWarn(() => withEnv({ STOCK_RELEVANCE_FLOOR: undefined, ...NO_FFMPEG }, () =>
      fetchBestBroll({ query: 'ocean waves', outPath: path.join(dir, 'a.mp4'), pexelsKey: 'k', pixabayKey: 'k', minDurationSec: 10 })));
    assert.ok(value, 'today a relevance-0 clip is still used');
    assert.equal(value.relevance, 0);
    assert.equal(net.downloads().length, 1);
  } finally { net.restore(); fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---- R3 / R4: switch on ------------------------------------------------------------------------
test('R3: with the switch on, chooseBroll refuses clips below the floor and keeps today\'s order among the rest', () => {
  const cands = [
    { url: 'u0', duration: 30, relevance: 0, size: 1, text: 'city' },
    { url: 'u1', duration: 30, relevance: 1, size: 2, text: 'ocean' },
    { url: 'u2', duration: 3, relevance: 2, size: 1, text: 'ocean waves' }, // too short: today's fallback order applies
  ];
  assert.equal(chooseBroll(cands.map((c) => ({ ...c })), { query: 'ocean waves', minDurationSec: 10, minRelevance: 1 }).url, 'u1',
    'the long relevance-1 clip fits; the relevance-0 clip is gone');
  assert.equal(chooseBroll(cands.map((c) => ({ ...c })), { query: 'ocean waves', minDurationSec: 10, minRelevance: 2 }).url, 'u2',
    'floor 2 leaves only the short clip, taken as today\'s "longest of the rest"');
  assert.equal(chooseBroll(cands.map((c) => ({ ...c })), { query: 'ocean waves', minDurationSec: 10 }).url, 'u1', 'off: same pick here');
});

test('R4: with the switch on and every clip below the floor, chooseBroll throws a floor error (the fetcher turns it into null)', () => {
  const cands = [{ url: 'u0', duration: 30, relevance: 0, size: 1, text: 'city' }];
  assert.throws(() => chooseBroll(cands, { query: 'ocean waves', minRelevance: 1 }), /below the relevance floor/);
});

test('R5: with the switch on, a search with no scorable word ("AI") still gets today\'s clip', () => {
  const cands = [{ url: 'u0', duration: 30, relevance: 0, size: 1, text: 'server room' }];
  assert.equal(chooseBroll(cands, { query: 'AI', minRelevance: 1 }).url, 'u0');
});

test('R4: with the switch on (env 1), fetchBestBroll returns null, logs one SKIP line and downloads nothing when every clip is off-topic', async () => {
  const dir = tmp();
  const net = fakeNetwork({ pexels: [pexelsVideo(11, 'city traffic night')], pixabay: [pixabayHit(22, 'office, desk', 20)] });
  try {
    const { value, warns } = await quietWarn(() => withEnv({ STOCK_RELEVANCE_FLOOR: '1', ...NO_FFMPEG }, () =>
      fetchBestBroll({ query: 'ocean waves', outPath: path.join(dir, 'a.mp4'), pexelsKey: 'k', pixabayKey: 'k', minDurationSec: 10 })));
    assert.equal(value, null);
    assert.deepEqual(net.downloads(), [], 'nothing downloaded');
    assert.equal(warns.length, 1);
    assert.match(warns[0], /\[broll\] SKIP \(ocean waves\): .*below the relevance floor/);
  } finally { net.restore(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('R3: with the switch on (argument), fetchBestBroll downloads the on-topic clip', async () => {
  const dir = tmp();
  const net = fakeNetwork({ pexels: [pexelsVideo(11, 'city traffic night')], pixabay: [pixabayHit(22, 'ocean, waves, beach', 20)] });
  try {
    const { value } = await quietWarn(() => withEnv({ STOCK_RELEVANCE_FLOOR: undefined, ...NO_FFMPEG }, () =>
      fetchBestBroll({ query: 'ocean waves', outPath: path.join(dir, 'a.mp4'), pexelsKey: 'k', pixabayKey: 'k', minDurationSec: 10, minRelevance: 1 })));
    assert.equal(value.url, 'https://cdn.test/pixabay-22.mp4');
    assert.equal(value.relevance, 2);
    assert.deepEqual(net.downloads(), ['https://cdn.test/pixabay-22.mp4']);
  } finally { net.restore(); fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---- fetchBroll (Pixabay only) -----------------------------------------------------------------
test('R2: with the switch off, fetchBroll picks today\'s clip (relevance 0 included) and returns exactly file/width/height/duration', async () => {
  const dir = tmp();
  const net = fakeNetwork({ pixabay: [pixabayHit(1, 'office, desk', 20, 1920, 9e6), pixabayHit(2, 'city, night', 20, 1280, 1e6)] });
  try {
    const outPath = path.join(dir, 'b.mp4');
    const { value } = await quietWarn(() => withEnv({ STOCK_RELEVANCE_FLOOR: undefined }, () =>
      fetchBroll({ key: 'k', query: 'ocean waves', minDurationSec: 6, outPath })));
    assert.deepEqual(value, { file: outPath, width: 1280, height: 720, duration: 20 }, 'both relevance 0: the smaller file wins, as today');
    assert.deepEqual(net.downloads(), ['https://cdn.test/pixabay-2.mp4']);
  } finally { net.restore(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('R2: with the switch off, the cached-file path also returns today\'s fields, no tags', async () => {
  const dir = tmp();
  const outPath = path.join(dir, 'b.mp4');
  fs.writeFileSync(outPath, Buffer.alloc(120 * 1024, 1));
  const net = fakeNetwork({ pixabay: [pixabayHit(1, 'ocean, waves', 20)] });
  try {
    const { value } = await quietWarn(() => withEnv({ STOCK_RELEVANCE_FLOOR: undefined }, () =>
      fetchBroll({ key: 'k', query: 'ocean waves', minDurationSec: 6, outPath })));
    assert.deepEqual(Object.keys(value).sort(), ['duration', 'file', 'height', 'width']);
  } finally { net.restore(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('R3 + R7: with the switch on, fetchBroll returns the on-topic clip and its tags', async () => {
  const dir = tmp();
  const net = fakeNetwork({ pixabay: [pixabayHit(1, 'office, desk', 20, 1280, 1e6), pixabayHit(2, 'ocean, waves, beach', 20, 1920, 9e6)] });
  try {
    const outPath = path.join(dir, 'b.mp4');
    const { value } = await quietWarn(() => withEnv({ STOCK_RELEVANCE_FLOOR: '1' }, () =>
      fetchBroll({ key: 'k', query: 'ocean waves', minDurationSec: 6, outPath })));
    assert.deepEqual(value, { file: outPath, width: 1920, height: 1080, duration: 20, tags: 'ocean, waves, beach' });
    assert.deepEqual(net.downloads(), ['https://cdn.test/pixabay-2.mp4']);
  } finally { net.restore(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('R7: with the switch on, the cached-file path returns the tags too', async () => {
  const dir = tmp();
  const outPath = path.join(dir, 'b.mp4');
  fs.writeFileSync(outPath, Buffer.alloc(120 * 1024, 1));
  const net = fakeNetwork({ pixabay: [pixabayHit(1, 'ocean, waves', 20)] });
  try {
    const { value } = await quietWarn(() => fetchBroll({ key: 'k', query: 'ocean waves', minDurationSec: 6, outPath, minRelevance: 1 }));
    assert.equal(value.tags, 'ocean, waves');
    assert.deepEqual(net.downloads(), [], 'cached: nothing downloaded');
  } finally { net.restore(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('R4: with the switch on and every Pixabay clip off-topic, fetchBroll returns null, logs one SKIP line, downloads nothing', async () => {
  const dir = tmp();
  const net = fakeNetwork({ pixabay: [pixabayHit(1, 'office, desk', 20), pixabayHit(2, 'city, night', 20)] });
  try {
    const { value, warns } = await quietWarn(() => fetchBroll({ key: 'k', query: 'ocean waves', minDurationSec: 6, outPath: path.join(dir, 'b.mp4'), minRelevance: 1 }));
    assert.equal(value, null);
    assert.deepEqual(net.downloads(), []);
    assert.equal(warns.length, 1);
    assert.match(warns[0], /\[broll\] SKIP \(ocean waves\): .*below the relevance floor/);
  } finally { net.restore(); fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---- R8: the anachronism check is fed ----------------------------------------------------------
test('R8: with the switch on, findStockClip refuses a car-on-a-dirt-road clip for "silk caravans on the steppe"; off, it is used as today', async () => {
  const query = 'silk caravans on the steppe';
  const carHit = pixabayHit(5, 'white car on dirt road, car, vehicle, 4x4, steppe', 20);
  for (const [floor, wantClip] of [[undefined, true], ['1', false]]) {
    const dir = tmp();
    const outPath = path.join(dir, 's1-clip.mp4');
    const net = fakeNetwork({ pixabay: [carHit] });
    const logs = [];
    try {
      const { value } = await quietWarn(() => withEnv({ STOCK_RELEVANCE_FLOOR: floor }, () =>
        findStockClip({ key: 'k', query, outPath, shrink: (f) => f, log: (m) => logs.push(m), green: () => false })));
      if (wantClip) {
        assert.ok(value, 'switch off: the clip is shown, as today');
        assert.equal(logs.length, 0);
      } else {
        assert.equal(value, null, 'switch on: the wrong-century clip is refused');
        assert.match(logs.join(' | '), /shows a modern vehicle/);
        assert.equal(fs.existsSync(outPath), false, 'the refused file is deleted');
      }
    } finally { net.restore(); fs.rmSync(dir, { recursive: true, force: true }); }
  }
});
