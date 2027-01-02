// The speech style, making half (docs/superpowers/specs/2026-12-27-dark-speech-template.md): voice → stock clips → video.
// One path for the long video (1920×1080) and the Short (1080×1920). All choices live in lib/speech-reel.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawnSync } from 'node:child_process';
import { resolveBinary } from './ffmpeg.mjs';
import { diagramSkeleton, diagramSrt, diagramChapterLines } from './diagram-plan.mjs';
import { googleNarration, GOOGLE_VOICE } from './google-voice.mjs';
import { SOUND_FILES, mixSound, mustBeWhole } from './whole-sound.mjs';
import { shortSecondsRange } from './speech-short.mjs';
import { clipsUsed, rememberClips, restedFirst } from './speech-clips-used.mjs';
import { PHRASE_CHARS, NEUTRAL_SEARCHES, speechTimeline, speechCaptions, speechCuts, searchesFor, assignClips, clipAllowed, clipFit, speechAss } from './speech-reel.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const EDGE = /^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9]+Neural$/;
export const SPEECH_VOICE = Object.freeze({ edge: 'en-US-ChristopherNeural', kokoro: 'am_onyx', mood: 'serious', pitchHz: -6, speed: 1.07 });
/** DS4b: how Google's voice reads a speech. */
export const SPEECH_GOOGLE = Object.freeze({ tempo: 0.97, style: 'A strong motivational coach speaking straight to one person who is about to give up. Deep, low, serious and intense. Slow and steady, with a clear pause after every hard line. Every word is finished fully. Not shouting, not cheerful, not an advert.' });
export const googleVoiceOf = (pres = {}) => (/^google:([A-Z][a-z]+)$/.exec(String(pres.voice || '').trim()) || [])[1] || null;
const FPS = 30;
const RATE = 48000;

export const ffmpegPath = () => resolveBinary('ffmpeg');
export const run = (args, opts = {}) => new Promise((resolve, reject) => {
  execFile(ffmpegPath(), ['-v', 'error', '-nostdin', '-y', ...args], { maxBuffer: 1 << 28, encoding: 'buffer', timeout: 40 * 60000, ...opts }, (e, out, err) => (e ? reject(new Error(`ffmpeg: ${String(err || e.message).trim().slice(-400)}`)) : resolve(out)));
});
export async function each(list, n, fn) {
  const out = Array(list.length);
  let at = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (at < list.length) { const i = at++; out[i] = await fn(list[i], i); } }));
  return out;
}

/** DS4: the channel's own Edge voice when it has one, else the template's; then the deep local voice as the backup. */
export function speechVoicePlans(kit = {}, pres = {}) {
  const own = String(kit.voice || '').trim();
  const tpl = String(pres.voice || '').trim();
  const edge = EDGE.test(own) ? own : EDGE.test(tpl) ? tpl : SPEECH_VOICE.edge;
  const s = Number(kit.voiceSpeed);
  const speed = Math.round((Number.isFinite(s) && s > 0 ? s : 1) * SPEECH_VOICE.speed * 100) / 100;
  const a = ['--engine', 'edge', '--voice', edge, '--speed', String(speed), '--mood', SPEECH_VOICE.mood, `--pitch=${SPEECH_VOICE.pitchHz}`];
  return [a, a, ['--engine', 'kokoro', '--voice', SPEECH_VOICE.kokoro, '--speed', String(speed), '--mood', SPEECH_VOICE.mood]];
}

