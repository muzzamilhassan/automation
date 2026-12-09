// Render still frames of one Remotion composition from ONE bundle (the CLI bundles
// again for every still) — to check a moment of the renderer by eye without a full
// render. Needs `npm install` in explainer/ and a browser (`npx remotion browser ensure` there, once).
// Usage: node scripts/living-map-checks/stills.mjs <composition> <props.json> <outDir> <frame,frame,...> [scale]
//   props.json = the file a dry run wrote (explainer/public/lf-<slug>-diagram.json) or a test builder made
//   e.g. node scripts/living-map-checks/stills.mjs MixedDoc explainer/public/lf-moves-test.json ../../zcode-scratch/stills 237,252,267 0.5
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { EXPL, PUB, ROOT, SCRATCH } from './paths.mjs';

const require = createRequire(path.join(EXPL, 'package.json'));
const { bundle } = require('@remotion/bundler');
const { renderStill, selectComposition } = require('@remotion/renderer');
const [comp, propsFile, outDir, framesCsv, scaleArg] = process.argv.slice(2);
if (!comp || !propsFile || !outDir || !framesCsv) {
  console.error('usage: stills.mjs <composition> <props.json> <outDir> <frame,frame,...> [scale]');
  process.exit(1);
}
const inputProps = { doc: JSON.parse(fs.readFileSync(path.resolve(ROOT, propsFile), 'utf8')).doc };
const out = path.resolve(ROOT, outDir);
fs.mkdirSync(out, { recursive: true });
const t0 = Date.now();
const entry = process.env.ENTRY || 'remotion/map/index.ts';
const serveUrl = await bundle({ entryPoint: path.join(EXPL, entry), publicDir: PUB });
console.log(`bundled in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
const composition = await selectComposition({ serveUrl, id: comp, inputProps });
console.log(`${comp}: ${composition.durationInFrames} frames, ${composition.fps} fps`);
for (const f of framesCsv.split(',').map(Number)) {
  const t = Date.now();
  const output = path.join(out, `${comp}-${String(f).padStart(6, '0')}.png`);
  await renderStill({ serveUrl, composition, output, frame: f, inputProps, scale: Number(scaleArg || 0.5), chromiumOptions: { gl: 'swiftshader' } });
  console.log(`frame ${f} -> ${output} (${((Date.now() - t) / 1000).toFixed(1)}s)`);
}
console.log(`(frame = second x 30; the scratch folder is ${SCRATCH})`);
