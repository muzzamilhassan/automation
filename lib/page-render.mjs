// The Money Page, making half (docs/superpowers/specs/2026-12-29-money-page-template.md): voice → plan → film → drawing → video.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { diagramChapterLines, diagramSkeleton, diagramSrt } from './diagram-plan.mjs';
import { speechTimeline } from './speech-reel.mjs';
import { each, gatherClips, run, speakLines, voiceTrack } from './speech-render.mjs';
import { PAGE, askPage, kindsOf, pageCaptions, pageFaults, pageOf, planPage } from './page-plan.mjs';
import { finishedPage, pageThumbLayout, pageThumbWords } from './page-long-bank.mjs';
import { pageShortSays } from './page-short.mjs';

const FILMS = JSON.parse(fs.readFileSync(new URL('./page-films.json', import.meta.url), 'utf8'));
const ROOT = path.resolve(import.meta.dirname, '..');
const EXPL = path.join(ROOT, 'explainer');
export const PAGE_TITLE = 'My 2027 Money Page';
const AVA = ['--engine', 'edge', '--voice', 'en-US-AvaNeural', '--speed', '0.96', '--mood', 'warm'];
/** The owner's choice (29 Dec): Ava, asked twice; then a woman's voice that reads on this machine. */
export const PAGE_VOICES = Object.freeze([AVA, AVA, ['--engine', 'kokoro', '--voice', 'af_heart', '--speed', '0.95', '--mood', 'warm']]);
const SPARE = ['person using phone home', 'writing notebook table', 'woman kitchen morning', 'coffee cup table'];

