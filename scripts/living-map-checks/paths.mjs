// Shared paths of the Living Map checking tools (scripts/living-map-checks/*).
// Everything is found from this file's own place, so the tools work on any laptop
// after `git clone`. The tools write nothing into the repository except the
// renderer's props files and placeholder pictures, which are gitignored
// (explainer/public/lf-*.json, explainer/public/scene-media/).
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveBinary } from '../../lib/ffmpeg.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const EXPL = path.join(ROOT, 'explainer');
export const PUB = path.join(EXPL, 'public');
// where the tools put frames, downloads and test output: outside the repository
// (the Windows temp cleaner has wiped scratch files before, so never under AppData\Local\Temp).
// Set ZCODE_SCRATCH to use another folder.
export const SCRATCH = process.env.ZCODE_SCRATCH || path.join(os.homedir(), 'Documents', 'zcode-scratch');
// ffmpeg and ffprobe by the repo's one rule (lib/ffmpeg.mjs): env override FFMPEG_PATH /
// FFPROBE_PATH, the bundled Windows binary in ffmpeg-bin/, else the name on PATH.
export const FF = resolveBinary('ffmpeg');
export const FP = resolveBinary('ffprobe');

/** Ends the tool with a clear message when ffmpeg or ffprobe cannot run. */
export const needFfmpeg = (bin = FF) => {
  let ok = false;
  try { ok = spawnSync(bin, ['-version'], { stdio: 'ignore' }).status === 0; } catch { ok = false; }
  if (!ok) {
    console.error(`${path.basename(bin)} cannot run ("${bin}"). Install ffmpeg on PATH, or set FFMPEG_PATH / FFPROBE_PATH, or put it in ffmpeg-bin/ (lib/ffmpeg.mjs).`);
    process.exit(1);
  }
};
