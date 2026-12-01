// #127 — a claim is sourced only when a source sentence states the same claim: every
// number of the sentence, with the unit it is stated with, in ONE fact (or in the
// facts the sentence cites). A sentence that cites a study needs a source that is a
// study. An allocation directive is advice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSentence, checkScript } from '../lib/claim-check.mjs';
import { numberClaims } from '../lib/shown-numbers.mjs';
import { titleProblems } from '../lib/clipper.mjs';

// Shaped like a real pack: unrelated, real-looking sentences that each happen to
// contain one of the digits a made-up statistic would use.
const GOLD = {
  sources: [{ url: 'https://a.example/wiki', title: 'A' }, { url: 'https://b.example/news', title: 'B' }, { url: 'https://c.example/news', title: 'C' }],
  facts: [
    { n: 1, text: 'In 2022, family offices held about 4,500 tonnes of gold.', source: 0 },
    { n: 2, text: 'The fund ran 2,300 family meetings across five regions in 2019.', source: 1 },
    { n: 3, text: 'About 15% of investors sold gold three times in 2023.', source: 2 },
    { n: 4, text: 'A 2023 survey showed that 68% of central banks plan to buy more gold.', source: 2 },
    { n: 5, text: 'The bank reported 1,037 tonnes of gold reserves in March 2023.', source: 0 },
  ],
};
GOLD.corpus = GOLD.facts.map((f) => f.text).join(' ');
const probs = (s, o) => checkSentence(s, GOLD, o).problems;
const oneFact = (text) => {
  const pack = { sources: [{ url: 'https://x.example', title: 'X' }], facts: [{ n: 1, text, source: 0 }] };
  pack.corpus = text;
  return pack;
};

const INVENTED_STUDY = 'A 2022 linguistic audit of 2,300 family meetings found that households that used the word asset at least three times per meeting saw a 15% higher net-worth growth over five years.';

test('a statistic is not sourced when its digits are scattered over different facts', () => {
  assert.ok(probs(INVENTED_STUDY).length, 'its year, its sample and its percentage each exist somewhere in the pack');
  assert.ok(probs('In March 2023, the ten-year yield fell to 1.2% while gold surged 7%.').length, '2023 comes from one fact, the rest is invented');
});

test('a sentence one related fact really states still passes, with or without a marker', () => {
  const plain = checkSentence('Family offices held about 4,500 tonnes of gold in 2022.', GOLD);
  assert.deepEqual(plain.problems, []);
  assert.equal(plain.source, 0);
  const marked = checkSentence('The bank reported 1,037 tonnes of gold reserves. [F5]', GOLD);
  assert.deepEqual(marked.problems, []);
  assert.equal(marked.source, 0);
  assert.deepEqual(probs('Investors reallocated to gold in 2022, creating a price rally.'), []);
});

test('a number matches only with the same unit: 68% is not 68 points, $420,000 is not 420,000 people', () => {
  const points = oneFact('The index fell 68 points in March 2023, and 15 countries reported higher gold output.');
  assert.ok(checkSentence('A 2023 report showed that 68% of retail traders would sell gold.', points).problems.length);
  const people = oneFact('The program helped 420,000 people file their taxes in 2024.');
  assert.ok(checkSentence('One household saved $420,000 in taxes in 2024.', people).problems.length);
  assert.deepEqual(checkSentence('The program helped 420,000 people file their taxes in 2024.', people).problems, []);
  assert.deepEqual(checkSentence('About 15% of investors sold gold. [F3]', GOLD).problems, []);
});

test('a sentence that cites a study needs a source sentence that is a study', () => {
  const notAStudy = oneFact('About 68% of retail traders sold gold in 2023.');
  assert.match(checkSentence('A 2023 survey showed that 68% of retail traders sold gold.', notAStudy).problems[0] || '', /study/);
  assert.match(checkSentence('A 2023 survey showed that 68% of retail traders sold gold. [F1]', notAStudy).problems[0] || '', /study/);
  const study = oneFact('A 2023 survey found that 68% of retail traders had sold gold.');
  assert.deepEqual(checkSentence('A 2023 survey of retail traders found that 68% had sold gold.', study).problems, []);
  assert.deepEqual(probs('A 2023 survey showed that 68% of central banks plan to buy more gold. [F4]'), []);
});

