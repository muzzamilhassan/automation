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

// ---------------------------------------------------------------- F13–F17, F19: fewer rejected scenes, no title pile-up
// CI dry run 51239915882 (yt-bot, 2 chapters): chapter 2 attempt 1 lost 6/11 scenes, chapter 3 attempt 2 lost 7/9 — the
// first reason both times an accent word not in the headline; "shows 0.24" although the voice says "zero point two
// four"; chapter 2 ended "flow, map, title × 8, tree". All of it only with scene_pacing 'sentence'.
import { createHash } from 'node:crypto';
import { repairScene, editorialChapterPrompt, editorialPacing, EDITORIAL_PACING, longestTitleRun, fallbackScene } from '../lib/editorial-plan.mjs';

const say = 'Google published its own number for a single question.';
const titleSc = (extra = {}) => ({ t: 'title', headline: 'Google counted it', accent: 'published', phrase: 'its own number', line: say, ...extra });

test('F13 repair: an accent word not in the headline is dropped; the words that are in it stay', () => {
  const a = repairScene(titleSc(), say);
  assert.ok(!('accent' in a.sc), 'no accent word left: the renderer accents the last word');
  assert.deepEqual(a.fixed, ['accent']);
  assert.equal(repairScene(titleSc({ accent: 'Google published' }), say).sc.accent, 'Google');
  assert.deepEqual(sceneProblems(a.sc, say), [], 'the repaired scene passes');
  const fine = titleSc({ accent: 'Google' });
  assert.deepEqual(repairScene(fine, say), { sc: fine, fixed: [] }, 'nothing to repair: same scene, nothing fixed');
});

test('F13 repair: a title phrase that is missing or never spoken is copied from the narration', () => {
  for (const sc of [titleSc({ accent: 'Google', phrase: 'Google admits the cost' }), titleSc({ accent: 'Google', phrase: undefined })]) {
    const r = repairScene(sc, say);
    assert.deepEqual(r.fixed, ['phrase']);
    assert.equal(r.sc.phrase, fallbackScene('x', say).phrase, 'the same words the safe scene would show');
    assert.deepEqual(sceneProblems(r.sc, say), []);
  }
});

test('F13 repair: quote highlights not in the quote are dropped (at most 3 kept); unknown colours are dropped', () => {
  const q = { t: 'quote', headline: 'What Altman said', accent: 'Altman', quote: 'about the same as an oven', who: 'Sam Altman', accentWords: ['oven', 'kettle', 'same', 'about', 'as'], line: 'He said it is about the same as an oven.' };
  const r = repairScene(q, q.line);
  assert.deepEqual(r.sc.accentWords, ['oven', 'same', 'about']);
  assert.deepEqual(sceneProblems(r.sc, q.line), []);
  const rc = { t: 'recap', headline: 'What it needs', accent: 'needs', items: [{ text: 'Chips', colour: 'teal', icon: 'zap' }, { text: 'Power', colour: 'blue', icon: 'zap' }, { text: 'Water', colour: 'blue', icon: 'drop' }], line: 'Chips, power and water.' };
  const rr = repairScene(rc, rc.line);
  assert.ok(sceneProblems(rc, rc.line).some((e) => /colour/.test(e)), 'today: rejected');
  assert.deepEqual(rr.sc.items[0], { text: 'Chips', icon: 'zap' });
  assert.equal(rr.sc.items[1].colour, 'blue');
  assert.equal(rc.items[0].colour, 'teal', 'the original scene is not changed');
  assert.deepEqual(sceneProblems(rr.sc, rc.line), []);
});

