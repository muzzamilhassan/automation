// M2 visual QC, shadow (docs/superpowers/specs/2026-12-23-m2-visual-qc-shadow.md, docs/qa/m2-visual-qc-shadow-qa.md):
// the pure checks over a resolved storyboard. Offline: no network, no stock API, no database, no model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  QC_VERSION, HAMMING_SAME, ALLOWED_LICENCES, BRAND_WORDS, hamming, phashFromGray, parseScdet, singleShotWindow, brandHit,
  placements, assetKey, creditsFor, runVisualQc, summaryLine,
} from '../lib/visual-qc.mjs';
import { validateStoryboard } from '../lib/storyboard.mjs';

const clone = (x) => JSON.parse(JSON.stringify(x));
const NOW = Date.parse('2026-12-23T12:00:00Z');

/** One storybook scene in M1's shape. `file` null = a drawn card. */
function scene(i, { file = null, kind, layout = 'split', ms = 4000, start, purpose = null, fallback = null, request } = {}) {
  const k = kind || (file ? (/\.mp4$/.test(file) ? 'stock_video' : 'stock_photo') : 'text_card');
  return {
    id: `S${String(i + 1).padStart(2, '0')}`, family: 'storybook', chapter: 1, section: 'body', lines: [i], narration: `line ${i}`,
    purpose,
    visual: { intent: null, kind: k, fallback_kinds: [], scene_type: layout, subject: null, must_show: [], composition: null, motion: null, payload: { i, layout, text: `line ${i}`, ...(file ? { [k === 'stock_video' ? 'broll' : 'photo']: file } : {}) } },
    onscreen_text: null, cues: [], transition: null,
    timing: { est_ms: null, start_ms: start ?? i * ms, end_ms: (start ?? i * ms) + ms },
    evidence: { fact_ids: [], requires_authentic: false, ai_allowed: false },
    asset: file
      ? { provider: 'stock', id: null, url: null, file, licence: null, credit: null, provenance: null, sha256: null, phash: null, request: request || null }
      : { provider: 'template', id: null, url: null, file: null, licence: 'own', credit: null, provenance: 'drawn by the template', sha256: null, phash: null, request: null },
    qc: { gates: null, text_match: null, judge: null, novelty: null, score: null, decision: null, fallback_used: fallback },
  };
}
const board = (scenes) => ({ version: 1, family: 'storybook', mode: 'shadow', slug: 'demo', render: { props: 'DocV2', title: 'T', presentation: {}, music: null, progress_parts: 1, total_ms: scenes.length * 4000 }, scenes });
/** A complete, allowed source record. */
const src = (id, over = {}) => ({ provider: 'pexels', id: String(id), author: `Author ${id}`, author_url: `https://www.pexels.com/@a${id}`, page_url: `https://www.pexels.com/photo/x-${id}/`, download_url: `https://images.pexels.com/${id}.jpg`, licence: 'Pexels License', text: 'ocean waves at sunset', query: 'ocean waves', ...over });
const findings = (out, check) => out.findings.filter((f) => f.check === check);

// ---------------------------------------------------------------- QC1/QC2: never throws, never changes its input
test('QC1: rubbish in gives a result, never a throw', () => {
  for (const bad of [undefined, null, 0, 'x', [], {}, { scenes: null }, { scenes: [null, 1, 'x', {}] }, board([{ id: 'S01' }])]) {
    const out = runVisualQc(bad, { sources: { get() { throw new Error('boom'); } } });
    assert.ok(out && typeof out === 'object', String(bad));
    assert.ok(out.summary && typeof out.summary.scenes === 'number');
    assert.ok(Array.isArray(out.findings));
  }
});

test('QC1: a check that fails on one scene is a qc_error finding there, and the other scenes are still checked', () => {
  const sb = board([scene(0, { file: 'lf-photos/demo/p-0.jpg' }), scene(1, { file: 'lf-photos/demo/p-1.jpg' })]);
  const sources = { 'lf-photos/demo/p-0.jpg': src(1), 'lf-photos/demo/p-1.jpg': null };
  Object.defineProperty(sources, 'lf-photos/demo/p-1.jpg', { get() { throw new Error('a broken record'); } });
  const out = runVisualQc(sb, { sources, now: NOW });
  assert.equal(out.storyboard.scenes[0].qc.decision, 'accept');
  assert.ok(out.findings.some((f) => f.scene === 'S02' && f.check === 'qc_error'), JSON.stringify(out.findings));
});

