// Compass Drawings, making half (docs/superpowers/specs/2026-12-29-compass-drawings-template.md): voice → plan → one Manim film per part
// (manim/compass/film.py, separate processes) → joined with the voice, gold dust and quiet music → video. The long video and the Short.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { resolveBinary } from './ffmpeg.mjs';
import { diagramSrt } from './diagram-plan.mjs';
import { each, ffmpegPath, run, speakLines, voiceTrack } from './speech-render.mjs';
import { COMPASS, askCompass, compassFaults, compassJob, compassParts, compassThumbWords, compassTimeline, compassWords, finishedCompass, kindsOf, planCompass } from './compass-plan.mjs';
import { compassShortSays } from './compass-short.mjs';
import { compassBank } from './compass-write.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const HOME = path.join(ROOT, 'manim', 'compass');
const FONTS = { bold: path.join(HOME, 'fonts', 'CompassBold.ttf'), text: path.join(HOME, 'fonts', 'CompassText.ttf') };
const BRIAN = ['--engine', 'edge', '--voice', 'en-US-BrianMultilingualNeural', '--speed', '0.98', '--mood', 'warm'];
/** CD7: Brian at -2%, asked twice; then the channel's own voice, which reads on this machine. */
export function compassVoices(kit = {}) {
  const own = kit.voiceProfile?.engine === 'kokoro' && kit.voiceProfile.voice ? kit.voiceProfile : { voice: /^[a-z]{2}_[a-z]+$/.test(kit.voice || '') ? kit.voice : 'bm_george', speed: 1 };
  return [BRIAN, BRIAN, ['--engine', 'kokoro', '--voice', String(own.voice), '--speed', String(own.speed || 1), '--mood', 'warm']];
}

/** A program's words and its end; never throws. */
const talk = (cmd, args, { timeoutMs = 60000, started = () => {}, ...opts } = {}) => new Promise((resolve) => {
  const c = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opts }); let out = ''; let late = false; const add = (d) => { out = (out + d).slice(-60000); };
  const h = setTimeout(() => { late = true; c.kill('SIGKILL'); }, timeoutMs); started(c); c.stdout.on('data', add); c.stderr.on('data', add);
  c.on('error', (e) => { clearTimeout(h); resolve({ code: -1, out: `${out}\n${e.message}` }); }); c.on('close', (code) => { clearTimeout(h); resolve({ code: code ?? -1, out: late ? `${out}\nstopped after ${Math.round(timeoutMs / 60000)} min` : out }); });
});
const lastLines = (s, n = 4) => String(s).trim().split(/\r?\n/).filter((x) => x.trim()).slice(-n).join(' | ').slice(-500);
const seconds = async (file) => Number((await talk(resolveBinary('ffprobe'), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file])).out.trim());

export const manimPython = () => process.env.COMPASS_PYTHON || 'python';
/** CD9: said at once, before the voice and the AI are asked. */
export async function manimReady(python = manimPython()) {
  const r = await talk(python, ['-c', 'import manim; print(manim.__version__)'], { timeoutMs: 180000 });
  if (r.code !== 0) throw new Error(`compass: Manim is not installed for "${python}" (set COMPASS_PYTHON; manim/compass/requirements.txt): ${lastLines(r.out, 1)}`);
  return r.out.trim().split(/\s+/).pop();
}
/** Draws every part of the job as its own process with its own folder, a few at a time, each tried twice. → the files, in order. Throws when one fails twice (CD9). */
export async function drawParts(job, dir, { python = manimPython(), script = path.join(HOME, 'film.py'), atOnce = Math.max(1, Math.min(os.cpus().length - 1, 3)), timeoutMs = 45 * 60000, log = console.log } = {}) {
  const file = path.resolve(dir, 'compass-job.json'); fs.mkdirSync(job.out, { recursive: true }); fs.writeFileSync(file, JSON.stringify(job)); const live = new Set(); let stop = false;
  try {
    return await each(job.parts, atOnce, async (p) => {
      const out = path.join(job.out, `${p.key}.mp4`); let why = '';
      for (let turn = 1; turn <= 2 && !stop; turn++) {
        const t0 = Date.now(); const media = path.resolve(dir, 'compass-media', p.key); fs.rmSync(media, { recursive: true, force: true }); fs.mkdirSync(media, { recursive: true }); fs.rmSync(out, { force: true }); let me;
        const r = await talk(python, [script, file, p.key], { cwd: media, timeoutMs, env: { ...process.env, PYTHONIOENCODING: 'utf-8', FFMPEG_PATH: ffmpegPath() }, started: (c) => { me = c; live.add(c); } }); live.delete(me);
        for (const l of r.out.split(/\r?\n/)) if (/^\s*(LATE|WARN)\b/.test(l)) log(`[compass] ${p.key}: ${l.trim()}`);
        const len = r.code === 0 && fs.existsSync(out) ? await seconds(out) : NaN;
        if (Math.abs(len - p.dur) <= 0.12) { fs.rmSync(media, { recursive: true, force: true }); log(`[compass] ${p.key}: ${p.dur.toFixed(1)} s drawn in ${((Date.now() - t0) / 60000).toFixed(1)} min`); return out; }
        why = r.code !== 0 ? `exit ${r.code}: ${lastLines(r.out)}` : Number.isFinite(len) ? `it is ${len.toFixed(2)} s long, not ${p.dur.toFixed(2)}` : 'it left no film';
        if (!stop) log(`[compass] ${p.key} failed${turn === 1 ? ', once more' : ' twice'}: ${why}`);
      }
      stop = true; for (const c of live) c.kill('SIGKILL'); throw new Error(`compass: part ${p.key} could not be drawn, nothing is made: ${why}`);
    });
  } finally { fs.rmSync(file, { force: true }); }
}