test('F13 repair never touches facts: an unsaid number, an invented quote or a missing field still rejects', () => {
  const bars = { t: 'bars', headline: 'Power per question', accent: 'TV', panel: 'Watt hours', bars: [{ label: 'Gemini', v: 0.5, colour: 'blue' }, { label: 'ChatGPT', v: 0.34, colour: 'violet' }], line: 'It uses about 0.34 watt hours.' };
  const r = repairScene(bars, bars.line);
  assert.equal(r.sc.bars[0].v, 0.5, 'numbers are never changed');
  assert.ok(sceneProblems(r.sc, bars.line).some((e) => /shows 0\.5/.test(e)));
  const q = { t: 'quote', headline: 'What he said', quote: 'power is cheap forever', who: 'Sam Altman', line: 'He said power is cheap.' };
  assert.ok(sceneProblems(repairScene(q, q.line).sc, q.line).some((e) => /exact words/.test(e)));
  const flowBad = { t: 'flow', headline: 'Two steps', steps: [{ text: 'Phone' }, { text: 'Cloud' }], line: 'Phone to cloud.' };
  assert.ok(sceneProblems(repairScene(flowBad, flowBad.line).sc, flowBad.line).some((e) => /3–5 steps/.test(e)));
});

const ch = (sentences) => [{ key: 'ch1', title: 'One tiny question', sentences }];
const S2 = ['Every phone in every pocket sends a question to a data center far away.', 'Google published its own number for a single question in a report last year.'];
const flowOk = { n: 1, t: 'flow', headline: 'A question travels', accent: 'travels', steps: [{ text: 'Phone', colour: 'blue', icon: 'user' }, { text: 'Question', colour: 'violet', icon: 'mail' }, { text: 'Data center', colour: 'green', icon: 'database' }] };
const titleBadAccent = { n: 2, t: 'title', headline: 'Google counted it', accent: 'published', phrase: 'its own number' };

test('F13 planner: off = the cosmetic scene is rejected as today; on = it is repaired and kept', async () => {
  const call = async () => ({ scenes: [flowOk, titleBadAccent] });
  const off = await planEditorial(ch(S2), { call, attempts: 1 });
  assert.ok(!off.scenes.some((s) => s.deck.headline === 'Google counted it'), 'today: rejected');
  const logs = [];
  const on = await planEditorial(ch(S2), { call, attempts: 1, scenePacing: 'sentence', log: (m) => logs.push(m) });
  assert.equal(on.scenes.length, 2);
  assert.equal(on.scenes[1].deck.headline, 'Google counted it');
  assert.ok(!('accent' in on.scenes[1].deck));
  assert.equal(on.fallbacks, 0);
  assert.ok(logs.some((m) => /1 scene\(s\) repaired \(accent\)/.test(m)), logs.join('\n'));
});

test('F14 on: a number the voice says in words counts as said; an unsaid one is still rejected; off = today', () => {
  const spoken = 'The median prompt uses about zero point two four watt hours. OpenAI counted seven hundred million people. It costs twenty dollars.';
  const shows = (v) => ({ t: 'bars', headline: 'Per question', accent: 'question', panel: 'Use', bars: [{ label: 'Gemini', v, colour: 'blue' }, { label: 'Other', v: 1, colour: 'blue' }] });
  const spokenOne = `${spoken} Only one.`;
  assert.ok(sceneProblems(shows(0.24), spokenOne).some((e) => /shows 0\.24/.test(e)), 'off: today');
  assert.ok(!sceneProblems(shows(0.24), spokenOne, { spelled: true }).some((e) => /shows/.test(e)), 'on: said in words');
  assert.ok(sceneProblems(shows(700), spokenOne, { spelled: true }).some((e) => /shows 700/.test(e)), '700 is not seven hundred million');
  const money = { t: 'receipt', headline: 'One month', accent: 'month', title: 'Subscription', lines: [{ label: 'Plan', value: '$20' }, { label: 'Users', value: '700M' }], line: 'x' };
  assert.deepEqual(sceneProblems(money, spoken, { spelled: true }).filter((e) => /shows/.test(e)), []);
  const dots = { t: 'dots', headline: 'Who pays', accent: 'pays', count: 7, of: 10, value: '7 in 10', label: 'people pay', line: 'Seven in ten people pay.' };
  assert.ok(sceneProblems(dots, dots.line).some((e) => /never says 7/.test(e)), 'off: today');
  assert.deepEqual(sceneProblems(dots, dots.line, { spelled: true }), []);
});

