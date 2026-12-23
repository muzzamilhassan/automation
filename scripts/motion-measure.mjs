#!/usr/bin/env node
// Dry-run motion measure (docs/superpowers/specs/2026-12-23-dryrun-motion-measure.md MM6):
//   node scripts/motion-measure.mjs <episode.mp4> [props.json] [--out <dir>]
// Prints one summary line and the stills of 7 s or more; with --out also writes motion.json + motion.txt there.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { resolveBinary } from '../lib/ffmpeg.mjs';
import { MOTION_FILTER, motionSummary, summaryText } from '../lib/motion-measure.mjs';

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outDir = outIdx >= 0 ? args[outIdx + 1] : null;
const [video, propsFile] = outIdx >= 0 ? args.filter((a, i) => i !== outIdx && i !== outIdx + 1) : args;
if (!video || !fs.existsSync(video)) { console.error('usage: node scripts/motion-measure.mjs <episode.mp4> [props.json] [--out <dir>]'); process.exit(2); }

const r = spawnSync(resolveBinary('ffmpeg'), ['-hide_banner', '-nostats', '-i', video, '-vf', MOTION_FILTER, '-an', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const log = r.stderr || '';
const d = log.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
if (r.status !== 0 || !d) { console.error(`ffmpeg failed (status ${r.status}${r.error ? `, ${r.error.message}` : ""}): ${log.slice(-400)}`); process.exit(1); }
const durationS = +d[1] * 3600 + +d[2] * 60 + +d[3];
let props = null;
try { if (propsFile && fs.existsSync(propsFile)) props = JSON.parse(fs.readFileSync(propsFile, 'utf8')); } catch { props = null; }

const s = motionSummary({ log, durationS, props });
const lines = [summaryText(s), ...s.long_stills.map((x) => `  still ${x.dur_s} s at ${x.start_s} s${x.scene ? ` — ${x.scene}` : ''}`)];
console.log(lines.join('\n'));
if (outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'motion.json'), JSON.stringify(s, null, 2));
  fs.writeFileSync(path.join(outDir, 'motion.txt'), `${lines.join('\n')}\n`);
}
