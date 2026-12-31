// Draws the simple explainer: node simple-render.mjs <job.json>, run inside explainer/ (its own packages).
// job = { id: 'SimpleWide' | 'SimpleTall' | 'SimpleThumb', props, out } + frames: [n] with dir → stills instead of the film.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { ensureBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';

const here = import.meta.dirname;
const job = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
await ensureBrowser();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'simple-bundle-'));
try {
  fs.mkdirSync(path.join(tmp, 'public', 'fonts'), { recursive: true }); // only the fonts: public/ also holds other videos' files
  for (const f of ['EBGaramond.ttf', 'EBGaramond-Italic.ttf', 'Inter.ttf', 'jetbrains-mono.ttf']) fs.copyFileSync(path.join(here, 'public', 'fonts', f), path.join(tmp, 'public', 'fonts', f));
  if (job.id === 'SimpleThumb') { fs.copyFileSync(path.join(here, 'public', 'fonts', 'archivo-var.woff2'), path.join(tmp, 'public', 'fonts', 'archivo-var.woff2')); fs.cpSync(path.join(here, 'public', 'tools'), path.join(tmp, 'public', 'tools'), { recursive: true }); }
  const serveUrl = await bundle({ entryPoint: path.join(here, 'remotion', 'simple', 'index.tsx'), publicDir: path.join(tmp, 'public'), outDir: path.join(tmp, 'out') });
  const base = { serveUrl, inputProps: job.props, timeoutInMilliseconds: 120000, logLevel: 'error' };
  const composition = await selectComposition({ ...base, id: job.id });
  const cpus = os.cpus().length;
  if (job.id === 'SimpleThumb') await renderStill({ ...base, composition, output: job.out, imageFormat: 'jpeg', jpegQuality: 95 });
  else if (job.frames) for (const f of job.frames) await renderStill({ ...base, composition, frame: Math.min(f, composition.durationInFrames - 1), output: path.join(job.out, `${String(f).padStart(5, '0')}.jpg`), imageFormat: 'jpeg', jpegQuality: 80, scale: 0.5 });
  else { let said = 0; await renderMedia({ ...base, composition, codec: 'h264', crf: 17, muted: true, imageFormat: 'jpeg', jpegQuality: 92, concurrency: Math.max(1, process.env.CI ? cpus : Math.min(4, cpus - 2)), outputLocation: job.out, onProgress: ({ progress }) => { const n = Math.floor(progress * 10); if (n > said) { said = n; console.log(`[simple] drawn ${n * 10}%`); } } }); }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
