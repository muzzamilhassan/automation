// Build a contact sheet from timestamps, using the 3-second sampling grid.
//   node tools/ref-times.mjs <framesDir> <step> <out.png> <cols> <tileW> <t1,t2,t3,...>
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [dir, stepArg, out, colsArg, tileWArg, timesArg] = process.argv.slice(2);
const step = Number(stepArg);
const cols = Number(colsArg || 4);
const tileW = Number(tileWArg || 360);
const times = String(timesArg).split(',').filter(Boolean).map(Number);

const tileH = Math.round((tileW * 9) / 16);
const pad = 6;
const rows = Math.ceil(times.length / cols);
const sheetW = cols * (tileW + pad) + pad;
const sheetH = rows * (tileH + pad + 22) + pad;
const mmss = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.round(t % 60)).padStart(2, '0')}`;

const composites = [];
for (let i = 0; i < times.length; i++) {
  const n = Math.round(times[i] / step) + 1;
  const file = path.join(dir, `s_${String(n).padStart(5, '0')}.jpg`);
  if (!fs.existsSync(file)) { console.error('missing', file); continue; }
  const x = pad + (i % cols) * (tileW + pad);
  const y = pad + Math.floor(i / cols) * (tileH + pad + 22);
  composites.push({ input: await sharp(file).resize(tileW, tileH, { fit: 'cover' }).png().toBuffer(), left: x, top: y });
  const svg = `<svg width="${tileW}" height="22" xmlns="http://www.w3.org/2000/svg"><rect width="${tileW}" height="22" fill="#111"/><text x="8" y="16" font-family="monospace" font-size="14" fill="#7CF7CF">${mmss(times[i])}</text></svg>`;
  composites.push({ input: Buffer.from(svg), left: x, top: y + tileH });
}

await sharp({ create: { width: sheetW, height: sheetH, channels: 3, background: '#000' } })
  .composite(composites).png({ compressionLevel: 9 }).toFile(out);
console.log(out, `${sheetW}x${sheetH}`, `${composites.length / 2} tiles`);
