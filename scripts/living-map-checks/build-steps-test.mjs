// One step-chart beat with the REAL lane step (restlessMoves) — for a stills check of the
// chart's moving light. Writes explainer/public/lf-steps-test.json and prints the frames
// to look at: before the first move, then after each move (the next box lit).
// Usage:
//   node scripts/living-map-checks/build-steps-test.mjs
//   node scripts/living-map-checks/stills.mjs MixedDoc explainer/public/lf-steps-test.json <outDir> <frames> 0.5
import fs from 'node:fs';
import path from 'node:path';
import { restlessMoves } from '../../lib/scene-show.mjs';
import { PUB } from './paths.mjs';

const scenes = [{ m: 1, show: { kind: 'graphic', steps: ['Capture', 'Travel', 'Return'] }, title: 'The *road* opens', lines: ['They capture the horses and travel for a year.', 'Then they return home.', 'The road stays open.'] }];
const LEAD = 1000, TAIL = 900, END = 2200, WORD = 340, PAUSE = 420;
const lines = []; const outScenes = []; let cursor = 0;
scenes.forEach((s, si) => {
  const start = cursor; let at = start + LEAD;
  for (const text of s.lines) {
    const words = text.split(/\s+/).map((w, i) => ({ w, t0: i * WORD, t1: (i + 1) * WORD - 40 }));
    const ms = words.length * WORD + PAUSE; lines.push({ startMs: at, ms, audio: null, words }); at += ms;
  }
  outScenes.push({ n: si + 1, total: 1, title: s.title, startMs: start, endMs: 0, module: s.m, show: { ...s.show } });
  cursor = at + TAIL;
});
const totalMs = cursor - TAIL + END;
outScenes[0].endMs = totalMs;
const still = restlessMoves(outScenes, [], lines, { totalMs });
fs.writeFileSync(path.join(PUB, 'lf-steps-test.json'), JSON.stringify({ doc: { title: 'Steps test', fps: 30, width: 1920, height: 1080, totalMs, mixed: true, theme: { bg: '#0A1622', accent: '#E8B04B', label: 'WHERE IT HAPPENED' }, scenes: outScenes, cues: [], geo: [], lines, music: null } }));
const f = (sec) => Math.round(sec * 30);
const mv = outScenes[0].moves;
console.log(`moves ${mv.join(' ')}; longest without change ${still.maxGapMs} ms; gaps ${JSON.stringify(still.gaps)}`);
console.log('frames to look at (no light, then the next box lit after each move): ' + [mv[0] / 1000 - 0.4, ...mv.map((t) => t / 1000 + 0.5)].map(f).join(','));
