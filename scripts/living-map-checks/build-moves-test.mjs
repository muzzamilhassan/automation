// A hand-made mixed timeline for checking THE OWNER'S RULE (nothing on the screen stays
// the same longer than two seconds) frame by frame — without a render on GitHub.
// It runs the REAL lane steps (spokenNumbers, pictureShots, restlessMoves from
// lib/scene-show.mjs), makes placeholder pictures with ffmpeg (colour test patterns),
// writes the props file the renderer reads (explainer/public/lf-moves-test.json) and
// prints the frames to look at around every change.
// Usage:
//   node scripts/living-map-checks/build-moves-test.mjs
//   node scripts/living-map-checks/stills.mjs MixedDoc explainer/public/lf-moves-test.json <outDir> <frames> 0.5
//   node scripts/living-map-checks/sheet.mjs <out.jpg> 3 640 <png files>
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { placeById } from '../../lib/geo-places.mjs';
import { pictureShots, restlessMoves, spokenNumbers } from '../../lib/scene-show.mjs';
import { FF, PUB, needFfmpeg } from './paths.mjs';

needFfmpeg();
const MEDIA = 'scene-media/moves-test';
const out = path.join(PUB, MEDIA);
fs.mkdirSync(out, { recursive: true });
const geo = ['xi-an', 'dunhuang', 'kashgar', 'samarkand', 'constantinople'].map((id) => {
  const p = placeById(id);
  return { id: p.id, name: p.name, lat: p.lat, lon: p.lon, cc: p.cc || null, kind: p.kind };
});
// a placeholder picture: a colour test pattern (clearly shows every zoom and pan)
const pic = (name, hue, w, h, source = 'ai') => {
  const file = `${name}.png`;
  const target = path.join(out, file);
  if (!fs.existsSync(target)) {
    const r = spawnSync(FF, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `testsrc2=s=${w}x${h}`, '-vf', `hue=h=${hue}`, '-frames:v', '1', target]);
    if (r.status !== 0 || !fs.existsSync(target)) { console.error(`ffmpeg could not make ${file}: ${(r.stderr || '').toString().slice(-200)}`); process.exit(1); }
  }
  return { file: `${MEDIA}/${file}`, source, w, h };
};
const p1 = pic('t02-draw', 0, 1312, 736);
const p2 = pic('t02-draw-2', 120, 1312, 736);
const p3 = pic('t02-draw-3', 240, 1312, 736);
const stillPic = pic('t05-clip', 60, 1920, 1473, 'library');

// each scene: what it shows, its spoken lines and its map cues (seconds into its first line)
const scenes = [
  { m: 1, badge: '1', title: 'A road made of *silk*', lines: ['In 138 BC an envoy leaves Chang’an, the capital of Han China.', 'He walks west into the desert, looking for allies.', 'Nobody knows yet how far the road will run.'],
    cues: [[0.8, { do: 'title', text: 'One road joined two worlds' }], [1.4, { do: 'year', to: -138 }], [2.0, { do: 'place', id: 'xi-an' }], [4.5, { do: 'place', id: 'dunhuang' }], [5.0, { do: 'route', from: 'xi-an', to: 'dunhuang', tone: 'good' }]] },
  { m: 1, show: { kind: 'draw', draw: 'a camel caravan crossing dunes', style: 'flat', caption: 'A drawing made for this story', ready: p1, next: [p2, p3] }, title: 'The *caravans*', lines: ['A caravan could carry silk, glass, paper and spices.', 'Kashgar was the place where the roads met.', 'Most goods changed hands many times on the way.', 'No merchant walked from one end to the other.', 'The camels walked for months.'] },
  { m: 1, show: { kind: 'paper', title: 'The road', lines: ['Two great empires', 'Four thousand miles of sand and snow'], number: '4,000 miles' }, title: 'How long the *road* was', lines: ['Between them lay four thousand miles of desert and mountain.', 'Few travellers walked the whole road.'] },
  { m: 1, show: { kind: 'graphic', bars: [{ label: 'By land', value: 60, unit: '%' }, { label: 'By sea', value: 90, unit: '%' }] }, title: 'A world *connected*', lines: ['By land the journey took 60 percent of a year.', 'By sea it took 90 percent.'] },
  { m: 1, show: { kind: 'clip', find: 'a desert town', caption: 'A still stands in for a clip', ready: { ...stillPic, as: 'still' } }, title: 'Life on the *road*', lines: ['Most goods changed hands many times on the way.', 'No merchant walked from one end to the other.', 'The camels walked for months.'] },
  { m: 2, badge: '2', title: 'The *caves*', lines: ['At Dunhuang monks painted the walls of hundreds of caves.', 'They hid thousands of manuscripts behind one wall.', 'The desert kept them for a thousand years.', 'Then the world forgot the library.'],
    cues: [[1.0, { do: 'place', id: 'dunhuang' }], [2.0, { do: 'zoom', id: 'dunhuang' }]] },
];

