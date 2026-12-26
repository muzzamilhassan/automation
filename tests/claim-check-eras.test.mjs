// BC / AD in the fact check (docs/qa/facts-first-qa.md, "BC and AD"). No network, no AI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSentence, checkScript, erasIn } from '../lib/claim-check.mjs';

const packOf = (...texts) => ({ facts: texts.map((text, i) => ({ n: i + 1, text, source: i })), corpus: texts.join(' ') });
const MARCUS = 'Marcus Aurelius was born in Rome on 26 April 121 AD and ruled as emperor from 161 to 180 AD.';
const ZENO = 'Zeno of Citium founded Stoicism in Athens around 300 BC.';
const pack = packOf(MARCUS, ZENO);
const why = (s, p = pack) => checkSentence(s, p).problems.join('; ');

test('the published mistake: a right number with another person\'s "BC" is refused, cited or not', () => {
  assert.match(why('In 121 BC, a Roman child named Marcus Aurelius was born into empire turmoil.'), /121 BC.*does not match/);
  assert.match(why('In 121 BC, Marcus Aurelius was born in Rome [F1].'), /121 BC/);
  assert.equal(why('In 121 AD, Marcus Aurelius was born in Rome [F1].'), '');
  assert.equal(why('Zeno founded Stoicism in Athens around 300 BC.'), '');
  assert.match(why('Zeno founded Stoicism in Athens around 300 AD.'), /300 AD/);
});

test('another man\'s event in the same year does not lend its era', () => {
  const p = packOf('Marcus Aurelius was born in Rome in April 121.', 'Gaius Gracchus died in Rome in 121 BC.');
  assert.match(why('Marcus Aurelius was born in Rome in 121 BC.', p), /121 BC/);
  assert.equal(why('Marcus Aurelius was born in Rome in 121 AD.', p), '', 'a source without an era reads as AD');
  assert.equal(why('Gaius Gracchus died in Rome in 121 BC.', p), '');
});

test('every way of writing an era means the same', () => {
  const p = packOf('Alexander the Great ruled Macedon from 336 to 323 B.C.E. with a large army.', 'Marcus Aurelius became emperor of Rome in 161 CE.', 'Aristotle taught in Athens during the fourth century BC.');
  assert.equal(why('Alexander ruled Macedon from 336 to 323 BC.', p), '');
  assert.equal(why('Alexander ruled Macedon from 336 BC.', p), '');
  assert.match(why('Alexander ruled Macedon from 336 AD.', p), /336 AD/);
  assert.equal(why('In AD 161 Marcus Aurelius became emperor of Rome.', p), '');
  assert.equal(why('Marcus Aurelius became emperor of Rome in 161 A.D.', p), '');
  assert.equal(why('Aristotle taught in Athens in the 4th century BC.', packOf('Aristotle taught in Athens in the 4th century BC.')), '');
  assert.match(why('Aristotle taught in Athens in the fourth century AD.', p), /fourth century AD/);
  assert.equal(why('Alexander ruled Macedon in the fourth century BC.', p), '', '336 BC is in the fourth century BC');
});

test('a BC date told without its era is refused; ordinary years and amounts are left alone', () => {
  const p = packOf('Julius Caesar was killed in the Roman Senate in 44 BC.', 'Nvidia reported record revenue in 2024.', 'The fund lost 44 percent in 2008.');
  assert.match(why('Julius Caesar was killed in the Senate in 44.', p), /does not say so/);
  assert.equal(why('Nvidia reported record revenue in 2024.', p), '');
  assert.equal(why('The fund lost 44 percent in 2008.', p), '');
});

test('"ad", "ce", a province and a company are not eras', () => {
  for (const s of ['It ran 200 ad campaigns.', 'BC Partners bought it.', 'Vancouver, BC, grew.', 'They paid $500 AD.', 'It sold 30 ADs.']) assert.deepEqual(erasIn(s), [], s);
  assert.deepEqual(erasIn('from 27 BC to 14 AD').map((x) => x.n + x.era), ['27BC', '14AD']);
});

test('a whole script: the wrong date blocks it and is named; repair takes the sentence out of its chapter', () => {
  const filler = 'He kept calm and wrote each night about his day. '.repeat(12).trim();
  const chapters = ['Early', 'Middle', 'Late', 'Rome', 'Legacy', 'Today'].map((title, i) => ({ title, text: i ? filler : `${filler} Marcus Aurelius was born in Rome in 121 BC.` }));
  const script = { title: 'Inner calm', intro: 'Marcus Aurelius was born in Rome in 121 AD.', chapters, outro: 'He kept calm to the end.' };
  const strict = checkScript(script, pack);
  assert.equal(strict.status, 'failed');
  assert.match(strict.problems.join(), /chapter 1: .*121 BC/);
  const fixed = checkScript(script, pack, { repair: true });
  assert.equal(fixed.status, 'passed'); assert.equal(fixed.removed, 1);
  assert.ok(!JSON.stringify(fixed.script).includes('121 BC'));
});

test('the right BC sentences already published still pass against their own words', () => {
  for (const s of ['In 494 BC, the poorest citizens executed the first secessio plebis, withdrawing their labour.', 'By the early 3rd century BC, Rome had established itself as the major power in Italy.', 'By 133 BC, ancient sources openly pointed to moral decay driven by foreign wealth.']) assert.equal(why(s, packOf(s, MARCUS)), '', s);
});