/** 20 seconds of drifting gold dust that can run in a circle. */
export async function makeDust(out, { w = 960, h = 540, n = 600, specks = 46 } = {}) {
  let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; const tau = 2 * Math.PI;
  const P = Array.from({ length: specks }, () => ({ x: rnd() * w, y: rnd() * h, k: rnd() < 0.5 ? 1 : 2, s: 0.8 + rnd() * 0.9, a: 0.25 + rnd() * 0.35, ph: rnd() * tau }));
  const c = spawn(ffmpegPath(), ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${w}x${h}`, '-r', '30', '-i', '-', '-vf', "format=rgb24,lutrgb=r='val*0.91':g='val*0.757':b='val*0.353'", '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = ''; c.stderr.on('data', (d) => { err += d; }); c.stdin.on('error', () => {}); const done = new Promise((res, rej) => { c.on('error', rej); c.on('close', (code) => (code === 0 ? res() : rej(new Error(`compass dust: ${err.slice(-200)}`)))); }); done.catch(() => {});
  for (let i = 0; i < n && c.exitCode === null; i++) {
    const im = Buffer.alloc(w * h);
    for (const p of P) { const t = (tau * i) / n; const cy = (((p.y - (i / n) * h * p.k) % h) + h) % h; const cx = (p.x + 14 * Math.sin(p.ph + 2 * t) + w) % w; const g = p.a * (0.7 + 0.3 * Math.sin(p.ph + 6 * t)); for (let y = Math.floor(cy) - 6; y <= cy + 6; y++) for (let x = Math.floor(cx) - 6; x <= cx + 6; x++) if (x >= 0 && y >= 0 && x < w && y < h) { const v = im[y * w + x] + 255 * g * Math.exp(-((y - cy) ** 2 + (x - cx) ** 2) / (2 * p.s * p.s)); im[y * w + x] = Math.min(255, v); } }
    if (!c.stdin.write(im)) await Promise.race([new Promise((r) => c.stdin.once('drain', r)), done.catch(() => {})]);
  }
  c.stdin.end(); await done; return out;
}

/** → { lufs, peak } of a finished sound (EBU R128, true peak). */
export async function loudness(file) {
  const r = await talk(ffmpegPath(), ['-nostdin', '-nostats', '-hide_banner', '-i', file, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { timeoutMs: 10 * 60000 }); const end = r.out.slice(r.out.lastIndexOf('Summary:'));
  return { lufs: Number(/I:\s+(-?[\d.]+) LUFS/.exec(end)?.[1]), peak: Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(end)?.[1]) };
}
export const soundOk = (m) => m.lufs >= -16 && m.lufs <= -14 && m.peak < -1;
/** Voice and ducked music at -15 LUFS under -1 dBTP (CD7, CD8). alimiter needs level=0, or it raises the sound again after limiting. */
export async function mixSound({ voice, music = null, total, dir, log = () => {} }) {
  const mix = path.join(dir, 'compass-mix.wav'); const out = path.join(dir, 'compass-sound.m4a');
  const v = '[0:a]highpass=f=65,loudnorm=I=-15:TP=-1.5,aresample=48000'; const end = `[o]`;
  const fc = music ? `${v},asplit[vo][sc];[1:a]aresample=48000,loudnorm=I=-33:TP=-8,aresample=48000,afade=t=in:d=${Math.min(2, total / 10).toFixed(2)},afade=t=out:st=${Math.max(0, total - 4).toFixed(2)}:d=4[m];[m][sc]sidechaincompress=threshold=0.05:ratio=3:attack=40:release=500[md];[vo][md]amix=inputs=2:normalize=0:duration=first${end}` : `${v}${end}`;
  await run(['-i', voice, ...(music ? ['-stream_loop', '-1', '-i', music] : []), '-filter_complex', fc, '-map', '[o]', '-t', total.toFixed(3), '-ac', '2', '-c:a', 'pcm_f32le', mix]);
  let gain = 0; let m = await loudness(mix);
  for (let turn = 0; turn < 4; turn++) {
    if (!Number.isFinite(m.lufs)) throw new Error('compass: the sound is silent'); gain += -15 - m.lufs;
    await run(['-i', mix, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=${turn > 1 ? 0.7 : 0.8}:level=0`, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', out]); m = await loudness(out);
    if (soundOk(m)) { fs.rmSync(mix, { force: true }); log(`[compass] sound ${m.lufs} LUFS, true peak ${m.peak} dBTP`); return { file: out, ...m }; }
  }
  throw new Error(`compass: the sound ends at ${m.lufs} LUFS with a peak of ${m.peak} dBTP`);
}