test('F15 on: a scene that passed in attempt 1 is kept when attempt 2 gets it wrong; no extra call', async () => {
  let calls = 0;
  const bad1 = { ...flowOk, steps: flowOk.steps.slice(0, 2) }; // 2 steps: shape problem
  const recapOk = { n: 2, t: 'recap', headline: 'One number', accent: 'number', items: [{ text: 'Google', colour: 'blue', icon: 'cloud' }, { text: 'Single question', colour: 'violet', icon: 'mail' }, { text: 'Own number', colour: 'green', icon: 'coin' }] };
  const recapBad = { ...recapOk, items: recapOk.items.slice(0, 2).concat([{ text: 'Costs 5', colour: 'red', icon: 'coin' }]) }; // 5 never said
  const answers = [{ scenes: [flowOk, recapBad] }, { scenes: [bad1, recapOk] }];
  const call = async () => answers[calls++];
  const on = await planEditorial(ch(S2), { call, attempts: 2, scenePacing: 'sentence' });
  assert.equal(calls, 2);
  assert.deepEqual(on.scenes.map((s) => s.deck.t), ['flow', 'recap']);
  assert.equal(on.fallbacks, 0);
  calls = 0;
  const off = await planEditorial(ch(S2), { call, attempts: 2 });
  assert.equal(calls, 2);
  assert.equal(off.scenes.length, 1, 'today: the best whole attempt, its bad scene joins the diagram');
});

const pinned = (o, sk = { key: 'ch1', title: 'The bill', sentences: [] }) => createHash('sha256').update(editorialChapterPrompt(sk, [['Every phone sends a question.'], ['Every chip needs power.']], { brand: 'B', niche: 'n', ...o })).digest('hex');

test('F16/F17 off: the planner prompt is byte-identical to today\'s', () => {
  assert.equal(pinned({}), '2732884c5bbcc876ccc0e7589967dc0cbb13162e2d2a86ce4535002ea30090bc');
  assert.equal(pinned({ index: 0, total: 3 }), 'e8b33046aa02f4feb019d5a59551002697379e5f1cbf2183ce271a0adf0aad34');
  assert.equal(pinned({ errors: ['S1: x'] }), '11688c4ddb5327832d7fc6a1bcd3a2d320c3c9ab9fed422604c411c964ddd0c9');
});

test('F16/F17 on: the prompt limits titles and asks for an early first item', () => {
  const p = editorialChapterPrompt({ key: 'ch1', title: 'The bill', sentences: [] }, [['a.'], ['b.']], { scenePacing: 'sentence' });
  assert.match(p, /At most about 1 scene in 4/);
  assert.match(p, /never two "title" scenes in a row/);
  assert.match(p, /names things, steps or numbers/);
  assert.match(p, /first item .* said early/);
});

test('F16 longestTitleRun: the longest run of title scenes and where it starts', () => {
  assert.deepEqual(longestTitleRun(['flow', 'title', 'title', 'map', 'title', 'title', 'title', 'tree']), { len: 3, from: 4 });
  assert.deepEqual(longestTitleRun(['flow', 'map']), { len: 0, from: -1 });
});

const S5 = ['Every phone in every pocket sends a question to a data center far away.', 'Every question that arrives there needs a chip to work out the answer.', 'Every chip in that room needs power from the grid all day long.', 'And cooling for the chip, because a hot chip slows down and breaks.', 'And a building for it all, with walls, a roof and guards outside.'];
const t = (n, phrase) => ({ n, t: 'title', headline: 'The chain', accent: 'chain', phrase });
const allTitles = { scenes: [{ ...flowOk, n: 1, steps: [{ text: 'Phone', colour: 'blue', icon: 'user' }, { text: 'Question', colour: 'violet', icon: 'mail' }, { text: 'Chip', colour: 'green', icon: 'zap' }] }, t(2, 'needs a chip'), t(3, 'needs power'), t(4, 'And cooling'), t(5, 'a building')] };

