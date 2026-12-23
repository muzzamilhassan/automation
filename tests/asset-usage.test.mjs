// M2 visual QC, shadow — QC19: the channel's 30-day picture ledger (docs/superpowers/specs/2026-12-23-m2-visual-qc-shadow.md).
// A repo file per channel under yt-mcp/state/asset-usage/, committed by the existing "Commit publishing state" step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { LEDGER_VERSION, ledgerFile, readLedger, usageFromStoryboard, mergeUsage, recordUsage } from '../lib/asset-usage.mjs';
import { runVisualQc } from '../lib/visual-qc.mjs';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'm2-ledger-'));
const NOW = Date.parse('2026-12-23T12:00:00Z');

function scene(i, file) {
  return {
    id: `S${String(i + 1).padStart(2, '0')}`, family: 'storybook', purpose: null, section: 'body',
    visual: { kind: file ? (/\.mp4$/.test(file) ? 'stock_video' : 'stock_photo') : 'text_card', payload: { i } },
    timing: { start_ms: i * 1000, end_ms: i * 1000 + 1000 },
    asset: file ? { provider: 'pexels', id: (/(\d+)\./.exec(file) || [])[1] || null, file, licence: 'Pexels License', sha256: null, phash: null } : { provider: 'template', file: null, licence: 'own' },
    qc: { fallback_used: null },
  };
}
const sbOf = (files) => ({ version: 1, family: 'storybook', slug: 'demo', scenes: files.map((f, i) => scene(i, f)) });

test('QC19: the ledger lives in a sub-folder of yt-mcp/state, one file per channel', () => {
  assert.equal(LEDGER_VERSION, 1);
  assert.equal(ledgerFile('/repo', 'money-rulebook').split(path.sep).join('/'), '/repo/yt-mcp/state/asset-usage/money-rulebook.json');
  assert.equal(ledgerFile('/repo', '../x y').split(path.sep).join('/'), '/repo/yt-mcp/state/asset-usage/x-y.json', 'no path tricks from a slug');
});

test('QC19: one entry per stock placement — a clip behind three beats is one row; drawn scenes have none', () => {
  const e = usageFromStoryboard(sbOf(['shot-1.mp4', 'shot-1.mp4', 'shot-1.mp4', null, 'p-4.jpg', 'p-5.jpg']), { date: '2026-12-23', videoId: 'abc', title: 'A title' });
  assert.deepEqual(e.map((x) => [x.scene, x.key, x.kind]), [['S01', 'pexels:1', 'stock_video'], ['S05', 'pexels:4', 'stock_photo'], ['S06', 'pexels:5', 'stock_photo']]);
  assert.deepEqual(Object.keys(e[0]).sort(), ['date', 'key', 'kind', 'licence', 'phash', 'provider', 'scene', 'sha256', 'title', 'video_id']);
  assert.equal(e[0].video_id, 'abc');
  assert.deepEqual(usageFromStoryboard(null, {}), []);
  assert.deepEqual(usageFromStoryboard({ scenes: 'x' }, {}), []);
});

test('QC19: merging drops rows older than 30 days, keeps the rest, and never doubles a video\'s row', () => {
  const old = [
    { date: '2026-11-20', video_id: 'v1', key: 'pexels:1' },
    { date: '2026-11-24', video_id: 'v2', key: 'pexels:2' },
    { date: '2026-12-22', video_id: 'v3', key: 'pexels:3' },
    'rubbish', null, { key: 'no date' },
  ];
  const add = [{ date: '2026-12-23', video_id: 'v4', key: 'pexels:3' }, { date: '2026-12-23', video_id: 'v3', key: 'pexels:3' }];
  const m = mergeUsage(old, add, { now: NOW });
  assert.deepEqual(m.map((x) => `${x.video_id}:${x.key}`), ['v2:pexels:2', 'v3:pexels:3', 'v4:pexels:3']);
});

