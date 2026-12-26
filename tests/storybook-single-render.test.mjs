// Storybook documentary: one footage render instead of two
// (docs/superpowers/specs/2026-12-24-storybook-single-render.md, QA docs/qa/storybook-single-render-qa.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  SWITCH_ENV, singleRenderOn, CAPTION_STRIP, docv2Args, captionStripArgs, compositeArgs, renderStorybookPair,
} from '../lib/storybook-single-render.mjs';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

// a work dir + the props files the real lane writes
function setup({ doc = { title: 'T', width: 1920, height: 1080, fps: 24, beats: [{ i: 0, words: [{ w: 'a', t0: 0, t1: 100 }] }], totalMs: 9000 } } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-single-'));
  const pub = path.join(dir, 'public');
  const work = path.join(dir, 'work');
  fs.mkdirSync(pub); fs.mkdirSync(work);
  const jsonPath = path.join(pub, 'lf-mr.json');
  fs.writeFileSync(jsonPath, JSON.stringify(doc, null, 2));
  return {
    dir, doc, jsonPath,
    cleanJson: path.join(pub, 'lf-mr-clean.json'),
    final: path.join(work, 'episode.mp4'),
    clean: path.join(work, 'episode-clean.mp4'),
    strip: path.join(work, 'captions-strip.mov'),
  };
}

// fake runners: record every call; a render "writes" its output file (the 5th arg) unless told to fail
function fakes({ fail = {}, seconds = {}, partial = false } = {}) {
  const calls = [];
  const ff = [];
  const lines = [];
  const npx = (args) => {
    calls.push(args);
    const out = args[4];
    const key = args[3] === 'DocV2Captions' ? 'strip' : String(out).endsWith('episode-clean.mp4') ? 'clean' : `final${args.find((a) => a.startsWith('--concurrency=')).slice(14)}`;
    if (fail[key]) { if (partial) fs.writeFileSync(out, 'partial'); return { status: 1 }; }
    fs.writeFileSync(out, 'x'.repeat(4096));
    return { status: 0 };
  };
  const ffmpeg = (args) => {
    ff.push(args);
    const out = args[args.length - 1];
    if (fail.composite) { fs.writeFileSync(out, 'partial'); return { status: 1 }; }
    fs.writeFileSync(out, 'x'.repeat(4096));
    return { status: 0 };
  };
  const probe = (f) => (path.basename(f) in seconds ? seconds[path.basename(f)] : 9);
  let t = 0;
  const now = () => (t += 60000); // every clock read = +1 min
  return { calls, ff, lines, npx, ffmpeg, probe, now, log: (s) => lines.push(s) };
}

const run = (s, f, extra = {}) => renderStorybookPair({
  doc: s.doc, jsonPath: s.jsonPath, cleanJson: s.cleanJson, final: s.final, clean: s.clean, strip: s.strip,
  shortsSource: 'clips', on: false, npx: f.npx, ffmpeg: f.ffmpeg, probe: f.probe, log: f.log, now: f.now, ...extra,
});

// today's two invocations, copied literally from yt-deepdive.mjs on origin/main (9ba0e23f) "render (SB-9)"
const todayCaptioned = (s, conc) => ['remotion', 'render', 'remotion/index.ts', 'DocV2', s.final, `--props=${s.jsonPath}`, `--concurrency=${conc}`, '--timeout=300000', '--port=3492'];
const todayClean = (s) => ['remotion', 'render', 'remotion/index.ts', 'DocV2', s.clean, `--props=${s.cleanJson}`, '--concurrency=2', '--timeout=300000', '--port=3494'];

// ---------------------------------------------------------------- SR1
test('SR1: the switch is off unless set; 1/on/true/all = every channel; a slug list = those channels', () => {
  assert.equal(SWITCH_ENV, 'STORYBOOK_SINGLE_RENDER');
  for (const v of [undefined, '', '0', 'off', 'false', 'no', 'yes please']) assert.equal(singleRenderOn('money-rulebook', { STORYBOOK_SINGLE_RENDER: v }), false, String(v));
  for (const v of ['1', 'on', 'true', 'all', ' ON ', 'True']) assert.equal(singleRenderOn('money-rulebook', { STORYBOOK_SINGLE_RENDER: v }), true, v);
  assert.equal(singleRenderOn('money-rulebook', { STORYBOOK_SINGLE_RENDER: 'money-rulebook' }), true);
  assert.equal(singleRenderOn('money-rulebook', { STORYBOOK_SINGLE_RENDER: 'quotequarry, money-rulebook' }), true);
  assert.equal(singleRenderOn('quotequarry', { STORYBOOK_SINGLE_RENDER: 'money-rulebook' }), false);
  assert.equal(singleRenderOn('money-rulebook', {}), false);
});

