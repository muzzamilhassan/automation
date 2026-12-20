// L1 plain-English checker (spec docs/superpowers/specs/2026-12-20-plain-english-l1-measure.md, P1–P5, P9).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lemmaCandidates, levelOf, measureEnglish, srtSpeed, WORDLIST } from '../lib/plain-english.mjs';

const near = (a, b, eps = 1e-3) => Math.abs(a - b) <= eps; // results are rounded to 3 decimals

test('P5 the word data is CEFR-J v1.6 with its citation, and known words have the right levels', () => {
  assert.match(WORDLIST.source, /CEFR-J Wordlist Version 1\.6\. Compiled by Yukio Tono/);
  assert.equal(levelOf('price'), 'A1');
  assert.equal(levelOf('fee'), 'A2');
  assert.equal(levelOf('debt'), 'B1');
  assert.equal(levelOf('inflation'), 'B2');
  assert.equal(levelOf('valuation'), null);
});

test('P2 inflected forms map to their headwords', () => {
  for (const [form, lemma] of [['prices', 'price'], ['companies', 'company'], ['went', 'go'], ['bigger', 'big'],
    ['stopped', 'stop'], ['using', 'use'], ['running', 'run'], ['children', 'child'], ['paid', 'pay'],
    ["doesn't", 'do'], ["company's", 'company'], ['investors', 'investor'], ['easiest', 'easy']]) {
    assert.ok(lemmaCandidates(form).includes(lemma), `${form} → ${lemma} (got ${lemmaCandidates(form).join(',')})`);
    assert.ok(levelOf(form), `${form} has a level`);
  }
});

test('P1 a plain text: full coverage, A1–A2 share and sentence lengths worked out by hand', () => {
  // tokens: prices(A1) rise(B1) | the bank(A1) pays(A1) the fee(A2) → 7 words, all ≤ B1
  // content words (the ×2 are function words): price A1, rise B1, bank A1, pay A1, fee A2 → A1–A2 = 4/5
  const r = measureEnglish('Prices rise. The bank pays the fee.');
  assert.equal(r.words, 7);
  assert.equal(r.coverage, 1);
  assert.ok(near(r.a1a2Share, 0.8));
  assert.equal(r.aboveB1Share, 0);
  assert.equal(r.sentences, 2);
  assert.equal(r.meanSentence, 3.5);
  assert.equal(r.maxSentence, 5);
  assert.deepEqual(r.offList, []);
});

test('P1 a hard text: off-list words ranked with an example sentence; B2 words counted as above B1', () => {
  // valuation(—) models(A2) decouple(—) | inflation(B2) hurts(A1) investors(B2) → known 2/6
  const r = measureEnglish('Valuation models decouple. Inflation hurts investors.');
  assert.equal(r.words, 6);
  assert.ok(near(r.coverage, 2 / 6));
  assert.ok(near(r.aboveB1Share, 4 / 6));
  const off = Object.fromEntries(r.offList.map((o) => [o.word, o]));
  assert.ok(off.valuation && off.decouple && off.inflation && off.investors);
  assert.equal(off.decouple.example, 'Valuation models decouple.');
  assert.equal(off.inflation.level, 'B2');
  assert.equal(off.valuation.level, null);
});

test('P3 a capitalised word mid-sentence is a name; a capitalised list word at a sentence start is not', () => {
  const r = measureEnglish('Imagine a rack in Seattle. Workers at Amazon use it.');
  assert.ok(r.names.includes('Seattle') && r.names.includes('Amazon'));
  assert.ok(!r.names.includes('Imagine'));
  assert.ok(r.offList.some((o) => o.word === 'rack')); // B2 → counted as hard, not as a name
  assert.ok(!r.offList.some((o) => o.word === 'imagine'));
});

test('P3 a sentence-initial word that is also capitalised mid-sentence elsewhere is a name', () => {
  const r = measureEnglish('Nvidia sells chips. Many people buy from Nvidia.');
  assert.ok(r.names.includes('Nvidia'));
  assert.ok(!r.offList.some((o) => o.word.toLowerCase() === 'nvidia'));
});

test('P3 function words in a title never make sentence-start "The" a name', () => {
  const r = measureEnglish('He read The Little Book of Money. The book is easy.');
  assert.ok(!r.names.includes('The'));
  assert.ok(r.names.includes('Little'));
});

test('P2/P4 decades and hyphenated prefixes do not create fake words ("s", "non")', () => {
  const r = measureEnglish('In the 1990s many non-profit groups grew. Prices rose in the 1980s.');
  assert.ok(!r.offList.some((o) => o.word === 's' || o.word === 'non'), JSON.stringify(r.offList));
});

test('P4 numbers and number words are known; [F#] markers are removed before counting', () => {
  const r = measureEnglish('It cost $1,200 [F3] and three million people paid 4.5% more.');
  assert.equal(r.coverage, 1);
  assert.ok(!r.offList.some((o) => /f3|\[/.test(o.word)));
  const b = measureEnglish('About 2 billion people use it.');
  assert.equal(b.coverage, 1); // "billion" is B2 in the list but counts as a number
});

test('P1 abbreviations are listed separately (plain-language rule: at most 3, each defined once)', () => {
  const r = measureEnglish('AI and GPU costs rise. The AI market grows.');
  assert.deepEqual(r.abbreviations, ['AI', 'GPU']);
  assert.equal(r.coverage, 1);
});

test('P1 long sentences are counted (over 20 words)', () => {
  // the shared sentence splitter (fact-pack sentences) starts a sentence at a capital, as narration does
  const long = `Money ${Array.from({ length: 21 }, () => 'money').join(' ')}.`;
  const r = measureEnglish(`Prices rise. ${long}`);
  assert.equal(r.maxSentence, 22);
  assert.equal(r.longShare, 0.5);
});

test('P7 narration speed from SRT cues: over speaking time and over elapsed time', () => {
  const cues = [
    { startMs: 0, endMs: 3000, text: 'one two three four five six' },   // 6 words, 3 s
    { startMs: 5000, endMs: 8000, text: 'seven eight nine ten eleven twelve' }, // 6 words, 3 s; 2 s gap
  ];
  const s = srtSpeed(cues);
  assert.equal(s.words, 12);
  assert.equal(s.wpmSpeaking, 120); // 12 words / 6 s
  assert.equal(s.wpmElapsed, 90);   // 12 words / 8 s
});

test('P2/P4 single letters are not words; ordinals, "born", "cannot" and "NASA\'s" are handled', () => {
  const r = measureEnglish('He was born in the fourth year. NASA\'s team cannot stop at 9 a.m. today. The n. list.');
  assert.ok(!r.offList.some((o) => ['n', 'm', 'born', 'fourth', 'cannot', "nasa's"].includes(o.word)), JSON.stringify(r.offList));
  assert.ok(r.abbreviations.includes('NASA'));
});
