// Prints the ffmpeg / ffprobe path the repo's resolver uses (lib/ffmpeg.mjs).
// Usage: FF="$(node scripts/living-map-checks/ffbin.mjs ffmpeg)"
import { FF, FP } from './paths.mjs';

process.stdout.write((process.argv[2] || 'ffmpeg') === 'ffprobe' ? FP : FF);