test('QC2: the input is not changed and every payload is byte-identical', () => {
  const sb = board([scene(0, { file: 'lf-photos/demo/p-0.jpg' }), scene(1, { file: 'lf-photos/demo/p-0.jpg', start: 9000 }), scene(2)]);
  const before = JSON.stringify(sb);
  const out = runVisualQc(sb, { sources: { 'lf-photos/demo/p-0.jpg': src(1) }, now: NOW });
  assert.equal(JSON.stringify(sb), before);
  assert.notEqual(out.storyboard, sb);
  out.storyboard.scenes.forEach((s, i) => assert.equal(JSON.stringify(s.visual.payload), JSON.stringify(sb.scenes[i].visual.payload)));
});

// ---------------------------------------------------------------- QC3: relevance
test('QC3: a stock picture that shares no search word is a relevance reject; an on-topic one passes', () => {
  const sb = board([scene(0, { file: 'a.jpg' }), scene(1, { file: 'b.jpg' })]);
  const out = runVisualQc(sb, { sources: { 'a.jpg': src(1, { text: 'city traffic at night' }), 'b.jpg': src(2) }, now: NOW });
  const [a, b] = out.storyboard.scenes;
  assert.equal(a.qc.gates.relevance, 'fail');
  assert.equal(a.qc.text_match, 0);
  assert.equal(a.qc.decision, 'reject');
  assert.equal(b.qc.gates.relevance, 'pass');
  assert.equal(b.qc.text_match, 1);
  assert.equal(findings(out, 'relevance').length, 1);
  assert.match(findings(out, 'relevance')[0].message, /ocean waves/);
});

test('QC3: unknown search or words is "unknown", never a reject; the floor follows step 1 (never more than the search has)', () => {
  const sb = board([scene(0, { file: 'a.jpg' }), scene(1, { file: 'b.jpg' }), scene(2, { file: 'c.jpg' })]);
  const out = runVisualQc(sb, { sources: { 'a.jpg': src(1, { text: '' }), 'b.jpg': src(2, { query: '' }), 'c.jpg': src(3, { query: 'ocean storm', text: 'ocean calm' }) }, floor: 2, now: NOW });
  assert.equal(out.storyboard.scenes[0].qc.gates.relevance, 'unknown');
  assert.equal(out.storyboard.scenes[1].qc.gates.relevance, 'unknown');
  assert.equal(out.storyboard.scenes[2].qc.gates.relevance, 'fail', 'floor 2 on a 2-word search, 1 found');
  const one = runVisualQc(sb, { sources: { 'c.jpg': src(3, { query: 'ocean storm', text: 'ocean calm' }) }, floor: 1, now: NOW });
  assert.equal(one.storyboard.scenes[2].qc.gates.relevance, 'pass');
  const ai = runVisualQc(board([scene(0, { file: 'a.jpg' })]), { sources: { 'a.jpg': src(1, { query: 'AI', text: 'robot' }) }, now: NOW });
  assert.equal(ai.storyboard.scenes[0].qc.gates.relevance, 'pass', '"AI" has no scorable word: floor 0');
});

test('QC3: the search falls back to the scene\'s recorded request when the source record has none', () => {
  const sb = board([scene(0, { file: 'a.jpg', request: { photo_query: 'ocean waves' } })]);
  const out = runVisualQc(sb, { sources: { 'a.jpg': src(1, { query: undefined, text: 'desert' }) }, now: NOW });
  assert.equal(out.storyboard.scenes[0].qc.gates.relevance, 'fail');
});