/** Parts + dust + sound → the finished video. */
async function join({ films, sound, total, dir, out, width, height, fps }) {
  const dust = await makeDust(path.join(dir, 'compass-dust.mp4'), width < height ? { w: 540, h: 960 } : {}); const n = films.length;
  await run([...films.flatMap((f) => ['-i', f]), '-stream_loop', '-1', '-i', dust, '-i', sound, '-filter_complex',
    `${films.map((_, i) => `[${i}:v]`).join('')}concat=n=${n}:v=1:a=0,scale=${width}:${height},setsar=1,fps=${fps},format=gbrp[p];[${n}:v]scale=${width}:${height},setsar=1,fps=${fps},format=gbrp[d];[p][d]blend=all_mode=screen:shortest=1,format=yuv420p[v]`,
    '-map', '[v]', '-map', `${n + 1}:a`, '-t', total.toFixed(3), '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-maxrate', '14M', '-bufsize', '28M', '-c:a', 'copy', '-movflags', '+faststart', out], { timeout: 60 * 60000 });
  fs.rmSync(dust, { force: true }); return out;
}

async function speak({ parts, workDir, tall, kit, log, python = 'python', voiceRetryMs }) {
  const dir = path.join(workDir, 'compass-voice'); const bin = path.dirname(process.env.FFMPEG_PATH || ''); // the voice tool calls plain "ffmpeg"
  if (process.env.FFMPEG_PATH && !String(process.env.PATH).includes(bin)) process.env.PATH = `${bin}${path.delimiter}${process.env.PATH}`;
  const v = await speakLines({ says: parts.flatMap((p) => p.says), dir, kit, pres: {}, plans: compassVoices(kit), mood: 'warm', log, python, ...(voiceRetryMs !== undefined ? { retryMs: voiceRetryMs } : {}) });
  const time = compassTimeline(parts, v.durs, { tall }); const wav = path.join(workDir, 'compass-voice.wav'); await voiceTrack(time.lines, dir, time.total * 1000, wav); return { ...time, voice: v.voice, wav };
}
const checkedMusic = async (get) => { try { const m = await get(); return m?.file && fs.existsSync(m.file) ? m : null; } catch { return null; } };

