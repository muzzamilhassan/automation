// M2 visual QC, shadow — QC14–QC18 (docs/superpowers/specs/2026-12-23-m2-visual-qc-shadow.md): the shadow step that
// measures the real files (pHash, ffmpeg scdet), runs the checks and rewrites storyboard.json; and its wiring in both
// lanes. Offline: real files made here (sharp, ffmpeg), no network, no stock API, no database, no model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { imagePhash, clipCuts, clipFramePhash, measureAssets, shadowVisualQc } from '../lib/visual-qc-shadow.mjs';
import { hamming, HAMMING_SAME } from '../lib/visual-qc.mjs';
import { validateStoryboard, storyboardFromStorybook, toStorybookDoc, shadowStoryboard, assetHasher } from '../lib/storyboard.mjs';
import { docPresentation, buildStorybookBeats, timeBeats, planShots, planStoryDirectives, planEntityDirectives, buildStorybookDoc } from '../lib/doc-storybook.mjs';
import { ledgerFile, recordUsage } from '../lib/asset-usage.mjs';
import { resolveBinary } from '../lib/ffmpeg.mjs';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'm2-qc-'));
const FF = resolveBinary('ffmpeg');
const HAVE_FFMPEG = spawnSync(FF, ['-version'], { windowsHide: true }).status === 0;
const QQ = JSON.parse(read('./fixtures/qq-quote-only-script.json'));
const DEEPDIVE = read('../yt-deepdive.mjs');
const EPISODE = read('../lib/diagram-episode.mjs');

/** A "photo": seeded noise, blurred a little, at a given size. The same seed = the same picture. */
async function photo(file, seed, w = 640, h = 960) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const small = Buffer.from(Array.from({ length: 16 * 24 * 3 }, () => Math.floor(rnd() * 256)));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp(small, { raw: { width: 16, height: 24, channels: 3 } }).resize(w, h, { kernel: 'cubic' }).jpeg({ quality: 85 }).toFile(file);
}
/** A clip of two different shots (a hard cut at 2 s), or of one shot. */
function clip(file, { twoShots = true, seconds = 4 } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const args = twoShots
    ? ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=red:s=320x180:d=${seconds / 2}`, '-f', 'lavfi', '-i', `testsrc=s=320x180:d=${seconds / 2}`, '-filter_complex', '[0][1]concat=n=2:v=1[v]', '-map', '[v]', '-pix_fmt', 'yuv420p', file]
    : ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc=s=320x180:d=${seconds}`, '-pix_fmt', 'yuv420p', file];
  assert.equal(spawnSync(FF, args, { windowsHide: true }).status, 0, 'ffmpeg made the fixture clip');
}

// ---------------------------------------------------------------- measurements
test('QC5: two downloads of one picture at two sizes hash within 8 bits; a different picture does not', async () => {
  const dir = tmp();
  await photo(path.join(dir, 'part-03.jpg'), 11, 640, 960);
  await photo(path.join(dir, 'part-05.jpg'), 11, 1080, 1620); // the same snow-hands photo, fetched again bigger
  await photo(path.join(dir, 'other.jpg'), 12, 640, 960);
  const [a, b, c] = await Promise.all(['part-03.jpg', 'part-05.jpg', 'other.jpg'].map((f) => imagePhash(path.join(dir, f))));
  assert.match(a, /^[0-9a-f]{16}$/);
  assert.ok(hamming(a, b) <= HAMMING_SAME, `same picture: ${hamming(a, b)} bits`);
  assert.ok(hamming(a, c) > HAMMING_SAME, `different pictures: ${hamming(a, c)} bits`);
});

test('QC8: ffmpeg scdet finds the hard cut in a two-shot clip, and none in a one-shot clip', { skip: !HAVE_FFMPEG && 'no ffmpeg here' }, async () => {
  const dir = tmp();
  clip(path.join(dir, 'two.mp4'));
  clip(path.join(dir, 'one.mp4'), { twoShots: false });
  assert.deepEqual(await clipCuts(path.join(dir, 'two.mp4'), { seconds: 4 }), [2]);
  assert.deepEqual(await clipCuts(path.join(dir, 'one.mp4'), { seconds: 4 }), []);
  assert.deepEqual(await clipCuts(path.join(dir, 'two.mp4'), { seconds: 1.5 }), [], 'never read past the seconds asked (the display copy loops)');
  assert.match(await clipFramePhash(path.join(dir, 'two.mp4')), /^[0-9a-f]{16}$/);
});