test('QC19: recordUsage writes the file, appends on the next video, and a broken file or folder never throws', () => {
  const root = tmp();
  const file = ledgerFile(root, 'demo');
  const logs = [];
  const r1 = recordUsage(file, sbOf(['p-1.jpg', 'p-2.jpg']), { videoId: 'v1', title: 'One', now: NOW, log: (m) => logs.push(m) });
  assert.deepEqual(r1, { added: 2, kept: 0, total: 2 });
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(j.version, 1);
  assert.equal(j.entries.length, 2);
  assert.equal(j.entries[0].date, '2026-12-23');
  const r2 = recordUsage(file, sbOf(['p-3.jpg']), { videoId: 'v2', title: 'Two', now: NOW + 86400000, log: (m) => logs.push(m) });
  assert.deepEqual(r2, { added: 1, kept: 2, total: 3 });
  assert.equal(readLedger(file).length, 3);
  assert.match(logs[0], /^\[visual-qc\] ledger: 2 pictures of v1 recorded/);
  // broken file: read as empty, rewritten
  fs.writeFileSync(file, '{not json');
  assert.deepEqual(readLedger(file), []);
  assert.deepEqual(recordUsage(file, sbOf(['p-9.jpg']), { videoId: 'v3', now: NOW, log: () => {} }), { added: 1, kept: 0, total: 1 });
  // a folder where the file should be: logged, null, no throw
  const dirFile = path.join(root, 'is-a-dir.json');
  fs.mkdirSync(dirFile);
  const bad = [];
  assert.equal(recordUsage(dirFile, sbOf(['p-1.jpg']), { videoId: 'v', now: NOW, log: (m) => bad.push(m) }), null);
  assert.match(bad[0], /^\[visual-qc\] ledger not written/);
  assert.deepEqual(readLedger(path.join(root, 'missing.json')), []);
});

test('QC9+QC19: the ledger a video wrote is what the next video is checked against', () => {
  const root = tmp();
  const file = ledgerFile(root, 'demo');
  recordUsage(file, sbOf(['p-1.jpg', 'p-2.jpg']), { videoId: 'v1', now: NOW - 5 * 86400000, log: () => {} });
  const next = sbOf(['p-2.jpg', 'p-7.jpg']);
  const out = runVisualQc(next, { ledger: readLedger(file), now: NOW, sources: { 'p-2.jpg': { provider: 'pexels', id: '2', author: 'A', page_url: 'u', licence: 'Pexels License' }, 'p-7.jpg': { provider: 'pexels', id: '7', author: 'B', page_url: 'u', licence: 'Pexels License' } } });
  assert.deepEqual(out.findings.filter((f) => f.check === 'repeat_30d').map((f) => f.scene), ['S01']);
});

test('QC19: a shipped doc records its pictures in the staging step, inside a try, from the staged storyboard', () => {
  const pipe = read('../channel-pipeline.mjs');
  const staged = pipe.slice(pipe.indexOf("const srtSrc = path.join('demos', `deepdive-${slug}`, 'episode.srt');"), pipe.indexOf('✓ staged doc render for TikTok clips'));
  assert.match(staged, /try \{[\s\S]*await import\('\.\/lib\/asset-usage\.mjs'\)[\s\S]*recordUsage\(au\.ledgerFile\('\.', slug\)[\s\S]*\} catch/);
  assert.match(staged, /videoId: shippedVideo\?\.videoId/);
  // the only branch that reaches it is "shipped this run"
  const branch = pipe.slice(pipe.indexOf('const shipped = docShippedThisRun('), pipe.indexOf("const srtSrc = path.join('demos'"));
  assert.match(branch, /\} else if \(fs\.existsSync\(epFile\)\) \{/);
  // the existing commit step already adds the whole state folder; the channel loaders only read its top-level *.json
  const wf = read('../.github/workflows/channel-autopilot.yml');
  assert.match(wf, /git add yt-mcp\/state\/ yt-mcp\/schedule-state\.json/);
  assert.match(read('../lib/state.mjs'), /fs\.readdirSync\(DIR\)\.filter\(f => f\.endsWith\('\.json'\)\)/);
  assert.match(read('../scripts/performance-report.mjs'), /readdirSync\(path\.join\(ROOT, 'yt-mcp', 'state'\)\)\.filter\(\(x\) => x\.endsWith\('\.json'\)\)/);
});