test('F16 on: more than 2 titles in a row asks the existing retry (named in its problems); off: no retry', async () => {
  const prompts = [];
  const call = async (p) => { prompts.push(p); return allTitles; };
  const off = await planEditorial(ch(S5), { call, attempts: 2 });
  assert.equal(prompts.length, 1, 'off: every scene passed, no retry');
  assert.equal(off.scenes.length, 5);
  prompts.length = 0;
  const logs = [];
  await planEditorial(ch(S5), { call, attempts: 2, scenePacing: 'sentence', log: (m) => logs.push(m) });
  assert.equal(prompts.length, 2, 'on: the retry is asked — within the 2 attempts');
  assert.match(prompts[1], /S2–S5: 4 "title" scenes in a row/);
  assert.ok(logs.some((m) => /chapter 1: 4 "title" scenes in a row \(S2–S5\) — no attempts left/.test(m)), logs.join('\n'));
});

test('F16 on: with no attempt left the run is logged and kept — no extra call, nothing invented', async () => {
  let calls = 0;
  const logs = [];
  const r = await planEditorial(ch(S5), { call: async () => { calls++; return allTitles; }, attempts: 1, scenePacing: 'sentence', log: (m) => logs.push(m) });
  assert.equal(calls, 1);
  assert.deepEqual(r.scenes.map((s) => s.deck.t), ['flow', 'title', 'title', 'title', 'title']);
  assert.ok(logs.some((m) => /4 "title" scenes in a row/.test(m)));
});

test('F16 on: 2 titles in a row is fine — no retry', async () => {
  let calls = 0;
  const two = { scenes: [allTitles.scenes[0], t(2, 'needs a chip'), t(3, 'needs power'), { ...allTitles.scenes[0], n: 4, headline: 'Cooling the chip', accent: 'chip' }, t(5, 'a building')] };
  await planEditorial(ch(S5), { call: async () => { calls++; return two; }, attempts: 2, scenePacing: 'sentence' });
  assert.equal(calls, 1);
});

test('F19 on: the deck ends 0.6 s after the last clip (was 2.2 s); off = today\'s pacing object', async () => {
  assert.equal(editorialPacing(undefined), EDITORIAL_PACING);
  assert.equal(EDITORIAL_PACING.endMs, 2200);
  assert.deepEqual(editorialPacing('sentence'), { ...EDITORIAL_PACING, endMs: 600 });
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../lib/diagram-episode.mjs', import.meta.url), 'utf8');
  assert.match(src, /editorial \? editorialPacing\(pres\.scenePacing\) : DIAGRAM_PACING/);
});

test('F16/F17 with a look\'s scene_bias: the sentence rules and the bias rule are both in the prompt', () => {
  const g = [['In 2020 we paid 20 dollars.'], ['b.']];
  const both = editorialChapterPrompt({ key: 'ch1', title: 'The bill', sentences: [] }, g, { scenePacing: 'sentence', bias: 'charts' });
  assert.match(both, /never two "title" scenes in a row/);
  assert.match(both, /first item .* said early/);
  assert.match(both, /THIS LOOK IS CHART-FIRST/);
  assert.doesNotMatch(editorialChapterPrompt({ key: 'ch1', title: 'The bill', sentences: [] }, g, { bias: 'charts' }), /never two "title" scenes in a row/);
});

// ---------------------------------------------------------------- F20: a chart needs two bars (sentence mode)
// CI dry run 51327186074: three `bars` scenes drew a single bar — nothing to compare. Sentence mode rejects them as a
// SHAPE problem, so the existing retry asks again; with the option off a one-bar chart passes exactly as today.
const oneBar = { t: 'bars', headline: 'Power per question', accent: 'question', panel: 'Watt hours', bars: [{ label: 'Gemini', v: 0.24, colour: 'blue' }] };
const twoBars = { ...oneBar, bars: [...oneBar.bars, { label: 'ChatGPT', v: 0.34, colour: 'violet' }] };
const barsSaid = 'Gemini uses 0.24 watt hours and ChatGPT uses 0.34 watt hours.';

