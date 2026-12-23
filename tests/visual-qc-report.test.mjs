// M2 visual QC — QC20: the shadow report over 1–3 storyboards (docs/superpowers/specs/2026-12-23-m2-visual-qc-shadow.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { reportLines, summaryOf } from '../scripts/visual-qc-report.mjs';
import { runVisualQc } from '../lib/visual-qc.mjs';

const scene = (i, file, fallback = null) => ({
  id: `S${String(i + 1).padStart(2, '0')}`, family: 'storybook', purpose: null,
  visual: { kind: file ? 'stock_photo' : 'text_card', payload: { i } }, timing: { start_ms: i * 1000, end_ms: i * 1000 + 1000 },
  asset: file ? { provider: 'stock', file, sha256: null } : { provider: 'template', file: null, licence: 'own' },
  qc: { fallback_used: fallback },
});
const good = (id) => ({ provider: 'pexels', id: String(id), author: 'A', page_url: 'u', licence: 'Pexels License', text: 'ocean waves', query: 'ocean waves' });
const resolved = (slug, files, sources) => ({ ...runVisualQc({ version: 1, family: 'storybook', slug, scenes: files.map((f, i) => scene(i, f)) }, { sources }).storyboard });

test('QC20: per video and in total, with the exit numbers; fewer than 3 videos is "not yet"', () => {
  const a = resolved('alpha', ['a.jpg', null, null, null, null, null, null, null, null, null], { 'a.jpg': good(1) });
  const b = resolved('beta', ['a.jpg', null, 'a.jpg'], { 'a.jpg': good(1) });
  const lines = reportLines([{ label: 'run1', storyboard: a }, { label: 'run2', storyboard: b }]);
  assert.equal(lines.length, 4);
  assert.match(lines[0], /^run1 \(alpha, storybook\): 10 scenes, 1 stock · fallbacks 0 applied \+ 0 would apply = 0 \(0%\) · duplicates 0 · .* exit PASS$/);
  assert.match(lines[1], /^run2 \(beta, storybook\): 3 scenes, 2 stock · fallbacks 0 applied \+ 1 would apply = 1 \(33%\) · duplicates 1 · .* exit FAIL$/);
  assert.match(lines[2], /^TOTAL 2 videos: 13 scenes, 3 stock · fallbacks 0 applied \+ 1 would apply = 1 \(8%, limit 10%\) · duplicates 1 · .* 1\/2 videos pass$/);
  assert.equal(lines[3], 'M2 exit (fallbacks ≤ 10%, 0 duplicates, on 3 videos): NOT YET — 2 of 3 videos');
  const three = reportLines([{ label: '1', storyboard: a }, { label: '2', storyboard: a }, { label: '3', storyboard: a }]);
  assert.match(three[4], /: PASS$/);
  assert.match(reportLines([{ label: '1', storyboard: a }, { label: '2', storyboard: a }, { label: '3', storyboard: b }])[4], /: FAIL$/);
});

test('QC20: an M1 storyboard (no qc block) is checked now and says so', () => {
  const m1 = { version: 1, family: 'editorial-deck', slug: 'gamma', scenes: [scene(0, null), scene(1, null, 'diagram→text_card (the planner\'s scene was unusable; its safe title scene is shown)')] };
  const { summary, recomputed } = summaryOf(m1);
  assert.equal(recomputed, true);
  assert.equal(summary.fallbacks_applied, 1);
  assert.match(reportLines([{ label: 'dry', storyboard: m1 }])[0], /M1 storyboard — re-checked without source records.*= 1 \(50%\)/);
});

test('QC20: the script runs on files and prints the same lines; a missing file is an error', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'm2-report-'));
  const f = path.join(dir, 'storyboard.json');
  fs.writeFileSync(f, JSON.stringify(resolved('alpha', ['a.jpg', null], { 'a.jpg': good(1) })));
  const script = fileURLToPathSafe('../scripts/visual-qc-report.mjs');
  const r = spawnSync(process.execPath, [script, f], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /storyboard\.json \(alpha, storybook\): 2 scenes, 1 stock/);
  assert.match(r.stdout, /NOT YET — 1 of 3 videos/);
  const j = spawnSync(process.execPath, [script, f, '--json'], { encoding: 'utf8' });
  assert.equal(JSON.parse(j.stdout)[0].summary.scenes, 2);
  assert.equal(spawnSync(process.execPath, [script, path.join(dir, 'nope.json')], { encoding: 'utf8' }).status, 1);
  assert.equal(spawnSync(process.execPath, [script], { encoding: 'utf8' }).status, 2);
});

function fileURLToPathSafe(rel) {
  return decodeURIComponent(new URL(rel, import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1');
}
