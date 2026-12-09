// How still is a rendered video? Reads RAW GREY frames made by ffmpeg (line below) and
// measures, for every moment, how much the PICTURE changed during the next two seconds —
// captions and year counter left out (the bottom 20 % of the frame). Lists the stillest
// windows so they can be looked at by eye.
//
//   ffmpeg -y -i episode.mp4 -vf "fps=4,scale=480:270,format=gray" -f rawvideo frames.raw
//   node scripts/living-map-checks/still-measure.mjs frames.raw 4 480 270 2
//
// Reading the numbers (0–255 grey scale, 0 = frozen): a dark map changes few pixels even when
// its camera moves, and a small travelling dot changes very few — the tool FINDS candidates,
// the eyes decide. For comparison: the last map-only sample had 123 of 766 two-second windows
// under 2 and 8 still stretches of 3+ seconds; the first mixed sample under the two-second
// rule had 42 of 773 and 3 (all looked at: a moving camera and a small dot).
// Usage: node scripts/living-map-checks/still-measure.mjs <frames.raw> <fps> <width> <height> [secondsAhead=2]
import fs from 'node:fs';

const [file, fpsArg, wArg, hArg, aheadArg] = process.argv.slice(2);
if (!file || !fpsArg || !wArg || !hArg) {
  console.error('usage: still-measure.mjs <frames.raw> <fps> <width> <height> [secondsAhead=2]');
  process.exit(1);
}
const fps = Number(fpsArg), W = Number(wArg), H = Number(hArg);
const ahead = Number(aheadArg || 2);
const buf = fs.readFileSync(file);
const size = W * H;
const n = Math.floor(buf.length / size);
const rows = Math.round(H * 0.8); // the picture area: everything above the captions
const frame = (i) => buf.subarray(i * size, i * size + size);
const diff = (a, b) => {
  let sum = 0;
  for (let y = 0; y < rows; y++) {
    const o = y * W;
    for (let x = 0; x < W; x++) sum += Math.abs(a[o + x] - b[o + x]);
  }
  return sum / (rows * W);
};
const step = Math.round(ahead * fps);
const d = [];
for (let i = 0; i + step < n; i++) d.push({ t: i / fps, v: diff(frame(i), frame(i + step)) });
const sorted = [...d].sort((a, b) => a.v - b.v);
const mean = d.reduce((s, x) => s + x.v, 0) / d.length;
console.log(`${n} frames (${(n / fps).toFixed(1)} s), ${d.length} windows of ${ahead} s; mean change ${mean.toFixed(2)}, median ${sorted[Math.floor(sorted.length / 2)].v.toFixed(2)} (0-255 grey scale, 0 = frozen)`);
for (const th of [0.25, 0.5, 1, 2]) console.log(`  windows changing less than ${th}: ${d.filter((x) => x.v < th).length}`);
console.log('the 20 stillest windows (start second -> how much the picture changed by the end of the window):');
for (const x of sorted.slice(0, 20)) console.log(`  ${x.t.toFixed(2)}s  ${x.v.toFixed(2)}`);
// longer stretches in which no two-second window changed much (under 2 = only drift and flowing light)
const low = [];
let run = null;
for (const x of d) {
  if (x.v < 2) { run = run || { from: x.t, to: x.t }; run.to = x.t; }
  else if (run) { low.push(run); run = null; }
}
if (run) low.push(run);
const longLow = low.filter((r) => r.to - r.from + ahead >= 3);
console.log(`stretches of 3+ seconds where every two-second window changed less than 2: ${longLow.map((r) => `${r.from.toFixed(1)}-${(r.to + ahead).toFixed(1)}s`).join(', ') || 'none'}`);