test('an allocation directive and a conditional price prediction are advice', () => {
  for (const s of [
    'By allocating a disciplined 7% of your portfolio to gold now, you position yourself to capture the next leg of the market.',
    'Understanding loss aversion helps investors keep a balanced allocation, typically 5-10% of portfolio weight in gold.',
    'You need to put more of your savings into real assets before the next downturn.',
    'A modest rise in core inflation could push gold up another $40 per ounce.',
    'Today, a 15% correction in AI stocks could trigger a similar flight, pushing gold’s demand beyond current supply constraints.',
  ]) assert.match(probs(s)[0] || '', /advice/, s);
  assert.deepEqual(probs('Investors reallocated to gold in 2022, creating a price rally.'), [], 'history is not advice');
  assert.doesNotMatch(probs('AI could drive growth in the data center market for years.')[0] || '', /advice/, 'growth in a market is not a price prediction');
  assert.match(probs('AI demand could push data center prices up by a fifth.')[0], /advice/, 'a price is a price');
});

test('fail closed: a spelled quantity the reader cannot read is refused, not waved through', () => {
  assert.match(probs('The yield rose five basis points.')[0] || '', /no source/);
  assert.ok(probs('It costs three cents.').length, 'three cents is not "three times"');
});

test('numberClaims: a number is read with the unit it is stated with', () => {
  const claims = (t) => numberClaims(t).map((c) => `${[...c.values].join('|')} ${c.unit === null ? 'null' : c.unit}`);
  assert.deepEqual(claims('In 2024, 15% of 100,000 households saved $3,500 and waited 48 hours.'),
    ['2024 null', '15 percent', '100000 household', '3500 dollar', '48 hour']);
  assert.deepEqual(claims('one hundred thousand households, forty five percent, five years, three times, two million dollars'),
    ['100000 household', '45 percent', '5 year', '3 time', '2000000 dollar-million']);
  assert.deepEqual(claims('Two friends and one question.'), [], 'a small bare number is not a statistic');
});

test('clip titles: a number the clip says in another unit is refused; the spoken ones pass', () => {
  const clip = 'When a pricey gadget lands in the cart, the rich wait 48 hours before checkout. That pause cut discretionary debt by 27 percent and added an extra $3,500 in five years.';
  assert.deepEqual(titleProblems('48-Hour Wait Cuts Debt 27% & Adds $3,500 in 5 Years', clip, checkSentence), []);
  assert.ok(titleProblems('48-Hour Wait Cuts Debt 27% & Adds $3,500 in 6 Years', clip, checkSentence).length, 'six years was never said');
  assert.ok(titleProblems('48-Hour Wait Cuts Debt 27 Points', clip, checkSentence).length, 'percent is not points');
});

test('a whole script: the invented study fails the script, repair drops only that sentence', () => {
  const filler = 'The power moves through the grid and into the building where the chips are waiting for the next question to arrive. ';
  const chapter = () => ({ title: 'The meter', text: `${filler.repeat(5)}In 2022, family offices held about 4,500 tonnes of gold.` });
  const good = { title: 'Who Holds Gold?', intro: 'A question is never free. Someone holds the receipt.', chapters: [1, 2, 3, 4, 5].map(chapter), outro: 'Subscribe to follow the money. See you next time.' };
  assert.equal(checkScript(good, GOLD).status, 'passed');
  const one = structuredClone(good);
  one.chapters[2].text += ` ${INVENTED_STUDY}`;
  assert.equal(checkScript(one, GOLD).status, 'failed');
  const r = checkScript(one, GOLD, { repair: true });
  assert.equal(r.status, 'passed');
  assert.equal(r.removed, 1);
  assert.doesNotMatch(r.script.chapters[2].text, /linguistic audit/);
});