// ---------------------------------------------------------------- SR2
test('SR2: switch off — exactly today\'s two DocV2 commands, in order, with today\'s clean props', async () => {
  const s = setup(); const f = fakes();
  const res = await run(s, f);
  assert.deepEqual(f.calls, [todayCaptioned(s, 2), todayClean(s)]);
  assert.equal(f.ff.length, 0);
  assert.equal(fs.readFileSync(s.cleanJson, 'utf8'), JSON.stringify({ ...s.doc, captions: false }));
  assert.ok(f.lines.includes(`[storybook] caption-free copy for Shorts -> ${s.clean}`));
  assert.equal(res.path, 'two-pass');
  assert.equal(f.lines.filter((l) => l.startsWith('[storybook] render path:')).length, 1);
  assert.match(f.lines.find((l) => l.startsWith('[storybook] render path:')), /^\[storybook\] render path: two-pass \(switch off\) in \d+\.\d min$/);
});

test('SR2: switch off — the concurrency-1 retry and the fatal error stay as today', async () => {
  const s = setup(); const f = fakes({ fail: { final2: true } });
  await run(s, f);
  assert.deepEqual(f.calls, [todayCaptioned(s, 2), todayCaptioned(s, 1), todayClean(s)]);
  assert.ok(f.lines.includes('[storybook] render retry concurrency 1'));
  const s2 = setup(); const f2 = fakes({ fail: { final2: true, final1: true } });
  await assert.rejects(run(s2, f2), /storybook docv2 render failed/);
  assert.equal(f2.calls.length, 2);
});

test('SR2: switch off — a failed caption-free copy only warns, as today', async () => {
  const s = setup(); const f = fakes({ fail: { clean: true } });
  const res = await run(s, f);
  assert.deepEqual(f.calls, [todayCaptioned(s, 2), todayClean(s)]);
  assert.ok(f.lines.includes('[storybook] WARN caption-free copy failed — Shorts are cut from the captioned video'));
  assert.equal(res.path, 'two-pass');
});

// ---------------------------------------------------------------- SR6
test('SR6: quote-only props, a non-clips channel or a non-1920x1080 doc render once, as today, even with the switch on', async () => {
  for (const on of [false, true]) {
    const q = setup({ doc: { width: 1920, height: 1080, fps: 24, beats: [], totalMs: 1, captions: false } }); const fq = fakes();
    const rq = await run(q, fq, { on });
    assert.deepEqual(fq.calls, [todayCaptioned(q, 2)]);
    assert.ok(fq.lines.includes('[storybook] no captions burnt (quote-only) — Shorts are cut from episode.mp4, no caption-free copy needed'));
    assert.equal(rq.path, 'one-pass');
    assert.match(fq.lines.at(-1), /^\[storybook\] render path: one-pass \(no caption-free copy needed\) in \d+\.\d min$/);

    const g = setup(); const fg = fakes();
    await run(g, fg, { on, shortsSource: 'generated' });
    assert.deepEqual(fg.calls, [todayCaptioned(g, 2)]);
  }
  const v = setup({ doc: { width: 1080, height: 1920, fps: 24, beats: [], totalMs: 1 } }); const fv = fakes();
  const rv = await run(v, fv, { on: true });
  assert.deepEqual(fv.calls, [todayCaptioned(v, 2), todayClean(v)]);
  assert.equal(rv.path, 'two-pass');
});

// ---------------------------------------------------------------- SR3 / SR8
test('SR3: switch on — one footage pass (today\'s clean command), one caption strip, one composite; no captioned DocV2 pass', async () => {
  const s = setup(); const f = fakes();
  const res = await run(s, f, { on: true });
  assert.deepEqual(f.calls, [todayClean(s), captionStripArgs({ out: s.strip, props: s.jsonPath })]);
  assert.equal(fs.readFileSync(s.cleanJson, 'utf8'), JSON.stringify({ ...s.doc, captions: false }), 'the clean props are today\'s');
  assert.deepEqual(f.ff, [compositeArgs({ clean: s.clean, strip: s.strip, out: s.final })]);
  assert.equal(res.path, 'single');
  assert.ok(fs.existsSync(s.final) && fs.existsSync(s.clean));
  assert.equal(fs.existsSync(s.strip), false, 'SR8: the strip is deleted after the composite');
  assert.ok(f.lines.includes(`[storybook] caption-free copy for Shorts -> ${s.clean}`), 'SR8: same line as today');
  const pathLines = f.lines.filter((l) => l.startsWith('[storybook] render path:'));
  assert.equal(pathLines.length, 1);
  assert.match(pathLines[0], /^\[storybook\] render path: single \(clean \+ caption strip \+ composite\) in \d+\.\d min \(clean \d+\.\d, strip \d+\.\d, composite \d+\.\d\)$/);
});

