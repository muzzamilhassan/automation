// Run the REAL picture finder against the live free library for the subjects the demo
// videos ask about, and save what it picks (to look at the pictures by eye).
// Live Wikipedia API + downloads: about 4 seconds per subject.
// Usage: node scripts/living-map-checks/library-live.mjs [outDir]
//   outDir defaults to <scratch>/pic-live (outside the repository)
import fs from 'node:fs';
import path from 'node:path';
import { findLibraryPicture } from '../../lib/scene-media.mjs';
import { SCRATCH } from './paths.mjs';

const outDir = path.resolve(process.argv[2] || path.join(SCRATCH, 'pic-live'));
fs.mkdirSync(outDir, { recursive: true });
const queries = [
  ['art', 'Triumph of Death Bruegel'], ['art', 'Plague doctor'], ['art', 'Siege of Caffa'], ['art', 'The flagellants at Doornik in 1349'],
  ['place', 'Mogao Caves'], ['art', 'Dance of Death'], ['art', 'Byzantine silk'], ['place', 'Great Wall of China'], ['art', 'Black Death'],
  ['art', 'Marcus Aurelius'], ['place', 'Samarkand Registan'], ['art', 'Silk Road'], ['art', 'Han Dynasty'], ['art', 'Antonine Plague'],
  ['art', 'Silk Road Map'], ['art', 'Silk Road camel caravan'], ['place', 'Great Wall of China Han'], ['art', 'Black Death burial'], ['place', 'Caves at Dunhuang'],
  ['art', 'Emperor Wu of Han'], ['art', 'Zhang Qian'], ['place', 'Zhang Qian'], ['art', 'Empress Leizu'],
];
const list = [];
for (const [want, q] of queries) {
  const t = Date.now();
  const r = await findLibraryPicture(q, want, { log: (m) => console.log('   ' + m) });
  console.log(`${q} [${want}] -> ${r ? `${r.of} | ${r.licence} | ${r.w}x${r.h} | ${r.credit}` : 'NOTHING'} (${((Date.now() - t) / 1000).toFixed(0)}s)`);
  if (r) {
    const file = path.join(outDir, `p${String(list.length).padStart(2, '0')}.${r.ext}`);
    fs.writeFileSync(file, r.buf);
    list.push({ q, want, file, of: r.of, licence: r.licence });
  }
}
fs.writeFileSync(path.join(outDir, 'list.json'), JSON.stringify(list, null, 1));
console.log(`${list.length} of ${queries.length} found -> ${outDir}`);