test('QC15: a 0 ms budget measures nothing and lists every file as skipped; a missing file is listed too', async () => {
  const dir = tmp();
  await photo(path.join(dir, 'a.jpg'), 1);
  const sb = { scenes: [
    { id: 'S01', asset: { provider: 'stock', file: 'a.jpg' }, visual: { kind: 'stock_photo' }, timing: { start_ms: 0, end_ms: 1000 } },
    { id: 'S02', asset: { provider: 'stock', file: 'gone.jpg' }, visual: { kind: 'stock_photo' }, timing: { start_ms: 1000, end_ms: 2000 } },
  ] };
  const none = await measureAssets(sb, { publicDir: dir, budgetMs: 0 });
  assert.deepEqual(none.measures, { 'a.jpg': { phash: null, cuts: null }, 'gone.jpg': { phash: null, cuts: null } });
  assert.deepEqual(none.skipped, ['a.jpg: pHash (time budget)', 'gone.jpg: not on disk']);
  const some = await measureAssets(sb, { publicDir: dir });
  assert.match(some.measures['a.jpg'].phash, /^[0-9a-f]{16}$/);
  assert.deepEqual(await measureAssets(null, {}), { measures: {}, skipped: [] });
});

// ---------------------------------------------------------------- the shadow step
const sbFixture = () => ({ version: 1, family: 'storybook', mode: 'shadow', slug: 'demo', render: {}, scenes: [
  { id: 'S01', family: 'storybook', purpose: null, visual: { kind: 'text_card', payload: { i: 0 } }, timing: { start_ms: 0, end_ms: 1000 }, asset: { provider: 'template', file: null, licence: 'own' }, qc: { fallback_used: null } },
] });

test('QC14: one summary line, the resolved storyboard written over M1\'s file', async () => {
  const dir = tmp();
  const file = path.join(dir, 'storyboard.json');
  fs.writeFileSync(file, '{"m1":true}');
  const logs = [];
  const out = await shadowVisualQc(sbFixture(), { file, publicDir: dir, log: (m) => logs.push(m), env: {} });
  assert.ok(out);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /^\[visual-qc\] shadow: 1 scenes, 0 stock, 0 fallbacks would apply \(0%\), 0 duplicates/);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(saved.qc.mode, 'shadow');
  assert.deepEqual(saved.qc.skipped, []);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['storyboard.json'], 'no temp file left');
});

test('QC14: any failure logs "skipped", leaves M1\'s file exactly as it was, and never throws', async () => {
  const dir = tmp();
  const file = path.join(dir, 'storyboard.json');
  fs.writeFileSync(file, '{"m1":true}');
  const cases = [
    [null, {}],
    [sbFixture(), { measure: async () => { throw new Error('ffmpeg exploded'); } }],
    [sbFixture(), { ledgerFile: path.join(dir, 'no', 'such.json'), file: path.join(dir, 'missing-dir', 'storyboard.json') }],
  ];
  for (const [sb, extra] of cases) {
    const logs = [];
    const out = await shadowVisualQc(sb, { file, publicDir: dir, log: (m) => logs.push(m), env: {}, ...extra });
    assert.equal(out, null);
    assert.equal(logs.length, 1);
    assert.match(logs[0], /^\[visual-qc\] skipped: /);
    assert.equal(fs.readFileSync(file, 'utf8'), '{"m1":true}');
  }
  // a log that throws changes nothing
  assert.ok(await shadowVisualQc(sbFixture(), { file, publicDir: dir, log: () => { throw new Error('x'); }, env: {} }));
});

