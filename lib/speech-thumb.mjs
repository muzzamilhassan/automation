// The speech style's thumbnail (docs/superpowers/specs/2026-12-27-dark-speech-template.md DS12): one close, dark face on
// the right, 2–6 white capitals on the left, the shortest line biggest, the channel's name small underneath.
// The photo is only cropped, mirrored and darkened — nothing is ever added to a person.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { SPEECH_FACES } from './speech-faces.mjs';
import { ffmpegPath } from './speech-render.mjs';

const W = 1280, H = 720;
// Bebas Neue letter widths (parts of 1000), read from the font file
const WIDTH = { A: 401, B: 404, C: 383, D: 406, E: 363, F: 344, G: 391, H: 420, I: 192, J: 265, K: 414, L: 344, M: 538, N: 427, O: 400, P: 386, Q: 400, R: 403, S: 372, T: 364, U: 402, V: 382, W: 557, X: 406, Y: 394, Z: 362, ' ': 160, "'": 188, '.': 188, ',': 188, '!': 210, '?': 363, '&': 417, '-': 270 };
const wide = (s) => [...s].reduce((n, c) => n + (WIDTH[c] ?? 400), 0) / 1000;

/** The title as 1–4 lines that fill the left half: [{ text, size }]. Every word is kept. */
export function thumbLines(title, { width = 590, height = 520, max = 268, gap = 14 } = {}) {
  const words = String(title || '').replace(/[|—–].*$/, '').replace(/[’`]/g, "'").toUpperCase().replace(/[^A-Z0-9 '.,!?&-]/g, '').split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  let best = null;
  const cuts = 1 << Math.min(words.length - 1, 9);
  for (let m = 0; m < cuts; m++) {
    const rows = [[words[0]]];
    words.slice(1).forEach((w, i) => { if (m & (1 << i)) rows.push([w]); else rows[rows.length - 1].push(w); });
    if (rows.length > 4) continue;
    const text = rows.map((r) => r.join(' '));
    let size = text.map((t) => Math.min(max, width / wide(t)));
    const tall = size.reduce((n, s) => n + s * 0.72, 0) + gap * (rows.length - 1);
    if (tall > height) size = size.map((s) => (s * height) / tall);
    const filled = text.reduce((n, t, i) => n + wide(t) * size[i] * size[i], 0);
    // a small word alone on a line ("THE", "IT") wastes the biggest letters
    const weak = text.filter((t) => /^(A|AN|THE|OF|TO|IT|IS|AND|IN|ON|FOR|OR|WHEN|YOU|YOUR|GETS|ARE|WITH)$/.test(t)).length;
    const score = filled * (1 - 0.35 * weak) - (Math.max(...size) - Math.min(...size) > 170 ? 9000 : 0);
    if (!best || score > best.score) best = { score, rows: text.map((t, i) => ({ text: t, size: Math.floor(size[i]) })) };
  }
  return best.rows;
}

/** n photos for the n-th video of the style: the list is walked in order, so nothing repeats until it is used up. */
export function pickFaces(turn, n = 1, faces = SPEECH_FACES) {
  const k = faces.length;
  return Array.from({ length: Math.min(n, k) }, (_, i) => faces[(((turn + i * Math.floor(k / 3)) % k) + k) % k]);
}
/** Long videos and Shorts take turns from opposite ends of the day, so the two never share a photo in a day. */
export const faceTurn = (vertical, now = Date.now()) => { const d = Math.floor(now / 86400000); return vertical ? d : d + Math.floor(SPEECH_FACES.length / 2); };

export async function fetchFaces({ dir, turn, n = 1, fetchFn = fetch, log = console.log }) {
  fs.mkdirSync(dir, { recursive: true });
  const out = [];
  for (const f of pickFaces(turn, n + 2)) {
    if (out.length >= n) break;
    const p = path.join(dir, `speech-face-${f.id}.jpg`);
    try {
      const r = await fetchFn(`https://images.pexels.com/photos/${f.id}/pexels-photo-${f.id}.jpeg?auto=compress&cs=tinysrgb&w=2400`, { signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      fs.writeFileSync(p, Buffer.from(await r.arrayBuffer()));
      out.push(p);
    } catch (e) { log(`[speech] thumbnail photo ${f.id} skipped: ${String(e.message).slice(0, 80)}`); }
  }
  return out;
}

/** Where the photo sits: the face about 84% of the picture's height, its middle at 72% of the width. */
export function facePlace(f) {
  const tall = Math.max(0.2, f.bottom - f.top);
  const h = Math.round((H * (f.animal ? 0.9 : 0.86)) / tall);
  let w = Math.round((h * f.w) / f.h);
  let hh = h;
  if (hh < H) { w = Math.round((w * H) / hh); hh = H; }
  const cx = f.flip ? 1 - f.cx : f.cx;
  let x = Math.round(W * 0.72 - cx * w);
  if (x + w < W) x = W - w; // never a black strip on the right
  const y = Math.round(Math.min(0, Math.max(H - hh, H * 0.5 - ((f.top + f.bottom) / 2) * hh)));
  return { w, h: hh, x, y };
}

