// The template's own music bed and sound effects, made from maths: no licence or copyright claims to worry about.
// Ported unchanged from the approved studio kit (docs/superpowers/specs/2026-12-29-urdu-psychology-template.md UP1).
import fs from 'node:fs';
const SR = 44100;
/** Writes tick, whoosh, stamp, ding and bed .wav into dir. shift: each video gets its own key. */
export function urduSounds(dir, total, shift = 1) {
fs.mkdirSync(dir, {recursive: true});
const save = (name, secs, fn, peak) => {
  const n = Math.round(SR * secs), a = new Float32Array(n);
  let m = 0; for (let i = 0; i < n; i++) { a[i] = fn(i / SR, i); m = Math.max(m, Math.abs(a[i])); }
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(a[i] / m * peak * 32767), 44 + i * 2);
  fs.writeFileSync(`${dir}/${name}.wav`, b);
};
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1;
const sin = (f, t) => Math.sin(2 * Math.PI * f * t);
save('tick', 0.09, t => (sin(1500, t) * 0.5 + rnd() * 0.3) * Math.exp(-t * 70), 0.5);
let lp = 0;
save('whoosh', 0.6, t => { const e = Math.sin(Math.PI * Math.min(1, t / 0.6)) ** 2; lp += (rnd() - lp) * (0.03 + 0.12 * e); return lp * e; }, 0.5);
let l2 = 0;
save('stamp', 0.7, t => { l2 += (rnd() - l2) * 0.25; return sin(62 + 70 * Math.exp(-t * 30), t) * Math.exp(-t * 9) + l2 * Math.exp(-t * 45) * 1.4; }, 0.9);
save('ding', 1.6, t => (sin(880, t) + 0.4 * sin(1760, t) + 0.15 * sin(2640, t)) * Math.exp(-t * 3.5) * Math.min(1, t * 300), 0.4);
// four slow chords, soft felt-piano notes over a pad
const chords = [[110, 164.81, 220, 261.63], [87.31, 174.61, 220, 261.63], [130.81, 196, 246.94, 329.63], [98, 146.83, 196, 246.94]].map(c => c.map(f => f * shift));
const L = 6;
save('bed', total, t => {
  let v = 0;
  const k = Math.floor(t / L), u = t - k * L;
  for (const [j, off] of [[k, u], [k - 1, u + L]]) {
    if (j < 0) continue;
    const c = chords[j % 4], env = Math.min(1, off / 1.6) * Math.max(0, 1 - Math.max(0, off - L) / 1.6);
    for (const f of c) v += (sin(f, t) + 0.5 * sin(f * 1.003, t)) * 0.12 * env;
  }
  const s = 0.75, q = Math.floor(t / s);
  for (let b = 0; b < 4; b++) {
    const i = q - b; if (i < 0) continue;
    const age = t - i * s, c = chords[Math.floor(i * s / L + 1e-6) % 4], f = c[[0, 2, 3, 1, 2, 3, 1, 2][i % 8]] * 2;
    v += (sin(f, t) + 0.25 * sin(2 * f, t)) * Math.exp(-age * 1.9) * Math.min(1, age * 120) * 0.22;
  }
  return v * Math.min(1, t / 2) * Math.min(1, (total - t) / 3);
}, 0.5);
}
export const KEYS = Object.freeze([1, 1.122, 0.891, 1.189, 0.944]);