test('QC16: VISUAL_QC=off turns the step off with one line; any other value is shadow', async () => {
  const dir = tmp();
  const file = path.join(dir, 'storyboard.json');
  fs.writeFileSync(file, '{"m1":true}');
  const logs = [];
  assert.equal(await shadowVisualQc(sbFixture(), { file, log: (m) => logs.push(m), env: { VISUAL_QC: ' OFF ' } }), null);
  assert.deepEqual(logs, ['[visual-qc] off']);
  assert.equal(fs.readFileSync(file, 'utf8'), '{"m1":true}');
  const on = await shadowVisualQc(sbFixture(), { file, log: () => {}, env: { VISUAL_QC: 'enforce' } });
  assert.equal(on.storyboard.qc.mode, 'shadow', 'no enforce mode in this step');
});

test('QC3: the shadow floor is STOCK_RELEVANCE_FLOOR when on, else VISUAL_QC_FLOOR, else 1', async () => {
  const at = async (env) => (await shadowVisualQc(sbFixture(), { log: () => {}, env })).storyboard.qc.floor;
  assert.equal(await at({}), 1);
  assert.equal(await at({ VISUAL_QC_FLOOR: '2' }), 2);
  assert.equal(await at({ STOCK_RELEVANCE_FLOOR: '3', VISUAL_QC_FLOOR: '2' }), 3);
  assert.equal(await at({ STOCK_RELEVANCE_FLOOR: 'on' }), 1);
});

