// Contact sheet with timestamps burned in.
//   node tools/ref-sheet.mjs <out.png> <cols> <tileW> <label:file> [<label:file> ...]
import sharp from 'sharp';

const [out, colsArg, tileWArg, ...pairs] = process.argv.slice(2);
const cols = Number(colsArg || 3);
const tileW = Number(tileWArg || 420);
if (!out || !pairs.length) {
  console.error('usage: node tools/ref-sheet.mjs <out.png> <cols> <tileW> <label:file> ...');
  process.exit(1);
}

const tileH = Math.round((tileW * 9) / 16);
const pad = 6;
const rows = Math.ceil(pairs.length / cols);
const sheetW = cols * (tileW + pad) + pad;
const sheetH = rows * (tileH + pad + 22) + pad;

const composites = [];
for (let i = 0; i < pairs.length; i++) {
  const sep = pairs[i].lastIndexOf(':');
  const label = pairs[i].slice(0, sep);
  const file = pairs[i].slice(sep + 1);
  const x = pad + (i % cols) * (tileW + pad);
  const y = pad + Math.floor(i / cols) * (tileH + pad + 22);

  const img = await sharp(file).resize(tileW, tileH, { fit: 'cover' }).png().toBuffer();
  composites.push({ input: img, left: x, top: y });

  const svg = `<svg width="${tileW}" height="22" xmlns="http://www.w3.org/2000/svg">
    <rect width="${tileW}" height="22" fill="#111111"/>
    <text x="8" y="16" font-family="monospace" font-size="14" fill="#7CF7CF">${label.replace(/[<&>]/g, '')}</text>
  </svg>`;
  composites.push({ input: Buffer.from(svg), left: x, top: y + tileH });
}

await sharp({ create: { width: sheetW, height: sheetH, channels: 3, background: '#000000' } })
  .composite(composites)
  .png({ compressionLevel: 9 })
  .toFile(out);

console.log(out, `${sheetW}x${sheetH}`, `${pairs.length} tiles`);
