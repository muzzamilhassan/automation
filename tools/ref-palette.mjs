// Sample the real colours out of the reference frames — no guessing.
//   node tools/ref-palette.mjs <frame.jpg> [more.jpg ...]
// Prints: per-frame top colours, then an aggregate, then the ACCENT colours only
// (saturated pixels) — which is where the small but important brand colours live.
import sharp from 'sharp';

const files = process.argv.slice(2);
if (!files.length) { console.error('usage: node tools/ref-palette.mjs <img...>'); process.exit(1); }

const clamp = (v) => Math.max(0, Math.min(255, v));
const hex = (r, g, b) => '#' + [r, g, b].map((v) => clamp(v).toString(16).padStart(2, '0')).join('').toUpperCase();

function sat(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
}

const agg = new Map();
const accents = new Map();
const ACCENT_KEYS = new Map(); // quantised accent -> true rgb for reporting

for (const f of files) {
  const img = sharp(f).resize(480, undefined, { fit: 'inside' }).removeAlpha();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const local = new Map();
  for (let i = 0; i < data.length; i += info.channels) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = hex(Math.round(r / 4) * 4, Math.round(g / 4) * 4, Math.round(b / 4) * 4);
    local.set(key, (local.get(key) || 0) + 1);
    agg.set(key, (agg.get(key) || 0) + 1);
    if (sat(r, g, b) > 0.18 && Math.max(r, g, b) > 60) {
      const ak = hex(Math.round(r / 16) * 16, Math.round(g / 16) * 16, Math.round(b / 16) * 16);
      accents.set(ak, (accents.get(ak) || 0) + 1);
    }
  }
  const total = data.length / info.channels;
  const top = [...local.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([k, v]) => `${k} ${(100 * v / total).toFixed(1)}%`);
  console.log(`${f.split(/[\\/]/).pop()}  | ${top.join('  ')}`);
}

const grand = [...agg.values()].reduce((a, b) => a + b, 0);
console.log('\nINK / PAPER (all frames):');
for (const [k, v] of [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)) {
  console.log(`  ${k}  ${(100 * v / grand).toFixed(2)}%`);
}

const ag = [...accents.values()].reduce((a, b) => a + b, 0);
console.log('\nACCENT COLOURS (saturated pixels only):');
for (const [k, v] of [...accents.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16)) {
  console.log(`  ${k}  ${(100 * v / ag).toFixed(2)}% of saturated`);
}