// ---------------------------------------------------------------- QC4: licence and provenance
test('QC4: each missing provenance field, and a licence off the allow-list, is a provenance reject naming it', () => {
  assert.deepEqual(ALLOWED_LICENCES, ['Pexels License', 'Pixabay Content License']);
  for (const field of ['provider', 'id', 'author', 'page_url', 'licence']) {
    const out = runVisualQc(board([scene(0, { file: 'a.jpg' })]), { sources: { 'a.jpg': src(1, { [field]: '' }) }, now: NOW });
    const f = findings(out, 'provenance');
    assert.equal(f.length, 1, field);
    assert.match(f[0].message, new RegExp(field === 'page_url' ? 'page' : field));
    assert.equal(out.storyboard.scenes[0].qc.gates.licence, 'fail');
  }
  const wrong = runVisualQc(board([scene(0, { file: 'a.jpg' })]), { sources: { 'a.jpg': src(1, { licence: 'CC BY-SA 4.0' }) }, now: NOW });
  assert.match(findings(wrong, 'provenance')[0].message, /CC BY-SA 4\.0/);
  const none = runVisualQc(board([scene(0, { file: 'a.jpg' })]), { sources: {}, now: NOW });
  assert.match(findings(none, 'provenance')[0].message, /no source record/);
});

test('QC4: a template-drawn picture passes every gate and is not counted as stock', () => {
  const out = runVisualQc(board([scene(0), scene(1)]), { now: NOW });
  for (const s of out.storyboard.scenes) {
    assert.equal(s.qc.decision, null);
    assert.equal(s.qc.novelty, null);
    assert.deepEqual(Object.values(s.qc.gates).filter((g) => g !== 'n/a'), []);
  }
  assert.equal(out.summary.stock_scenes, 0);
  assert.equal(out.findings.length, 0);
});

test('QC4: the asset fields are filled from the source record (provider, id, page url, licence, credit, provenance)', () => {
  const out = runVisualQc(board([scene(0, { file: 'a.jpg' })]), { sources: { 'a.jpg': src(7) }, now: NOW });
  const a = out.storyboard.scenes[0].asset;
  assert.equal(a.provider, 'pexels');
  assert.equal(a.id, '7');
  assert.equal(a.url, 'https://www.pexels.com/photo/x-7/');
  assert.equal(a.licence, 'Pexels License');
  assert.equal(a.credit, 'Author 7 (Pexels)');
  assert.match(a.provenance, /pexels:7/);
  assert.equal(a.file, 'a.jpg');
});

// ---------------------------------------------------------------- QC5: duplicates in the episode
test('QC5: placements — consecutive scenes with the same file are one use', () => {
  const S = [scene(0, { file: 'shot-1.mp4' }), scene(1, { file: 'shot-1.mp4' }), scene(2, { file: 'shot-1.mp4' }), scene(3), scene(4, { file: 'shot-1.mp4' })];
  const p = placements(S);
  assert.deepEqual(p.map((x) => x.scenes), [[0, 1, 2], [4]]);
});

test('QC5: the same photo twice by file (a pool reuse) is a duplicate on the later placement only', () => {
  const sb = board([scene(0, { file: 'p-1.jpg' }), scene(1, { file: 'p-2.jpg' }), scene(2, { file: 'p-1.jpg' })]);
  const out = runVisualQc(sb, { sources: { 'p-1.jpg': src(1), 'p-2.jpg': src(2) }, now: NOW });
  assert.equal(out.summary.duplicates, 1);
  const d = findings(out, 'duplicate');
  assert.equal(d[0].scene, 'S03');
  assert.match(d[0].message, /S01/);
  assert.equal(out.storyboard.scenes[0].qc.gates.repeat, 'pass');
  assert.equal(out.storyboard.scenes[2].qc.gates.repeat, 'fail');
  assert.equal(out.storyboard.scenes[2].qc.novelty, 0);
});

