// Google's Achird voice for the simple explainer (docs/superpowers/specs/2026-12-29-simple-explainer-template.md SE5, SE6).
// The free allowance is 10 requests a day for each of the two models (measured 29 Dec 2026), so one take holds several chapters
// (a long video = about three requests, a Short = one) and is cut at the chapters afterwards. The words are then timed by listening to the take (Whisper) and matched to the
// script letter by letter, so the script's own spelling is what the picture uses. A take that says something else is refused.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { run } from './speech-render.mjs';

export const GOOGLE_VOICE = Object.freeze({
  voice: 'Achird', tempo: 0.91, models: ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'], maxWrong: 0.15, maxHole: 5, takeWords: 520,
  style: 'A friendly teacher explaining something simple to a friend. Natural, warm and clear, relaxed pace, small pauses, a little curiosity on the questions. Not a news reader, not an advert.',
});
const RATE = 48000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const ONE = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TEN = '- ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
/** 1250 → "one thousand two hundred fifty" */
export function sayNumber(n) {
  if (n < 20) return ONE[n];
  if (n < 100) return TEN[Math.floor(n / 10)] + (n % 10 ? ` ${ONE[n % 10]}` : '');
  for (const [size, name] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1000, 'thousand'], [100, 'hundred']]) {
    if (n >= size) return `${sayNumber(Math.floor(n / size))} ${name}${n % size ? ` ${sayNumber(n % size)}` : ''}`;
  }
  return String(n);
}
/** One written word as the letters a voice says: "$8" → "eightdollars", "2.5" → "twopointfive". Used on script and transcript alike. */
export function letters(word) {
  return String(word || '').toLowerCase().replace(/[’']/g, '')
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/\$(\d+(?:\.\d+)?)/g, '$1 dollars ').replace(/%/g, ' percent ')
    .replace(/\d+(?:\.\d+)?/g, (d) => { const [a, b] = d.split('.'); const y = !b && a.length === 4 && +a >= 1100 && +a < 2100 && +a % 1000 >= 10 ? `${sayNumber(+a.slice(0, 2))} ${+a.slice(2) ? (+a.slice(2) < 10 ? 'oh ' : '') + sayNumber(+a.slice(2)) : 'hundred'}` : null; return y || sayNumber(+a) + (b ? ` point ${[...b].map((c) => ONE[+c]).join(' ')}` : ''); })
    .replace(/&/g, 'and').replace(/[^\p{L}]/gu, '');
}

/** script words + heard [{ word, start, end }] → [{ w, s, e }] for every script word, and the share of letters that differ. */
export function matchWords(scriptWords, heard) {
  const hc = heard.flatMap((h) => { const k = [...letters(h.word)]; return k.map((c, i) => ({ c, s: h.start + ((h.end - h.start) * i) / k.length, e: h.start + ((h.end - h.start) * (i + 1)) / k.length })); });
  const sc = scriptWords.flatMap((w, i) => [...letters(w)].map((c) => ({ c, i })));
  const n = sc.length; const m = hc.length;
  if (!n || !m) return { words: [], wrong: 1, hole: scriptWords.length };
  const D = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 0; i <= n; i++) D[i][0] = i;
  for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (sc[i - 1].c === hc[j - 1].c ? 0 : 1));
  const out = scriptWords.map((w) => ({ w, s: null, e: null })); const hits = scriptWords.map(() => 0);
  for (let i = n, j = m; i > 0 && j > 0;) {
    const same = sc[i - 1].c === hc[j - 1].c;
    if (D[i][j] === D[i - 1][j - 1] + (same ? 0 : 1)) {
      const o = out[sc[i - 1].i]; const h = hc[j - 1];
      if (same) hits[sc[i - 1].i]++;
      if (same || o.s === null) { o.s = o.s === null ? h.s : Math.min(o.s, h.s); o.e = o.e === null ? h.e : Math.max(o.e, h.e); }
      i--; j--;
    } else if (D[i][j] === D[i - 1][j] + 1) i--; else j--;
  }
  let last = Math.max(0, hc[0].s - 0.1);
  for (const [k, o] of out.entries()) { // a word nobody heard sits between its neighbours; time never runs backwards
    if (o.s === null) { const next = out.slice(k + 1).find((x) => x.s !== null); o.s = last; o.e = Math.min(next ? Math.max(last, next.s) : last + 0.25, last + 0.4); }
    o.s = Math.max(o.s, last); o.e = Math.max(o.e, o.s + 0.02); last = o.s;
  }
  // the longest run of script words nobody heard: a hole in the reading, which the share of letters hides in a long take
  let hole = 0; let run = 0; scriptWords.forEach((w, i) => { run = hits[i] * 2 < [...letters(w)].length ? run + 1 : 0; hole = Math.max(hole, run); });
  return { words: out, wrong: D[n][m] / n, hole };
}

