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

// ---------------------------------------------------------------- T1a step 3: fit-to-size instead of rejecting
// Diagnosis 22 Dec (run 51119445204): 6 scenes merged + 2 text fallbacks in 3 chapters, every rejection a label a
// few characters over its limit ("17th-century Dutch exchange" = 27 > 22). With scene_pacing 'sentence' such labels
// are kept (up to FIT_SCALE x the limit) and the renderer shrinks them; numbers, dates and quotes stay strict.
import { sceneProblems, planEditorial, FIT_SCALE } from '../lib/editorial-plan.mjs';
import { fitLabel } from '../explainer/remotion/fit-text.mjs';

const flow = (stepText) => ({ t: 'flow', headline: 'How a trade moves', accent: 'trade', steps: [{ text: stepText }, { text: 'Brokers' }, { text: 'Buyers' }] });

test('fit off: a step over its limit is rejected exactly as today', () => {
  assert.ok(sceneProblems(flow('17th-century Dutch exchange'), '').some((e) => /too long/.test(e)));
});

test('fit on: a label up to 1.4x its limit passes; beyond that it is still rejected', () => {
  assert.equal(FIT_SCALE, 1.4);
  assert.ok(!sceneProblems(flow('17th-century Dutch exchange'), '', { fit: true }).some((e) => /too long/.test(e)));
  assert.ok(sceneProblems(flow('A very long seventeenth-century trade step'), '', { fit: true }).some((e) => /too long/.test(e)));
});

test('fit on: values that cannot shrink (receipt values, dates) stay strict', () => {
  const receipt = { t: 'receipt', headline: 'What one query costs', accent: 'costs', title: 'One query', lines: [{ label: 'Power', value: '$1,234,567.89' }] };
  assert.ok(sceneProblems(receipt, '', { fit: true }).some((e) => /receipt value/.test(e)));
  const tl = { t: 'timeline', headline: 'Dates that matter', accent: 'Dates', events: [{ date: '17th century AD', text: 'First exchange' }] };
  assert.ok(sceneProblems(tl, '', { fit: true }).some((e) => /timeline date/.test(e)));
});

test('fit on: the planner keeps a scene with a slightly long label instead of merging it', async () => {
  const sk = [{ key: 'ch1', title: 'Trading', sentences: ['The first exchange opened in Amsterdam.', 'Brokers matched buyers with sellers every day in the old hall.'] }];
  const call = async () => ({ scenes: [
    { n: 1, t: 'flow', headline: 'How a trade moves', accent: 'trade', steps: [{ text: 'Old Dutch stock exchange!' }, { text: 'Brokers' }, { text: 'Buyers' }] }, // 25 chars > 22, no number
    { n: 2, t: 'recap', headline: 'Who meets in the hall', accent: 'hall', items: [{ text: 'Brokers', colour: 'blue', icon: 'user' }, { text: 'Buyers', colour: 'green', icon: 'user' }] },
  ] });
  const off = await planEditorial(sk, { call, attempts: 1 });
  const on = await planEditorial(sk, { call, attempts: 1, scenePacing: 'sentence' });
  assert.ok(!off.scenes.some((s) => s.deck.t === 'flow'), 'today: the long step gets the flow rejected');
  assert.ok(on.scenes.some((s) => s.deck.t === 'flow' && s.lines.length === 1), 'fit: the flow is kept as its own one-sentence scene');
});

test('fitLabel: within the limit = the base size exactly; longer shrinks in proportion, never below 70%', () => {
  assert.equal(fitLabel('Brokers', 22, 40), 40);
  assert.equal(fitLabel('x'.repeat(22), 22, 40), 40);
  assert.equal(fitLabel('x'.repeat(27), 22, 40), Math.floor((40 * 22) / 27));
  assert.equal(fitLabel('x'.repeat(60), 22, 40), 28);
  assert.equal(fitLabel('', 22, 40), 40);
});

import { CAP, SHRINKABLE } from '../lib/editorial-plan.mjs';
import { LABEL_LIMITS } from '../explainer/remotion/fit-text.mjs';
test('the renderer\'s label limits equal the planner\'s, for every shrinkable label', () => {
  assert.deepEqual(Object.keys(LABEL_LIMITS).sort(), [...SHRINKABLE].sort());
  for (const k of SHRINKABLE) assert.equal(LABEL_LIMITS[k], CAP[k], k);
});
