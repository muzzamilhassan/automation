// Tries the Money Page on this machine: node --env-file=.env longvideo/page-try.mjs long <1-10> | short "<title part>" [--film] [--plain] [--out <folder>]
// Without --film: one still per scene (fast). With it: the finished video. --plain: grey in place of every film (no request to Pexels).
import path from 'node:path';
import { renderPageEpisode, renderPageShort } from '../lib/page-render.mjs';
import { PAGE_LONG_BANK } from '../lib/page-long-bank.mjs';
import { PAGE_SHORTS } from '../lib/page-short-bank.mjs';
import { pageShortScript } from '../lib/page-short.mjs';

const [mode, which] = process.argv.slice(2); const opt = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const keys = process.argv.includes('--plain') ? { plain: true } : undefined;
const kit = { label: 'The Money Rulebook' };
const frames = process.argv.includes('--film') ? null : (p) => p.scenes.map((s) => Math.round((s.to - 0.25) * 30));
const list = mode === 'long' ? [PAGE_LONG_BANK[Number(which) - 1]] : PAGE_SHORTS.filter((s) => s.title.toLowerCase().includes(String(which || '').toLowerCase()));
if (!list[0]) throw new Error('no such script');
for (const b of list) {
  const workDir = path.resolve(opt('--out') || path.join('longvideo', 'out', 'page-try'), `${mode}-${b.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30)}`);
  const r = mode === 'long' ? await renderPageEpisode({ kit, script: b, workDir, frames, keys }) : await renderPageShort({ kit, script: pageShortScript(b, 'page-bank'), workDir, frames, keys });
  console.log(workDir, r.total);
}
