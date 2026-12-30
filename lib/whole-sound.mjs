// The sound of a video, made on its own before the picture is joined (docs/superpowers/specs/2026-12-27-dark-speech-template.md DS15).
// 30 Dec 2026: ffmpeg 8.0.1 on GitHub lost 3-4 s blocks of sound when voice, music and picture were written in ONE pass,
// without an error: half sentences in Stronger By Morning and Debt Free Doctrine. Every step here is measured.
import path from 'node:path';

const RATE = 8000;
/** Seconds of sound that are really in the file. A lost block leaves the length field right, so the samples are counted. */
export async function soundSeconds(run, file, opts = {}) {
  const pcm = await run(['-i', file, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'], opts);
  return pcm.length / 2 / RATE;
}
export async function mustBeWhole(run, file, total, opts = {}, slack = 0.25) {
  const got = await soundSeconds(run, file, opts);
  if (got < total - slack) throw new Error(`the sound of ${path.basename(file)} is not whole: ${got.toFixed(1)} of ${total.toFixed(1)} s`);
  return got;
}

/**
 * voice.wav + optional music → one finished WAV in `cwd`. voiceAf / musicAf: filters of each; duck: the sidechain that lowers the
 * music while somebody speaks; limit: the last limiter. File names are relative to cwd.
 */
export async function mixSound(run, { cwd, voice, music = null, voiceAf, musicAf, duck, limit, total, out = 'sound.wav' }) {
  const T = total.toFixed(3); const pcm = ['-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le']; const o = { cwd };
  const v = music ? 'sound-voice.wav' : out;
  await run(['-i', voice, '-af', music ? voiceAf : `${voiceAf},${limit}`, '-t', T, ...pcm, v], o);
  await mustBeWhole(run, v, total, o);
  if (!music) return out;
  await run(['-stream_loop', '-1', '-i', music, '-af', musicAf, '-t', T, ...pcm, 'sound-music.wav'], o);
  await mustBeWhole(run, 'sound-music.wav', total, o);
  await run(['-i', v, '-i', 'sound-music.wav', '-filter_complex', `[0:a]asplit[a][k];[1:a][k]${duck}[d];[a][d]amix=2:normalize=0,${limit}[o]`, '-map', '[o]', '-t', T, ...pcm, out], o);
  await mustBeWhole(run, out, total, o);
  return out;
}
export const SOUND_FILES = Object.freeze(['sound.wav', 'sound-voice.wav', 'sound-music.wav']);
