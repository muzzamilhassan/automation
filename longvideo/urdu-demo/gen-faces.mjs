// Two character portraits for the "with faces" cut. Flat illustrated style so they sit inside
// the dark tech palette instead of looking like stock photography.
import fs from 'node:fs';
import path from 'node:path';

const KEY = (fs.readFileSync(path.resolve('.env'), 'utf8').match(/^AGNES_API_KEY=(.+)$/m) || [])[1]?.trim();
if (!KEY) throw new Error('AGNES_API_KEY missing from .env');

const OUT = path.resolve('explainer/public/faces');
fs.mkdirSync(OUT, { recursive: true });

const STYLE = 'flat vector editorial illustration, clean thick outlines, limited palette of deep charcoal, mint green and warm amber, dark background, soft rim light, no text, no logo, no watermark';

const PEOPLE = [
  { file: 'ali.png', who: 'a young Pakistani man software developer in his twenties, short black hair, light beard, wearing a dark hoodie, looking at the viewer with a confused frown, one hand scratching his head' },
  { file: 'ayesha.png', who: 'a young Pakistani woman software developer in her twenties, dark hair tied back, wearing a dark top, confident calm smile, arms folded, looking at the viewer' },
];

async function draw(prompt) {
  const r = await fetch('https://apihub.agnes-ai.com/v1/images/generations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
    body: JSON.stringify({ model: 'agnes-image-2.5-flash', prompt, size: '1K', aspect_ratio: '1:1', n: 1 }),
    signal: AbortSignal.timeout(360000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  const d = (j.data && j.data[0]) || {};
  if (d.b64_json) return Buffer.from(d.b64_json, 'base64');
  if (d.url) {
    const ir = await fetch(d.url, { signal: AbortSignal.timeout(120000) });
    if (ir.ok) return Buffer.from(await ir.arrayBuffer());
  }
  throw new Error('no image in response');
}

for (const p of PEOPLE) {
  const dest = path.join(OUT, p.file);
  if (fs.existsSync(dest)) { console.log('have', p.file); continue; }
  const buf = await draw(`${STYLE}. Portrait of ${p.who}. Plain dark background.`);
  fs.writeFileSync(dest, buf);
  console.log('wrote', p.file, buf.length, 'bytes');
  await new Promise((r) => setTimeout(r, 7000));
}