/** Plan, drawings, sound and join: the same for both shapes. size: a smaller picture, only to try things. */
async function make({ parts, v, plan, id, brand, tall = false, title = '', music, workDir, name, size = {}, film = {}, log }) {
  const job = compassJob({ id, brand, fonts: FONTS, out: path.resolve(workDir, 'compass-parts'), parts, plan, tall, title, ...(tall ? { words: compassWords(v.lines) } : {}), ...size });
  const faults = compassFaults(plan.scenes); if (faults.length) log(`[compass] to improve: ${faults.slice(0, 6).join('; ')}`);
  fs.writeFileSync(path.join(workDir, 'compass-plan.json'), JSON.stringify({ total: v.total, voice: v.voice, music: music?.title || null, problems: plan.problems, faults, job }, null, 1));
  const films = await drawParts(job, workDir, { log, ...film }); const sound = await mixSound({ voice: v.wav, music: music?.file, total: v.total, dir: workDir, log });
  const out = await join({ films, sound: sound.file, total: v.total, dir: workDir, out: path.resolve(workDir, name), width: job.width, height: job.height, fps: job.fps });
  for (const f of ['compass-parts', 'compass-media', 'compass-voice.wav', 'compass-sound.m4a']) fs.rmSync(path.join(workDir, f), { recursive: true, force: true }); return out;
}
const stamp = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** The long video. Returns exactly what the doc lane ships (as renderDiagramEpisode does); throws on any failure (CD9). */
export async function renderCompassEpisode({ kit, script, pres = {}, call = null, pickMusic = async () => null, workDir, log = console.log, python, voiceRetryMs, gapMs = 6000, bank = null, size, film }) {
  const t0 = Date.now(); const took = () => `${((Date.now() - t0) / 60000).toFixed(1)} min`; const parts = compassParts(script); if (!parts.length) throw new Error('compass: the script has no sentences');
  if (!film) log(`[compass] Manim ${await manimReady()}`); fs.mkdirSync(workDir, { recursive: true }); const brand = (pres.brand || kit.label || '').toUpperCase();
  const ready = finishedCompass(parts, bank || await compassBank(), log);
  const [v, asked, music] = await Promise.all([speak({ parts, workDir, tall: false, kit, log, python, voiceRetryMs }), ready || askCompass(parts, { call, brand, log, gapMs }), checkedMusic(() => pickMusic(pres.musicMood, { own: false }))]);
  const plan = planCompass(parts, asked, v.lines, { trusted: Boolean(ready) }); if (plan.problems.length) log(`[compass] ${plan.problems.length} scenes changed: ${plan.problems.slice(0, 6).join('; ')}`);
  log(`[compass] voice ${v.voice}, ${(v.total / 60).toFixed(1)} min, ${plan.scenes.length} scenes ${JSON.stringify(kindsOf(plan.scenes))} (${took()})`);
  const final = await make({ parts, v, plan, id: 'compass', brand, music, workDir, name: 'episode.mp4', size, film, log });
  fs.writeFileSync(path.join(workDir, 'episode.srt'), diagramSrt(v.lines)); log(`[compass] ✅ episode.mp4: ${(v.total / 60).toFixed(1)} min made in ${took()}`);
  return { final, total: v.total, chapterLines: parts.map((p, i) => `${stamp(v.parts[i].at)} ${p.title}`), music, cleanupFiles: [], thumbPhotos: [], captionsBurnt: false };
}

/** The Short (CD13–CD15). → { file, total } ; throws on any failure. */
/** A Short that is only text is not this look: fewer drawings than this = a finished Short instead. */
export const SHORT_DRAWN = 3;
export const drawnScenes = (scenes) => scenes.filter((x) => !['words', 'big'].includes(x.kind)).length;
export async function renderCompassShort({ kit, script, pres = {}, call = null, music = null, workDir, log = console.log, python, voiceRetryMs, size, film }) {
  const t0 = Date.now(); const parts = [{ key: 'short', title: script.thumbHeadline, says: compassShortSays(script), number: null, card: null }]; if (!film) await manimReady(); fs.mkdirSync(workDir, { recursive: true });
  const brand = (pres.brand || kit.label || '').toUpperCase(); const v = await speak({ parts, workDir, tall: true, kit, log, python, voiceRetryMs });
  if (v.total < COMPASS.shortMin || v.total > COMPASS.shortMax) throw new Error(`compass: the Short is ${v.total.toFixed(1)}s (${COMPASS.shortMin} to ${COMPASS.shortMax} allowed)`);
  const own = (script.scenes || []).length > 0; const plan = planCompass(parts, own ? [script.scenes] : await askCompass(parts, { call, brand, log }), v.lines, { trusted: script.source === 'compass-bank', tall: true });
  if (plan.problems.length) log(`[compass] ${plan.problems.length} scenes changed: ${plan.problems.slice(0, 6).join('; ')}`); if (!own && drawnScenes(plan.scenes) < SHORT_DRAWN) throw Object.assign(new Error(`compass: only ${drawnScenes(plan.scenes)} drawings (${SHORT_DRAWN} needed)`), { code: 'NO_DRAWINGS' });
  log(`[compass] Short, voice ${v.voice}: ${v.total.toFixed(1)}s, ${JSON.stringify(kindsOf(plan.scenes))}`);
  const file = await make({ parts, v, plan, id: 'compass-short', brand, tall: true, title: script.thumbHeadline, music: await checkedMusic(() => music), workDir, name: 'compass-short.mp4', size, film, log });
  log(`[compass] ✅ compass-short.mp4: ${v.total.toFixed(1)}s made in ${((Date.now() - t0) / 60000).toFixed(1)} min`); return { file, total: v.total };
}

