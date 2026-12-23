// T1a — when deck elements appear (spec docs/superpowers/specs/2026-12-20-motion-floor-t1a-editorial.md, F3/F4).
// The first group pins TODAY's behaviour (expected values worked out by hand from the rule that was in
// cxb-deck.tsx): moving the code into explainer/remotion/cue-times.mjs must not change a single time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cueTimes, withSpread, norm, keysOf, same, spokenPieces } from '../explainer/remotion/cue-times.mjs';

const W = (pairs) => pairs.map(([w, ms]) => ({ w, t0: ms, t1: ms + 300 }));
const words = W([['Prices', 1000], ['rise', 1500], ['fast', 2000], ['today', 2600]]);
const close = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-9);

// ---------------------------------------------------------------- F4: today's behaviour, pinned
test('F4 a heard item lands on its word; an unheard one lands `step` after the one before', () => {
  assert.ok(close(cueTimes(words, ['prices', 'unknown thing', 'fast']), [1.0, 1.4, 2.0]));
});

test('F4 nothing heard: start, then one `step` apart', () => {
  assert.ok(close(cueTimes(words, ['xxa', 'yyb', 'zzc']), [0.6, 1.0, 1.4]));
  assert.ok(close(cueTimes(words, ['xxa', 'yyb'], 0.5, 0.3), [0.5, 0.8]));
});

test('F4 an explicit cue word wins over the text; search goes forward only', () => {
  assert.ok(close(cueTimes(words, [{ text: 'A', cue: 'rise' }, { text: 'prices' }]), [1.5, 1.9]));
});

test('F4 two heard items closer than 0.15 s: the second is pushed one `step` later', () => {
  const tight = W([['alpha', 1000], ['bravo', 1050]]);
  assert.ok(close(cueTimes(tight, ['alpha', 'bravo']), [1.0, 1.4]));
});

test('F4 helpers keep their rules', () => {
  assert.equal(norm('Hello, World!'), 'helloworld');
  assert.deepEqual(keysOf('The price of a stock'), ['price', 'stock']);
  assert.equal(same('prices', 'price'), true);
  assert.equal(same('cat', 'cats'), false);
  assert.deepEqual(spokenPieces([{ w: '1 second', t0: 500 }]), [{ k: '1', t: 0.5 }, { k: 'second', t: 0.5 }]);
});

test('F3 off: plain words or withSpread(…, 0) give byte-identical times', () => {
  const items = ['prices', 'aaa', 'bbb', 'fast', 'ccc'];
  const base = cueTimes(words, items);
  assert.deepEqual(cueTimes(withSpread(words, 0), items), base);
  assert.deepEqual(cueTimes(withSpread(words, undefined), items), base);
  assert.equal(Object.keys(withSpread(words, 4)).length, words.length, 'the mark is not an enumerable key');
});

// ---------------------------------------------------------------- F3: spread on
test('F3 on: unheard items after a heard one are spread up to the end of the speech', () => {
  const t = cueTimes(withSpread(words, 5.0), ['prices', 'aaa', 'bbb', 'ccc']);
  assert.ok(close(t, [1.0, 2.0, 3.0, 4.0]), JSON.stringify(t));
});

test('F3 on: a run that opens the scene keeps its first item at the start and spreads the rest', () => {
  const t = cueTimes(withSpread(words, 4.6), ['xxa', 'yyb', 'zzc']);
  assert.ok(close(t, [0.6, 0.6 + 4 / 3, 0.6 + 8 / 3]), JSON.stringify(t));
});

test('F3 on: an unheard item between two heard ones sits halfway; heard items keep their words', () => {
  const t = cueTimes(withSpread(words, 5), ['prices', 'aaa', 'fast']);
  assert.ok(close(t, [1.0, 1.5, 2.0]), JSON.stringify(t));
});