const child = (cmd, args, opts) => new Promise((resolve, reject) => { const c = spawn(cmd, args, { stdio: 'inherit', ...opts }); c.on('error', reject); c.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${path.basename(args[0] || cmd)} failed (${code})`)))); });
export async function drawPage(job, dir, { log = console.log } = {}) {
  if (!fs.existsSync(path.join(EXPL, 'node_modules', '@remotion', 'renderer'))) {
    log('[page] installing explainer deps (first render on this runner) ...');
    if (spawnSync('npm', ['ci'], { cwd: EXPL, stdio: 'inherit', shell: process.platform === 'win32' }).status !== 0) throw new Error('explainer npm ci failed');
  }
  const f = path.resolve(dir, `page-job-${job.id}.json`); fs.writeFileSync(f, JSON.stringify(job));
  await child(process.execPath, [path.join(EXPL, 'page-render.mjs'), f], { cwd: EXPL }); fs.rmSync(f, { force: true });
}

async function speak({ parts, workDir, tall, log, python = 'python', voiceRetryMs }) {
  const dir = path.join(workDir, 'page-voice'); const flat = parts.flatMap((p, si) => p.says.map((say) => ({ si, say })));
  const bin = path.dirname(process.env.FFMPEG_PATH || ''); // the voice tool calls plain "ffmpeg"
  if (process.env.FFMPEG_PATH && !String(process.env.PATH).includes(bin)) process.env.PATH = `${bin}${path.delimiter}${process.env.PATH}`;
  const v = await speakLines({ says: flat.map((f) => f.say), dir, kit: {}, pres: {}, plans: PAGE_VOICES, mood: 'warm', log, python, ...(voiceRetryMs !== undefined ? { retryMs: voiceRetryMs } : {}) });
  const { lines, totalMs } = speechTimeline(flat, v.durs, { vertical: tall, gap: (say, o) => (o.last ? 1.2 : o.lastOfPart ? 0.85 : /\?["”]?$/.test(say) ? 0.48 : tall ? 0.26 : 0.34) });
  await voiceTrack(lines, dir, totalMs, path.join(workDir, 'page-voice.wav'));
  return { voice: v.voice, lines, total: Math.ceil((totalMs / 1000) * PAGE.fps) / PAGE.fps };
}

/** One named Pexels film (looked at when the script was written), from its stored address; Pexels is asked only when that is missing or dead. null = gone. */
async function pinned(id, { dir, minSide, key, log }) {
  const out = path.join(dir, `px${id}.mp4`);
  const get = async (link) => { for (let t = 0; t < 3; t++) { try { const d = await fetch(link, { signal: AbortSignal.timeout(180000) }); if (d.ok) { fs.writeFileSync(out, Buffer.from(await d.arrayBuffer())); return true; } if (d.status === 404 || d.status === 403) return false; } catch { /* once more */ } await new Promise((r) => setTimeout(r, 3000 * (t + 1))); } return false; };
  const known = FILMS[id]; if (known && (await get(known.file))) return { id: `px${id}`, path: out, dur: known.dur, url: known.page };
  if (!key) return null;
  try {
    const r = await fetch(`https://api.pexels.com/videos/videos/${id}`, { headers: { Authorization: key }, signal: AbortSignal.timeout(30000) }); if (!r.ok) { log(`[page] film ${id}: Pexels answered ${r.status}`); return null; }
    const v = await r.json(); const files = (v.video_files || []).filter((f) => f.file_type === 'video/mp4' && f.link).sort((a, b) => Math.min(a.width, a.height) - Math.min(b.width, b.height));
    const f = files.find((x) => Math.min(x.width, x.height) >= minSide) || files.at(-1); return f && (await get(f.link)) ? { id: `px${id}`, path: out, dur: v.duration, url: v.url } : null;
  } catch { return null; }
}
const PEOPLE = /\b(m[ae]n|wom[ae]n|person|people|couple|family|friends?|girl|boy|mother|father|mom|dad|daughter|son|teen\w*|parents?|waiter|worker|student)\b/i, HANDS = /\b(hands?|writing|typing|counting|feet|holding|signing|wallet|jar|notebook|keyboard)\b/i;
/** The trim of a film to its frame. MP24: an upright film of a person keeps the head; hands and things stay in the middle. */
// chosen by eye on 30 Dec 2026, from three trims of every film in the Shorts
const TOP = {"5708478":0.25,"6117581":0.32,"6342238":0.2,"6406032":0.15,"6857721":0.32,"6964002":0.2,"7010306":0.15,"7310864":0.15,"7351683":0.25,"7680441":0.25,"7710446":0.15,"8369982":0.15,"8706258":0.15,"13929582":0.2,"37605593":0.2};
export const filmCrop = (s, w, h) => `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}:(iw-ow)/2:(ih-oh)*${TOP[s.pin] ?? (PEOPLE.test(s.q || "") && !HANDS.test(s.q || "") ? 0.42 : 0.5)}`;
/** Films for the scenes that show one, as numbered pictures at 30 a second: a video tag in the browser timed out on the runner. */
async function films(scenes, { workDir, tall, log, keys }) {
  const need = scenes.filter((s) => s.q); if (!need.length) return [];
  const dir = path.join(workDir, 'page-clips'); fs.mkdirSync(dir, { recursive: true }); const minSide = process.env.CI ? 1080 : 720;
  const size = (s) => (tall ? (s.kind === 'split' ? [960, 420] : [960, 820]) : s.kind === 'split' ? [780, 770] : [1600, 900]);
  if (keys.plain) { for (const [i, s] of need.entries()) { const out = path.join(workDir, 'page-pub', 'c', String(i)); fs.mkdirSync(out, { recursive: true }); await run(['-f', 'lavfi', '-i', `color=c=0x7d8a80:s=${size(s).join('x')}`, '-frames:v', '1', path.join(out, '0001.jpg')]); s.film = i; s.n = 1; } return []; } // grey films: only to look at the layouts
  const got = await each(need, 6, (s) => (s.pin ? pinned(s.pin, { dir, minSide, key: keys.pexels, log }) : null));
  const open = need.filter((_, i) => !got[i]); const lost = need.filter((s, i) => s.pin && !got[i]).length;
  if (lost) log(`[page] ${lost} chosen films could not be fetched, a search takes their place`);
  if (open.length) { const c = await gatherClips(open, { dir, vertical: tall, minSide, keys, log, searches: open.map((s) => s.q), spare: SPARE, darkest: 25 }); open.forEach((s, i) => { got[need.indexOf(s)] = c[i]; }); }
  await each(need, Math.max(2, Math.min(4, Math.floor(os.cpus().length / 2))), async (s, i) => {
    const out = path.join(workDir, 'page-pub', 'c', String(i)); fs.mkdirSync(out, { recursive: true });
    const len = s.to - s.from + 0.1; const clip = got[i]; const from = clip.dur > len + 1.6 ? 0.8 : 0; const slow = Math.min(1.7, Math.max(1, len / Math.max(1, clip.dur - from - 0.15))); const [w, h] = size(s);
    await run(['-ss', String(from), '-i', clip.path, '-an', '-vf', `setpts=${slow.toFixed(3)}*PTS,fps=30,${filmCrop(s, w, h)}`, '-t', len.toFixed(3), '-q:v', '4', path.join(out, '%04d.jpg')]);
    s.film = i; s.n = fs.readdirSync(out).length; if (!s.n) throw new Error(`page: film ${clip.id} gave no pictures`);
  });
  fs.rmSync(dir, { recursive: true, force: true });
  return need.map((s, i) => ({ scene: scenes.indexOf(s), q: s.q, id: got[i].id, url: got[i].url }));
}

