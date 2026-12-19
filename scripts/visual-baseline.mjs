#!/usr/bin/env node
// M0 visual baseline — READ-ONLY measurement of downloaded long-video artifacts
// (spec docs/superpowers/specs/2026-12-19-visual-storytelling-m0-baseline.md, B1–B3, B8).
//
//   node scripts/visual-baseline.mjs --in <artifacts dir> --out <output dir> [--only <folder>] [--jobs 2]
//
// <artifacts dir> holds one folder per run, named "<slug>-<runId>", as written by
// `gh run download <run> -n lf[-clean]-<slug> -n lf-srt-<slug> -n lf-meta-<slug> -D <slug>-<runId>`.
// Writes stills, a 30-second opening clip and <folder>/video.json per video, plus manifest.json.
// Nothing is uploaded, nothing touches Neon, and the output must stay OUTSIDE git (frames are large).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { resolveBinary } from '../lib/ffmpeg.mjs';
import { parseSrt, parseSceneScores, cutsFromScores, hashBoundaries, mergeCuts, parseFreezes, shotsFromCuts, narrationFor, pickSample, phash, isFlat, findRepeats, shotStats } from '../lib/visual-baseline.mjs';

const FFMPEG = resolveBinary('ffmpeg');
const FFPROBE = resolveBinary('ffprobe');
const FREEZE = 'n=0.003:d=4';  // "static stretch" = 4 s with no visible change (spec: Words used)
const GRAY_FPS = 2;            // 32×32 grayscale frames kept for hashing

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };

function run(bin, args, { capture = 'stderr', cwd } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { windowsHide: true, cwd });
    let out = ''; let err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(capture === 'stdout' ? out : err) : reject(new Error(`${path.basename(bin)} exited ${code}: ${err.slice(-400)}`))));
  });
}

function findFiles(dir) {
  const all = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else all.push(p); } };
  walk(dir);
  const mp4 = all.filter((f) => f.endsWith('.mp4'));
  return {
    analysis: mp4.find((f) => path.basename(f).startsWith('lf-clean-')) || mp4[0],
    viewer: mp4.find((f) => !path.basename(f).startsWith('lf-clean-')) || mp4[0],
    srt: all.find((f) => f.endsWith('.srt')),
    meta: all.find((f) => /lf-meta-.*\.json$/.test(f)),
  };
}

const t = (n) => Math.max(0, n).toFixed(3);

async function still(video, at, file) {
  await run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', t(at), '-i', video, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '5', file]);
}

