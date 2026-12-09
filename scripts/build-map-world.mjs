#!/usr/bin/env node
// Build the Living Map's static world pictures (issue #128).
//
// explainer/remotion/map/world.tsx projects every coastline, border and grid
// line ONCE. Stroking them inside every video frame cost 85% of that frame, so
// the video only moves a picture instead. This script bakes four PNGs with the
// Remotion browser (nothing else is needed):
//   explainer/public/map/world-1.png    1920 x  960  zoom k 1 to 1.4
//   explainer/public/map/world-2.png    3840 x 1920  zoom k 1.4 to 2.8
//   explainer/public/map/world-4.png    7680 x 3840  zoom k 2.8 to 6 (a touch soft at k 6)
//   explainer/public/map/world-soft.png 1984 x 1024  blurred, shown under big statements (bleed 32 px)
// Colours are the template's own (no brand colour), so the pictures are shared
// by every channel. Re-run after changing world.tsx or the atlas data:
//   node scripts/build-map-world.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'explainer', 'package.json'));
const { bundle } = require('@remotion/bundler');
const { renderStill, selectComposition } = require('@remotion/renderer');

// stroke = 1 / the zoom in the middle of the picture's zoom range (LEVELS in
// world.tsx — keep the two in step), so a line stays about one pixel on screen
const K_MIN = 1;
const K_MAX = 6;
const SHEETS = [
  ['1', { scale: 1, stroke: 1 / Math.sqrt(K_MIN * Math.SQRT2) }],
  ['2', { scale: 2, stroke: 1 / Math.sqrt(Math.SQRT2 * 2 * Math.SQRT2) }],
  ['4', { scale: 4, stroke: 1 / Math.sqrt(2 * Math.SQRT2 * K_MAX) }],
  ['soft', { scale: 1, stroke: 1, blur: 3, bleed: 32 }],
];
const outDir = path.join(ROOT, 'explainer', 'public', 'map');
fs.mkdirSync(outDir, { recursive: true });
const serveUrl = await bundle({
  entryPoint: path.join(ROOT, 'explainer', 'remotion', 'map', 'world-sheet.tsx'),
  publicDir: path.join(ROOT, 'explainer', 'public'),
  onProgress: () => {},
});
for (const [name, inputProps] of SHEETS) {
  const output = path.join(outDir, `world-${name}.png`);
  const t0 = Date.now();
  const composition = await selectComposition({ serveUrl, id: 'WorldSheet', inputProps });
  await renderStill({ composition, serveUrl, output, frame: 0, inputProps, imageFormat: 'png' });
  const mb = fs.statSync(output).size / 1e6;
  console.log(`world-${name}.png  ${composition.width}x${composition.height}  ${mb.toFixed(2)} MB  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