test('QC5: the same provider id in two files, the same bytes under two names, and a near-identical look are duplicates', () => {
  const S = [scene(0, { file: 'p-1.jpg' }), scene(1, { file: 'p-3.jpg' }), scene(2, { file: 'p-5.jpg' }), scene(3, { file: 'p-7.jpg' })];
  S[2].asset.sha256 = 'a'.repeat(64); S[3].asset.sha256 = 'a'.repeat(64);
  const sources = { 'p-1.jpg': src(10), 'p-3.jpg': src(10), 'p-5.jpg': src(11), 'p-7.jpg': src(12) };
  const byKey = runVisualQc(board(S), { sources, now: NOW });
  assert.deepEqual(findings(byKey, 'duplicate').map((f) => f.scene), ['S02', 'S04']);
  // M0's real repeat: the same snow-hands photo in Parts 03 and 05 — two downloads, two ids, one picture (pHash)
  const T = [scene(0, { file: 'part-03.jpg' }), scene(1, { file: 'other.jpg' }), scene(2, { file: 'part-05.jpg' })];
  const measures = { 'part-03.jpg': { phash: 'f0f0f0f0f0f0f0f0' }, 'other.jpg': { phash: '0f0f0f0f0f0f0f0f' }, 'part-05.jpg': { phash: 'f0f0f0f0f0f0f0f3' } };
  const look = runVisualQc(board(T), { sources: { 'part-03.jpg': src(20), 'other.jpg': src(21), 'part-05.jpg': src(22, { provider: 'pixabay', licence: 'Pixabay Content License' }) }, measures, now: NOW });
  const d = findings(look, 'duplicate');
  assert.equal(d.length, 1);
  assert.equal(d[0].scene, 'S03');
  assert.match(d[0].message, /looks the same as S01/);
  assert.equal(look.storyboard.scenes[2].asset.phash, 'f0f0f0f0f0f0f0f3');
});

test('QC5: a declared callback may show the same picture again', () => {
  const sb = board([scene(0, { file: 'p-1.jpg' }), scene(1), scene(2, { file: 'p-1.jpg', purpose: 'callback' })]);
  const out = runVisualQc(sb, { sources: { 'p-1.jpg': src(1) }, now: NOW });
  assert.equal(out.summary.duplicates, 0);
});

test('QC5: hamming distance and the threshold', () => {
  assert.equal(HAMMING_SAME, 8);
  assert.equal(hamming('0000000000000000', '0000000000000000'), 0);
  assert.equal(hamming('0000000000000000', 'ffffffffffffffff'), 64);
  assert.equal(hamming('0000000000000000', '000000000000000f'), 4);
  assert.equal(hamming(null, '0000000000000000'), null);
  assert.equal(hamming('zz', '00'), null);
});

test('QC5: phashFromGray is stable, 16 hex characters, and tells different pictures apart', () => {
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const grad = Array.from({ length: 1024 }, () => Math.floor(rnd() * 256)); // a "photo": every frequency present
  const gradNoisy = grad.map((v, k) => Math.max(0, Math.min(255, v + ((k * 7) % 5) - 2))); // the same, re-encoded
  const checker = Array.from({ length: 1024 }, (_, k) => ((Math.floor(k / 32) >> 2) + ((k % 32) >> 2)) % 2 ? 255 : 0);
  const a = phashFromGray(grad);
  assert.match(a, /^[0-9a-f]{16}$/);
  assert.equal(phashFromGray(grad), a);
  assert.ok(hamming(a, phashFromGray(gradNoisy)) <= HAMMING_SAME);
  assert.ok(hamming(a, phashFromGray(checker)) > HAMMING_SAME);
  assert.equal(phashFromGray([1, 2, 3]), null);
});

test('QC5: assetKey prefers provider:id, then the bytes, then the file', () => {
  assert.equal(assetKey({ provider: 'pexels', id: '5', sha256: 'b'.repeat(64), file: 'x' }), 'pexels:5');
  assert.equal(assetKey({ provider: 'stock', id: null, sha256: 'b'.repeat(64), file: 'x' }), `sha256:${'b'.repeat(64)}`);
  assert.equal(assetKey({ provider: 'stock', file: 'x' }), 'file:x');
  assert.equal(assetKey({ provider: 'template' }), null);
});

