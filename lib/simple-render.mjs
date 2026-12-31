// The simple explainer, making half (docs/superpowers/specs/2026-12-29-simple-explainer-template.md): voice → plan → drawing → video.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { diagramChapterLines, diagramSkeleton, diagramSrt } from './diagram-plan.mjs';
import { googleNarration } from './google-voice.mjs';
import { speechTimeline } from './speech-reel.mjs';
import { run, speakLines, voiceTrack } from './speech-render.mjs';
import { mustBeWhole } from './whole-sound.mjs';
import { SIMPLE, askScenes, captionGroups, leadIn, planReport, readScenes, timeScenes, withHeads } from './simple-plan.mjs';
import { finishedScenes } from '../channels/yt-bot/scripts/long.mjs';
import { simpleShortSays } from './simple-short.mjs';
import { thumbFor } from '../channels/yt-bot/thumbnails.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const EXPL = path.join(ROOT, 'explainer');
/** SE5: used only when Google gives no voice at all: a friendly Edge voice, twice, then one that reads on this machine. */
export const SIMPLE_BACKUP = Object.freeze([['--engine', 'edge', '--voice', 'en-US-AndrewNeural', '--speed', '0.96', '--mood', 'warm'], ['--engine', 'edge', '--voice', 'en-US-AndrewNeural', '--speed', '0.96', '--mood', 'warm'], ['--engine', 'kokoro', '--voice', 'am_puck', '--speed', '0.95', '--mood', 'warm']]);

