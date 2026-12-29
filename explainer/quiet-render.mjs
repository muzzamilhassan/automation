// Renders the quiet documentary's pieces: node quiet-render.mjs <job.json>. Run inside explainer/ (its own packages).
// job = { accent, tall (1080x1920 cards for a Short), cards: [{ s, out }], labels: [{ s, out }], thumbs: [{ props, out }] } — cards mp4, labels clear png.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { ensureBrowser, openBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';

const here = import.meta.dirname;
const job = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
await ensureBrowser();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'quiet-bundle-'));
fs.mkdirSync(path.join(tmp, 'public', 'fonts'), { recursive: true }); // only the font: public/ also holds other videos' files
fs.copyFileSync(path.join(here, 'public', 'fonts', 'montserrat-var.ttf'), path.join(tmp, 'public', 'fonts', 'montserrat-var.ttf'));
const serveUrl = await bundle({ entryPoint: path.join(here, 'remotion', 'quiet', 'index.tsx'), publicDir: path.join(tmp, 'public'), outDir: path.join(tmp, 'out') });
const browser = await openBrowser('chrome');
const cpus = os.cpus().length;
const wide = Math.max(1, Math.min(3, Math.floor(cpus / 2)));
const work = [
  ...(job.cards || []).map((x) => ({ ...x, t: 'card' })),
  ...(job.labels || []).map((x) => ({ ...x, t: 'label' })),
  ...(job.thumbs || []).map((x) => ({ ...x, t: 'thumb' })),
];
let at = 0;
const one = async (w) => {
  const inputProps = w.t === 'thumb' ? { ...w.props, accent: job.accent } : { s: w.s, accent: job.accent };
  const base = { serveUrl, inputProps, puppeteerInstance: browser, timeoutInMilliseconds: 120000, logLevel: 'error' };
  const composition = await selectComposition({ ...base, id: w.t === 'thumb' ? 'QuietThumb' : job.tall ? 'QuietTall' : 'QuietCard' });
  if (w.t === 'card') await renderMedia({ ...base, composition, codec: 'h264', crf: 16, muted: true, concurrency: Math.max(1, Math.min(4, cpus - 1)), outputLocation: w.out });
  else await renderStill({ ...base, composition, frame: 0, output: w.out, imageFormat: w.t === 'thumb' ? 'jpeg' : 'png', ...(w.t === 'thumb' ? { jpegQuality: 95 } : {}) });
};
try {
  await Promise.all(Array.from({ length: wide }, async () => { while (at < work.length) { const w = work[at++]; try { await one(w); } catch (e) { console.log(`[quiet] ${path.basename(w.out)} once more: ${String(e.message).slice(0, 120)}`); await one(w); } } }));
} finally { await browser.close({ silent: true }).catch(() => {}); fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(`[quiet] ${work.length} pieces drawn`);