// ---------------------------------------------------------------- the thumbnail
const LINES = { falls: [[0, 430], [110, 330], [190, 375], [330, 170], [430, 250], [540, 190], [660, 420], [750, 370], [900, 600]], climbs: [[0, 560], [120, 470], [210, 515], [350, 350], [440, 420], [580, 250], [670, 330], [790, 130], [900, 60]] };
/** Navy, a thin gold frame, 2 to 5 big words and one drawn line that falls (red) or climbs (gold). → jpeg buffer, 1280x720. */
export async function renderCompassThumb(title, { text = '' } = {}) {
  const sharp = (await import('sharp')).default; const { rows, falls } = compassThumbWords(title, text); const W = 1280; const H = 720; const col = falls ? '#E2564D' : '#E8C15A';
  const pts = LINES[falls ? 'falls' : 'climbs'].map(([x, y]) => [560 + x * 0.68, 62 + y * 0.96]); const d = `M${pts.map((p) => p.join(',')).join(' L')}`; const [x1, y1] = pts.at(-1); const [x0, y0] = pts.at(-2); const a = Math.atan2(y1 - y0, x1 - x0); const tip = (k) => `${x1 + 62 * Math.cos(a + k)},${y1 + 62 * Math.sin(a + k)}`;
  const back = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="g" cx="50%" cy="42%" r="75%"><stop offset="0" stop-color="#1F3166"/><stop offset="1" stop-color="#080D20"/></radialGradient><linearGradient id="s" x1="0" x2="1"><stop offset="0" stop-color="#0A1128" stop-opacity=".92"/><stop offset=".52" stop-color="#0A1128" stop-opacity=".82"/><stop offset=".68" stop-color="#0A1128" stop-opacity="0"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#g)"/><path d="${d} L${x1},${H} L${pts[0][0]},${H} Z" fill="${col}" fill-opacity=".10"/><path d="${d}" fill="none" stroke="${col}" stroke-width="17" stroke-linejoin="round" stroke-linecap="round"/><polygon points="${tip(0)} ${tip(2.25)} ${tip(-2.25)}" fill="${col}"/>
<rect width="${W}" height="${H}" fill="url(#s)"/><rect x="18" y="18" width="${W - 36}" height="${H - 36}" fill="none" stroke="#E8C15A" stroke-width="4"/></svg>`;
  // each line is written big by ffmpeg (it takes the font from its file, on every machine), trimmed, then sized: as wide as the left side allows
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'compass-thumb-'));
  const most = rows.length > 2 ? 150 : 190; const img = [];
  try {
    fs.copyFileSync(FONTS.bold, path.join(tmp, 'b.ttf'));
    for (const [i, r] of rows.entries()) {
      fs.writeFileSync(path.join(tmp, 't.txt'), r.toUpperCase()); await run(['-f', 'lavfi', '-i', 'color=black:s=6000x440:d=1,format=gray', '-vf', 'drawtext=fontfile=b.ttf:textfile=t.txt:expansion=none:fontsize=250:fontcolor=white:x=40:y=60', '-frames:v', '1', 'r.png'], { cwd: tmp });
      const m = await sharp(await sharp(path.join(tmp, 'r.png')).trim({ background: '#000000', threshold: 20 }).toBuffer()).metadata(); const k = Math.min(720 / m.width, most / m.height); const w = Math.round(m.width * k); const h = Math.round(m.height * k);
      const mask = await sharp(await sharp(path.join(tmp, 'r.png')).trim({ background: '#000000', threshold: 20 }).toBuffer()).resize(w, h, { fit: 'fill' }).greyscale().raw().toBuffer();
      img.push({ w, h, buf: await sharp({ create: { width: w, height: h, channels: 3, background: i === rows.length - 1 ? col : '#F2EEE3' } }).joinChannel(mask, { raw: { width: w, height: h, channels: 1 } }).png().toBuffer() });
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  const gap = 34; let y = Math.round((H - img.reduce((n, x) => n + x.h, 0) - gap * (img.length - 1)) / 2);
  return sharp(Buffer.from(back)).composite(img.map((x) => { const o = { input: x.buf, left: 64, top: y }; y += x.h + gap; return o; })).jpeg({ quality: 93 }).toBuffer();
}
