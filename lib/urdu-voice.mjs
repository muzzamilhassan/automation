// The approved Lahore voice and its word times (docs/superpowers/specs/2026-12-29-urdu-psychology-template.md UP2–UP4).
// One take for the whole script: the free Google allowance is 10 requests a day, shared with another channel. Google gives no word
// times, so Whisper listens to the take and its words are matched to the script letter by letter. No backup voice (UP3).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { run } from './speech-render.mjs';
import { key, spoken, words } from './urdu-script.mjs';

export const URDU_VOICE = Object.freeze({ voice: 'ur-pk-tutor-1', model: 'gemini-3.8-flash-tts', maxWrong: 0.12, takes: 3,
  style: 'warm, calm documentary storyteller speaking to one friend, natural Pakistani Urdu, curious, steady pace, short pauses between sentences' });
const wait = ms => new Promise(r => setTimeout(r, ms));
export const tokensOf = scenes => scenes.flatMap((s, id) => words(s.say).map(w => ({ id, ...w })));

/** Gives every script word its time. heard = [{ word, start, end }]. → share of letters that differ (0..1). */
export function matchTokens(toks, heard) {
  const hc = [];
  for (const w of heard) { const k = [...key(w.word)]; k.forEach((c, i) => hc.push({ c, s: w.start + (w.end - w.start) * i / k.length, e: w.start + (w.end - w.start) * (i + 1) / k.length })); }
  const sc = toks.flatMap((t, i) => [...key(t.w)].map(c => ({ c, i }))), n = sc.length, m = hc.length;
  if (!n || !m) return 1;
  const D = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 0; i <= n; i++) D[i][0] = i; for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (sc[i - 1].c === hc[j - 1].c ? 0 : 1));
  for (let i = n, j = m; i > 0 && j > 0;) {
    const sub = sc[i - 1].c === hc[j - 1].c ? 0 : 1;
    if (D[i][j] === D[i - 1][j - 1] + sub) { const t = toks[sc[i - 1].i], h = hc[j - 1]; t.s = Math.min(t.s ?? 1e9, h.s); t.e = Math.max(t.e ?? 0, h.e); i--; j--; }
    else if (D[i][j] === D[i - 1][j] + 1) i--; else j--;
  }
  toks.forEach((t, i) => { if (t.s === undefined) { t.s = toks[i - 1]?.e ?? 0; t.e = t.s + 0.15; } });
  return D[n][m] / n;
}
/** The sound inside a wav: { sr, data } (16 bit, one channel). */
export function wavData(wav) {
  let o = 12, sr = 24000, data = null;
  while (o < wav.length - 8) { const c = wav.toString('latin1', o, o + 4), z = wav.readUInt32LE(o + 4); if (c === 'fmt ') sr = wav.readUInt32LE(o + 12); if (c === 'data') { data = wav.subarray(o + 8, Math.min(wav.length, o + 8 + z)); break; } o += 8 + z + (z & 1); }
  if (!data) throw new Error('the voice file has no sound');
  return { sr, data };
}
/** Pauses after . ? , are measured from the sound itself: more exact than Whisper. */
export function measurePauses(toks, { sr, data }) {
  const H = 0.01, step = Math.round(sr * H), rms = [];
  for (let i = 0; i + step * 2 <= data.length; i += step * 2) { let q = 0; for (let k = 0; k < step; k++) { const v = data.readInt16LE(i + k * 2) / 32768; q += v * v; } rms.push(Math.sqrt(q / step)); }
  const quiet = [...rms].sort((a, b) => a - b)[Math.floor(rms.length * 0.9)] * 0.06;
  const pause = (a, b) => { let best = null, st = -1; const z = Math.min(rms.length, Math.ceil(b / H)); for (let i = Math.max(0, Math.floor(a / H)); i <= z; i++) { if (i < z && rms[i] < quiet) { if (st < 0) st = i; } else if (st >= 0) { if (!best || i - st > best[1] - best[0]) best = [st, i]; st = -1; } } return best && best[1] - best[0] >= 8 ? [best[0] * H, best[1] * H] : null; };
  for (let i = 0; i < toks.length - 1; i++) if (/[۔؟،:]$/.test(toks[i].w)) { const a = toks[i], b = toks[i + 1], z = pause((a.s + a.e) / 2, Math.max(b.s + 0.25, (b.s + b.e) / 2)); if (z) { a.e = z[0]; b.s = z[1]; b.e = Math.max(b.e, b.s + 0.1); } }
}
/** Every scene plays its own cut of the one recording. → { scenes, frames } */
export function timeline(scenesIn, toks, total) {
  const clean = w => w.normalize('NFC').replace(/[\u064F\u0651]/g, ''); let t = 0.4;
  const scenes = scenesIn.map((s, k) => {
    const ws = toks.filter(x => x.id === k);
    if (!ws.length) { const r = { ...s, start: t, end: t + s.secs, cues: {}, words: [] }; t = r.end; return r; }
    const prev = toks.filter(x => x.id < k).at(-1), next = toks.find(x => x.id > k);
    const from = Math.max(prev ? (prev.e + ws[0].s) / 2 : 0, ws[0].s - 0.08), to = Math.min(next ? (ws.at(-1).e + next.s) / 2 : total, ws.at(-1).e + 0.35), off = t - ws[0].s, R = x => +(x + off).toFixed(3);
    const r = { ...s, start: t, end: R(ws.at(-1).e), audio: { from, to, at: from + off }, cues: Object.fromEntries(ws.flatMap(w => w.cues.map(c => [c, R(w.s)]))), words: ws.map(w => ({ w: clean(w.w), s: R(w.s), e: R(w.e) })) };
    t = r.end + (s.secs ?? s.gap ?? 0.5); return r;
  });
  return { scenes, frames: Math.ceil((t + 0.5) * 30) };
}