// ---------------------------------------------------------------- QC6: brand words
test('QC6: brand and watermark words are whole words, any case', () => {
  assert.equal(brandHit('Nike running shoes'), 'nike');
  assert.equal(brandHit('pineapple, fruit'), null);
  assert.equal(brandHit('apple, fruit, red'), null, 'ambiguous words are not on the list');
  assert.equal(brandHit('company logo, blue'), 'logo');
  assert.equal(brandHit('iPhone screen'), 'iphone');
  assert.equal(brandHit('coca-cola bottle'), 'coca-cola');
  assert.equal(brandHit(''), null);
  assert.ok(BRAND_WORDS.includes('watermark') && !BRAND_WORDS.includes('apple') && !BRAND_WORDS.includes('amazon'));
  const out = runVisualQc(board([scene(0, { file: 'a.mp4' })]), { sources: { 'a.mp4': src(1, { text: 'ocean waves, Starbucks cup' }) }, now: NOW });
  assert.equal(out.storyboard.scenes[0].qc.gates.brand, 'fail');
  assert.match(findings(out, 'brand')[0].message, /starbucks/);
});

// ---------------------------------------------------------------- QC7: anachronism (step 1's check, reused)
test('QC7: a modern vehicle in a caravan scene is an anachronism reject', () => {
  const sb = board([scene(0, { file: 'a.mp4' }), scene(1, { file: 'b.mp4' })]);
  const out = runVisualQc(sb, { sources: { 'a.mp4': src(1, { query: 'silk caravans on the steppe', text: 'car, dirt road, steppe' }), 'b.mp4': src(2, { query: 'silk caravans on the steppe', text: 'camel, caravan, steppe, desert' }) }, now: NOW });
  assert.equal(out.storyboard.scenes[0].qc.gates.anachronism, 'fail');
  assert.equal(out.storyboard.scenes[1].qc.gates.anachronism, 'pass');
  assert.equal(findings(out, 'anachronism').length, 1);
});

// ---------------------------------------------------------------- QC8: single-shot (scdet), report only
test('QC8: parseScdet reads ffmpeg\'s scene-cut lines', () => {
  const err = [
    'Input #0, mov,mp4 ...',
    '[Parsed_scdet_1 @ 000001c22f8b3b00] lavfi.scd.score: 27.568, lavfi.scd.time: 2',
    '[Parsed_scdet_1 @ 000001c22f8b3b00] lavfi.scd.score: 31.1, lavfi.scd.time: 7.4',
    'frame=  120 fps=0.0 q=-0.0 Lsize=N/A',
  ].join('\n');
  assert.deepEqual(parseScdet(err), [2, 7.4]);
  assert.deepEqual(parseScdet(''), []);
  assert.deepEqual(parseScdet(null), []);
});

test('QC8: singleShotWindow is the longest stretch without a cut', () => {
  assert.deepEqual(singleShotWindow([2, 7.4], 10), { start_s: 2, end_s: 7.4 });
  assert.deepEqual(singleShotWindow([], 10), { start_s: 0, end_s: 10 });
  assert.deepEqual(singleShotWindow([9], 10), { start_s: 0, end_s: 9 });
});

test('QC8: a clip with a cut inside its time on screen is a single_shot warning with the cut times — never a reject', () => {
  const S = [scene(0, { file: 's.mp4', ms: 5000 }), scene(1, { file: 's.mp4', ms: 5000 }), scene(2, { file: 't.mp4', ms: 3000, start: 10000 })];
  const sources = { 's.mp4': src(1, { duration: 20 }), 't.mp4': src(2, { duration: 20 }) };
  const measures = { 's.mp4': { cuts: [6.5, 15] }, 't.mp4': { cuts: [8] } };
  const out = runVisualQc(board(S), { sources, measures, now: NOW });
  const f = findings(out, 'single_shot');
  assert.equal(f.length, 1, 'the cut at 15 s of s.mp4 is past its 10 s on screen; t.mp4 cuts at 8 s, after its 3 s');
  assert.equal(f[0].scene, 'S01');
  assert.equal(f[0].severity, 'warn');
  assert.deepEqual(f[0].cuts_s, [6.5]);
  assert.deepEqual(f[0].window, { start_s: 0, end_s: 6.5 });
  assert.equal(out.storyboard.scenes[0].qc.gates.single_shot, 'warn');
  assert.equal(out.storyboard.scenes[0].qc.decision, 'accept');
  assert.equal(out.storyboard.scenes[2].qc.gates.single_shot, 'pass');
  assert.equal(out.summary.multi_shot, 1);
});

