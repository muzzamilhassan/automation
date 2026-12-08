// The REAL picture finder (lib/scene-media.mjs `findLibraryPicture`) for a few searches,
// live against the free library (the Wikipedia API). Prints what it picks and why.
// Research only: one request per second, a contact User-Agent, nothing written.
// Usage: node scripts/living-map-checks/library-one.mjs "<query>" <art|place> ["<query>" <art|place> ...]
//   e.g. node scripts/living-map-checks/library-one.mjs "Emperor Wu of Han" art "Marcus Aurelius" art
import { findLibraryPicture } from '../../lib/scene-media.mjs';

const args = process.argv.slice(2);
if (!args.length || args.length % 2) {
  console.error('usage: library-one.mjs "<query>" <art|place> ["<query>" <art|place> ...]');
  process.exit(1);
}
for (let i = 0; i + 1 < args.length; i += 2) {
  const t = Date.now();
  const r = await findLibraryPicture(args[i], args[i + 1] === 'place' ? 'place' : 'art', { log: (m) => console.log('   ' + m) });
  console.log(`${args[i]} [${args[i + 1]}] -> ${r ? `${r.of} | ${r.licence} | ${r.w}x${r.h}` : 'NOTHING (the beat gets an on-topic drawing)'} (${((Date.now() - t) / 1000).toFixed(0)}s)`);
}