async function speak(text, { key: apiKey, cfg, fetchFn }) {
  const r = await fetchFn('https://generativelanguage.googleapis.com/v1beta/interactions', { method: 'POST', signal: AbortSignal.timeout(170000), headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({ model: cfg.model, input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: cfg.style }] }] }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice: cfg.voice }] } }) });
  const j = await r.json().catch(() => ({})), a = (j.steps ?? []).filter(s => s.type === 'model_output').flatMap(s => s.content ?? []).filter(c => c.type === 'audio').at(-1);
  if (a) return Buffer.from(a.data, 'base64');
  const e = new Error(String(j.error?.message || `HTTP ${r.status}, no sound in the answer`).replace(/\s+/g, ' ').slice(0, 240));
  e.day = r.status === 429 && /per ?day|daily/i.test(JSON.stringify(j.error || ''));
  throw e;
}
async function hear(mp3, { key: apiKey, fetchFn }) {
  const d = new FormData();
  d.append('file', new Blob([fs.readFileSync(mp3)]), 'small.mp3'); d.append('model', 'whisper-large-v3'); d.append('language', 'ur'); d.append('response_format', 'verbose_json'); d.append('timestamp_granularities[]', 'word');
  const j = await (await fetchFn('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { authorization: `Bearer ${apiKey}` }, body: d, signal: AbortSignal.timeout(80000) })).json();
  if (!Array.isArray(j.words) || !j.words.length) throw new Error(`no words heard: ${String(j.error?.message || '').slice(0, 160)}`);
  return j.words;
}
/** script → { wav, scenes, frames, wrong }. A take is kept on disk by its text, so a second try of the job costs no request. */
export async function urduNarration({ scenes, style, dir, log = console.log, keys = { gemini: process.env.GEMINI_API_KEY, groq: process.env.GROQ_API_KEY }, fetchFn = fetch, sleep = wait, ffmpeg = run, cfg = URDU_VOICE }) {
  if (!keys.gemini || !keys.groq) throw new Error('the Urdu voice needs GEMINI_API_KEY and GROQ_API_KEY');
  fs.mkdirSync(dir, { recursive: true });
  const c = { ...cfg, style: style || cfg.style }, text = scenes.map(spoken).filter(Boolean).join('\n\n');
  const id = createHash('sha1').update(`${c.voice}|${c.model}|${c.style}|${text}`).digest('hex').slice(0, 14), wav = path.join(dir, `${id}.wav`), small = path.join(dir, `${id}.mp3`);
  let why = '';
  for (let n = 1; n <= c.takes; n++) {
    for (let i = 0; i < 3 && !fs.existsSync(wav); i++) {
      try { fs.writeFileSync(wav, await speak(text, { key: keys.gemini, cfg: c, fetchFn })); } catch (e) { why = e.message; log(`[urdu voice] ${why}`); if (e.day) throw new Error(`the voice allowance is used up for today: ${why}`); await sleep(8000 * (i + 1)); }
    }
    if (!fs.existsSync(wav)) throw new Error(`the Urdu voice did not answer: ${why}`);
    await ffmpeg(['-i', wav, '-ac', '1', '-ar', '16000', '-b:a', '48k', small]); // a small upload is fast
    let heard = null;
    for (let i = 0; i < 4 && !heard; i++) try { heard = await hear(small, { key: keys.groq, fetchFn }); } catch (e) { why = e.message; log(`[urdu voice] listener: ${why}`); await sleep(10000 * (i + 1)); }
    if (!heard) throw new Error(`the word times are missing (${why}); the take is kept`); // the take may be good: never ask for another one
    const toks = tokensOf(scenes), wrong = matchTokens(toks, heard);
    log(`[urdu voice] take ${n}: differs from the script by ${(wrong * 100).toFixed(1)}%`);
    if (wrong <= c.maxWrong) { const sound = wavData(fs.readFileSync(wav)); measurePauses(toks, sound); return { wav, wrong, voice: `google:${c.voice}`, ...timeline(scenes, toks, sound.data.length / 2 / sound.sr) }; }
    why = `${(wrong * 100).toFixed(1)}% of the letters differ`; fs.rmSync(wav, { force: true });
  }
  throw new Error(`the voice did not read the script correctly ${c.takes} times (${why})`);
}
/** Made-up word times at the pace of the approved videos, and a silent file: for looking at pictures without using the allowance. */
export function silentNarration({ scenes, dir }) {
  fs.mkdirSync(dir, { recursive: true });
  const toks = tokensOf(scenes); let t = 0.2;
  toks.forEach((w, i) => { const d = 0.15 + 0.042 * key(w.w).length; w.s = t; w.e = t + d; t += d + (/[۔؟]$/.test(w.w) ? 0.45 : /[،:]$/.test(w.w) ? 0.22 : 0.02) + (toks[i + 1] && toks[i + 1].id !== w.id ? 0.3 : 0); });
  const sr = 24000, n = Math.ceil((t + 0.5) * sr) * 2, h = Buffer.alloc(44), wav = path.join(dir, 'silent.wav');
  h.write('RIFF', 0); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
  fs.writeFileSync(wav, Buffer.concat([h, Buffer.alloc(n)]));
  return { wav, wrong: 0, voice: 'silent', ...timeline(scenes, toks, t + 0.5) };
}