test('F3 on: no room (spacing under 0.15 s) keeps today\'s placement for that run', () => {
  assert.ok(close(cueTimes(withSpread(words, 0.7), ['xxa', 'yyb']), [0.6, 1.0]));
});

test('F3 on: times never go backwards', () => {
  const items = ['prices', 'aaa', 'bbb', 'rise', 'ccc', 'fast', 'ddd', 'eee'];
  const t = cueTimes(withSpread(words, 6), items);
  for (let k = 1; k < t.length; k++) assert.ok(t[k] >= t[k - 1], JSON.stringify(t));
});

// ---------------------------------------------------------------- T1a step 2: rows inside cards (CxB CORRECTIONS 6)
import { rowTimes } from '../explainer/remotion/cue-times.mjs';

test('rows off: today\'s fixed timer exactly (card time + lead + i x step)', () => {
  const r = rowTimes(words, [{ at: 0.5, rows: ['a1', 'a2'] }, { at: 1.7, rows: ['b1', 'b2', 'b3'] }]);
  assert.ok(close(r[0], [0.9, 1.25]) && close(r[1], [2.1, 2.45, 2.8]), JSON.stringify(r));
  const t = rowTimes(words, [{ at: 1, rows: ['x', 'y'] }], { lead: 0.25, step: 0.15 });
  assert.ok(close(t[0], [1.25, 1.4]));
});

test('rows on: a row lands on the word that names it; unheard rows spread to the end of the speech, in order', () => {
  const w = withSpread(W([['Rational', 500], ['models', 900], ['fundamentals', 2000], ['crowd', 4000], ['herd', 6000]]), 9.0);
  const r = rowTimes(w, [{ at: 0.5, rows: ['Fundamentals matter', 'Prices reflect value'] }, { at: 4.0, rows: ['Follow the herd', 'Ignore fundamentals'] }]);
  assert.ok(close([r[0][0]], [2.0]), 'heard on its word');
  assert.ok(r[0][1] > 2.0 && r[0][1] < 6.0, 'unheard row sits between its neighbours');
  assert.ok(close([r[1][0]], [6.0]), 'heard on its word');
  assert.ok(r[1][1] > 6.0 && r[1][1] <= 9.0, 'last unheard row spreads toward the end of the speech');
});

test('rows on: a row never appears before its own card (card time + lead)', () => {
  const w = withSpread(W([['herd', 500]]), 6.0);
  const r = rowTimes(w, [{ at: 0.5, rows: ['aaa'] }, { at: 3.0, rows: ['Follow the herd', 'bbb'] }]);
  assert.ok(r[1][0] >= 3.4 && r[1][1] >= r[1][0], JSON.stringify(r));
});

test('rows on: no rows at all → empty groups, no crash', () => {
  assert.deepEqual(rowTimes(withSpread(words, 5), [{ at: 1, rows: [] }, { at: 2 }]), [[], []]);
});

// ---------------------------------------------------------------- F11: set-like scenes take a word said out of list order
import { cueTimesAnyOrder } from '../explainer/remotion/cue-times.mjs';

// IC 20 Dec, scene 3 (stack): the voice says the layers bottom-up — valuation, groupthink, then market noise
const said = W([['This', 300], ['breakdown', 800], ['reveals', 1300], ['valuation', 2300], ['groupthink', 4300], ['market', 6300], ['noise', 6500], ['ordinary', 7700], ['accounts', 8200]]);
const layers = ['Market noise', 'Groupthink contagion', 'Valuation breakdown', 'Ordinary accounts'];

test('F11 on: an item said before the previous item\'s word goes solid on that earlier word', () => {
  const t = cueTimesAnyOrder(withSpread(said, 8.7), layers, 0.5, 0.35);
  assert.ok(close(t, [6.3, 4.3, 0.8, 7.7]), JSON.stringify(t));
});

