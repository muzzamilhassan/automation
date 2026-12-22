// T1b — Money Rulebook's photo cards move slowly (spec docs/superpowers/specs/2026-12-20-motion-floor-t1b-photos.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHOTO_MOVES, photoMove, photoTransform } from '../explainer/remotion/photo-motion.mjs';
import { docPresentation, buildStorybookDoc } from '../lib/doc-storybook.mjs';

test('P1 four moves rotate, and the same move never shows twice in a row', () => {
  assert.deepEqual([...PHOTO_MOVES], ['in', 'left', 'out', 'right']);
  const seq = Array.from({ length: 12 }, (_, i) => photoMove(i));
  for (let k = 1; k < seq.length; k++) assert.notEqual(seq[k], seq[k - 1]);
  assert.equal(photoMove(4), 'in');
});

test('P2 each move starts and ends where it should; pans stay inside the 6% overscan', () => {
  assert.deepEqual(photoTransform('in', 0), { scale: 1, x: 0 });
  assert.deepEqual(photoTransform('in', 1), { scale: 1.06, x: 0 });
  assert.deepEqual(photoTransform('out', 0), { scale: 1.06, x: 0 });
  assert.deepEqual(photoTransform('out', 1), { scale: 1, x: 0 });
  assert.deepEqual(photoTransform('left', 0), { scale: 1.06, x: 2 });
  assert.deepEqual(photoTransform('left', 1), { scale: 1.06, x: -2 });
  assert.deepEqual(photoTransform('right', 1), { scale: 1.06, x: 2 });
  for (const m of PHOTO_MOVES) for (const p of [0, 0.25, 0.5, 0.75, 1]) {
    const t = photoTransform(m, p);
    assert.ok(Math.abs(t.x) <= ((t.scale - 1) * 100) / 2 + 1e-9, `${m}@${p}: ${JSON.stringify(t)}`);
  }
});

test('P2 progress is clamped and eased (slow start and end); unknown move = still', () => {
  assert.deepEqual(photoTransform('in', -1), photoTransform('in', 0));
  assert.deepEqual(photoTransform('in', 2), photoTransform('in', 1));
  assert.ok(photoTransform('in', 0.1).scale - 1 < 0.06 * 0.1, 'eased: slower than linear at the start');
  assert.deepEqual(photoTransform(undefined, 0.5), { scale: 1, x: 0 });
});

test('P3 off by default: the doc carries photoMotion only when the template says "drift"', () => {
  const on = docPresentation({ doc_presentation: { photo_motion: 'drift' } }, {});
  assert.equal(on.photoMotion, 'drift');
  assert.ok(!('photoMotion' in docPresentation({ doc_presentation: {} }, {})));
  assert.ok(!('photoMotion' in docPresentation({ doc_presentation: { photo_motion: 'spin' } }, {})));
  assert.equal(buildStorybookDoc({ title: 't', presentation: on, beats: [], totalMs: 0 }).photoMotion, 'drift');
  assert.ok(!('photoMotion' in buildStorybookDoc({ title: 't', presentation: docPresentation({}, {}), beats: [], totalMs: 0 })));
});
