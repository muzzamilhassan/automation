// Dry-run motion measure (docs/superpowers/specs/2026-12-23-dryrun-motion-measure.md)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { motionSummary, parseBlacks, summaryText } from '../lib/motion-measure.mjs';

const LOG = `
[freezedetect @ 0x1] lavfi.freezedetect.freeze_start: 10
[freezedetect @ 0x1] lavfi.freezedetect.freeze_duration: 5
[freezedetect @ 0x1] lavfi.freezedetect.freeze_end: 15
[blackdetect @ 0x2] black_start:20 black_end:21.5 black_duration:1.5
[freezedetect @ 0x1] lavfi.freezedetect.freeze_start: 30
[freezedetect @ 0x1] lavfi.freezedetect.freeze_duration: 8
[freezedetect @ 0x1] lavfi.freezedetect.freeze_end: 38
[freezedetect @ 0x1] lavfi.freezedetect.freeze_start: 92
`;
const PROPS = { scenes: [{ t: 'title' }, { t: 'flow' }, { t: 'bars' }], starts: [0, 25, 40], durs: [25, 15, 60] };

test('MM2/MM5: stills, still %, longest, open freeze runs to the end', () => {
  const s = motionSummary({ log: LOG, durationS: 100 });
  assert.equal(s.stills, 3);
  assert.equal(s.still_s, 21); // 5 + 8 + (100 - 92)
  assert.equal(s.still_pct, 21);
  assert.equal(s.longest_s, 8);
  assert.deepEqual(s.black, { count: 1, seconds: 1.5 });
});

test('MM2: stills of 7 s or more are matched to the scene under them', () => {
  const s = motionSummary({ log: LOG, durationS: 100, props: PROPS });
  assert.deepEqual(s.long_stills, [
    { start_s: 30, dur_s: 8, scene: 'flow S1 (15.0 s scene)' },
    { start_s: 92, dur_s: 8, scene: 'bars S2 (60.0 s scene)' },
  ]);
});

test('MM2: without props the long stills have no scene', () => {
  const s = motionSummary({ log: LOG, durationS: 100 });
  assert.equal(s.long_stills[0].scene, null);
});

test('parseBlacks reads blackdetect lines; nothing → zero', () => {
  assert.deepEqual(parseBlacks(LOG), [{ start: 20, dur: 1.5 }]);
  assert.deepEqual(motionSummary({ log: '', durationS: 60 }).black, { count: 0, seconds: 0 });
});

test('summaryText is one line with the headline numbers (MM3)', () => {
  const t = summaryText(motionSummary({ log: LOG, durationS: 100 }));
  assert.match(t, /1\.7 min/);
  assert.match(t, /21% still/);
  assert.match(t, /longest 8 s/);
  assert.match(t, /1 black/);
});

test('MM1/MM3/MM4: the dry-run workflow measures after the render, never fails, uploads motion-<slug>-<run_id>', () => {
  const y = fs.readFileSync(new URL('../.github/workflows/diagram-dryrun.yml', import.meta.url), 'utf8');
  const step = y.slice(y.indexOf('📏'));
  assert.ok(y.indexOf('📏') > y.indexOf('🧪 Dry run (no upload)'), 'measure step after the render');
  assert.match(step, /continue-on-error: true/);
  assert.match(step, /scripts\/motion-measure\.mjs/);
  assert.match(step, /::notice::/);
  assert.match(y, /name: motion-\$\{\{ inputs\.slug \}\}-\$\{\{ github\.run_id \}\}/);
});