test('F11 on: items found in reading order keep exactly cueTimes\' spread-mode times', () => {
  const w = withSpread(words, 5.0);
  for (const items of [['prices', 'aaa', 'bbb', 'ccc'], ['prices', 'aaa', 'fast'], ['xxa', 'yyb', 'zzc'], ['prices', 'rise', 'fast', 'today']]) {
    assert.deepEqual(cueTimesAnyOrder(w, items), cueTimes(w, items), JSON.stringify(items));
  }
});

test('F11 on: a word already taken by another item is not taken twice; never before the first beat time', () => {
  const w = withSpread(W([['Pricing', 200], ['system', 3000]]), 6);
  // both items name "pricing": the first takes it in order, the second has no free earlier word -> spread as today
  const t = cueTimesAnyOrder(w, [{ text: 'A', cue: 'system' }, { text: 'B', cue: 'pricing' }, { text: 'C', cue: 'pricing' }], 0.5, 1.2);
  assert.equal(t[0], 3.0);
  assert.equal(t[1], 0.5, 'earlier word at 0.2 s, held to the first beat time 0.5 s');
  assert.ok(t[2] > 3.0 && t[2] <= 6, 'no free word left: spread toward the end as before');
});

test('F11 off: without spread mode the times are byte-identical to cueTimes', () => {
  for (const ws of [said, withSpread(said, 0), withSpread(said, undefined)]) {
    assert.deepEqual(cueTimesAnyOrder(ws, layers, 0.5, 0.35), cueTimes(ws, layers, 0.5, 0.35));
  }
  assert.deepEqual(cueTimesAnyOrder(words, ['prices', 'unknown thing', 'fast']), cueTimes(words, ['prices', 'unknown thing', 'fast']));
});

