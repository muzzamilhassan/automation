// Turn a 3-second sampling grid into scenes: compare consecutive frames, cut where the picture
// actually changes, and name a representative frame for each run.
//   node tools/ref-scenes.mjs <framesDir> <stepSeconds> [outJson]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const dir = process.argv[2];
const step = Number(process.argv[3] || 3);
const outJson = process.argv[4] || path.join(dir, '..', 'scenes.json');
if (!dir) { console.error('usage: node tools/ref-scenes.mjs <framesDir> <stepSeconds> [outJson]'); process.exit(1); }

const files = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort();
if (!files.length) { console.error('no frames in', dir); process.exit(1); }

const W = 24, H = 14;
async function sig(file) {
  const raw = await sharp(path.join(dir, file)).resize(W, H, { fit: 'fill' }).greyscale().raw().toBuffer();
  return raw;
}

const sigs = [];
for (const f of files) sigs.push(await sig(f));

const dist = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
};

const diffs = [0];
for (let i = 1; i < sigs.length; i++) diffs.push(dist(sigs[i - 1], sigs[i]));

const mean = diffs.slice(1).reduce((a, b) => a + b, 0) / Math.max(diffs.length - 1, 1);
const sd = Math.sqrt(diffs.slice(1).reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(diffs.length - 1, 1));
const threshold = Math.max(6, mean + 1.6 * sd);

const cuts = [];
for (let i = 1; i < diffs.length; i++) if (diffs[i] >= threshold) cuts.push(i);

const bounds = [0, ...cuts, sigs.length];
const scenes = [];
for (let k = 0; k < bounds.length - 1; k++) {
  const a = bounds[k], b = bounds[k + 1];
  if (b <= a) continue;
  const startT = a * step;
  const endT = Math.min(b * step, (sigs.length - 1) * step + step);
  // representative: the middle of the run is the most "settled" frame
  const rep = Math.min(a + Math.floor((b - a) / 2), b - 1);
  scenes.push({
    n: scenes.length + 1,
    startT, endT, dur: endT - startT,
    entryDiff: Math.round((diffs[a] || 0) * 10) / 10,
    frames: [files[a], files[rep], files[b - 1]],
    rep: files[rep],
  });
}

console.log(`frames ${files.length}  step ${step}s  meanDiff ${mean.toFixed(1)}  sd ${sd.toFixed(1)}  threshold ${threshold.toFixed(1)}`);
console.log(`scenes ${scenes.length}`);
const mmss = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.round(t % 60)).padStart(2, '0')}`;
for (const s of scenes.slice(0, 200)) {
  console.log(`#${String(s.n).padStart(3)} ${mmss(s.startT)}-${mmss(s.endT)} (${String(s.dur).padStart(3)}s) d=${String(s.entryDiff).padStart(5)}  ${s.rep}`);
}
fs.writeFileSync(outJson, JSON.stringify({ step, threshold, scenes }, null, 2));
console.log('wrote', outJson);