test('QC8: a clip on screen longer than its source loops — noted on the finding', () => {
  const out = runVisualQc(board([scene(0, { file: 's.mp4', ms: 30000 })]), { sources: { 's.mp4': src(1, { duration: 12 }) }, measures: { 's.mp4': { cuts: [4] } }, now: NOW });
  assert.match(findings(out, 'single_shot')[0].message, /loops/);
});

// ---------------------------------------------------------------- QC9: 30-day repeats
test('QC9: a picture in the channel ledger within 30 days is a repeat_30d warning; 31 days ago is not', () => {
  const S = [scene(0, { file: 'a.jpg' }), scene(1, { file: 'b.jpg' }), scene(2, { file: 'c.jpg' })];
  S[2].asset.sha256 = 'c'.repeat(64);
  const sources = { 'a.jpg': src(1), 'b.jpg': src(2), 'c.jpg': src(3) };
  const ledger = [
    { date: '2026-12-10', video_id: 'vid10', key: 'pexels:1', sha256: null, phash: null, kind: 'stock_photo' },
    { date: '2026-11-22', video_id: 'vidOld', key: 'pexels:2', sha256: null, phash: null, kind: 'stock_photo' },
    { date: '2026-12-20', video_id: 'vid20', key: 'pixabay:99', sha256: 'c'.repeat(64), phash: null, kind: 'stock_photo' },
  ];
  const out = runVisualQc(board(S), { sources, ledger, now: NOW });
  const f = findings(out, 'repeat_30d');
  assert.deepEqual(f.map((x) => x.scene), ['S01', 'S03']);
  assert.match(f[0].message, /2026-12-10.*vid10/);
  assert.equal(out.storyboard.scenes[0].qc.decision, 'accept', 'a warning, not a reject');
  assert.equal(out.storyboard.scenes[0].qc.novelty, 0);
  assert.equal(out.summary.repeats_30d, 2);
  assert.equal(out.summary.cross_video_reuse_pct, 67);
  const phash = runVisualQc(board([scene(0, { file: 'a.jpg' })]), { sources: { 'a.jpg': src(50) }, measures: { 'a.jpg': { phash: '00000000000000ff' } }, ledger: [{ date: '2026-12-22', video_id: 'v', key: 'pexels:49', phash: '00000000000000f0' }], now: NOW });
  assert.equal(findings(phash, 'repeat_30d').length, 1);
});

// ---------------------------------------------------------------- QC10/QC11: the qc fields and the summary
test('QC10: each scene keeps M1\'s qc keys, and the resolved storyboard still passes M1\'s validator', () => {
  const sb = board([scene(0, { file: 'a.jpg' }), scene(1, { file: 'a.jpg' }), scene(2, { fallback: 'stock_photo→text_card (no photo found)' })]);
  assert.deepEqual(validateStoryboard(sb), []);
  const out = runVisualQc(sb, { sources: { 'a.jpg': src(1) }, now: NOW });
  assert.deepEqual(validateStoryboard(out.storyboard), []);
  for (const s of out.storyboard.scenes) {
    for (const k of ['gates', 'text_match', 'judge', 'novelty', 'score', 'decision', 'fallback_used', 'findings']) assert.ok(k in s.qc, `${s.id} ${k}`);
    assert.deepEqual(Object.keys(s.qc.gates).sort(), ['anachronism', 'brand', 'licence', 'relevance', 'repeat', 'single_shot']);
  }
  assert.equal(out.storyboard.scenes[2].qc.fallback_used, 'stock_photo→text_card (no photo found)');
  assert.equal(out.storyboard.qc.version, QC_VERSION);
  assert.equal(out.storyboard.qc.mode, 'shadow');
});