async function speak(text, { model, key, voice, style, fetchFn }) {
  const r = await fetchFn('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST', signal: AbortSignal.timeout(240000), headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ model, input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style }] }] }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice }] } }),
  });
  const j = await r.json().catch(() => ({}));
  const a = (j.steps || []).filter((s) => s.type === 'model_output').flatMap((s) => s.content || []).filter((c) => c.type === 'audio').at(-1);
  if (a) return Buffer.from(a.data, 'base64');
  const e = new Error(String(j.error?.message || `HTTP ${r.status}, no sound in the answer`).replace(/\s+/g, ' ').slice(0, 260));
  e.quota = r.status === 429; // "try again in 32.5s" = the minute limit; a day limit is given up at once
  e.waitS = Number((e.message.match(/(?:retry|again) in ([\d.]+)\s*s/i) || [])[1]) || null;
  e.day = e.quota && /per ?day|daily/i.test(JSON.stringify(j.error || ''));
  throw e;
}

async function hear(mp3, { key, fetchFn }) {
  const d = new FormData();
  d.append('file', new Blob([fs.readFileSync(mp3)]), 'a.mp3'); d.append('model', 'whisper-large-v3'); d.append('language', 'en');
  d.append('response_format', 'verbose_json'); d.append('timestamp_granularities[]', 'word');
  const r = await fetchFn('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: d, signal: AbortSignal.timeout(120000) });
  const j = await r.json();
  if (!Array.isArray(j.words) || !j.words.length) throw new Error(String(j.error?.message || 'no words heard').slice(0, 160));
  return j.words;
}
/** The runner's own listener, when Groq does not answer (faster-whisper; setup-render installs it for this look). */
function hearHere(wav, python) {
  const py = 'import sys,json\nfrom faster_whisper import WhisperModel\nm=WhisperModel("base.en",device="cpu",compute_type="int8")\ns,_=m.transcribe(sys.argv[1],word_timestamps=True)\nprint(json.dumps([{"word":w.word.strip(),"start":w.start,"end":w.end} for x in s for w in x.words]))';
  const r = spawnSync(python, ['-c', py, wav], { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 10 * 60000 });
  if (r.status !== 0) throw new Error(`local listener failed: ${String(r.stderr || r.error || '').trim().slice(-160)}`);
  return JSON.parse(r.stdout.trim().split('\n').at(-1));
}

const spokenWords = (s) => s.split(/\s+/).filter((w) => letters(w));
/** Neighbouring chapters share a take, up to `max` words; the groups are about the same size. */
export function groupParts(parts, max = GOOGLE_VOICE.takeWords) {
  const n = parts.map((p) => p.says.join(' ').split(/\s+/).length); const total = n.reduce((a, b) => a + b, 0); const aim = total / Math.ceil(total / max);
  const out = [[]]; let sum = 0;
  n.forEach((w, i) => { if (out.at(-1).length && (sum + w > max || sum + w / 2 > aim)) { out.push([]); sum = 0; } out.at(-1).push(i); sum += w; });
  return out;
}
/** One take: text → { pcm (48 kHz mono), words, model }. Kept on disk by its text, so a second try costs no request. */
async function take(says, breaks, { dir, keys, fetchFn, log, dead, python, sleep, cfg }) {
  const text = says.map((s, i) => (breaks.has(i) ? `\n\n${s}` : s)).join(' ').trim();
  const scriptWords = says.flatMap(spokenWords);
  const id = createHash('sha1').update(`${cfg.voice}|${cfg.tempo}|${cfg.style}|${text}`).digest('hex').slice(0, 14);
  const raw = path.join(dir, `${id}.raw`); const wav = path.join(dir, `${id}.wav`); const meta = path.join(dir, `${id}.json`);
  const load = () => fs.readFileSync(wav).subarray(44);
  if (fs.existsSync(wav) && fs.existsSync(meta)) return { pcm: load(), ...JSON.parse(fs.readFileSync(meta, 'utf8')) };
  let why = 'no model answered';
  for (const model of cfg.models) {
    for (let t = 0; t < 3 && !dead.has(model); t++) {
      try {
        // the free allowance is small: a take that is already here is used before a new one is asked for
        if (!fs.existsSync(raw)) fs.writeFileSync(raw, await speak(text, { model, key: keys.gemini, voice: cfg.voice, style: cfg.style, fetchFn }));
        const pcm = await run(['-i', raw, '-af', `atempo=${cfg.tempo}`, '-f', 's16le', '-ac', '1', '-ar', String(RATE), '-']);
        const small = path.join(dir, `${id}.mp3`);
        fs.writeFileSync(path.join(dir, `${id}.pcm`), pcm);
        await run(['-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', path.join(dir, `${id}.pcm`), '-ar', '16000', '-b:a', '64k', small]);
        let heard = null;
        if (keys.groq) for (let h = 0; h < 2 && !heard; h++) try { heard = await hear(small, { key: keys.groq, fetchFn }); } catch (e) { log(`[voice] listener: ${e.message}`); await sleep(5000); }
        if (!heard) heard = hearHere(small, python);
        const { words, wrong, hole } = matchWords(scriptWords, heard);
        for (const f of [raw, small, path.join(dir, `${id}.pcm`)]) fs.rmSync(f, { force: true }); // a refused take is never read again
        if (wrong > cfg.maxWrong) throw new Error(`the take does not say the script (${Math.round(wrong * 100)}% differs)`);
        if (hole > cfg.maxHole) throw new Error(`the take leaves out ${hole} words in a row`);
        fs.writeFileSync(wav, Buffer.concat([wavHead(pcm.length), pcm]));
        fs.writeFileSync(meta, JSON.stringify({ words, wrong, model }));
        return { pcm, words, wrong, model };
      } catch (e) {
        why = `${model}: ${e.message}`;
        log(`[voice] ${why}`);
        if (/^ffmpeg|local listener/.test(e.message)) throw e; // this machine's fault: another take cannot help
        if (e.day || (e.quota && t >= 2)) { dead.add(model); break; }
        await sleep(e.quota ? Math.min(90, (e.waitS || 30) + 2) * 1000 : 6000 * (t + 1));
      }
    }
  }
  throw new Error(why);
}
export function wavHead(bytes) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + bytes, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(bytes, 40);
  return h;
}
const loudness = (pcm) => { let n = 0; let s = 0; for (let i = 0; i + 1 < pcm.length; i += 2) { const v = pcm.readInt16LE(i); if (v > 400 || v < -400) { s += v * v; n++; } } return n ? Math.sqrt(s / n) : 1; };

