#!/usr/bin/env node
// Proof for docs/superpowers/specs/2026-12-24-storybook-single-render.md (SR9, SR10): render a generated storybook
// fixture both ways — today's two DocV2 passes and the single path (clean + caption strip + composite) — through the
// SAME lib/storybook-single-render.mjs the doc lane uses, time every step and frame-compare the results.
// No AI provider, no stock API, no upload: the script is tests/fixtures/qq-quote-only-script.json, the look is the
// red-flags-explained template (captions on, as The Money Rulebook renders), photos are the repo's thumbnails/photos,
// the voice is a generated tone with fake word timings.
//
//   node scripts/storybook-single-render-proof.mjs [--frames 480] [--out <dir>] [--keep]
// Writes <out>/summary.json and prints it. Needs explainer/node_modules (Remotion) and ffmpeg/ffprobe.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolveBinary } from '../lib/ffmpeg.mjs';
import { docPresentation, buildStorybookBeats, timeBeats, buildStorybookDoc, planStoryDirectives, planEntityDirectives } from '../lib/doc-storybook.mjs';
import { renderStorybookPair, CAPTION_STRIP, captionStripArgs } from '../lib/storybook-single-render.mjs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const EXPL = path.join(ROOT, 'explainer');
const PUB = path.join(EXPL, 'public');
const FF = resolveBinary('ffmpeg');
const FP = resolveBinary('ffprobe');
const IS_WIN = process.platform === 'win32';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const FRAMES = Number(arg('--frames', '480'));
const OUT = path.resolve(arg('--out', path.join(ROOT, 'demos', 'sr-proof')));
const KEEP = process.argv.includes('--keep');
const SLUG = 'sr-proof';

const sh = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
const must = (r, what) => { if (r.status !== 0) throw new Error(`${what} failed: ${String(r.stderr || '').slice(-600)}`); return r; };