test('QC11: the summary counts fallbacks applied and would-apply, the share, and states the exit numbers', () => {
  const S = [
    scene(0, { file: 'a.jpg' }), scene(1, { file: 'b.jpg' }), scene(2, { file: 'a.jpg' }), scene(3, { fallback: 'stock_photo→text_card (no photo found)' }),
    scene(4), scene(5), scene(6), scene(7), scene(8), scene(9),
  ];
  const out = runVisualQc(board(S), { sources: { 'a.jpg': src(1), 'b.jpg': src(2, { text: 'unrelated words' }) }, now: NOW });
  const s = out.summary;
  assert.equal(s.scenes, 10);
  assert.equal(s.stock_scenes, 3);
  assert.equal(s.fallbacks_applied, 1);
  assert.equal(s.fallbacks_would_apply, 2, 'b.jpg off-topic + the duplicate a.jpg');
  assert.equal(s.fallback_pct, 30);
  assert.equal(s.duplicates, 1);
  assert.equal(s.rejects.relevance, 1);
  assert.equal(s.rejects.duplicate, 1);
  assert.deepEqual(s.exit, { fallbacks_max_pct: 10, fallbacks_ok: false, duplicates_ok: false, pass: false });
  const line = summaryLine(s);
  assert.match(line, /^\[visual-qc\] shadow: 10 scenes, 3 stock, 3 fallbacks would apply \(30%\), 1 duplicates, 0 30-day repeats/);
  assert.match(line, /exit FAIL/);
  const clean = runVisualQc(board([scene(0, { file: 'a.jpg' }), scene(1)]), { sources: { 'a.jpg': src(1) }, now: NOW });
  assert.equal(clean.summary.exit.pass, true);
  assert.match(summaryLine(clean.summary), /exit PASS/);
});

// ---------------------------------------------------------------- QC12: credits
test('QC12: credits name each author once per site, in order of first appearance; unnamed assets are counted', () => {
  const S = [scene(0, { file: 'a.jpg' }), scene(1, { file: 'b.mp4' }), scene(2, { file: 'c.jpg' }), scene(3, { file: 'a.jpg', start: 20000 }), scene(4, { file: 'd.jpg' }), scene(5)];
  const sources = {
    'a.jpg': src(1, { author: 'Ana Lee' }),
    'b.mp4': src(2, { author: 'Cy Day', provider: 'pixabay', licence: 'Pixabay Content License' }),
    'c.jpg': src(3, { author: 'Bo Chen' }),
    'd.jpg': src(4, { author: '' }),
  };
  const out = runVisualQc(board(S), { sources, now: NOW });
  assert.equal(out.credits.text, 'Footage and photos: Ana Lee, Bo Chen (Pexels); Cy Day (Pixabay).');
  assert.equal(out.credits.unnamed, 1);
  assert.deepEqual(out.storyboard.qc.credits, out.credits);
  assert.deepEqual(creditsFor(out.storyboard), out.credits);
  const none = creditsFor(board([scene(0)]));
  assert.equal(none.text, '');
});

test('QC12: a long credits list is capped at 500 characters with "and N more"', () => {
  const S = Array.from({ length: 80 }, (_, i) => scene(i, { file: `p-${i}.jpg` }));
  const sources = Object.fromEntries(S.map((s, i) => [`p-${i}.jpg`, src(i, { author: `A Rather Long Photographer Name ${i}` })]));
  const c = runVisualQc(board(S), { sources, now: NOW }).credits;
  assert.ok(c.text.length <= 500, String(c.text.length));
  assert.match(c.text, /and \d+ more/);
});

// ---------------------------------------------------------------- QC21: pure
test('QC21: the pure module makes no network call, writes no file and names no channel', async () => {
  const fs = await import('node:fs');
  const srcText = fs.readFileSync(new URL('../lib/visual-qc.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(srcText, /fetch\(|writeFileSync|spawn|execFile|DATABASE_URL|pg\b/);
  assert.doesNotMatch(srcText, /money-rulebook|quotequarry|debt-free|investors-compass|yt-bot/);
  assert.equal(clone(runVisualQc(board([scene(0)]), {})).summary.scenes, 1);
});
