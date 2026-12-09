// Join same-sized frames into one contact sheet (grid), each cell numbered in its corner.
// Frames made by frames-every.sh / frames-window.sh / stills.mjs. Built with ffmpeg xstack
// (ffmpeg's `tile` filter made a one-cell sheet on one Windows machine).
// Usage: node scripts/living-map-checks/sheet.mjs <out.jpg> <cols> <cellWidth> <a.jpg> [<b.jpg> ...]
//   e.g. node scripts/living-map-checks/sheet.mjs sheet1.jpg 4 480 frames/f0002.jpg frames/f0004.jpg ...
//        (in bash: node scripts/living-map-checks/sheet.mjs sheet1.jpg 4 480 frames/*.jpg)
import { spawnSync } from 'node:child_process';
import { FF, needFfmpeg } from './paths.mjs';

const [out, colsArg, wArg, ...files] = process.argv.slice(2);
if (!out || !colsArg || !wArg || !files.length) {
  console.error('usage: sheet.mjs <out.jpg> <cols> <cellWidth> <a.jpg> [<b.jpg> ...]');
  process.exit(1);
}
needFfmpeg();
const COLS = Number(colsArg), W = Number(wArg), H = Math.round((W * 9) / 16);
const args = ['-y', '-loglevel', '16'];
for (const f of files) args.push('-i', f);
const filters = files.map((_, i) => `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=0x000000,drawtext=text='${i}':x=8:y=6:fontsize=${Math.round(H / 12)}:fontcolor=0xFFD866:box=1:boxcolor=0x000000AA[v${i}]`);
filters.push(`${files.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${files.length}:layout=${files.map((_, i) => `${(i % COLS) * W}_${Math.floor(i / COLS) * H}`).join('|')}:fill=0x000000[out]`);
args.push('-filter_complex', filters.join(';'), '-map', '[out]', '-frames:v', '1', '-update', '1', '-q:v', '3', out);
const r = spawnSync(FF, args, { encoding: 'utf8' });
console.log(r.status === 0 ? `sheet: ${out} (${files.length} frames)` : `FAILED ${r.status}\n${(r.stderr || '').slice(-600)}`);
