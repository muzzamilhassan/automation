// Crop a region of an image and save it, with optional scale-up for font inspection.
//   node tools/ref-crop.mjs <src> <out> <x> <y> <w> <h> [scale]
import sharp from 'sharp';

const [src, out, x, y, w, h, scaleArg] = process.argv.slice(2);
const scale = Number(scaleArg || 1);
await sharp(src)
  .extract({ left: Number(x), top: Number(y), width: Number(w), height: Number(h) })
  .resize({ width: Math.round(Number(w) * scale) })
  .png()
  .toFile(out);
console.log(out);