test('F11 renderer: set-like scenes use the any-order cue; sequences keep reading order', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../explainer/remotion/cxb-deck.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const body = (name) => { const i = src.indexOf(`const ${name}: React.FC`); return src.slice(i, src.indexOf('\n};\n', i)); };
  for (const name of ['SStack', 'SCompare', 'SWeb', 'SMap', 'STree', 'SRecap']) assert.match(body(name), /cueTimesAnyOrder\(/, name);
  for (const name of ['SFlow', 'STitle', 'STimeline', 'SQuote']) assert.doesNotMatch(body(name), /cueTimesAnyOrder\(/, name);
  assert.match(body('SCompare'), /rowTimes\(s\.words/, 'compare rows keep their in-order cue');
});

// ---------------------------------------------------------------- F12: the lead card goes solid on the voice, not on the cut
import { leadAt, heardAt } from '../explainer/remotion/cue-times.mjs';

// IC 20 Dec, scene 18 (tree): the panel "Expectation of price surges" is said at 3.9 s, the first row at 3.5 s
const bull = W([['Bullish', 300], ['sentiment', 900], ['active', 3500], ['expectation', 3900], ['surges', 6000], ['across', 6700]]);

test('F12 heardAt: the first time the voice says the item\'s word, or null', () => {
  assert.equal(heardAt(bull, { text: 'Expectation of price surges' }), 3.9);
  assert.equal(heardAt(bull, { text: 'Anything', cue: 'surges' }), 6.0);
  assert.equal(heardAt(bull, { text: 'Never said' }), null);
  assert.equal(heardAt(bull, 'across the board'), 6.7);
});

test('F12 on, numbered chapter: the lead card goes solid on its cued time', () => {
  assert.equal(leadAt(withSpread(bull, 8.9), 2, Math.min(3.9, 3.5)), 3.5);
  assert.equal(leadAt(withSpread(bull, 8.9), 1, 7.3), 7.3);
});

test('F12 hook/outro (chapter 0 or none), spread off, or nothing heard: null = today\'s time', () => {
  assert.equal(leadAt(withSpread(bull, 8.9), 0, 3.5), null, 'hook and outro keep the on-the-cut start');
  assert.equal(leadAt(withSpread(bull, 8.9), undefined, 3.5), null);
  assert.equal(leadAt(bull, 2, 3.5), null, 'spread mode off');
  assert.equal(leadAt(withSpread(bull, 0), 2, 3.5), null);
  assert.equal(leadAt(withSpread(bull, 8.9), 2, Infinity), null, 'nothing heard');
  assert.equal(leadAt(withSpread(bull, 8.9), 2, null), null);
});

test('F12 renderer: flow\'s first step and tree\'s panel use leadAt; off = today\'s code path', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../explainer/remotion/cxb-deck.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const body = (name) => { const i = src.indexOf(`const ${name}: React.FC`); return src.slice(i, src.indexOf('\n};\n', i)); };
  const flow = body('SFlow'), tree = body('STree');
  assert.match(flow, /leadAt\(s\.words, s\.chapterNo, heardAt\(s\.words, steps\[0\]\)/);
  assert.match(flow, /\?\? Math\.min\(times\[0\], 0\.5\)/, 'off: the first step is still forced to the cut');
  assert.match(tree, /leadAt\(s\.words, s\.chapterNo, Math\.min\(heardAt\(s\.words, \{ text: s\.panel/);
  assert.match(tree, /panelAt === null \? Fade : Ghost/, 'off: the panel keeps its Fade at 0.3 s');
  assert.match(tree, /panelAt === null \? x : Math\.max\(x, panelAt\)/, 'no row goes solid before its panel');
});

// ---------------------------------------------------------------- F18: a web arrow draws on its own word once its source box is up
import { edgeTimes } from '../explainer/remotion/cue-times.mjs';

// "You pay twenty dollars a month to OpenAI, which pays Nvidia for chips": the arrow "$20 a month" is said at 1.2 s,
// its target box (OpenAI) only at 2.4 s
const money = W([['You', 200], ['pay', 500], ['twenty', 900], ['month', 1200], ['OpenAI', 2400], ['Nvidia', 3600], ['chips', 4200]]);
const nodeT = [0.5, 2.4, 3.6]; // You, OpenAI, Nvidia
const edgesW = [{ from: 0, to: 1, label: '$20 a month' }, { from: 1, to: 2, label: 'GPU orders', cue: 'chips' }, { from: 2, to: 0, label: 'Nothing back' }];
const edgeCueOf = (ws) => cueTimes(ws, edgesW.map((e) => ({ text: e.label, cue: e.cue })), 0.8, 0.3);

test('F18 off: every arrow waits for both its boxes and its own word (today, byte-identical)', () => {
  const ec = edgeCueOf(money);
  assert.deepEqual(edgeTimes(money, nodeT, edgesW, ec), edgesW.map((e, i) => Math.max(nodeT[e.from], nodeT[e.to], ec[i]) + 0.2));
});

test('F18 on: a heard arrow draws on its word once its source is solid; an unheard one still waits for both', () => {
  const ws = withSpread(money, 4.5);
  const ec = edgeCueOf(ws);
  const at = edgeTimes(ws, nodeT, edgesW, ec);
  assert.ok(Math.abs(at[0] - (1.2 + 0.2)) < 1e-9, `"month" at 1.2 s, not OpenAI at 2.4 s: ${at[0]}`);
  assert.ok(Math.abs(at[1] - (Math.max(2.4, 4.2) + 0.2)) < 1e-9, 'never before its source box');
  assert.ok(Math.abs(at[2] - (Math.max(3.6, 0.5, ec[2]) + 0.2)) < 1e-9, 'not heard: waits for both boxes');
});

test('F18 renderer: SWeb times its arrows with edgeTimes', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../explainer/remotion/cxb-deck.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const i = src.indexOf('const SWeb: React.FC');
  assert.match(src.slice(i, src.indexOf('\n};\n', i)), /const edgeAt = edgeTimes\(s\.words, nodeT, edges, edgeCue\);/);
});
