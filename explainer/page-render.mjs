// Draws the Money Page: node page-render.mjs <job.json>, run inside explainer/ (its own packages).
// job = { id: 'PageWide' | 'PageTall' | 'PageThumb', props, out, pub? (folder holding c/<film>/0001.jpg) } + frames: [n] with a folder as out → stills.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { ensureBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';

const here = import.meta.dirname;
const job = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
await ensureBrowser();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'page-bundle-'));
try {
  const pub = path.join(tmp, 'public'); fs.mkdirSync(path.join(pub, 'fonts'), { recursive: true }); // only what this film needs: public/ also holds other videos' files
  for (const f of ['montserrat-var.ttf', 'Caveat.ttf']) fs.copyFileSync(path.join(here, 'public', 'fonts', f), path.join(pub, 'fonts', f));
  const serveUrl = await bundle({ entryPoint: path.join(here, 'remotion', 'page', 'index.tsx'), publicDir: pub, outDir: path.join(tmp, 'out') });
  if (job.pub) { // the film pictures, straight into the bundle: a gigabyte is moved, not copied, where the disk allows it
    const from = path.join(job.pub, 'c'); const to = path.join(tmp, 'out', 'public', 'c');
    try { if (job.frames) throw new Error('stills are drawn again'); fs.renameSync(from, to); } catch { fs.cpSync(from, to, { recursive: true }); }
  }
  const base = { serveUrl, inputProps: job.props, timeoutInMilliseconds: 120000, logLevel: 'error' };
  const composition = await selectComposition({ ...base, id: job.id });
  const cpus = os.cpus().length;
  if (job.id === 'PageThumb') await renderStill({ ...base, composition, output: job.out, imageFormat: 'jpeg', jpegQuality: 95 });
  else if (job.frames) for (const f of job.frames) await renderStill({ ...base, composition, frame: Math.min(f, composition.durationInFrames - 1), output: path.join(job.out, `${String(f).padStart(5, '0')}.jpg`), imageFormat: 'jpeg', jpegQuality: 80, scale: 0.5 });
  else { let said = 0; await renderMedia({ ...base, composition, codec: 'h264', crf: 18, muted: true, imageFormat: 'jpeg', jpegQuality: 92, concurrency: Math.max(1, process.env.CI ? cpus : Math.min(4, cpus - 2)), outputLocation: job.out, onProgress: ({ progress }) => { const n = Math.floor(progress * 10); if (n > said) { said = n; console.log(`[page] drawn ${n * 10}%`); } } }); }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
