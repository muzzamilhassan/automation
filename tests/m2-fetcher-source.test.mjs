// M2 visual QC, shadow — QC17 (docs/superpowers/specs/2026-12-23-m2-visual-qc-shadow.md): the stock fetchers pick
// exactly as before and hand back where the pick came from (`source`). Fake network only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fetchBestBroll, chooseBroll } from '../explainer/broll-fetch.mjs';
import { fetchPhoto, fetchPhotoPixabay } from '../explainer/assets-photos.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'm2-src-'));
function fakeNetwork(answers) {
  const asked = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    asked.push(u);
    for (const [frag, body] of answers) if (u.includes(frag)) return new Response(JSON.stringify(body), { status: 200 });
    return new Response(Buffer.alloc(120 * 1024, 7), { status: 200 });
  };
  return { downloads: () => asked.filter((u) => u.startsWith('https://cdn.test/')), restore: () => { globalThis.fetch = real; } };
}
async function quiet(fn) {
  const w = console.warn; const l = console.log;
  console.warn = () => {}; console.log = () => {};
  try { return await fn(); } finally { console.warn = w; console.log = l; }
}
const NO_FFMPEG = path.join(os.tmpdir(), 'no-such-ffmpeg-m2src.exe');

const PEXELS_PHOTOS = { photos: [
  { id: 101, width: 3000, height: 2000, photographer: 'Ana Lee', photographer_url: 'https://www.pexels.com/@ana', url: 'https://www.pexels.com/photo/coins-101/', alt: 'hand holding coins', avg_color: '#333333', src: { large2x: 'https://cdn.test/p101.jpg' } },
  { id: 102, width: 3000, height: 2000, photographer: 'Bo Chen', photographer_url: 'https://www.pexels.com/@bo', url: 'https://www.pexels.com/photo/desk-102/', alt: 'office desk', avg_color: '#333333', src: { large2x: 'https://cdn.test/p102.jpg' } },
] };
const PIXABAY_PHOTOS = { hits: [
  { id: 201, user: 'cyday', user_id: 77, pageURL: 'https://pixabay.com/photos/coins-201/', tags: 'coins, hand, money', imageWidth: 4000, imageHeight: 3000, largeImageURL: 'https://cdn.test/x201.jpg' },
] };

test('QC17: fetchPhoto picks the same photo, keeps file/width/height, and adds its source (Pexels)', async () => {
  const dir = tmp();
  const net = fakeNetwork([['api.pexels.com/v1/search', PEXELS_PHOTOS]]);
  try {
    const outPath = path.join(dir, 'p.jpg');
    const r = await quiet(() => fetchPhoto({ key: 'k', query: 'coins in a hand', outPath, match: { used: new Set() } }));
    assert.equal(r.file, path.resolve(outPath));
    assert.equal(r.width, 3000);
    assert.equal(r.height, 2000);
    assert.deepEqual(net.downloads(), ['https://cdn.test/p101.jpg'], 'the best-described photo, as before');
    assert.deepEqual(Object.keys(r).sort(), ['file', 'height', 'source', 'width']);
    assert.deepEqual(r.source, { provider: 'pexels', id: '101', author: 'Ana Lee', author_url: 'https://www.pexels.com/@ana', page_url: 'https://www.pexels.com/photo/coins-101/', download_url: 'https://cdn.test/p101.jpg', licence: 'Pexels License', text: 'hand holding coins', query: 'coins in a hand', width: 3000, height: 2000 });
    // cached file: same source, nothing downloaded again
    const again = await quiet(() => fetchPhoto({ key: 'k', query: 'coins in a hand', outPath, match: { used: new Set() } }));
    assert.equal(again.source.id, '101');
    assert.equal(net.downloads().length, 1);
  } finally { net.restore(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('QC17: fetchPhotoPixabay adds its source (author page built from user + id)', async () => {
  const dir = tmp();
  const net = fakeNetwork([['pixabay.com/api/', PIXABAY_PHOTOS]]);
  try {
    const r = await quiet(() => fetchPhotoPixabay({ key: 'k', query: 'coins', outPath: path.join(dir, 'x.jpg'), match: { used: new Set() } }));
    assert.equal(r.width, 4000);
    assert.equal(r.source.provider, 'pixabay');
    assert.equal(r.source.id, '201');
    assert.equal(r.source.author, 'cyday');
    assert.equal(r.source.author_url, 'https://pixabay.com/users/cyday-77/');
    assert.equal(r.source.page_url, 'https://pixabay.com/photos/coins-201/');
    assert.equal(r.source.licence, 'Pixabay Content License');
    assert.equal(r.source.text, 'coins, hand, money');
  } finally { net.restore(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('QC17: fetchBestBroll keeps its fields and pick, and adds the clip\'s source', async () => {
  const dir = tmp();
  const pexels = { videos: [{ id: 301, url: 'https://www.pexels.com/video/ocean-waves-301/', duration: 20, user: { name: 'Dee Eve', url: 'https://www.pexels.com/@dee' }, video_files: [{ file_type: 'video/mp4', width: 1920, height: 1080, link: 'https://cdn.test/v301.mp4' }] }] };
  const pixabay = { hits: [{ id: 401, tags: 'city, night', duration: 20, user: 'fox', user_id: 9, pageURL: 'https://pixabay.com/videos/city-401/', videos: { large: { url: 'https://cdn.test/v401.mp4', width: 1920, height: 1080 } } }] };
  const net = fakeNetwork([['api.pexels.com/videos', pexels], ['pixabay.com/api/videos', pixabay]]);
  const saved = process.env.FFMPEG_PATH;
  process.env.FFMPEG_PATH = NO_FFMPEG;
  try {
    const r = await quiet(() => fetchBestBroll({ query: 'ocean waves', outPath: path.join(dir, 'a.mp4'), pexelsKey: 'k', pixabayKey: 'k', minDurationSec: 10, minRelevance: 0 }));
    assert.deepEqual(Object.keys(r).sort(), ['duration', 'file', 'height', 'provider', 'relevance', 'source', 'url', 'width']);
    assert.equal(r.url, 'https://cdn.test/v301.mp4');
    assert.deepEqual(r.source, { provider: 'pexels', id: '301', author: 'Dee Eve', author_url: 'https://www.pexels.com/@dee', page_url: 'https://www.pexels.com/video/ocean-waves-301/', download_url: 'https://cdn.test/v301.mp4', licence: 'Pexels License', text: 'ocean waves', query: 'ocean waves', relevance: 2, duration: 20, width: 1920, height: 1080 });
  } finally {
    if (saved === undefined) delete process.env.FFMPEG_PATH; else process.env.FFMPEG_PATH = saved;
    net.restore(); fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('QC17: the extra candidate fields never change chooseBroll\'s pick', () => {
  const base = [
    { url: 'u0', duration: 30, relevance: 0, size: 1, text: 'city' },
    { url: 'u1', duration: 30, relevance: 1, size: 2, text: 'ocean' },
    { url: 'u2', duration: 3, relevance: 2, size: 1, text: 'ocean waves' },
  ];
  const withSource = base.map((c, i) => ({ ...c, id: i, author: `A${i}`, author_url: 'x', page_url: 'y' }));
  for (const minRelevance of [undefined, 0, 1, 2]) {
    assert.equal(chooseBroll(withSource.map((c) => ({ ...c })), { query: 'ocean waves', minRelevance }).url, chooseBroll(base.map((c) => ({ ...c })), { query: 'ocean waves', minRelevance }).url);
  }
});
