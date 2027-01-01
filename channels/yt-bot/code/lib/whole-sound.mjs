// The sound of a video, made on its own before the picture is joined (docs/superpowers/specs/2026-12-27-dark-speech-template.md DS15).
// 30 Dec 2026: ffmpeg 8.0.1 on GitHub lost 3-4 s blocks of sound when voice, music and picture were written in ONE pass,
// without an error: half sentences in Stronger By Morning and Debt Free Doctrine. Every step here is measured.
import path from 'node:path';

const RATE = 8000;
/** Seconds of sound that are really in the file. A lost block leaves the length field right, so the samples are counted. */
async function soundSeconds(run, file, opts = {}) {
  const pcm = await run(['-i', file, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'], opts);
  return pcm.length / 2 / RATE;
}
export async function mustBeWhole(run, file, total, opts = {}, slack = 0.25) {
  const got = await soundSeconds(run, file, opts);
  if (got < total - slack) throw new Error(`the sound of ${path.basename(file)} is not whole: ${got.toFixed(1)} of ${total.toFixed(1)} s`);
  return got;
}