const child = (cmd, args, opts) => new Promise((resolve, reject) => {
  const c = spawn(cmd, args, { stdio: 'inherit', ...opts });
  c.on('error', reject); c.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${path.basename(args[0] || cmd)} failed (${code})`))));
});
export async function drawSimple(job, dir, { log = console.log } = {}) {
  if (!fs.existsSync(path.join(EXPL, 'node_modules', '@remotion', 'renderer'))) {
    log('[simple] installing explainer deps (first render on this runner) ...');
    if (spawnSync('npm', ['ci'], { cwd: EXPL, stdio: 'inherit', shell: process.platform === 'win32' }).status !== 0) throw new Error('explainer npm ci failed');
  }
  const f = path.resolve(dir, `simple-job-${job.id}.json`);
  fs.writeFileSync(f, JSON.stringify(job));
  await child(process.execPath, [path.join(EXPL, 'simple-render.mjs'), f], { cwd: EXPL });
  fs.rmSync(f, { force: true });
}

/** The narration on one clock: Achird, else one backup voice for everything. */
export async function narrate({ parts, workDir, tall = false, log, python = 'python', voiceRetryMs, google = googleNarration }) {
  const out = path.join(workDir, 'simple-voice.wav'); const dir = path.join(workDir, 'simple-voice');
  try { return await google({ parts, dir, out, python, log, ...(tall ? { lead: 0.3, partGap: 0.4, tail: 1.5 } : {}) }); } catch (e) { log(`[voice] Google's voice is not available (${String(e.message).slice(0, 160)}); the backup voice reads the whole video`); }
  const flat = parts.flatMap((p, si) => p.says.map((say) => ({ si, say })));
  const v = await speakLines({ says: flat.map((f) => f.say), dir, kit: {}, pres: {}, plans: SIMPLE_BACKUP, mood: 'warm', log, python, ...(voiceRetryMs !== undefined ? { retryMs: voiceRetryMs } : {}) });
  const { lines, totalMs } = speechTimeline(flat, v.durs, { vertical: tall, gap: (say, o) => (o.last ? 1 : o.lastOfPart ? 0.9 : /\?["”]?$/.test(say) ? 0.5 : 0.34) });
  await voiceTrack(lines, dir, totalMs, out);
  return { voice: v.voice, lines, totalMs };
}

async function film({ id, props, workDir, total, name, log }) {
  const raw = path.resolve(workDir, 'simple-raw.mp4');
  await drawSimple({ id, props, out: raw }, workDir, { log });
  // voice only (SE11). The voice ends before the picture does.
  await run(['-i', raw, '-i', path.join(workDir, 'simple-voice.wav'), '-filter_complex', '[1:a]highpass=f=65,acompressor=threshold=-20dB:ratio=2:attack=8:release=160,loudnorm=I=-14.5:TP=-1.5,aresample=48000[a]',
    '-map', '0:v', '-map', '[a]', '-t', total.toFixed(3), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', path.join(workDir, name)]);
  await mustBeWhole(run, path.join(workDir, name), total - 1.7); // the voice ends before the picture
  for (const f of ['simple-raw.mp4', 'simple-voice.wav']) fs.rmSync(path.join(workDir, f), { force: true });
  return path.resolve(workDir, name);
}

/** The long video. Returns exactly what the doc lane ships (as renderDiagramEpisode does); throws on any failure. */
export async function renderSimpleEpisode({ kit, script, pres = {}, call = null, workDir, log = console.log, python, voiceRetryMs, gapMs = 6000, frames = null, google }) {
  const t0 = Date.now(); const took = () => `${((Date.now() - t0) / 60000).toFixed(1)} min`;
  const skeleton = diagramSkeleton(script);
  if (!skeleton.length) throw new Error('simple: the script has no sentences');
  const parts = skeleton.map((s) => ({ key: s.key, title: s.title, says: s.sentences }));
  const brand = pres.brand || kit.label || '';
  fs.mkdirSync(workDir, { recursive: true });
  const [v, choices] = await Promise.all([narrate({ parts, workDir, log, python, voiceRetryMs, ...(google ? { google } : {}) }), askScenes(parts, { ready: finishedScenes(parts, log), call, brand, log, gapMs })]);
  const total = Math.ceil((v.totalMs / 1000) * SIMPLE.fps) / SIMPLE.fps;
  const scenes = withHeads(timeScenes(parts, v.lines, choices, total), parts);
  DRAWN.set(script.title, scenes);
  const rep = planReport(scenes);
  log(`[simple] voice ${v.voice}, ${(total / 60).toFixed(1)} min, ${rep.scenes} scenes (${Object.entries(rep.kinds).map(([k, n]) => `${k} ${n}`).join(', ')}), longest still moment ${rep.worst}s (${took()})`);
  const props = { tall: false, frames: Math.round(total * SIMPLE.fps), title: withHeads.mark(script.title || brand), brand, parts: parts.map((p) => p.title), scenes, captions: [] };
  fs.writeFileSync(path.join(workDir, 'simple-plan.json'), JSON.stringify({ total, voice: v.voice, report: rep, props }, null, 1));
  if (frames) { fs.mkdirSync(path.join(workDir, 'stills'), { recursive: true }); await drawSimple({ id: 'SimpleWide', props, frames: frames(props), out: path.resolve(workDir, 'stills') }, workDir, { log }); return { total, scenes }; }
  const final = await film({ id: 'SimpleWide', props, workDir, total, name: 'episode.mp4', log });
  fs.writeFileSync(path.join(workDir, 'episode.srt'), diagramSrt(v.lines));
  log(`[simple] ✅ episode.mp4: ${(total / 60).toFixed(1)} min made in ${took()}`);
  return { final, total, chapterLines: diagramChapterLines(skeleton, v.lines, { leadMs: 500 }), music: null, cleanupFiles: [], thumbPhotos: [], captionsBurnt: false };
}

/** The Short (SE8). → { file, total } ; throws on any failure. */
export async function renderSimpleShort({ kit, script, pres = {}, call = null, workDir, log = console.log, python, voiceRetryMs, frames = null, google }) {
  const t0 = Date.now(); const says = simpleShortSays(script);
  const parts = [{ key: 'short', title: script.thumbHeadline, says }];
  fs.mkdirSync(workDir, { recursive: true });
  const v = await narrate({ parts, workDir, tall: true, log, python, voiceRetryMs, ...(google ? { google } : {}) });
  const total = Math.ceil((v.totalMs / 1000) * SIMPLE.fps) / SIMPLE.fps;
  if (total < 40 || total > 100) throw new Error(`simple: the Short is ${total.toFixed(1)}s (40–100 allowed)`);
  // a finished Short brings its own pictures; for one the AI wrote, the AI is asked for them (the rules draw what is missing)
  const own = (script.scenes || []).length ? readScenes({ scenes: script.scenes }, says, { maxSay: 8, trusted: script.source === 'simple-bank' }).scenes : null;
  const chosen = own || (await askScenes(parts, { call, brand: '', log }))[0];
  const scenes = withHeads(timeScenes(parts, v.lines, [leadIn(parts[0], v.lines, chosen, total)], total), parts);
  DRAWN.set(script.thumbHeadline, scenes);
  const props = { tall: true, frames: Math.round(total * SIMPLE.fps), title: script.thumbHeadline, brand: pres.brand || kit.label || '', parts: [], scenes, captions: captionGroups(scenes) };
  log(`[simple] Short, voice ${v.voice}: ${total.toFixed(1)}s, ${JSON.stringify(planReport(scenes))}`);
  fs.writeFileSync(path.join(workDir, 'simple-plan.json'), JSON.stringify({ total, voice: v.voice, props }, null, 1));
  if (frames) { fs.mkdirSync(path.join(workDir, 'stills'), { recursive: true }); await drawSimple({ id: 'SimpleTall', props, frames: frames(props), out: path.resolve(workDir, 'stills') }, workDir, { log }); return { total, scenes }; }
  const file = await film({ id: 'SimpleTall', props, workDir, total, name: 'simple-short.mp4', log });
  log(`[simple] ✅ simple-short.mp4: ${total.toFixed(1)}s made in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  return { file, total };
}

const DRAWN = new Map(); // title → the pictures of a video made in this run: its thumbnail is drawn from them
/** SE10: the thumbnail. A finished video has its own diagram (channels/yt-bot/thumbnails.mjs). → jpeg buffer. */
export async function renderSimpleThumb(title, { scenes = DRAWN.get(title), log = () => {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'simple-thumb-'));
  try { const out = path.join(tmp, 't.jpg'); await drawSimple({ id: 'SimpleThumb', props: thumbFor(title, scenes), out }, tmp, { log }); return fs.readFileSync(out); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
