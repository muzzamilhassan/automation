// #132 Phase 2 — the YouTube lanes only pass publishAt into the existing
// guarded enqueue call (spec D6; EARS S2-8). QA row 8.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const callsIn = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').split(/\r?\n/).filter((l) => l.includes('enqueueSafe('));

test('S2-8: yt-daily (2 paths) and shorts-clips pass publishAt inside the guarded call', () => {
  for (const [file, n] of [['yt-daily.mjs', 2], ['longvideo/shorts-clips.mjs', 1]]) {
    const calls = callsIn(file);
    assert.equal(calls.length, n, `${file}: ${n} enqueue call(s)`);
    for (const l of calls) {
      assert.match(l.trim(), /^try \{ await \(await import\('\.\.?\/lib\/social\/enqueue\.mjs'\)\)\.enqueueSafe\(\{.*\}\); \} catch \{ \}$/, `${file}: still one guarded line`);
      assert.match(l, /archived: archivedOk, publishAt, jobId:/, `${file}: publishAt passed`);
    }
  }
});

test('S2-8: yt-deepdive is untouched by Phase 2 (documentaries are not posted)', () => {
  const calls = callsIn('yt-deepdive.mjs');
  assert.equal(calls.length, 1);
  assert.doesNotMatch(calls[0], /publishAt/);
  assert.match(calls[0], /kind: 'doc'/);
});
