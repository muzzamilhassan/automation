// The speech style, making half (docs/superpowers/specs/2026-12-27-dark-speech-template.md): voice → stock clips → video.
// One path for the long video (1920×1080) and the Short (1080×1920). All choices live in lib/speech-reel.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawnSync } from 'node:child_process';
import { resolveBinary } from './ffmpeg.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const EDGE = /^[a-z]{2}-[A-Z]{2}-[A-Za-z0-9]+Neural$/;
const SPEECH_VOICE = Object.freeze({ edge: 'en-US-ChristopherNeural', kokoro: 'am_onyx', mood: 'serious', pitchHz: -6, speed: 1.07 });
const RATE = 48000;

const ffmpegPath = () => resolveBinary('ffmpeg');
export const run = (args, opts = {}) => new Promise((resolve, reject) => {
  execFile(ffmpegPath(), ['-v', 'error', '-nostdin', '-y', ...args], { maxBuffer: 1 << 28, encoding: 'buffer', timeout: 40 * 60000, ...opts }, (e, out, err) => (e ? reject(new Error(`ffmpeg: ${String(err || e.message).trim().slice(-400)}`)) : resolve(out)));
});
async function each(list, n, fn) {
  const out = Array(list.length);
  let at = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (at < list.length) { const i = at++; out[i] = await fn(list[i], i); } }));
  return out;
}

/** DS4: the channel's own Edge voice when it has one, else the template's; then the deep local voice as the backup. */
function speechVoicePlans(kit = {}, pres = {}) {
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

