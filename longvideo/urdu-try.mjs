// Private test of the Urdu psychology template (UP13). It never uploads anything.
//   node longvideo/urdu-try.mjs long|short <number in the bank> <outdir> [--silent] [--stills]
//   node longvideo/urdu-try.mjs thumbs <outdir> [first number]
// --silent = made-up word times and no voice (no allowance used); --stills = one picture per scene, no film.
import fs from 'node:fs';
import path from 'node:path';
import { URDU_BANK } from '../lib/urdu-bank.mjs';
import { URDU_SHORTS } from '../lib/urdu-short-bank.mjs';
import { silentNarration, urduNarration } from '../lib/urdu-voice.mjs';
import { renderUrduEpisode, renderUrduShort, renderUrduThumb } from '../lib/urdu-render.mjs';

const [what, a, b] = process.argv.slice(2), has = (f) => process.argv.includes(f);
if (what === 'thumbs') {
  fs.mkdirSync(a, { recursive: true });
  for (const e of URDU_BANK.slice(Number(b) || 0)) fs.writeFileSync(path.join(a, `${e.slug}.jpg`), await renderUrduThumb(e.title));
} else if (what === 'long' || what === 'short') {
  const entry = (what === 'long' ? URDU_BANK : URDU_SHORTS)[Number(a)];
  if (!entry || !b) throw new Error('usage: urdu-try.mjs long|short <number> <outdir> [--silent] [--stills]');
  // the end of every scene, when everything it shows has arrived
  const frames = has('--stills') ? (ep) => ep.scenes.map((s) => Math.round((s.end - 0.05) * 30)) : null;
  const o = { workDir: b, frames, narrate: has('--silent') ? silentNarration : urduNarration };
  const r = what === 'long' ? await renderUrduEpisode({ script: entry, ...o }) : await renderUrduShort({ title: entry.title, ...o });
  if (what === 'long' && !frames) fs.writeFileSync(path.join(b, 'thumb.jpg'), await renderUrduThumb(entry.title));
  console.log(`[urdu] finished: ${r.final || r.file || path.join(b, 'stills')} (${r.total.toFixed(1)} s)`);
} else throw new Error('usage: urdu-try.mjs long|short|thumbs ...');
