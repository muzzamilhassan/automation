// Draws the Urdu psychology template: node urdu-render.mjs <job.json>, run inside explainer/ (its own packages).
// job = { id: 'UrduWide' | 'UrduTall' | 'UrduThumb', ep, sound: folder with ep.wav and sfx/, out } + frames: [n] with out = a folder → stills.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { ensureBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';

const here = import.meta.dirname;
const job = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
await ensureBrowser();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'urdu-bundle-')), pub = path.join(tmp, 'public');
try {
  fs.cpSync(path.join(here, 'public', 'fonts', 'urdu'), path.join(pub, 'fonts'), { recursive: true });
  if (job.sound) { fs.cpSync(path.join(job.sound, 'sfx'), path.join(pub, 'sfx'), { recursive: true }); fs.mkdirSync(path.join(pub, 'ep')); fs.copyFileSync(path.join(job.sound, 'full.wav'), path.join(pub, 'ep', 'full.wav')); }
  const serveUrl = await bundle({ entryPoint: path.join(here, 'remotion', 'urdu', 'index.tsx'), publicDir: pub, outDir: path.join(tmp, 'out') });
  const base = { serveUrl, inputProps: job.ep, timeoutInMilliseconds: 120000, logLevel: 'error' };
  const composition = await selectComposition({ ...base, id: job.id });
  const cpus = os.cpus().length;
  if (job.id === 'UrduThumb') await renderStill({ ...base, composition, output: job.out, imageFormat: 'jpeg', jpegQuality: 92, scale: 2 / 3 });
  else if (job.frames) for (const f of job.frames) await renderStill({ ...base, composition, frame: Math.min(f, composition.durationInFrames - 1), output: path.join(job.out, `${String(f).padStart(5, '0')}.jpg`), imageFormat: 'jpeg', jpegQuality: 88, scale: job.scale || 0.4 });
  else { let said = 0; await renderMedia({ ...base, composition, codec: 'h264', crf: 18, concurrency: Math.max(1, process.env.CI ? cpus : Math.min(3, cpus - 2)), outputLocation: job.out, onProgress: ({ progress }) => { const n = Math.floor(progress * 10); if (n > said) { said = n; console.log(`[urdu] drawn ${n * 10}%`); } } }); }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
process.exit(0);