/** A dark photo is opened a little so the face still reads on a phone: the face area's brightness → a gamma. */
export const faceGamma = (mean) => { const m = Math.min(250, Math.max(4, mean)) / 255; return Math.round(Math.min(1.6, Math.max(0.95, Math.log(m) / Math.log(0.3))) * 100) / 100; };
async function faceMean(dir, f) {
  const box = f ? `crop=iw*0.4:ih*${(f.bottom - f.top).toFixed(3)}:iw*${Math.max(0, Math.min(0.6, f.cx - 0.2)).toFixed(3)}:ih*${f.top.toFixed(3)},` : '';
  const out = await new Promise((res) => execFile(ffmpegPath(), ['-v', 'error', '-nostdin', '-i', 'p.jpg', '-vf', `${box}scale=24:24,format=gray`, '-frames:v', '1', '-f', 'rawvideo', '-'], { cwd: dir, encoding: 'buffer', timeout: 60000 }, (e, o) => res(e ? null : o)));
  return out && out.length ? out.reduce((n, x) => n + x, 0) / out.length : 77;
}

export async function renderSpeechThumb(title, photo, { label = '' } = {}) {
  const id = Number(/speech-face-(\d+)/.exec(String(photo))?.[1]);
  const face = SPEECH_FACES.find((f) => f.id === id) || null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'speech-thumb-'));
  try {
    fs.copyFileSync(path.join(path.resolve(import.meta.dirname, '..'), 'image-tools', 'fonts', 'BebasNeue-Regular.ttf'), path.join(tmp, 'b.ttf'));
    fs.copyFileSync(photo, path.join(tmp, 'p.jpg'));
    const rows = thumbLines(title);
    const tall = rows.reduce((n, r) => n + r.size * 0.72, 0) + 14 * (rows.length - 1);
    let y = (H - tall) / 2 - 14;
    let text = '';
    rows.forEach((r, i) => {
      fs.writeFileSync(path.join(tmp, `t${i}.txt`), r.text);
      // a capital stands 0.70 of the size tall and starts 0.20 below the font's own top
      text += `,drawtext=fontfile=b.ttf:textfile=t${i}.txt:expansion=none:fontsize=${r.size}:fontcolor=white:borderw=2:bordercolor=white:shadowcolor=black@0.55:shadowx=4:shadowy=4:x=64:y=${Math.round(y)}`;
      y += r.size * 0.72 + 14;
    });
    const mark = String(label).toUpperCase().replace(/[^A-Z0-9 ]/g, '').split(/\s+/).filter(Boolean).map((w) => [...w].join(' ')).join('   ');
    if (mark) { fs.writeFileSync(path.join(tmp, 'm.txt'), mark); text += `,drawtext=fontfile=b.ttf:textfile=m.txt:expansion=none:fontsize=21:fontcolor=white@0.6:x=68:y=${Math.round(y + 10)}`; }
    const p = face ? facePlace(face) : null;
    const gamma = faceGamma(await faceMean(tmp, face));
    const place = p
      ? `scale=${p.w}:${p.h}:flags=lanczos${face.flip ? ',hflip' : ''}[s];color=black:s=${W}x${H}:d=1[k];[k][s]overlay=${p.x}:${p.y}:shortest=1,setsar=1`
      : `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`;
    // the dark side: full black up to the photo's own left edge, then open slowly
    const from = Math.min(0.42, Math.max(0.24, p ? p.x / W + 0.02 : 0.24));
    const shade = `color=black:s=192x108:d=1,format=rgba,geq=r=0:g=0:b=0:a='255*max(0,min(0.97,0.97*(1-(X-${(from * 192).toFixed(1)})/${(0.36 * 192).toFixed(1)})))',scale=${W}:${H}[g]`;
    await new Promise((resolve, reject) => {
      execFile(ffmpegPath(), ['-v', 'error', '-nostdin', '-y', '-i', 'p.jpg', '-filter_complex',
        `[0:v]${place},eq=contrast=1.14:brightness=-0.04:saturation=0.85:gamma=${gamma},colorbalance=rs=-.03:bs=.07:rh=.04:bh=-.03,unsharp=5:5:0.6,vignette=PI/5[a];${shade};[a][g]overlay=format=auto${text}[o]`,
        '-map', '[o]', '-frames:v', '1', '-q:v', '2', 'o.jpg'], { cwd: tmp, timeout: 120000 }, (e, _o, err) => (e ? reject(new Error(`speech thumbnail: ${String(err || e.message).slice(-300)}`)) : resolve()));
    });
    return fs.readFileSync(path.join(tmp, 'o.jpg'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