/**
 * parts [{ says: [sentence] }] → the whole narration on one clock, written to `out`.
 * lines: [{ si, say, i, startMs, ms, words:[{ w, t0, t1 }] }] (times inside a line count from its start), as speechTimeline gives.
 */
export async function googleNarration({ parts, dir, out, lead = 0.5, partGap = 0.9, tail = 1.6, log = console.log, python = 'python', keys = { gemini: process.env.GEMINI_API_KEY, groq: process.env.GROQ_API_KEY }, fetchFn = fetch, sleep = wait, cfg = GOOGLE_VOICE }) {
  if (!keys.gemini) throw new Error('no Google key');
  fs.mkdirSync(dir, { recursive: true });
  const dead = new Set(); // models whose allowance is used up for today
  const groups = groupParts(parts, cfg.takeWords);
  const takes = []; const of = []; // of[part] = { t: its take, k: its first word there }
  for (const g of groups) {
    const says = g.flatMap((i) => parts[i].says); const breaks = new Set(); let n = 0;
    for (const i of g) { if (n) breaks.add(n); n += parts[i].says.length; }
    const t = await take(says, breaks, { dir, keys, fetchFn, log, dead, python, sleep, cfg }); takes.push(t);
    let k = 0; for (const i of g) { of[i] = { t, k }; k += parts[i].says.reduce((m, s) => m + spokenWords(s).length, 0); of[i].end = k; }
  }
  const loud = new Map(takes.map((t) => [t, loudness(t.pcm)])); const aim = [...loud.values()].sort((a, b) => a - b)[Math.floor(loud.size / 2)];
  const lines = []; const place = [];
  let at = lead; let no = 0;
  for (const [si, p] of parts.entries()) {
    const { t, k: k0, end: k1 } = of[si]; const first = t.words[k0].s; const end = t.words[k1 - 1].e;
    const before = k0 ? (t.words[k0 - 1].e + first) / 2 : 0; const after = t.words[k1] ? (end + t.words[k1].s) / 2 : Infinity; // never a piece of the next chapter
    const from = Math.max(0, before, first - 0.06);
    place.push({ t, at: at - (first - from), from, to: Math.min(after, end + 0.22), gain: Math.max(0.6, Math.min(1.6, aim / loud.get(t))) });
    let k = k0;
    for (const say of p.says) {
      const n = spokenWords(say).length;
      const ws = t.words.slice(k, k + n); k += n;
      if (!ws.length) continue;
      const s0 = ws[0].s;
      lines.push({ si, say, i: no++, startMs: Math.round((at + s0 - first) * 1000), ms: Math.round((ws.at(-1).e - s0) * 1000), words: ws.map((w) => ({ w: w.w, t0: Math.round((w.s - s0) * 1000), t1: Math.round((w.e - s0) * 1000) })) });
    }
    at += end - first + (si < parts.length - 1 ? partGap : tail);
  }
  const buf = Buffer.alloc(Math.ceil(at * RATE) * 2);
  for (const x of place) {
    const a = Math.round(x.from * RATE); const b = Math.min(x.t.pcm.length / 2, Math.round(x.to * RATE)); const fade = Math.round(0.03 * RATE);
    const start = Math.max(0, Math.round(x.at * RATE));
    for (let i = a; i < b; i++) {
      const g = x.gain * Math.min(1, (i - a) / fade, (b - i) / (fade * 2));
      const pos = (start + i - a) * 2;
      if (pos + 1 < buf.length) buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x.t.pcm.readInt16LE(i * 2) * g))), pos);
    }
  }
  fs.writeFileSync(out, Buffer.concat([wavHead(buf.length), buf]));
  log(`[voice] ${cfg.voice}: ${takes.length} takes for ${parts.length} parts, ${(at / 60).toFixed(1)} min (${[...new Set(takes.map((t) => t.model))].join(' + ')}), worst match ${Math.round(Math.max(...takes.map((t) => t.wrong)) * 100)}% off`);
  return { voice: `google:${cfg.voice}`, lines, totalMs: Math.round(at * 1000) };
}
