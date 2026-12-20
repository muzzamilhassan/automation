// T1a — editorial deck pacing (spec docs/superpowers/specs/2026-12-20-motion-floor-t1a-editorial.md F1, F2, F3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupSentences, editorialDeckProps, pacingReport, SENTENCE_PAIR_WORDS } from '../lib/editorial-plan.mjs';
import { docPresentation } from '../lib/doc-storybook.mjs';

const s = (n, word = 'money') => `${Array.from({ length: n }, () => word).join(' ')}.`;

test('F2 off: grouping is exactly as today (pairs up to 22 words)', () => {
  const g = groupSentences([s(10), s(11), s(15), s(30)]);
  assert.deepEqual(g.map((x) => x.length), [2, 1, 1]);
});

test('F2 on: one sentence per scene; only two short sentences (≤ 12 words together) share one', () => {
  assert.equal(SENTENCE_PAIR_WORDS, 12);
  const g = groupSentences([s(10), s(11), s(5), s(6), s(15)], { pairWords: SENTENCE_PAIR_WORDS });
  assert.deepEqual(g.map((x) => x.length), [1, 1, 2, 1]);
});

// two scenes, each with one line of words (ms, line-relative)
const plan = { scenes: [
  { key: 'intro', lines: [{ say: 'a' }], deck: { t: 'title', headline: 'One', line: 'a' } },
  { key: 'ch1', lines: [{ say: 'b' }], deck: { t: 'flow', headline: 'Two', steps: ['x', 'y'], line: 'b' } },
] };
const lines = [
  { startMs: 500, ms: 3000, audio: 'a.mp3', words: [{ w: 'hello', t0: 0, t1: 400 }, { w: 'there', t0: 2000, t1: 2600 }] },
  { startMs: 4200, ms: 4000, audio: 'b.mp3', words: [{ w: 'secret', t0: 0, t1: 500 }, { w: 'code', t0: 3000, t1: 3600 }] },
];

test('F3 off: props carry no spreadUntil (byte-identical to today)', () => {
  const p = editorialDeckProps(plan, lines, { totalMs: 9000 });
  assert.ok(p.scenes.every((sc) => !('spreadUntil' in sc)));
});

test('F3 on: each scene carries spreadUntil = its last spoken word\'s end, in scene seconds', () => {
  const p = editorialDeckProps(plan, lines, { totalMs: 9000, spread: true });
  const last = p.scenes.map((sc) => sc.words[sc.words.length - 1].t1 / 1000);
  assert.deepEqual(p.scenes.map((sc) => sc.spreadUntil), last);
  assert.ok(p.scenes[1].spreadUntil > 3 && p.scenes[1].spreadUntil < 4.5);
});

test('F1 pacingReport: scene count, median and longest scene, scenes over 8 s', () => {
  const r = pacingReport({ durs: [3, 4.5, 9, 5, 12] });
  assert.deepEqual(r, { scenes: 5, medianS: 5, longestS: 12, over8s: 2 });
  assert.deepEqual(pacingReport({ durs: [] }), { scenes: 0, medianS: null, longestS: null, over8s: 0 });
});

test('F2 docPresentation passes scene_pacing only when it is "sentence" (no key otherwise)', () => {
  assert.equal(docPresentation({ doc_presentation: { style: 'editorial', scene_pacing: 'sentence' } }, {}).scenePacing, 'sentence');
  const off = docPresentation({ doc_presentation: { style: 'editorial' } }, {});
  assert.ok(!('scenePacing' in off));
  assert.ok(!('scenePacing' in docPresentation({ doc_presentation: { style: 'editorial', scene_pacing: 'fast' } }, {})));
});