test('SR3: the strip and composite commands', () => {
  assert.deepEqual(CAPTION_STRIP, { top: 720, height: 280 });
  assert.deepEqual(captionStripArgs({ out: 'o.mov', props: 'p.json' }), ['remotion', 'render', 'remotion/index.ts', 'DocV2Captions', 'o.mov', '--props=p.json',
    '--codec=prores', '--prores-profile=4444', '--pixel-format=yuva444p10le', '--image-format=png', '--muted', '--concurrency=4', '--timeout=300000', '--port=3495']);
  const c = compositeArgs({ clean: 'c.mp4', strip: 's.mov', out: 'e.mp4' });
  assert.deepEqual(c.slice(c.indexOf('-i'), c.indexOf('-i') + 4), ['-i', 'c.mp4', '-i', 's.mov']);
  assert.match(c[c.indexOf('-filter_complex') + 1], /\[0:v\]\[1:v\]overlay=x=0:y=720/);
  for (const [k, v] of [['-c:v', 'libx264'], ['-crf', '18'], ['-pix_fmt', 'yuv420p'], ['-c:a', 'copy'], ['-video_track_timescale', '90000']]) assert.equal(c[c.indexOf(k) + 1], v, k);
  assert.deepEqual(c.slice(c.indexOf('-map'), c.indexOf('-map') + 4), ['-map', '[v]', '-map', '0:a?']);
  assert.equal(c.at(-1), 'e.mp4');
  assert.deepEqual(docv2Args({ out: 'e.mp4', props: 'p.json', conc: 2, port: 3492 }), ['remotion', 'render', 'remotion/index.ts', 'DocV2', 'e.mp4', '--props=p.json', '--concurrency=2', '--timeout=300000', '--port=3492']);
});

// ---------------------------------------------------------------- SR5
test('SR5: strip render fails — today\'s captioned render runs, the good clean copy is kept and not re-rendered', async () => {
  const s = setup(); const f = fakes({ fail: { strip: true }, partial: true });
  const res = await run(s, f, { on: true });
  assert.deepEqual(f.calls, [todayClean(s), captionStripArgs({ out: s.strip, props: s.jsonPath }), todayCaptioned(s, 2)]);
  assert.equal(f.ff.length, 0);
  assert.equal(res.path, 'two-pass-fallback');
  assert.ok(fs.existsSync(s.clean));
  assert.equal(fs.existsSync(s.strip), false);
  assert.match(f.lines.at(-1), /^\[storybook\] render path: two-pass fallback \(caption strip render failed\) in \d+\.\d min$/);
});

test('SR5: composite fails — the partial episode.mp4 is deleted before the captioned render', async () => {
  const s = setup(); const f = fakes({ fail: { composite: true } });
  let sawPartial = null;
  const npx = (args) => { if (args[3] === 'DocV2' && args[4] === s.final) sawPartial = fs.existsSync(s.final); return f.npx(args); };
  const res = await run(s, { ...f, npx }, { on: true });
  assert.equal(sawPartial, false, 'no partial episode.mp4 when the fallback starts');
  assert.deepEqual(f.calls.at(-1), todayCaptioned(s, 2));
  assert.equal(res.path, 'two-pass-fallback');
  assert.match(f.lines.at(-1), /two-pass fallback \(composite failed\)/);
});

test('SR5: a composite whose length is off, or a strip shorter than the clean video, falls back', async () => {
  const s = setup(); const f = fakes({ seconds: { 'episode.mp4': 7 } });
  const res = await run(s, f, { on: true });
  assert.equal(res.path, 'two-pass-fallback');
  assert.deepEqual(f.calls.at(-1), todayCaptioned(s, 2));
  assert.match(f.lines.at(-1), /two-pass fallback \(composite length 7\.00 s ≠ clean 9\.00 s\)/);

  const s2 = setup(); const f2 = fakes({ seconds: { 'captions-strip.mov': 3 } });
  const r2 = await run(s2, f2, { on: true });
  assert.equal(r2.path, 'two-pass-fallback');
  assert.equal(f2.ff.length, 0, 'no composite with a short strip');
  assert.match(f2.lines.at(-1), /two-pass fallback \(caption strip length 3\.00 s ≠ clean 9\.00 s\)/);

  const s3 = setup(); const f3 = fakes({ seconds: { 'episode-clean.mp4': null } });
  const r3 = await run(s3, f3, { on: true });
  assert.equal(r3.path, 'two-pass-fallback');
});