/** Reads the lines aloud. → the measured words per line; throws when every voice failed (never a silent line). */
export async function speakLines({ says, dir, kit, pres, plans = speechVoicePlans(kit, pres), mood = SPEECH_VOICE.mood, python = 'python', retryMs = 60000, log = console.log, spawn = spawnSync, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  fs.mkdirSync(dir, { recursive: true });
  const input = path.join(dir, 'lines.json');
  fs.writeFileSync(input, JSON.stringify(says.map((text, i) => ({ i, text, mood }))));
  for (const [n, args] of plans.entries()) {
    if (n === 1) { log(`[speech] voice failed — once more in ${Math.round(retryMs / 1000)}s (finished lines are kept)`); await sleep(retryMs); }
    if (n === 2) log(`[speech] Edge voice failed twice — the backup voice ${args[3]} reads the same words`);
    const r = spawn(python, [path.join(ROOT, 'explainer', 'voice_lines.py'), input, dir, ...args], { stdio: 'inherit' });
    if (r.status === 0) return { voice: args[3], durs: JSON.parse(fs.readFileSync(path.join(dir, 'voice-durations.json'), 'utf8')) };
  }
  throw new Error('speech: every voice failed');
}

/** One mono track: every line placed on the clock. Written sample by sample, so 100+ lines cost no filter graph. */
export async function voiceTrack(lines, dir, totalMs, out) {
  const buf = Buffer.alloc(Math.ceil((totalMs / 1000) * RATE) * 2);
  await each(lines, 4, async (l) => {
    const mp3 = path.join(dir, 'audio', `line-${String(l.i).padStart(2, '0')}.mp3`);
    const d = l.clipTo - l.clipFrom;
    const pcm = await run(['-i', mp3, '-af', `atrim=${l.clipFrom.toFixed(3)}:${l.clipTo.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st=${Math.max(0, d - 0.06).toFixed(3)}:d=0.06`, '-f', 's16le', '-ac', '1', '-ar', String(RATE), '-']);
    const at = Math.max(0, Math.round((l.startMs / 1000 - 0.03) * RATE)) * 2;
    pcm.copy(buf, at, 0, Math.min(pcm.length, buf.length - at));
  });
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + buf.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(buf.length, 40);
  fs.writeFileSync(out, Buffer.concat([head, buf]));
}

async function getJson(url, headers, fetchFn) {
  for (let t = 0; t < 3; t++) {
    try { const r = await fetchFn(url, { headers, signal: AbortSignal.timeout(30000) }); if (r.ok) return await r.json(); if (r.status !== 429 && r.status < 500) return null; } catch { /* once more */ }
    await new Promise((r) => setTimeout(r, 1500 * (t + 1)));
  }
  return null;
}
const pickFile = (files, minSide) => { const f = files.filter((x) => x.link && Math.min(x.w, x.h) > 0).sort((a, b) => Math.min(a.w, a.h) - Math.min(b.w, b.h)); return f.find((x) => Math.min(x.w, x.h) >= minSide) || f[f.length - 1] || null; };

/** Pexels first, Pixabay when Pexels has nothing (DS6). → usable clips, best first. */
export async function searchClips(query, { vertical, minSide, keys, allow = clipAllowed, fetchFn = fetch }) {
  const q = encodeURIComponent(query);
  let found = [];
  if (keys.pexels) {
    const j = await getJson(`https://api.pexels.com/videos/search?per_page=40&orientation=${vertical ? 'portrait' : 'landscape'}&query=${q}`, { Authorization: keys.pexels }, fetchFn);
    found = (j?.videos || []).map((v) => ({ id: `px${v.id}`, url: v.url, dur: v.duration, file: pickFile((v.video_files || []).filter((f) => f.file_type === 'video/mp4').map((f) => ({ w: f.width, h: f.height, link: f.link })), minSide) }));
  }
  if (!found.length && keys.pixabay) {
    const j = await getJson(`https://pixabay.com/api/videos/?key=${keys.pixabay}&per_page=40&safesearch=true&video_type=film&q=${q}`, {}, fetchFn);
    found = (j?.hits || []).map((v) => ({ id: `pb${v.id}`, url: `/${String(v.tags || '').replace(/[^a-z0-9]+/gi, '-')}`, dur: v.duration, file: pickFile(Object.values(v.videos || {}).map((f) => ({ w: f.width, h: f.height, link: f.url })), minSide) }));
  }
  return found.filter((c) => c.file && c.dur >= 4 && c.dur <= 90 && allow(c.url, query))
    .map((c, i) => ({ ...c, fit: clipFit(c.url, query) - i * 0.03 })).sort((a, b) => b.fit - a.fit);
}

export async function brightness(file, at) {
  const b = await run(['-ss', String(at), '-i', file, '-frames:v', '1', '-vf', 'scale=32:32,format=gray', '-f', 'rawvideo', '-']);
  return b.length ? b.reduce((n, x) => n + x, 0) / b.length : 0;
}
async function download(clip, dir, fetchFn, darkest = 5) {
  const f = path.join(dir, `${clip.id}.mp4`);
  if (!fs.existsSync(f)) {
    for (let t = 0; ; t++) {
      try {
        const r = await fetchFn(clip.file.link, { signal: AbortSignal.timeout(120000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
        break;
      } catch (e) { if (t >= 2) throw e; await new Promise((r) => setTimeout(r, 2000 * (t + 1))); }
    }
  }
  const at = Math.min(1, clip.dur / 4);
  const mean = await brightness(f, at);
  if (mean > 170 || mean < darkest) throw new Error(`too ${mean > 170 ? 'bright' : 'dark'} (${Math.round(mean)})`);
  return { path: f, mean };
}

/** Clips for the cuts, downloaded and looked at; a bad one is replaced (3 rounds). Throws under half found (DS6). */
export async function gatherClips(cuts, { dir, vertical, minSide, keys, seed = 0, log = console.log, fetchFn = fetch, get = download, searches = searchesFor(cuts, { seed }), spare = NEUTRAL_SEARCHES.slice(0, 4), allow = clipAllowed, alts = [], darkest = 5, used = null }) {
  fs.mkdirSync(dir, { recursive: true });
  const wanted = [...new Set([...searches, ...alts.filter(Boolean), ...spare])];
  const pools = new Map((await each(wanted, 6, async (q) => [q, restedFirst(await searchClips(q, { vertical, minSide, keys, allow, fetchFn }), used)])));
  const swapped = searches.filter((q, i) => alts[i] && !pools.get(q)?.length).length;
  searches = searches.map((q, i) => (alts[i] && !pools.get(q)?.length ? alts[i] : q));
  if (swapped) log(`[speech] ${swapped} searches found no fitting clip — their second search is used`);
  const got = new Map();
  const bad = new Set();
  let clips = [];
  for (let round = 0; round < 4; round++) {
    clips = assignClips(searches, pools, { bad, keep: clips });
    const need = [...new Map(clips.filter((c) => c && !got.has(c.id)).map((c) => [c.id, c])).values()];
    if (!need.length) break;
    await each(need, 8, async (c) => { try { got.set(c.id, await get(c, dir, fetchFn, darkest)); } catch (e) { bad.add(c.id); log(`[speech] clip ${c.id} dropped: ${String(e.message).slice(0, 80)}`); } });
  }
  clips = clips.map((c) => (c && got.has(c.id) ? c : null));
  const have = clips.filter(Boolean).length;
  if (have < cuts.length / 2) throw new Error(`speech: only ${have} of ${cuts.length} pictures found`);
  // the few cuts still without one borrow the clip that is shown furthest away from them
  const real = clips.map((c, i) => ({ c, i })).filter((x) => x.c);
  clips.forEach((c, i) => {
    if (c) return;
    const gap = new Map();
    for (const x of real) gap.set(x.c.id, Math.min(gap.get(x.c.id) ?? Infinity, Math.abs(x.i - i)));
    const pick = real.reduce((a, x) => (gap.get(x.c.id) > gap.get(a.c.id) ? x : a));
    clips[i] = pick.c; real.push({ c: pick.c, i });
  });
  log(`[speech] pictures: ${cuts.length} cuts, ${new Set(clips.map((c) => c.id)).size} different clips, ${wanted.length} searches, ${bad.size} dropped`);
  return clips.map((c, i) => ({ ...c, ...got.get(c.id), search: searches[i] }));
}

async function segment(cut, clip, nth, out, { W, H }) {
  const N = cut.f1 - cut.f0;
  const room = Math.max(0, clip.dur - N / FPS - 0.3);
  const at = Math.min(room, nth ? 1 + nth * 3.1 : 1);
  const mean = nth && at > 1.5 ? await brightness(clip.path, at + 0.3).catch(() => clip.mean) : clip.mean;
  const gain = Math.max(0.38, Math.min(1.9, 58 / Math.max(mean, 1)));
  await run(['-ss', at.toFixed(2), '-stream_loop', '-1', '-i', clip.path, '-vf',
    `fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},format=gray,lutyuv=y='clip(pow(val/255,1.12)*255*${gain.toFixed(2)}*1.1,0,235)',`
    + `zoompan=z='1.02+0.035*on/${N}':d=1:x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':s=${W}x${H}:fps=${FPS},vignette=PI/4.2,noise=alls=3:allf=t,format=yuv420p`,
    '-frames:v', String(N), '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-threads', '2', out]);
}

/**
 * Spoken lines → a finished video. parts: [{ says: [sentence] }] (a long video's chapters; a Short has one).
 * → { final, total (s), lines, cuts }
 */
export async function makeSpeech({ parts, kit, pres = {}, workDir, vertical = false, music = null, seed = 0, keys, log = console.log, python, retryMs, minSide = process.env.CI ? 1080 : 720, fetchFn = fetch, google = googleNarration, slug = null }) {
  const t0 = Date.now();
  const took = () => `${((Date.now() - t0) / 60000).toFixed(1)} min`;
  fs.mkdirSync(workDir, { recursive: true });
  const dirs = { voice: path.join(workDir, 'speech-voice'), clips: path.join(workDir, 'speech-clips'), seg: path.join(workDir, 'speech-seg') };
  fs.rmSync(dirs.seg, { recursive: true, force: true });
  fs.mkdirSync(dirs.seg, { recursive: true });
  const flat = parts.flatMap((p, si) => p.says.map((say) => ({ si, say })));
  if (!flat.length) throw new Error('speech: nothing to say');
  const wav = path.join(workDir, 'speech-voice.wav');
  let v = null; const name1 = googleVoiceOf(pres);
  if (name1) try { v = await google({ parts, dir: path.join(workDir, 'speech-google'), out: wav, lead: vertical ? 0.35 : 0.9, partGap: 1.5, tail: vertical ? 1.3 : 2.7, log, ...(python ? { python } : {}), cfg: { ...GOOGLE_VOICE, ...SPEECH_GOOGLE, voice: name1 } }); } catch (e) { log(`[speech] Google's voice is not available (${String(e.message).slice(0, 160)}); the backup voice reads the whole video`); }
  const own = Boolean(v); // the narration is already on its clock
  if (!v) { v = await speakLines({ says: flat.map((f) => f.say), dir: dirs.voice, kit, pres, log, ...(python ? { python } : {}), ...(retryMs !== undefined ? { retryMs } : {}) }); Object.assign(v, speechTimeline(flat, v.durs, { vertical })); }
  const { lines, totalMs } = v;
  const total = Math.round((totalMs / 1000) * FPS) / FPS;
  const caps = speechCaptions(lines, { maxChars: vertical ? PHRASE_CHARS.short : PHRASE_CHARS.long });
  const cuts = speechCuts(caps, total).map((c) => ({ ...c, f0: Math.round(c.from * FPS), f1: Math.round(c.to * FPS) })).filter((c) => c.f1 > c.f0);
  log(`[speech] voice ${v.voice}: ${flat.length} lines, ${total.toFixed(1)}s, ${cuts.length} cuts, one every ${(total / cuts.length).toFixed(1)}s (${took()})`);
  const used = clipsUsed(slug); // DS21
  const [clips] = await Promise.all([
    gatherClips(cuts, { dir: dirs.clips, vertical, minSide, seed, used, log, fetchFn, keys: keys || { pexels: process.env.PEXELS_API_KEY, pixabay: process.env.PIXABAY_API_KEY } }),
    own ? null : voiceTrack(lines, dirs.voice, totalMs, wav),
  ]);
  const [W, H] = vertical ? [1080, 1920] : [1920, 1080];
  const uses = new Map();
  const nth = clips.map((c) => { const n = uses.get(c.id) || 0; uses.set(c.id, n + 1); return n; });
  await each(cuts, Math.max(2, Math.min(4, Math.floor(os.cpus().length / 2))), (c, i) => segment(c, clips[i], nth[i], path.join(dirs.seg, `${String(i).padStart(4, '0')}.mp4`), { W, H }));
  log(`[speech] ${cuts.length} pictures ready (${took()})`);
  // the last pass runs INSIDE the work folder: the filter needs plain relative names (a Windows drive colon breaks it)
  fs.writeFileSync(path.join(workDir, 'speech-list.txt'), cuts.map((_, i) => `file 'speech-seg/${String(i).padStart(4, '0')}.mp4'\n`).join(''));
  fs.writeFileSync(path.join(workDir, 'speech.ass'), speechAss(caps, { total, label: pres.brand || kit.label, vertical }), 'utf8');
  const fonts = path.join(workDir, 'speech-fonts');
  fs.mkdirSync(fonts, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'image-tools', 'fonts', 'Roboto-Variable.ttf'), path.join(fonts, 'Roboto.ttf'));
  const hasMusic = music && music.file && fs.existsSync(music.file);
  if (hasMusic) fs.copyFileSync(music.file, path.join(workDir, 'speech-music.mp3'));
  // DS15: the sound is made and measured on its own, then joined to the picture
  await mixSound(run, { cwd: workDir, voice: 'speech-voice.wav', music: hasMusic ? 'speech-music.mp3' : null, total, limit: 'alimiter=limit=0.9',
    voiceAf: 'highpass=f=60,equalizer=f=140:t=q:w=1:g=3,acompressor=threshold=-20dB:ratio=3:attack=8:release=160,loudnorm=I=-16:TP=-2,aresample=48000',
    musicAf: `loudnorm=I=-24:TP=-3,aresample=48000,atrim=0:${total.toFixed(2)},afade=t=in:d=0.8,afade=t=out:st=${(total - 1.5).toFixed(2)}:d=1.5`, duck: 'sidechaincompress=threshold=0.04:ratio=3:attack=30:release=500' });
  const name = vertical ? 'speech-short.mp4' : 'episode.mp4';
  await run(['-f', 'concat', '-i', 'speech-list.txt', '-i', 'sound.wav',
    '-filter_complex', `[0:v]ass=speech.ass:fontsdir=speech-fonts,fade=t=out:st=${(total - 0.7).toFixed(2)}:d=0.7[v]`,
    '-map', '[v]', '-map', '1:a', '-t', total.toFixed(3), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-maxrate', '9M', '-bufsize', '18M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', name], { cwd: workDir });
  await mustBeWhole(run, name, total, { cwd: workDir });
  fs.writeFileSync(path.join(workDir, 'speech-plan.json'), JSON.stringify({ total, voice: v.voice, music: hasMusic ? music.title : null, cuts: cuts.map((c, i) => ({ from: +c.from.toFixed(2), to: +c.to.toFixed(2), text: c.text, search: clips[i].search, clip: clips[i].id, page: clips[i].url })) }, null, 1));
  for (const d of [dirs.seg, dirs.clips, fonts]) fs.rmSync(d, { recursive: true, force: true });
  for (const f of ['speech-voice.wav', 'speech-music.mp3', 'speech-list.txt', ...SOUND_FILES]) fs.rmSync(path.join(workDir, f), { force: true });
  const shown = [...new Set(clips.map((c) => c.id))];
  if (slug) log(`[speech] ${shown.filter((id) => used.has(id)).length} of ${shown.length} clips were also in one of the last videos`);
  log(`[speech] ✅ ${name}: ${total.toFixed(1)}s made in ${took()}`);
  return { final: path.resolve(workDir, name), total, lines, cuts, shown };
}

const daySeed = () => Math.floor(Date.now() / 86400000);

/** DS1: the long video. Returns exactly what the doc lane ships (as renderDiagramEpisode does); throws on any failure. */
export async function renderSpeechEpisode({ slug = null, kit, script, pres = {}, pickMusic = async () => null, workDir, log = console.log, python, voiceRetryMs }) {
  const skeleton = diagramSkeleton(script);
  if (!skeleton.length) throw new Error('speech: the script has no sentences');
  let music = null;
  try { music = await pickMusic(pres.musicMood, { own: false }); } catch { music = null; }
  const r = await makeSpeech({ parts: skeleton.map((s) => ({ says: s.sentences })), kit, pres, workDir, music, slug, seed: daySeed(), log, python, retryMs: voiceRetryMs });
  fs.writeFileSync(path.join(workDir, 'episode.srt'), diagramSrt(r.lines));
  rememberClips(slug, r.shown, { log });
  return { final: r.final, total: r.total, chapterLines: diagramChapterLines(skeleton, r.lines, { leadMs: 900 }), music, cleanupFiles: [], thumbPhotos: [], captionsBurnt: true };
}

/** DS10: the Short. script = { hook, points: [{ line }], closing }. → { file, total } */
export async function renderSpeechShort({ slug = null, kit, script, pres = {}, music = null, workDir, log = console.log, python, seed = daySeed() }) {
  const says = [script.hook, ...(script.points || []).map((p) => p.line), script.closing].map((s) => String(s || '').trim()).filter(Boolean);
  const r = await makeSpeech({ parts: [{ says }], kit, pres, workDir, vertical: true, music, slug, seed: seed + 5, log, python });
  const ok = shortSecondsRange(script);
  if (r.total < ok.min || r.total > ok.max) throw new Error(`speech: the Short is ${r.total.toFixed(1)}s (${ok.min}–${ok.max} allowed)`);
  rememberClips(slug, r.shown, { log });
  return { file: r.final, total: r.total };
}