// ---------------------------------------------------------------- offline end to end (QC18): the storybook lane on a fixture
test('QC14/QC18: offline end to end — real files, M1 then QC: the doc is untouched and rebuilds byte for byte, the findings are real', { skip: !HAVE_FFMPEG && 'no ffmpeg here' }, async () => {
  const pub = tmp();
  const work = tmp();
  const meta = { story_structure: { doc_render: 'storybook' }, doc_presentation: { style: 'landscape-quote', on_screen: 'held-line' } };
  const pres = docPresentation(meta, { label: 'Brand Name' });
  const beats = buildStorybookBeats(QQ, { followLine: `Follow ${pres.brand} for more.`, docLayouts: pres.docLayouts, hasChapters: true, heldLine: true, quoteOnly: false, footageAvoid: pres.footageAvoid });
  const durs = beats.filter((b) => String(b.text || '').trim()).map((b) => ({ i: b.i, ms: 900 + 290 * String(b.text).split(/\s+/).length, words: [] }));
  const { totalMs } = timeBeats(beats, durs, (i) => `lf-audio/demo/audio/beat-${String(i).padStart(2, '0')}.mp3`);
  // the lane's media, as renderStorybookVisuals assigns it, with the source records the fetchers now return
  const sources = new Map();
  const rec = (rel, id, over = {}) => sources.set(rel, { provider: 'pexels', id: String(id), author: `Author ${id}`, author_url: `https://www.pexels.com/@a${id}`, page_url: `https://www.pexels.com/photo/${id}/`, download_url: `https://images.pexels.com/${id}`, licence: 'Pexels License', text: 'quiet library books reading', query: 'library books', duration: 4, ...over });
  const splits = beats.filter((b) => b.layout === 'split');
  assert.ok(splits.length >= 8);
  const pool = [];
  for (const [k, b] of splits.entries()) {
    if (k === 2) { b.photo = pool[0]; continue; } // a pool reuse: the same file again
    b.photo = `lf-photos/demo/p-${b.i}.jpg`;
    pool.push(b.photo);
    // split 3 and split 6 are one picture fetched twice under two ids (M0's snow-hands photo in Parts 03 and 05)
    await photo(path.join(pub, b.photo), k === 3 || k === 6 ? 101 : 200 + k, k === 6 ? 900 : 640, k === 6 ? 1350 : 960);
    rec(b.photo, 500 + k, k === 1 ? { text: 'Nike shoes on a track' } : k === 4 ? { author: '' } : {});
  }
  beats[0].broll = 'lf-photos/demo/hero-broll-display.mp4';
  clip(path.join(pub, beats[0].broll));
  rec(beats[0].broll, 900, { text: 'red screen test pattern', query: 'library books' });
  planStoryDirectives(beats);
  planEntityDirectives(beats);
  const doc = buildStorybookDoc({ title: QQ.title, presentation: pres, beats, totalMs, music: null, progressParts: (QQ.chapters || []).length });
  const docJson = JSON.stringify(doc, null, 2);
  // a 30-day ledger in which one shot clip already appeared
  const root = tmp();
  const lf = ledgerFile(root, 'demo');
  recordUsage(lf, { scenes: [{ id: 'S04', visual: { kind: 'stock_photo' }, asset: { provider: 'pexels', id: sources.get(splits[7].photo).id, file: 'old.jpg', licence: 'Pexels License' } }] }, { videoId: 'oldVid', now: Date.now() - 3 * 86400000, log: () => {} });

  const file = path.join(work, 'storyboard.json');
  const logs = [];
  const sb = shadowStoryboard(() => storyboardFromStorybook(doc, { pres, slug: 'demo', hashOf: assetHasher(pub) }), { props: doc, toProps: toStorybookDoc, file, log: (m) => logs.push(m) });
  assert.ok(sb);
  const out = await shadowVisualQc(sb, { file, publicDir: pub, sources, ledgerFile: lf, log: (m) => logs.push(m), env: {} });
  assert.ok(out, logs.join('\n'));
  // the render input is untouched
  assert.equal(JSON.stringify(doc, null, 2), docJson, 'the doc object is not changed');
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(validateStoryboard(saved), []);
  assert.equal(JSON.stringify(toStorybookDoc(saved), null, 2), docJson, 'the resolved storyboard still rebuilds the doc byte for byte');
  // one storyboard line, one QC line, one credits line
  assert.equal(logs.length, 3, logs.join('\n'));
  assert.match(logs[0], /^\[storyboard\] v1: /);
  assert.match(logs[1], /^\[visual-qc\] shadow: \d+ scenes, \d+ stock, \d+ fallbacks would apply \(\d+%\), [1-9]\d* duplicates/);
  assert.match(logs[2], /^\[visual-qc\] credits \(shadow — not in the description\): Footage and photos: Author 900, /);
  // the findings are the real ones
  const by = (c) => out.findings.filter((f) => f.check === c);
  assert.ok(by('duplicate').some((f) => /the same file as/.test(f.message)), 'the pool reuse');
  assert.ok(by('duplicate').some((f) => /looks the same as/.test(f.message)), JSON.stringify(by('duplicate')));
  assert.equal(by('duplicate').length, 2, 'the pool reuse and the twin, nothing else');
  assert.ok(by('brand').some((f) => /nike/.test(f.message)));
  assert.ok(by('provenance').some((f) => /missing author/.test(f.message)));
  assert.ok(by('relevance').some((f) => f.message.includes('hero-broll')), 'the hero clip shares no word with its search');
  assert.ok(by('single_shot').some((f) => f.message.includes('hero-broll') && f.cuts_s.includes(2)), JSON.stringify(by('single_shot')));
  assert.ok(by('repeat_30d').some((f) => /oldVid/.test(f.message)));
  assert.ok(saved.scenes.filter((s) => s.asset.file).every((s) => s.asset.phash && s.asset.sha256), 'every stock picture is hashed both ways');
  assert.equal(saved.qc.summary.duplicates, by('duplicate').length);
});