test('SR5: the caption-free render fails — warns as today, removes the partial file, renders the captioned video, never tries the clean copy twice', async () => {
  const s = setup(); const f = fakes({ fail: { clean: true }, partial: true });
  const res = await run(s, f, { on: true });
  assert.deepEqual(f.calls, [todayClean(s), todayCaptioned(s, 2)]);
  assert.ok(f.lines.includes('[storybook] WARN caption-free copy failed — Shorts are cut from the captioned video'));
  assert.equal(fs.existsSync(s.clean), false, 'no half-written clean copy left for the clips lane');
  assert.equal(res.path, 'two-pass-fallback');
  assert.match(f.lines.at(-1), /two-pass fallback \(caption-free render failed\)/);
});

test('SR5: an exception in the new path falls back; the fallback\'s own failure stays fatal as today', async () => {
  const s = setup(); const f = fakes();
  const boom = (args) => { if (args[3] === 'DocV2Captions') throw new Error('spawn EPERM'); return f.npx(args); };
  const res = await run(s, { ...f, npx: boom }, { on: true });
  assert.equal(res.path, 'two-pass-fallback');
  assert.match(f.lines.at(-1), /two-pass fallback \(spawn EPERM\)/);

  const s2 = setup(); const f2 = fakes({ fail: { strip: true, final2: true, final1: true } });
  await assert.rejects(run(s2, f2, { on: true }), /storybook docv2 render failed/);
});

// ---------------------------------------------------------------- wiring (source checks)
test('wiring: yt-deepdive renders through renderStorybookPair with the channel switch, inside the SB-9 section', () => {
  const dd = read('../yt-deepdive.mjs');
  const sb9 = dd.slice(dd.indexOf('// render (SB-9)'), dd.indexOf('// SRT (SB-10)'));
  assert.match(sb9, /renderStorybookPair\(\{/);
  assert.match(sb9, /on: singleRenderOn\(slug\)/);
  assert.match(sb9, /shortsSource: b\.shortsSource/);
  assert.match(sb9, /cleanJson: path\.join\(PUB, `lf-\$\{slug\}-clean\.json`\)/);
  assert.match(sb9, /clean: path\.resolve\(work, 'episode-clean\.mp4'\)/);
  assert.match(sb9, /final,/);
  assert.match(sb9, /ffmpeg: \(args\) => spawnSync\(FF, args, \{ stdio: 'inherit' \}\)/);
  assert.equal((sb9.match(/'DocV2'/g) || []).length, 0, 'the DocV2 commands live in the lib only');
  // staging + clips lane still read the same file names (SR8)
  const pipe = read('../channel-pipeline.mjs');
  assert.match(pipe, /'episode-clean\.mp4'/);
  assert.match(pipe, /lf-clean-\$\{slug\}\.mp4/);
});

test('wiring: DocV2Captions draws only Captions with DocV2\'s gates; Root registers it with DocV2\'s frame count; the strip matches the lib', () => {
  const tsx = read('../explainer/remotion/longscenes2.tsx');
  const cap = tsx.slice(tsx.indexOf('export const DocV2Captions'));
  assert.match(cap, /const showCaptions = input\?\.captions !== false && doc\?\.captions !== false;/);
  assert.match(cap, /showCaptions && !b\.hold && b\.words && b\.words\.length/);
  assert.match(cap, /<Captions b=\{b\} ink=\{ink\.has\(b\.i\)\} \/>/);
  for (const other of ['ShotLayer', 'Furniture', 'BeatPop', '<Audio', 'Grain', 'background: T.bg']) assert.equal(cap.includes(other), false, other);
  assert.match(cap, /const from = Math\.round\(\(b\.startMs \/ 1000\) \* fps\);/);
  assert.match(cap, /const dur = Math\.max\(Math\.ceil\(\(b\.ms \/ 1000\) \* fps\), 2\);/);
  assert.match(tsx, new RegExp(`export const CAPTION_STRIP = \\{ top: ${CAPTION_STRIP.top}, height: ${CAPTION_STRIP.height} \\};`));
  // DocV2 itself unchanged: still draws Captions last in each beat
  assert.match(tsx, /\{showCaptions && !b\.hold && b\.words && b\.words\.length \? <Captions b=\{b\} ink=\{ink\.has\(b\.i\)\} \/> : null\}\r?\n\s+<\/Sequence>/);
  const root = read('../explainer/remotion/Root.tsx');
  assert.match(root, /id="DocV2Captions"[\s\S]{0,300}calculateMetadata=\{calculateDocV2CaptionsMetadata\}/);
  assert.match(root, /calculateDocV2CaptionsMetadata = \(\{ props \}: \{ props: any \}\) => \(\{ \.\.\.calculateDocV2Metadata\(\{ props \}\), width: 1920, height: CAPTION_STRIP\.height \}\)/);
});

test('wiring: the production workflow passes the repo variable (unset = empty = off)', () => {
  const wf = read('../.github/workflows/channel-autopilot.yml');
  assert.match(wf, /STORYBOOK_SINGLE_RENDER: \$\{\{ vars\.STORYBOOK_SINGLE_RENDER \}\}/);
});
