// The quiet documentary, making half (docs/superpowers/specs/2026-12-28-quiet-documentary-template.md): voice → plan →
// film (ffmpeg) + charcoal cards (Remotion) → one video. Film never goes through the browser: it timed out there.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { diagramSkeleton, diagramSrt, diagramChapterLines } from './diagram-plan.mjs';
import { speechCaptions, speechTimeline } from './speech-reel.mjs';
import { SOUND_FILES, mixSound, mustBeWhole } from './whole-sound.mjs';
import { run, each, speakLines, voiceTrack, gatherClips, brightness } from './speech-render.mjs';
import { QUIET_SHORT_PACE, quietShortSays } from './quiet-short.mjs';
import { QUIET, QUIET_NEUTRAL, askQuiet, cleanSearch, namesIn, quietShortAss, quietShortCaptions, quietClipAllowed, quietClipFits, quietGap, quietShots, quietThumbRows } from './quiet-plan.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const EXPL = path.join(ROOT, 'explainer');
const EDGE = /^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9]+Neural$/;
const FPS = QUIET.fps;
export const QUIET_VOICE = Object.freeze({ edge: 'en-GB-RyanNeural', kokoro: 'bm_george', mood: 'calm', pitchHz: -14, speed: 0.92 });

const SHORT_SPEED = 1; // the long video's own calm pace; only the pauses are shorter

/** QD4: the calm British voice, twice; then the British voice that reads on the machine itself. */
export function quietVoicePlans(kit = {}, pres = {}) {
  const own = String(kit.voice || '').trim();
  const tpl = String(pres.voice || '').trim();
  const edge = EDGE.test(own) ? own : EDGE.test(tpl) ? tpl : QUIET_VOICE.edge;
  const s = Number(kit.voiceSpeed);
  const speed = Math.round((Number.isFinite(s) && s > 0 ? s : 1) * QUIET_VOICE.speed * 100) / 100;
  const a = ['--engine', 'edge', '--voice', edge, '--speed', String(speed), '--mood', QUIET_VOICE.mood, ...(edge === QUIET_VOICE.edge ? [`--pitch=${QUIET_VOICE.pitchHz}`] : [])];
  return [a, a, ['--engine', 'kokoro', '--voice', QUIET_VOICE.kokoro, '--speed', String(speed), '--mood', QUIET_VOICE.mood]];
}