// ---------------------------------------------------------------- the wiring (QC14, QC18, QC13)
const fnOf = (src, start, end) => src.slice(src.indexOf(start), src.indexOf(end));
test('QC14: the storybook lane runs QC after M1 and before the render, inside a try, loaded dynamically', () => {
  const fn = fnOf(DEEPDIVE, 'async function renderStorybookVisuals(', '// ---------- SHIP TAIL');
  const write = fn.indexOf('fs.writeFileSync(jsonPath, JSON.stringify(doc, null, 2));');
  const m1 = fn.indexOf("await import('./lib/storyboard.mjs')");
  const qc = fn.indexOf("await import('./lib/visual-qc-shadow.mjs')");
  const render = fn.indexOf("spawnSync('npx', ['remotion', 'browser', 'ensure']");
  assert.ok(write > 0 && m1 > write && qc > m1 && qc < render, 'doc written -> storyboard -> visual QC -> render');
  const block = fn.slice(m1, render);
  assert.match(block, /sb = sbm\.shadowStoryboard\(/);
  assert.match(block, /try \{[\s\S]*await import\('\.\/lib\/visual-qc-shadow\.mjs'\)[\s\S]*await vq\.shadowVisualQc\(sb, \{ file: path\.join\(work, 'storyboard\.json'\), publicDir: PUB, sources: assetSources, ledgerFile: au\.ledgerFile\(HERE, slug\), log: console\.log \}\)[\s\S]*\} catch \(e\) \{ console\.log\(`\[visual-qc\] skipped: /);
  assert.doesNotMatch(DEEPDIVE, /^import[^\n]*visual-qc/m);
  // the render reads the doc file written before; nothing between rewrites it
  assert.equal((fn.slice(write + 10, render).match(/writeFileSync\(jsonPath/g) || []).length, 0);
});

test('QC18: the storybook lane remembers the source of every file it fetched (photos, opening clip/photo, shot clips)', () => {
  const fn = fnOf(DEEPDIVE, 'async function renderStorybookVisuals(', '// ---------- SHIP TAIL');
  assert.match(fn, /const assetSources = new Map\(\);/);
  const sets = fn.match(/assetSources\.set\(/g) || [];
  assert.ok(sets.length >= 4, `${sets.length} places record a source`);
  assert.match(fn, /if \(rel\) \{ pool\.push\(rel\); beat\.photo = rel; if \(r\.source\) assetSources\.set\(rel, r\.source\); \}/);
  assert.match(fn, /heroBeat\.broll = path\.relative\(PUB, r\.file\)\.split\(path\.sep\)\.join\('\/'\);\s*if \(r\.source\) assetSources\.set\(heroBeat\.broll, r\.source\);/);
  assert.match(fn, /heroBeat\.photo = path\.relative\(PUB, r\.file\)\.split\(path\.sep\)\.join\('\/'\);\s*if \(r\.source\) assetSources\.set\(heroBeat\.photo, r\.source\);/);
  assert.match(fn, /const r = await fetchBestBroll\(\{ \.\.\.o, pexelsKey: process\.env\.PEXELS_API_KEY, pixabayKey: process\.env\.PIXABAY_API_KEY, avoid: pres\.footageAvoid \}\);\s*if \(r && r\.source\) assetSources\.set\(path\.relative\(PUB, r\.file\)\.split\(path\.sep\)\.join\('\/'\), r\.source\);\s*return r;/);
});

test('QC14: the editorial deck lane runs the same QC after M1, before the render, inside a try', () => {
  const write = EPISODE.indexOf('fs.writeFileSync(jsonPath, JSON.stringify(deckProps));');
  const qc = EPISODE.indexOf("await import('./visual-qc-shadow.mjs')");
  const render = EPISODE.indexOf("spawnSync('npx', ['remotion', 'browser', 'ensure']");
  assert.ok(write > 0 && qc > write && qc < render);
  const block = EPISODE.slice(write, render);
  assert.match(block, /sb = sbm\.shadowStoryboard\(/);
  assert.match(block, /try \{[\s\S]*await import\('\.\/visual-qc-shadow\.mjs'\)[\s\S]*await vq\.shadowVisualQc\(sb, \{ file: path\.join\(workDir, 'storyboard\.json'\), publicDir: PUB, log \}\)[\s\S]*\} catch \(e\) \{ log\(`\[visual-qc\] skipped: /);
  assert.doesNotMatch(EPISODE, /^import[^\n]*visual-qc/m);
});

test('QC13: the credits are only logged — no description code reads them', () => {
  for (const [name, src] of [['yt-deepdive.mjs', DEEPDIVE], ['lib/diagram-episode.mjs', EPISODE], ['channel-pipeline.mjs', read('../channel-pipeline.mjs')], ['lib/doc-packaging.mjs', read('../lib/doc-packaging.mjs')]]) {
    assert.doesNotMatch(src, /qc\.credits|credits\.text|creditsFor/, name);
  }
});