const LEAD = 1000, TAIL = 900, END = 2200, WORD = 340, PAUSE = 420;
const lines = [];
const outScenes = [];
const cues = [];
let cursor = 0;
scenes.forEach((s, si) => {
  const start = cursor; // the scene opens LEAD before its first line
  let at = start + LEAD;
  for (const text of s.lines) {
    const words = text.split(/\s+/).map((w, i) => ({ w, t0: i * WORD, t1: (i + 1) * WORD - 40 }));
    const ms = words.length * WORD + PAUSE;
    lines.push({ startMs: at, ms, audio: null, words });
    at += ms;
  }
  outScenes.push({
    n: si + 1, total: scenes.length, title: s.title, startMs: start, endMs: 0, module: s.m, ...(s.badge ? { badge: s.badge } : {}),
    ...(s.show ? { show: { ...s.show } } : {}),
  });
  for (const [sec, c] of s.cues || []) cues.push({ ...c, t: start + LEAD + Math.round(sec * 1000), scene: si });
  cursor = at + TAIL;
});
const totalMs = cursor - TAIL + END;
outScenes.forEach((sc, i) => { sc.endMs = i + 1 < outScenes.length ? outScenes[i + 1].startMs : totalMs; });
// the same steps the pipeline runs (lib/diagram-episode.mjs step 3b)
spokenNumbers(outScenes, lines);
pictureShots(outScenes);
const still = restlessMoves(outScenes, cues, lines, { totalMs });
fs.writeFileSync(path.join(PUB, 'lf-moves-test.json'), JSON.stringify({ doc: {
  title: 'Moves test', fps: 30, width: 1920, height: 1080, totalMs, mixed: true,
  theme: { bg: '#0A1622', accent: '#E8B04B', label: 'WHERE IT HAPPENED' },
  scenes: outScenes, cues, geo, lines, music: null,
} }));
const sec = (ms) => (ms / 1000).toFixed(2);
console.log(`longest moment without a change: ${(still.maxGapMs / 1000).toFixed(2)}s; gaps: ${JSON.stringify(still.gaps)}`);
for (const sc of outScenes) {
  const kind = sc.show ? sc.show.kind : 'MAP';
  const shots = sc.show && sc.show.shots ? `\n   shots ${sc.show.shots.map((s) => `${sec(sc.startMs + s.at)}:pic${s.pic}/punch${s.punch}`).join('  ')}` : '';
  console.log(`scene ${sc.n} ${kind} ${sec(sc.startMs)}-${sec(sc.endMs)}s moves ${(sc.moves || []).map(sec).join(' ')}${shots}`);
}
// frames to look at: around every change (seconds into its scene)
const F = (n, secs) => secs.map((x) => Math.round(((outScenes[n - 1].startMs + x * 1000) / 1000) * 30));
const frames = [
  { name: 'map roams', frames: F(1, [6.8, 7.4, 7.9, 9.4, 9.9, 11.4]) },
  { name: 'picture punch-ins', frames: F(2, [1.0, 2.4, 3.0, 5.0, 6.35, 7.0, 9.0, 12.35, 13.0, 17.0]) },
  { name: 'note light', frames: F(3, [3.6, 5.4, 7.4]) },
  { name: 'bars light', frames: F(4, [3.0, 4.2, 7.0]) },
  { name: 'clip still jumps', frames: F(5, [1.0, 2.5, 4.5, 6.5]) },
  { name: 'map visit + roams', frames: F(6, [3.5, 4.4, 6.4, 12.5]) },
];
console.log(frames.map((g) => `${g.name}: ${g.frames.join(',')} (map roams = scene 1, pictures = scene 2, note = 3, bars = 4, still = 5, visit = 6)`).join('\n'));
console.log('all frames: ' + frames.flatMap((g) => g.frames).join(','));