const child = (cmd, args, opts) => new Promise((resolve, reject) => {
  const p = spawn(cmd, args, { stdio: 'inherit', ...opts });
  p.on('error', reject);
  p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${path.basename(args[0] || cmd)} failed (${code})`))));
});
function needExplainer(log) {
  if (fs.existsSync(path.join(EXPL, 'node_modules', '@remotion', 'renderer'))) return;
  log('[quiet] installing explainer deps (first render on this runner) ...');
  if (spawnSync('npm', ['ci'], { cwd: EXPL, stdio: 'inherit', shell: process.platform === 'win32' }).status !== 0) throw new Error('explainer npm ci failed');
}
/** Draws cards, labels and thumbnails (explainer/quiet-render.mjs). */
export async function drawPieces(job, dir, { log = console.log } = {}) {
  needExplainer(log);
  const f = path.resolve(dir, `quiet-job-${job.thumbs?.length ? 'thumb' : 'cards'}.json`);
  fs.writeFileSync(f, JSON.stringify(job));
  await child(process.execPath, [path.join(EXPL, 'quiet-render.mjs'), f], { cwd: EXPL });
  fs.rmSync(f, { force: true });
}

// every piece leaves the same encoder with the same clock, so they join without a frozen picture
const PIECE = ['-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-video_track_timescale', '15360', '-threads', '2'];

async function filmPiece(shot, clip, nth, i, label, out, [W, H] = [1920, 1080]) {
  const N = shot.f1 - shot.f0;
  const room = Math.max(0, clip.dur - N / FPS - 0.3);
  const from = Math.min(room, nth ? 1 + nth * 4.1 : 1);
  const mean = nth && from > 1.5 ? await brightness(clip.path, from + 0.3).catch(() => clip.mean) : clip.mean;
  const gain = Math.max(0.55, Math.min(1.25, 88 / Math.max(mean, 1))).toFixed(2);
  const z = i % 2 ? `1.075-0.05*on/${N}` : `1.02+0.05*on/${N}`;
  const film = `[0:v]fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,lutyuv=y='clip((val-16)*${gain}+16,16,235)',eq=saturation=0.5:contrast=1.06,`
    + `zoompan=z='${z}':d=1:x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':s=${W}x${H}:fps=${FPS},vignette=PI/5`;
  await run(['-ss', from.toFixed(2), '-stream_loop', '-1', '-i', clip.path, ...(label ? ['-loop', '1', '-framerate', String(FPS), '-i', label] : []),
    '-filter_complex', label ? `${film}[a];[1:v]format=rgba,fade=t=in:st=${Number(shot.at || 0.3).toFixed(2)}:d=0.5:alpha=1[l];[a][l]overlay=shortest=1,format=yuv420p[o]` : `${film},format=yuv420p[o]`,
    '-map', '[o]', '-frames:v', String(N), ...PIECE, out]);
}

/** Voice in front, music far behind and lower while somebody speaks. */
const quietSound = (workDir, total, hasMusic, { fadeIn = 1.5, fadeOut = 2.5 } = {}) => mixSound(run, { cwd: workDir, voice: 'quiet-voice.wav', music: hasMusic ? 'quiet-music.mp3' : null, total, limit: 'alimiter=limit=0.85:level=disabled',
  voiceAf: 'highpass=f=65,equalizer=f=150:t=q:w=1:g=2,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=160,loudnorm=I=-16:TP=-2,aresample=48000',
  musicAf: `loudnorm=I=-27:TP=-4,aresample=48000,atrim=0:${total.toFixed(2)},afade=t=in:d=${fadeIn},afade=t=out:st=${(total - fadeOut).toFixed(2)}:d=${fadeOut}`, duck: 'sidechaincompress=threshold=0.05:ratio=2.5:attack=40:release=600' });

/** The long video. Returns exactly what the doc lane ships (as renderDiagramEpisode does); throws on any failure. */
export async function renderQuietEpisode({ kit, script, pres = {}, call = null, pickMusic = async () => null, workDir, log = console.log, python, voiceRetryMs, keys, minSide = process.env.CI ? 1080 : 720, seed = Math.floor(Date.now() / 86400000) }) {
  const t0 = Date.now();
  const took = () => `${((Date.now() - t0) / 60000).toFixed(1)} min`;
  const skeleton = diagramSkeleton(script);
  if (!skeleton.length) throw new Error('quiet: the script has no sentences');
  let no = 0;
  const parts = skeleton.map((s) => ({ key: s.key, title: s.title, says: s.sentences, no: s.key.startsWith('ch') ? (no += 1) : 0 }));
  const flat = parts.flatMap((p, si) => p.says.map((say) => ({ si, say })));
  const brand = pres.brand || kit.label || '';
  fs.mkdirSync(workDir, { recursive: true });
  const dir = { voice: path.join(workDir, 'quiet-voice'), clips: path.join(workDir, 'quiet-clips'), seg: path.join(workDir, 'quiet-seg'), raw: path.join(workDir, 'quiet-raw') };
  for (const d of [dir.seg, dir.raw]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }

  // 1. the voice, then the plan on its word times
  const v = await speakLines({ says: flat.map((f) => f.say), dir: dir.voice, kit, pres, plans: quietVoicePlans(kit, pres), mood: QUIET_VOICE.mood, log, ...(python ? { python } : {}), ...(voiceRetryMs !== undefined ? { retryMs: voiceRetryMs } : {}) });
  const { lines, totalMs } = speechTimeline(flat, v.durs, { gap: (say, o) => quietGap(say, { ...o, toChapter: Boolean(o.next && parts[o.next.si].no) }) });
  const total = Math.round((totalMs / 1000) * FPS) / FPS;
  const names = namesIn(flat.map((f) => f.say));
  const choices = await askQuiet(parts, { call, brand, names, log });
  const shots = quietShots(lines, parts, total, { choices, brand, seed });
  const films = shots.filter((s) => s.search);
  const cardS = shots.filter((s) => !s.search).reduce((n, s) => n + s.to - s.from, 0);
  log(`[quiet] voice ${v.voice}: ${flat.length} lines, ${(total / 60).toFixed(1)} min; ${shots.length} pictures, one every ${(total / shots.length).toFixed(1)}s, ${films.length} film, cards ${Math.round((cardS / total) * 100)}% of the time (${took()})`);

  // 2. film clips, the cards and the voice track side by side
  let music = null;
  try { music = await pickMusic(pres.musicMood, { own: false }); } catch { music = null; }
  const at4 = (i) => String(i).padStart(4, '0');
  const cards = shots.map((s, i) => ({ s, i })).filter((x) => !x.s.search);
  const labels = shots.map((s, i) => ({ s, i })).filter((x) => x.s.search && (x.s.label || x.s.kind === 'end'));
  const abs = (d, f) => path.resolve(d, f);
  const [clips] = await Promise.all([
    gatherClips(films, { dir: dir.clips, vertical: false, minSide, seed, log, keys: keys || { pexels: process.env.PEXELS_API_KEY, pixabay: process.env.PIXABAY_API_KEY }, searches: films.map((s) => s.search), alts: films.map((s) => s.alt || null), darkest: 16, spare: QUIET_NEUTRAL.slice(0, 5), allow: quietClipAllowed }),
    drawPieces({
      accent: pres.accent || kit.accent || '#D8F92F',
      cards: cards.map(({ s, i }) => ({ s: { ...s, frames: s.f1 - s.f0 }, out: abs(dir.raw, `${at4(i)}.mp4`) })),
      labels: labels.map(({ s, i }) => ({ s: { kind: 'film', label: s.kind === 'end' ? brand : s.label, center: s.kind === 'end', frames: 1 }, out: abs(dir.raw, `${at4(i)}.png`) })),
    }, workDir, { log }),
    voiceTrack(lines, dir.voice, totalMs, path.join(workDir, 'quiet-voice.wav')),
  ]);
  log(`[quiet] cards drawn and film found (${took()})`);
  const uses = new Map();
  const nth = clips.map((c) => { const n = uses.get(c.id) || 0; uses.set(c.id, n + 1); return n; });
  await each(shots, Math.max(2, Math.min(4, Math.floor(os.cpus().length / 2))), async (s, i) => {
    const out = path.join(dir.seg, `${at4(i)}.mp4`);
    if (!s.search) return run(['-i', path.join(dir.raw, `${at4(i)}.mp4`), '-vf', `fps=${FPS},scale=1920:1080:out_range=tv,setsar=1,tpad=stop_mode=clone:stop_duration=1,format=yuv420p`, '-frames:v', String(s.f1 - s.f0), ...PIECE, out]);
    const k = films.indexOf(s);
    const png = path.join(dir.raw, `${at4(i)}.png`);
    return filmPiece(s, clips[k], nth[k], i, fs.existsSync(png) ? png : null, out);
  });

  // 3. join; the last pass runs inside the work folder (plain relative names)
  fs.writeFileSync(path.join(workDir, 'quiet-list.txt'), shots.map((_, i) => `file 'quiet-seg/${at4(i)}.mp4'\n`).join(''));
  const hasMusic = music && music.file && fs.existsSync(music.file);
  if (hasMusic) fs.copyFileSync(music.file, path.join(workDir, 'quiet-music.mp3'));
  await quietSound(workDir, total, hasMusic); // DS15: measured on its own, then joined to the picture
  await run(['-f', 'concat', '-i', 'quiet-list.txt', '-i', 'sound.wav',
    '-filter_complex', `[0:v]fade=t=out:st=${(total - 0.7).toFixed(2)}:d=0.7[v]`,
    '-map', '[v]', '-map', '1:a', '-t', total.toFixed(3), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-maxrate', '9M', '-bufsize', '18M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', 'episode.mp4'], { cwd: workDir });
  await mustBeWhole(run, 'episode.mp4', total, { cwd: workDir });
  fs.writeFileSync(path.join(workDir, 'episode.srt'), diagramSrt(lines));
  fs.writeFileSync(path.join(workDir, 'quiet-plan.json'), JSON.stringify({ total, voice: v.voice, music: hasMusic ? music.title : null, shots: shots.map((s) => { const k = films.indexOf(s); const { f0, f1, ...x } = s; return { ...x, from: +s.from.toFixed(2), to: +s.to.toFixed(2), ...(k >= 0 ? { clip: clips[k].id, page: clips[k].url } : {}) }; }) }, null, 1));
  for (const d of [dir.seg, dir.raw, dir.clips]) fs.rmSync(d, { recursive: true, force: true });
  for (const f of ['quiet-voice.wav', 'quiet-music.mp3', 'quiet-list.txt', ...SOUND_FILES]) fs.rmSync(path.join(workDir, f), { force: true });
  log(`[quiet] ✅ episode.mp4: ${(total / 60).toFixed(1)} min made in ${took()}`);
  return { final: path.resolve(workDir, 'episode.mp4'), total, chapterLines: diagramChapterLines(skeleton, lines, { leadMs: QUIET.chapterCard * 1000 }), music: hasMusic ? music : null, cleanupFiles: [], thumbPhotos: [], captionsBurnt: false };
}

/**
 * The Short (docs/superpowers/specs/2026-12-29-quiet-shorts.md): the same voice, cards and film, 1080x1920, about twice
 * the pace, with the spoken words over the film. → { file, total, photos } ; throws on any failure.
 */
export async function renderQuietShort({ kit, script, pres = {}, music = null, workDir, photos = 1, log = console.log, python, voiceRetryMs, keys, minSide = process.env.CI ? 1080 : 720, seed = Math.floor(Date.now() / 86400000) }) {
  const t0 = Date.now();
  const says = quietShortSays(script);
  const flat = says.map((say) => ({ si: 0, say }));
  const parts = [{ key: 'short', title: script.thumbHeadline, says, no: 0 }];
  const brand = pres.brand || kit.label || '';
  const TALL = [1080, 1920];
  fs.mkdirSync(workDir, { recursive: true });
  const dir = { voice: path.join(workDir, 'quiet-voice'), clips: path.join(workDir, 'quiet-clips'), seg: path.join(workDir, 'quiet-seg'), raw: path.join(workDir, 'quiet-raw'), fonts: path.join(workDir, 'quiet-fonts') };
  for (const d of [dir.seg, dir.raw, dir.fonts]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
  const plans = quietVoicePlans({ ...kit, voiceSpeed: (Number(kit.voiceSpeed) || 1) * SHORT_SPEED }, pres);
  const v = await speakLines({ says, dir: dir.voice, kit, pres, plans, mood: QUIET_VOICE.mood, log, ...(python ? { python } : {}), ...(voiceRetryMs !== undefined ? { retryMs: voiceRetryMs } : {}) });
  const { lines, totalMs } = speechTimeline(flat, v.durs, { vertical: true, gap: (say, o) => (o.last ? 0 : quietGap(say, { next: o.next }) * 0.8) });
  const total = Math.round((totalMs / 1000) * FPS) / FPS;
  if (total < 20 || total > 60) throw new Error(`quiet: the Short is ${total.toFixed(1)}s (20–60 allowed)`);
  const names = namesIn(says);
  const choices = says.map((_, i) => { const film = cleanSearch(script.films?.[i], names); return film ? { film } : {}; });
  const shots = quietShots(lines, parts, total, { choices, brand, seed, pace: QUIET_SHORT_PACE });
  const films = shots.filter((s) => s.search);
  log(`[quiet] Short, voice ${v.voice}: ${total.toFixed(1)}s, ${shots.length} pictures, ${films.length} film`);
  const at4 = (i) => String(i).padStart(4, '0');
  const cards = shots.map((s, i) => ({ s, i })).filter((x) => !x.s.search);
  const [clips] = await Promise.all([
    gatherClips(films, { dir: dir.clips, vertical: true, minSide, seed, log, keys: keys || { pexels: process.env.PEXELS_API_KEY, pixabay: process.env.PIXABAY_API_KEY }, searches: films.map((s) => s.search), alts: films.map((s) => s.alt || null), darkest: 16, spare: QUIET_NEUTRAL.slice(0, 5), allow: quietClipAllowed }),
    cards.length ? drawPieces({ tall: true, accent: pres.accent || kit.accent || '#D8F92F', cards: cards.map(({ s, i }) => ({ s: { ...s, frames: s.f1 - s.f0 }, out: path.resolve(dir.raw, `${at4(i)}.mp4`) })) }, workDir, { log }) : null,
    voiceTrack(lines, dir.voice, totalMs, path.join(workDir, 'quiet-voice.wav')),
  ]);
  const uses = new Map();
  const nth = clips.map((c) => { const n = uses.get(c.id) || 0; uses.set(c.id, n + 1); return n; });
  await each(shots, Math.max(2, Math.min(4, Math.floor(os.cpus().length / 2))), async (s, i) => {
    const out = path.join(dir.seg, `${at4(i)}.mp4`);
    if (!s.search) return run(['-i', path.join(dir.raw, `${at4(i)}.mp4`), '-vf', `fps=${FPS},scale=${TALL.join(':')}:out_range=tv,setsar=1,tpad=stop_mode=clone:stop_duration=1,format=yuv420p`, '-frames:v', String(s.f1 - s.f0), ...PIECE, out]);
    const k = films.indexOf(s);
    return filmPiece(s, clips[k], nth[k], i, null, out, TALL);
  });
  // thumbnail photos: a clean picture out of the film itself, one per different clip
  const pics = [];
  const fits = (c) => (quietClipFits(c.url, script.thumbHeadline) ? 1 : 0); // the thing the title names comes first
  const face = (c) => (/\b(man|men|woman|women|person|people|boy|girl|guy|lady|couple)\b/.test(String(c.url).replace(/-/g, ' ')) ? 1 : 0); // things first: a stranger is not the person of the story
  for (const c of [...new Map(clips.map((x) => [x.id, x])).values()].sort((a, b) => (face(a) - fits(a)) - (face(b) - fits(b)))) {
    if (pics.length >= photos) break;
    const f = path.resolve(workDir, `photo-${pics.length}.jpg`);
    try { await run(['-ss', String(Math.min(2, c.dur / 3)), '-i', c.path, '-frames:v', '1', '-q:v', '2', f]); if (fs.existsSync(f)) pics.push(f); } catch { /* the next clip */ }
  }
  fs.writeFileSync(path.join(workDir, 'quiet-list.txt'), shots.map((_, i) => `file 'quiet-seg/${at4(i)}.mp4'\n`).join(''));
  fs.writeFileSync(path.join(workDir, 'quiet.ass'), quietShortAss(quietShortCaptions(speechCaptions(lines, { maxChars: 24 }), shots), { total, label: brand }), 'utf8');
  fs.copyFileSync(path.join(EXPL, 'public', 'fonts', 'inter-600.ttf'), path.join(dir.fonts, 'inter-600.ttf'));
  const hasMusic = Boolean(music && music.file && fs.existsSync(music.file));
  if (hasMusic) fs.copyFileSync(music.file, path.join(workDir, 'quiet-music.mp3'));
  await quietSound(workDir, total, hasMusic, { fadeIn: 0.6, fadeOut: 1.5 });
  await run(['-f', 'concat', '-i', 'quiet-list.txt', '-i', 'sound.wav',
    '-filter_complex', `[0:v]ass=quiet.ass:fontsdir=quiet-fonts,fade=t=out:st=${(total - 0.4).toFixed(2)}:d=0.4[v]`,
    '-map', '[v]', '-map', '1:a', '-t', total.toFixed(3), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-maxrate', '9M', '-bufsize', '18M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', 'quiet-short.mp4'], { cwd: workDir });
  await mustBeWhole(run, 'quiet-short.mp4', total, { cwd: workDir });
  fs.writeFileSync(path.join(workDir, 'quiet-plan.json'), JSON.stringify({ total, voice: v.voice, music: hasMusic ? music.title : null, shots: shots.map((s) => { const k = films.indexOf(s); return { kind: s.kind, from: +s.from.toFixed(2), to: +s.to.toFixed(2), say: s.say, ...(k >= 0 ? { search: clips[k].search, clip: clips[k].id, page: clips[k].url } : {}) }; }) }, null, 1));
  for (const d of [dir.seg, dir.raw, dir.clips, dir.fonts]) fs.rmSync(d, { recursive: true, force: true });
  for (const f of ['quiet-voice.wav', 'quiet-music.mp3', 'quiet-list.txt', ...SOUND_FILES]) fs.rmSync(path.join(workDir, f), { force: true });
  log(`[quiet] ✅ quiet-short.mp4: ${total.toFixed(1)}s made in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  return { file: path.resolve(workDir, 'quiet-short.mp4'), total, photos: pics };
}

/** QD9: the thumbnail. → jpeg buffer. */
export async function renderQuietThumb(title, photo, { text = '', accent = '#D8F92F', log = () => {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quiet-thumb-'));
  try {
    const small = path.join(tmp, 'p.jpg');
    await run(['-i', photo, '-vf', "scale='min(1600,iw)':-2", '-frames:v', '1', '-q:v', '2', small]);
    const out = path.join(tmp, 't.jpg');
    await drawPieces({ accent, thumbs: [{ props: { img: `data:image/jpeg;base64,${fs.readFileSync(small).toString('base64')}`, rows: quietThumbRows(text || title) }, out }] }, tmp, { log });
    return fs.readFileSync(out);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