test('F20 on: a "bars" scene with one bar is a shape problem; two bars pass', () => {
  assert.ok(sceneProblems(oneBar, barsSaid, { fit: true, spelled: true }).some((e) => /at least 2 bars/.test(e)));
  assert.deepEqual(sceneProblems(twoBars, barsSaid, { fit: true, spelled: true }), []);
  assert.equal(repairScene(oneBar, barsSaid).sc.bars.length, 1, 'never repaired: no bar is invented');
});

test('F20 off: a one-bar chart passes exactly as today', () => {
  assert.deepEqual(sceneProblems(oneBar, barsSaid), []);
});

test('F20 on: the planner retries a one-bar chart and keeps the two-bar answer; off keeps the one bar', async () => {
  const sk = [{ key: 'ch1', title: 'One tiny question', sentences: [barsSaid] }];
  let calls = 0;
  const answers = [{ scenes: [{ n: 1, ...oneBar }] }, { scenes: [{ n: 1, ...twoBars }] }];
  const call = async () => answers[calls++];
  const on = await planEditorial(sk, { call, attempts: 2, scenePacing: 'sentence' });
  assert.equal(calls, 2, 'the existing retry, no extra call');
  assert.equal(on.scenes[0].deck.bars.length, 2);
  calls = 0;
  const off = await planEditorial(sk, { call, attempts: 2 });
  assert.equal(calls, 1, 'off: the first answer is accepted');
  assert.equal(off.scenes[0].deck.bars.length, 1);
});

test('E48 on: the hook gets one more try while a scene is still rejected; other chapters and the off switch do not', async () => {
  const recap = { n: 2, t: 'recap', headline: 'One number', accent: 'number', items: [{ text: 'Google', colour: 'blue', icon: 'cloud' }, { text: 'Single question', colour: 'violet', icon: 'mail' }, { text: 'Own number', colour: 'green', icon: 'coin' }] };
  const stack = { n: 2, t: 'stack', headline: 'One number', accent: 'number', layers: [{ text: 'Google', colour: 'blue', icon: 'cloud' }, { text: 'Single question', colour: 'violet', icon: 'mail' }] };
  const hook = [{ ...ch(S2)[0], key: 'intro' }];
  const run = async (sk, answers, opts = {}) => { let calls = 0; const plan = await planEditorial(sk, { call: async () => ({ scenes: [flowOk, answers[Math.min(calls++, answers.length - 1)]] }), attempts: 2, scenePacing: 'sentence', ...opts }); return { calls, types: plan.scenes.map((x) => x.deck.t) }; };
  assert.deepEqual(await run(hook, [recap, recap, stack]), { calls: 3, types: ['flow', 'stack'] });
  assert.deepEqual(await run(hook, [recap]), { calls: 3, types: ['flow'] }, 'never more than one extra try');
  assert.equal((await run(hook, [stack])).calls, 1, 'a good first answer costs nothing extra');
  assert.equal((await run(hook, [recap], { scenePacing: undefined })).calls, 2, 'off: as before');
  assert.equal((await run(ch(S2), [{ ...stack, layers: [] }])).calls, 2, 'a chapter: as before');
});

test('E48 on: the hook prompt names the types it accepts; off and chapters do not change', () => {
  const p = (key, o) => editorialChapterPrompt({ key, title: 'x', sentences: [] }, [['a b.']], o);
  assert.match(p('intro', { scenePacing: 'sentence' }), /Types allowed here: flow, map, .*meter\. Any other type is rejected\./);
  assert.ok(!p('intro', {}).includes('Types allowed here')); assert.ok(!p('ch1', { scenePacing: 'sentence' }).includes('Types allowed here'));
});