async function finish({ id, props, workDir, total, name, frames, log }) {
  const pub = path.resolve(workDir, 'page-pub'); fs.mkdirSync(path.join(pub, 'c'), { recursive: true });
  if (frames) { const out = path.resolve(workDir, 'stills'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); await drawPage({ id, props, pub, frames: frames(props), out }, workDir, { log }); return null; }
  const raw = path.resolve(workDir, 'page-raw.mp4'); await drawPage({ id, props, pub, out: raw }, workDir, { log });
  await run(['-i', raw, '-i', path.join(workDir, 'page-voice.wav'), '-filter_complex', '[1:a]highpass=f=65,acompressor=threshold=-20dB:ratio=2:attack=8:release=160,loudnorm=I=-14.5:TP=-1.5,aresample=48000[a]',
    '-map', '0:v', '-map', '[a]', '-t', total.toFixed(3), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', path.join(workDir, name)]);
  fs.rmSync(raw, { force: true }); fs.rmSync(path.join(workDir, 'page-voice.wav'), { force: true });
  return path.resolve(workDir, name);
}
/** Up to three pictures for the thumbnail: the first films, before they are moved away. */
function photosFrom(scenes, workDir, first) { // first = the film chosen by eye for the thumbnail
  const list = [...scenes.filter((s) => s.film !== undefined && first && s.pin === first), ...scenes.filter((s) => s.film !== undefined && s.kind === 'film' && s.pin !== first), ...scenes.filter((s) => s.film !== undefined && s.kind !== 'film')].slice(0, 3);
  return list.map((s, i) => { const f = path.join(workDir, `page-photo-${i}.jpg`); fs.copyFileSync(path.join(workDir, 'page-pub', 'c', String(s.film), `${String(Math.max(1, Math.round(s.n / 2))).padStart(4, '0')}.jpg`), f); return path.resolve(f); });
}
const keysOf = (keys) => keys || { pexels: process.env.PEXELS_API_KEY, pixabay: process.env.PIXABAY_API_KEY };

/** The long video. Returns exactly what the doc lane ships (as renderDiagramEpisode does); throws on any failure. */
export async function renderPageEpisode({ kit, script, pres = {}, call = null, workDir, log = console.log, python, voiceRetryMs, gapMs = 6000, frames = null, keys }) {
  const t0 = Date.now(); const took = () => `${((Date.now() - t0) / 60000).toFixed(1)} min`; const skeleton = diagramSkeleton(script);
  if (!skeleton.length) throw new Error('page: the script has no sentences');
  const parts = skeleton.map((s) => ({ key: s.key, title: s.title, says: s.sentences })); const brand = (pres.brand || kit.label || '').toUpperCase(); fs.mkdirSync(workDir, { recursive: true });
  const ready = finishedPage(parts, log); const page = ready ? ready.page : pageOf(script);
  const [v, asked] = await Promise.all([speak({ parts, workDir, tall: false, log, python, voiceRetryMs }), ready ? null : askPage(parts, { call, brand, log, gapMs })]);
  const choices = ready ? ready.scenes : parts.map((p, i) => { // its chapters are ticked off on the page, over the last sentence of each
    const n = p.says.length; const line = Number(/^ch(\d+)$/.exec(p.key)?.[1]); const keep = asked[i].filter((s) => !(line && Number(s?.s?.[1] ?? s?.s?.[0]) >= n));
    return line && page[line - 1] ? [...keep, { s: [n, n], kind: 'page', line, on: `${n}:`, fill: `${n}:` }] : keep;
  });
  const { scenes, problems } = planPage(parts, choices, v.lines, v.total, { page, trusted: Boolean(ready) });
  if (problems.length) log(`[page] ${problems.length} scenes changed: ${problems.slice(0, 6).join('; ')}`);
  const faults = pageFaults(scenes); if (faults.length) log(`[page] to improve: ${faults.slice(0, 6).join('; ')}`);
  log(`[page] voice ${v.voice}, ${(v.total / 60).toFixed(1)} min, ${scenes.length} scenes ${JSON.stringify(kindsOf(scenes))} (${took()})`);
  const credits = await films(scenes, { workDir, tall: false, log, keys: keysOf(keys) }); const thumbPhotos = photosFrom(scenes, workDir, ready?.photo);
  const props = { tall: false, frames: Math.round(v.total * PAGE.fps), title: script.title || brand, brand, paper: PAGE_TITLE, lines: page.map((l) => l.line), scenes, caps: [] };
  fs.writeFileSync(path.join(workDir, 'page-plan.json'), JSON.stringify({ total: v.total, voice: v.voice, problems, faults, credits, props }, null, 1));
  const final = await finish({ id: 'PageWide', props, workDir, total: v.total, name: 'episode.mp4', frames, log }); if (frames) return { total: v.total, scenes };
  fs.rmSync(path.join(workDir, 'page-pub'), { recursive: true, force: true }); fs.writeFileSync(path.join(workDir, 'episode.srt'), diagramSrt(v.lines));
  log(`[page] ✅ episode.mp4: ${(v.total / 60).toFixed(1)} min made in ${took()}`);
  return { final, total: v.total, chapterLines: diagramChapterLines(skeleton, v.lines, { leadMs: 500 }), music: null, cleanupFiles: [], thumbPhotos, captionsBurnt: false };
}

/** The Short. → { file, total, photos } ; throws on any failure. */
export async function renderPageShort({ kit, script, pres = {}, call = null, workDir, log = console.log, python, voiceRetryMs, frames = null, keys }) {
  const t0 = Date.now(); const parts = [{ key: 'short', title: script.thumbHeadline, says: pageShortSays(script) }]; const brand = (pres.brand || kit.label || '').toUpperCase(); fs.mkdirSync(workDir, { recursive: true });
  const own = (script.scenes || []).length > 0; const v = await speak({ parts, workDir, tall: true, log, python, voiceRetryMs });
  if (v.total < 25 || v.total > 75) throw new Error(`page: the Short is ${v.total.toFixed(1)}s (25–75 allowed)`);
  const { scenes, problems } = planPage(parts, own ? [script.scenes] : await askPage(parts, { call, brand, log }), v.lines, v.total, { trusted: script.source === 'page-bank' });
  if (problems.length) log(`[page] ${problems.length} scenes changed: ${problems.slice(0, 6).join('; ')}`);
  for (const s of scenes) if (s.kind === 'film') { delete s.words; delete s.hot; } // the words already stand under the picture
  log(`[page] Short, voice ${v.voice}: ${v.total.toFixed(1)}s, ${JSON.stringify(kindsOf(scenes))}`);
  const credits = await films(scenes, { workDir, tall: true, log, keys: keysOf(keys) }); const photos = photosFrom(scenes, workDir);
  const props = { tall: true, frames: Math.round(v.total * PAGE.fps), title: script.thumbHeadline, brand, paper: PAGE_TITLE, lines: [], scenes, caps: pageCaptions(v.lines) };
  fs.writeFileSync(path.join(workDir, 'page-plan.json'), JSON.stringify({ total: v.total, voice: v.voice, problems, faults: pageFaults(scenes, { tall: true }), credits, props }, null, 1));
  const file = await finish({ id: 'PageTall', props, workDir, total: v.total, name: 'page-short.mp4', frames, log }); if (frames) return { total: v.total, scenes };
  fs.rmSync(path.join(workDir, 'page-pub'), { recursive: true, force: true }); log(`[page] ✅ page-short.mp4: ${v.total.toFixed(1)}s made in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  return { file, total: v.total, photos };
}

/** The thumbnail: plain words, boxed words, one photo on the right. → jpeg buffer. */
export async function renderPageThumb(title, photo, { text = '', log = () => {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'page-thumb-'));
  try {
    const layout = pageThumbLayout(title); const size = layout === 2 ? [2560, 840] : [1280, 1440]; const small = path.join(tmp, 'p.jpg'); await run(['-i', photo, '-vf', `scale=${size.join(':')}:force_original_aspect_ratio=increase,crop=${size.join(':')}`, '-frames:v', '1', '-q:v', '3', small]);
    const [a, b] = pageThumbWords(title, text); const out = path.join(tmp, 't.jpg');
    await drawPage({ id: 'PageThumb', props: { a, b, layout, img: `data:image/jpeg;base64,${fs.readFileSync(small).toString('base64')}` }, out }, tmp, { log }); return fs.readFileSync(out);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
