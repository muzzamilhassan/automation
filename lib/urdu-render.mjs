// The Urdu psychology template, making half (docs/superpowers/specs/2026-12-29-urdu-psychology-template.md): finished script → voice → film.
// Every failure throws: this channel never falls back to another look or voice (UP3, UP11).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { guarded } from './render-guard.mjs';
import { run } from './speech-render.mjs';
import { URDU_BANK } from './urdu-bank.mjs';
import { URDU_SHORTS } from './urdu-short-bank.mjs';
import { byTitle, problems } from './urdu-script.mjs';
import { KEYS, urduSounds } from './urdu-sounds.mjs';
import { urduNarration } from './urdu-voice.mjs';

const EXPL = path.join(path.resolve(import.meta.dirname, '..'), 'explainer');
export const RENDER_MINUTES = { long: 60, short: 40, still: 15 };

export async function drawUrdu(job, dir, { log = console.log, minutes = RENDER_MINUTES.still } = {}) {
  if (!fs.existsSync(path.join(EXPL, 'node_modules', '@remotion', 'renderer'))) {
    log('[urdu] installing explainer deps (first render on this runner) ...');
    if (spawnSync('npm', ['ci'], { cwd: EXPL, stdio: 'inherit', shell: process.platform === 'win32' }).status !== 0) throw new Error('explainer npm ci failed');
  }
  const f = path.resolve(dir, `urdu-job-${job.id}.json`);
  fs.writeFileSync(f, JSON.stringify(job));
  try { await guarded(process.execPath, [path.join(EXPL, 'urdu-render.mjs'), f], minutes * 60000, { cwd: EXPL, log }); } finally { fs.rmSync(f, { force: true }); }
}

const stamp = (s) => { const ms = Math.max(0, Math.round(s * 1000)), z = (n, k = 2) => String(n).padStart(k, '0'); return `${z(Math.floor(ms / 3600000))}:${z(Math.floor(ms / 60000) % 60)}:${z(Math.floor(ms / 1000) % 60)},${z(ms % 1000, 3)}`; };
/** Closed captions: whole sentences, long ones cut at a comma. */
export function urduSrt(scenes) {
  const cues = [];
  for (const s of scenes) { let cur = []; for (const w of s.words || []) { cur.push(w); if (/[۔؟:]$/.test(w.w) || (/،$/.test(w.w) && cur.length >= 5) || cur.length >= 14) { cues.push(cur); cur = []; } } if (cur.length) cues.push(cur); }
  return cues.map((c, i) => `${i + 1}\n${stamp(c[0].s)} --> ${stamp(Math.min(c.at(-1).e + 0.3, cues[i + 1]?.[0].s ?? 1e9))}\n${c.map((w) => w.w).join(' ')}\n`).join('\n');
}

async function make({ bank, title, id, name, workDir, log, narrate, frames, minutes }) {
  const t0 = Date.now(), entry = byTitle(bank, title);
  if (!entry) throw new Error(`urdu: "${title}" is not one of the finished scripts`);
  const bad = problems(entry);
  if (bad.length) throw new Error(`urdu: the script has problems: ${bad.join('; ')}`); // before any voice request
  fs.mkdirSync(workDir, { recursive: true });
  const sound = path.resolve(workDir, 'urdu-sound');
  const v = await narrate({ scenes: entry.scenes, style: entry.style, dir: path.join(workDir, 'urdu-voice'), log });
  const total = v.frames / 30;
  if (entry.tall && (total < 30 || total > 75)) throw new Error(`urdu: the Short is ${total.toFixed(1)} s (30 to 75 allowed)`);
  urduSounds(path.join(sound, 'sfx'), total, KEYS[bank.indexOf(entry) % KEYS.length]);
  fs.copyFileSync(v.wav, path.join(sound, 'full.wav'));
  const { about, links, tags, hashtags, published, ...rest } = entry, ep = { ...rest, scenes: v.scenes, frames: v.frames };
  log(`[urdu] ${entry.slug}: voice ${v.voice}, ${total.toFixed(1)} s, ${entry.scenes.length} scenes`);
  fs.writeFileSync(path.join(workDir, 'urdu-plan.json'), JSON.stringify({ total, voice: v.voice, wrong: v.wrong, ep }, null, 1));
  if (frames) { const out = path.resolve(workDir, 'stills'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); await drawUrdu({ id, ep, sound, out, frames: frames(ep) }, workDir, { log }); return { total, scenes: v.scenes }; }
  const raw = path.resolve(workDir, 'urdu-raw.mp4'), final = path.resolve(workDir, name);
  await drawUrdu({ id, ep, sound, out: raw }, workDir, { log, minutes });
  await run(['-i', raw, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', final]);
  fs.rmSync(raw, { force: true }); fs.rmSync(sound, { recursive: true, force: true });
  log(`[urdu] ${name}: ${total.toFixed(1)} s made in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  return { final, total, scenes: v.scenes };
}

/** The long video. Returns exactly what the doc lane ships (as renderDiagramEpisode does). */
export async function renderUrduEpisode({ script, workDir, log = console.log, narrate = urduNarration, frames = null }) {
  const r = await make({ bank: URDU_BANK, title: script.title, id: 'UrduWide', name: 'episode.mp4', workDir, log, narrate, frames, minutes: RENDER_MINUTES.long });
  if (frames) return r;
  fs.writeFileSync(path.join(workDir, 'episode.srt'), urduSrt(r.scenes));
  return { final: r.final, total: r.total, chapterLines: [], music: null, cleanupFiles: [], thumbPhotos: [], captionsBurnt: true };
}
/** The Short, with its own upright scenes (UP8). → { file, total } */
export async function renderUrduShort({ title, workDir, log = console.log, narrate = urduNarration, frames = null }) {
  const r = await make({ bank: URDU_SHORTS, title, id: 'UrduTall', name: 'urdu-short.mp4', workDir, log, narrate, frames, minutes: RENDER_MINUTES.short });
  return { file: r.final, total: r.total, scenes: r.scenes };
}
/** A picture of the Short itself, just before its first question covers the drawing. → jpeg buffer or null. */
export async function urduShortStill({ file, scenes }, dir) {
  const s = scenes[0], at = s.cues.punch ? s.cues.punch - 0.1 : s.end - 0.05, out = path.join(dir, 'urdu-short.jpg');
  try { await run(['-ss', at.toFixed(2), '-i', file, '-frames:v', '1', '-q:v', '3', out]); return fs.readFileSync(out); } catch { return null; } // a Short without a thumbnail is still a Short
}
/** UP9: the thumbnail of a finished long script. → jpeg buffer. */
export async function renderUrduThumb(title, { log = () => {} } = {}) {
  const entry = byTitle(URDU_BANK, title);
  if (!entry) throw new Error(`urdu: no thumbnail for "${title}"`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'urdu-thumb-'));
  try { const out = path.join(tmp, 't.jpg'); await drawUrdu({ id: 'UrduThumb', ep: { theme: entry.theme, thumb: entry.thumb, scenes: [], sources: [], frames: 1 }, out }, tmp, { log }); return fs.readFileSync(out); } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