// ---- fixture ----
function buildFixture() {
  const audioDir = path.join(PUB, 'lf-audio', SLUG, 'audio');
  const photoDir = path.join(PUB, 'lf-photos', SLUG);
  fs.rmSync(path.join(PUB, 'lf-audio', SLUG), { recursive: true, force: true });
  fs.rmSync(photoDir, { recursive: true, force: true });
  fs.mkdirSync(audioDir, { recursive: true });
  fs.mkdirSync(photoDir, { recursive: true });
  const script = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'qq-quote-only-script.json'), 'utf8'));
  const pres = docPresentation(REGISTRY_META['red-flags-explained'], { label: 'The Money Rulebook' });
  const beats = buildStorybookBeats(script, {
    followLine: `Follow ${pres.brand} for more.`, docLayouts: pres.docLayouts, hasChapters: true,
    heldLine: pres.onScreen === 'held-line', quoteOnly: pres.textCards === 'quote_only', footageAvoid: pres.footageAvoid,
    photoSearches: pres.photoSearches === true, photoAvoid: pres.photoAvoid,
  });
  // the voice: a tone per spoken beat, 0.34 s per word (Edge-like pace), WordBoundary-shaped timings
  const durs = [];
  for (const b of beats) {
    const words = String(b.text || '').split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    const sec = Math.max(1, words.length * 0.34);
    durs.push({ i: b.i, ms: Math.round(sec * 1000), words: words.map((w, k) => ({ w, s: k * 0.34, d: 0.3 })) });
    const f = path.join(audioDir, `beat-${String(b.i).padStart(2, '0')}.mp3`);
    must(sh(FF, ['-y', '-v', 'error', '-f', 'lavfi', '-i', `sine=frequency=${180 + (b.i % 7) * 20}:duration=${sec.toFixed(2)}`, '-c:a', 'libmp3lame', '-b:a', '96k', f]), 'tone');
  }
  const audioFor = (i) => {
    const rel = `lf-audio/${SLUG}/audio/beat-${String(i).padStart(2, '0')}.mp3`;
    const abs = path.join(PUB, rel);
    return fs.existsSync(abs) && fs.statSync(abs).size > 2048 ? rel : null;
  };
  const { totalMs } = timeBeats(beats, durs, audioFor);
  const photos = fs.readdirSync(path.join(ROOT, 'thumbnails', 'photos')).filter((f) => f.endsWith('.jpg')).sort();
  let k = 0;
  for (const b of beats) {
    if (b.layout !== 'split') continue;
    const dst = path.join(photoDir, `p-${b.i}.jpg`);
    fs.copyFileSync(path.join(ROOT, 'thumbnails', 'photos', photos[k++ % photos.length]), dst);
    b.photo = path.relative(PUB, dst).split(path.sep).join('/');
  }
  const hero = beats.find((x) => x.i === 0 && x.layout === 'hero');
  if (hero) { // a moving b-roll clip for the hook (OffthreadVideo decode cost, as in production)
    const clip = path.join(photoDir, 'hero-broll.mp4');
    must(sh(FF, ['-y', '-v', 'error', '-loop', '1', '-i', path.join(ROOT, 'thumbnails', 'photos', photos[0]), '-t', '10',
      '-vf', 'scale=2400:-2,zoompan=z=\'min(zoom+0.0015,1.3)\':d=240:s=1920x1080:fps=24', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', clip]), 'hero clip');
    hero.broll = path.relative(PUB, clip).split(path.sep).join('/');
  }
  planStoryDirectives(beats);
  planEntityDirectives(beats);
  const musicRel = `lf-audio/${SLUG}/music.mp3`;
  fs.copyFileSync(path.join(PUB, 'music.mp3'), path.join(PUB, musicRel));
  const doc = buildStorybookDoc({ title: script.title, presentation: pres, beats, totalMs, music: musicRel, progressParts: (script.chapters || []).length });
  const jsonPath = path.join(PUB, `lf-${SLUG}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(doc, null, 2));
  return { doc, jsonPath, frames: Math.ceil((totalMs / 1000) * doc.fps) };
}

const probe = (file) => {
  const p = sh(FP, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file]);
  const s = parseFloat(String(p.stdout || '').trim());
  return Number.isFinite(s) ? s : null;
};

function metric(a, b, filter, kind) {
  const pre = filter ? `[0:v]${filter}[a];[1:v]${filter}[b];[a][b]` : '[0:v][1:v]';
  const r = sh(FF, ['-hide_banner', '-i', a, '-i', b, '-lavfi', `${pre}${kind}`, '-f', 'null', '-']);
  const txt = String(r.stderr || '');
  const m = kind === 'ssim' ? txt.match(/SSIM .*All:([\d.]+)/) : txt.match(/PSNR .*average:([\d.inf]+)/);
  return m ? (m[1] === 'inf' ? Infinity : Number(m[1])) : null;
}
const framemd5 = (f) => String(sh(FF, ['-v', 'error', '-i', f, '-map', '0:v', '-f', 'framemd5', '-']).stdout || '').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(',').pop().trim());

async function runPath(name, on, ctx) {
  const dir = path.join(OUT, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const timings = [];
  const lines = [];
  const npx = (args) => {
    const t = Date.now();
    const r = spawnSync('npx', [...args, `--frames=0-${ctx.frames - 1}`, '--log=error'], { cwd: EXPL, stdio: 'inherit', shell: IS_WIN });
    timings.push({ step: `${args[3]} ${path.basename(args[4])}`, sec: (Date.now() - t) / 1000, status: r.status });
    return r;
  };
  const ffmpeg = (args) => {
    const t = Date.now();
    const r = spawnSync(FF, args, { stdio: 'inherit' });
    timings.push({ step: 'ffmpeg composite', sec: (Date.now() - t) / 1000, status: r.status });
    return r;
  };
  const res = await renderStorybookPair({
    doc: ctx.doc, jsonPath: ctx.jsonPath, cleanJson: path.join(PUB, `lf-${SLUG}-clean.json`),
    final: path.join(dir, 'episode.mp4'), clean: path.join(dir, 'episode-clean.mp4'), strip: path.join(dir, 'captions-strip.mov'),
    shortsSource: 'clips', on, npx, ffmpeg, probe, log: (s) => { lines.push(s); console.log(s); },
  });
  return { dir, res, timings, total: timings.reduce((a, x) => a + x.sec, 0), lines };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const fx = buildFixture();
  const frames = Math.min(FRAMES, fx.frames);
  console.log(`[proof] fixture: ${fx.doc.beats.length} beats, ${fx.frames} frames in the full episode; rendering frames 0-${frames - 1}`);
  const ensure = spawnSync('npx', ['remotion', 'browser', 'ensure'], { cwd: EXPL, stdio: 'inherit', shell: IS_WIN });
  if (ensure.status !== 0) throw new Error('remotion browser ensure failed');
  const ctx = { ...fx, frames };
  const today = await runPath('today', false, ctx);
  const single = await runPath('single', true, ctx);
  if (single.res.path !== 'single') throw new Error(`single path did not run: ${single.res.path} (${single.res.reason})`);

  // the strip page has no footage: how does it scale with more browser tabs? (timing only, output discarded)
  const stripConc = {};
  for (const conc of String(arg('--strip-conc', '2,4')).split(',').map(Number).filter((n) => n > 0)) {
    const out = path.join(OUT, `strip-c${conc}.mov`);
    const t0 = Date.now();
    const r = spawnSync('npx', [...captionStripArgs({ out, props: ctx.jsonPath, conc, port: 3496 }), `--frames=0-${frames - 1}`, '--log=error'], { cwd: EXPL, stdio: 'inherit', shell: IS_WIN });
    stripConc[`c${conc}`] = r.status === 0 ? +((Date.now() - t0) / 1000).toFixed(1) : `failed (${r.status})`;
    fs.rmSync(out, { force: true });
  }
  // idea check (timing only): the strip rendered AT THE SAME TIME as the footage pass — wall clock of both together
  let parallel = null;
  if (!process.argv.includes('--no-parallel')) {
    const go = (args) => new Promise((res) => spawn('npx', [...args, `--frames=0-${frames - 1}`, '--log=error'], { cwd: EXPL, stdio: 'inherit', shell: IS_WIN }).on('close', res));
    const outC = path.join(OUT, 'par-clean.mp4'), outS = path.join(OUT, 'par-strip.mov');
    const t0 = Date.now();
    const codes = await Promise.all([
      go(['remotion', 'render', 'remotion/index.ts', 'DocV2', outC, `--props=${path.join(PUB, `lf-${SLUG}-clean.json`)}`, '--concurrency=2', '--timeout=300000', '--port=3497']),
      go(captionStripArgs({ out: outS, props: ctx.jsonPath, conc: 2, port: 3498 })),
    ]);
    parallel = { wall_sec: +((Date.now() - t0) / 1000).toFixed(1), codes };
    for (const f of [outC, outS]) fs.rmSync(f, { force: true });
  }
  const tE = path.join(today.dir, 'episode.mp4'), sE = path.join(single.dir, 'episode.mp4');
  const tC = path.join(today.dir, 'episode-clean.mp4'), sC = path.join(single.dir, 'episode-clean.mp4');
  const strip = `crop=1920:${CAPTION_STRIP.height}:0:${CAPTION_STRIP.top}`;
  const above = `crop=1920:${CAPTION_STRIP.top}:0:0`;
  const m5a = framemd5(tC), m5b = framemd5(sC);
  const compare = {
    episode_vs_today: { ssim: metric(sE, tE, null, 'ssim'), psnr: metric(sE, tE, null, 'psnr') },
    episode_vs_today_caption_strip: { ssim: metric(sE, tE, strip, 'ssim'), psnr: metric(sE, tE, strip, 'psnr') },
    episode_vs_today_above_strip: { ssim: metric(sE, tE, above, 'ssim'), psnr: metric(sE, tE, above, 'psnr') },
    // sanity: how different the strip is WITH vs WITHOUT captions (the metric must see captions)
    today_captioned_vs_clean_caption_strip: { ssim: metric(tE, tC, strip, 'ssim'), psnr: metric(tE, tC, strip, 'psnr') },
    clean_frames_identical: `${m5a.filter((h, i) => h === m5b[i]).length}/${Math.max(m5a.length, m5b.length)}`,
  };
  const sec = (r, re) => r.timings.filter((x) => re.test(x.step)).reduce((a, x) => a + x.sec, 0);
  const t = { today_captioned: sec(today, /^DocV2 episode\.mp4/), today_clean: sec(today, /^DocV2 episode-clean/), today_total: today.total,
    single_clean: sec(single, /^DocV2 episode-clean/), single_strip: sec(single, /^DocV2Captions/), single_composite: sec(single, /composite/), single_total: single.total };
  // extrapolation: the strip and composite scale with frames (seconds per frame here x a real episode's frames,
  // fixed start-up included, so on the safe side); the footage pass they replace is the measured CI pass
  // (~32 min for 12-13k frames, QQ 19/20 Dec job logs)
  const EP = 12500;
  const perEp = (x) => +((x / frames) * EP / 60).toFixed(1);
  const extrap = { episode_frames: EP, footage_pass_min_ci: 32, strip_min_est: perEp(t.single_strip), composite_min_est: perEp(t.single_composite) };
  extrap.saved_min_per_episode_est = +(32 - extrap.strip_min_est - extrap.composite_min_est).toFixed(1);
  const sizes = Object.fromEntries([tE, sE, tC, sC].map((f) => [path.relative(OUT, f).split(path.sep).join('/'), fs.statSync(f).size]));
  const summary = { frames, fps: fx.doc.fps, seconds_rendered: +(frames / fx.doc.fps).toFixed(2), timings_sec: Object.fromEntries(Object.entries(t).map(([k, v]) => [k, +v.toFixed(1)])),
    steps: { today: today.timings, single: single.timings }, path_lines: { today: today.lines.filter((l) => l.includes('render path')), single: single.lines.filter((l) => l.includes('render path')) },
    strip_concurrency_sec: stripConc, clean_and_strip_in_parallel: parallel, compare, sizes, extrapolation: extrap, platform: `${process.platform} ${process.arch}`, cpus: (await import('node:os')).cpus().length };
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  if (!KEEP) {
    fs.rmSync(path.join(PUB, 'lf-audio', SLUG), { recursive: true, force: true });
    fs.rmSync(path.join(PUB, 'lf-photos', SLUG), { recursive: true, force: true });
  }
}

main().catch((e) => { console.error(`[proof] FAILED: ${e.stack || e}`); process.exit(1); });