async function analyse(folder, inDir, outDir) {
  const src = path.join(inDir, folder);
  const f = findFiles(src);
  if (!f.analysis) throw new Error(`${folder}: no mp4`);
  const [, slug, runId] = folder.match(/^(.*)-(\d+)$/) || [];
  const dest = path.join(outDir, folder);
  fs.mkdirSync(dest, { recursive: true });

  const durationS = +(await run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f.analysis], { capture: 'stdout' })).trim();
  // one decode pass: every frame's scene score (to a file — relative path, run in `dest`), freezes, 32×32 gray frames
  const log = await run(FFMPEG, ['-hide_banner', '-nostats', '-y', '-i', path.resolve(f.analysis), '-filter_complex',
    `[0:v]fps=10,scale=320:-2,split=3[a][b][c];[a]select='gte(scene\\,0)',metadata=print:key=lavfi.scene_score:file=scores.txt[sa];[b]freezedetect=${FREEZE}[fb];[c]fps=${GRAY_FPS},scale=32:32:flags=area,format=gray[gc]`,
    '-map', '[sa]', '-f', 'null', '-', '-map', '[fb]', '-f', 'null', '-', '-map', '[gc]', '-f', 'rawvideo', 'gray32.raw'], { cwd: dest });
  const gray = fs.readFileSync(path.join(dest, 'gray32.raw'));
  fs.rmSync(path.join(dest, 'gray32.raw'));
  const scores = parseSceneScores(fs.readFileSync(path.join(dest, 'scores.txt'), 'utf8'));
  fs.rmSync(path.join(dest, 'scores.txt'));
  const nFrames = Math.floor(gray.length / 1024);
  const frameAt = (sec) => { const k = Math.min(nFrames - 1, Math.max(0, Math.round(sec * GRAY_FPS))); return new Uint8Array(gray.buffer, gray.byteOffset + k * 1024, 1024); };
  const frames = Array.from({ length: nFrames }, (_, k) => ({ t: k / GRAY_FPS, hash: phash(new Uint8Array(gray.buffer, gray.byteOffset + k * 1024, 1024)) }));
  const scoreCuts = cutsFromScores(scores);
  const fadeCuts = hashBoundaries(frames);
  const sorted = scores.map((x) => x[1]).sort((a, b) => a - b);
  const pick = (q) => (sorted.length ? +sorted[Math.floor((sorted.length - 1) * q)].toFixed(4) : null);

  const cues = f.srt ? parseSrt(fs.readFileSync(f.srt, 'utf8')) : [];
  const freezes = parseFreezes(log, durationS);
  const shots = shotsFromCuts(mergeCuts(scoreCuts, fadeCuts), durationS).map((s) => {
    const px = frameAt((s.start + s.end) / 2);
    return { ...s, start: +s.start.toFixed(3), end: +s.end.toFixed(3), hash: phash(px), flat: isFlat(px), narration: narrationFor(s, cues) };
  });

  const sample = pickSample(shots, { seed: folder, later: 8 });
  for (const s of sample) {
    const a = s.start + 0.25; const b = (s.start + s.end) / 2; const c = Math.max(a, s.end - 0.25);
    s.stills = [`shot${s.i}-a.jpg`, `shot${s.i}-b.jpg`, `shot${s.i}-c.jpg`];
    await still(f.analysis, a, path.join(dest, s.stills[0]));
    await still(f.analysis, b, path.join(dest, s.stills[1]));
    await still(f.analysis, c, path.join(dest, s.stills[2]));
  }
  // the opening as viewers saw it (with captions when the captioned render exists)
  await run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', '0', '-t', '30', '-i', f.viewer, '-vf', 'scale=-2:480',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', path.join(dest, 'hook.mp4')]);

  const meta = f.meta ? JSON.parse(fs.readFileSync(f.meta, 'utf8')) : {};
  const video = {
    id: folder, slug, runId, title: meta.title || null,
    analysedFile: path.basename(f.analysis), viewerFile: path.basename(f.viewer),
    durationS: +durationS.toFixed(2), srtCues: cues.length, srtEndS: cues.length ? cues[cues.length - 1].endMs / 1000 : null,
    stats: shotStats(shots, freezes, durationS), freezes, shots,
    // kept for offline calibration of the cut detectors (plan M2/M7): score spread, how many cuts each detector
    // gave, and the 2 fps hash series
    detect: { scoreP50: pick(0.5), scoreP90: pick(0.9), scoreP99: pick(0.99), scoreMax: pick(1), scoreCuts: scoreCuts.length, fadeCuts: fadeCuts.length, fadeOnly: shots.length - 1 - scoreCuts.length },
    frameHashes: { fps: GRAY_FPS, hashes: frames.map((x) => x.hash) },
    sample: sample.map(({ i, start, end, hook, stills, narration }) => ({ i, start, end, hook, stills, narration })),
  };
  fs.writeFileSync(path.join(dest, 'video.json'), JSON.stringify(video, null, 1));
  return video;
}

async function main() {
  const inDir = arg('in'); const outDir = arg('out');
  if (!inDir || !outDir) { console.error('usage: --in <artifacts dir> --out <output dir> [--only <folder>] [--jobs 2]'); process.exit(2); }
  const only = arg('only');
  const folders = fs.readdirSync(inDir).filter((d) => fs.statSync(path.join(inDir, d)).isDirectory() && (!only || d === only)).sort();
  const jobs = +arg('jobs', 2);
  const videos = [];
  const queue = [...folders];
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (queue.length) {
      const folder = queue.shift();
      const t0 = Date.now();
      try { const v = await analyse(folder, inDir, outDir); videos.push(v); console.log(`✓ ${folder}: ${v.stats.shots} shots, ${v.sample.length} sampled, ${((Date.now() - t0) / 1000).toFixed(0)} s`); }
      catch (e) { console.error(`✗ ${folder}: ${e.message}`); }
    }
  }));
  // repeats per channel, across all of that channel's analysed videos (B3)
  const bySlug = {};
  for (const v of videos) (bySlug[v.slug] ||= []).push(v);
  const repeats = {};
  for (const [slug, vs] of Object.entries(bySlug)) {
    const items = vs.flatMap((v) => v.shots.map((s) => ({ video: v.id, i: s.i, hash: s.hash, flat: s.flat })));
    const r = findRepeats(items);
    const strip = (p) => ({ a: `${p.a.video}#${p.a.i}`, b: `${p.b.video}#${p.b.i}`, d: p.d });
    repeats[slug] = { within: r.within.map(strip), across: r.across.map(strip) };
  }
  const manifest = { createdAt: new Date().toISOString(), videos: videos.map(({ shots, freezes, ...rest }) => rest).sort((a, b) => a.id.localeCompare(b.id)), repeats };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1));
  console.log(`manifest: ${videos.length} videos, ${manifest.videos.reduce((n, v) => n + v.sample.length, 0)} shots to label → ${path.join(outDir, 'manifest.json')}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
