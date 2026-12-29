// Stores the file address of every film chosen in lib/page-scenes and the Shorts, so a render needs no Pexels request for it (MP19).
// node --env-file=.env scripts/page-films.mjs [--slow]   (only the new ones are asked for; 1 a second, it stops when Pexels says "too many")
// --slow: 2 a minute and a wait of 15 minutes after a "too many", so the live channels, which use the same key, keep their share
import fs from 'node:fs';
import { PAGE_SCENES } from '../lib/page-scenes/index.mjs';
import { PAGE_SHORTS } from '../lib/page-short-bank.mjs';

const file = new URL('../lib/page-films.json', import.meta.url); const have = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const pins = new Set([...PAGE_SCENES.flatMap((s) => Object.values(s).flat()), ...PAGE_SHORTS.flatMap((s) => s.scenes)].map((x) => x.pin).filter(Boolean).map(String)); const lost = [];
const slow = process.argv.includes('--slow'); const rest = (ms) => new Promise((d) => setTimeout(d, ms));
const save = () => fs.writeFileSync(file, `{\n${Object.keys(have).filter((k) => pins.has(k)).sort((a, b) => a - b).map((k) => `"${k}": ${JSON.stringify(have[k])}`).join(',\n')}\n}\n`);
for (const id of pins) {
  if (have[id]) continue;
  const ask = () => fetch(`https://api.pexels.com/videos/videos/${id}`, { headers: { Authorization: process.env.PEXELS_API_KEY }, signal: AbortSignal.timeout(30000) });
  let r = await ask(); for (let k = 0; slow && r.status === 429 && k < 12; k++) { console.log(`${new Date().toISOString()} too many requests, waiting`); await rest(9e5); r = await ask(); }
  if (r.status === 429) { console.log('Pexels says too many requests: run this again in an hour'); break; }
  const v = r.ok ? await r.json() : null; const side = (f) => Math.min(f.width, f.height);
  const list = (v?.video_files || []).filter((f) => f.file_type === 'video/mp4' && f.link).sort((a, b) => side(a) - side(b)); const f = list.find((x) => side(x) >= 1080) || list.at(-1);
  if (f) have[id] = { file: f.link, dur: v.duration, side: side(f), page: v.url }; else lost.push(id);
  if (slow) save(); await rest(slow ? 30000 : 1000);
}
save(); console.log(`${[...pins].filter((p) => have[p]).length} of ${pins.size} chosen films stored${lost.length ? `; gone: ${lost.join(', ')}` : ''}; under 720 lines: ${Object.entries(have).filter(([, v]) => v.side < 720).map(([k]) => k).join(', ') || 'none'}`);
