// Number scale — the editorial deck shows a number at the scale it is spoken
// (spec docs/superpowers/specs/2026-12-23-number-scale-hint.md N1–N7, QA docs/qa/number-scale-hint-qa.md).
// CI dry runs 51239915882 and 51327186074 (yt-bot, chapter 3 attempt 1): "shows 700, which the narration never says"
// for "seven hundred million people".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { scaleReadings, scaledValues, rescaleText } from '../lib/number-scale.mjs';
import { rescaleScene, sceneProblems, editorialChapterPrompt, planEditorial } from '../lib/editorial-plan.mjs';

const ALTMAN = 'In September twenty twenty-five, OpenAI counted seven hundred million people using ChatGPT every week.';
const rescaled = (text, line) => rescaleText(text, scaleReadings(line));

// ---------------------------------------------------------------- the readings (pure)

test('scaleReadings: every number the narration says, with its scale, percent and currency', () => {
  const r = (t) => scaleReadings(t).map(({ base, suffix, sign }) => `${sign}${base}${suffix}`);
  assert.deepEqual(r('seven hundred million people'), ['700M']);
  assert.deepEqual(r('one point two billion dollars'), ['$1.2B']);
  assert.deepEqual(r('It cost $1.2 billion.'), ['$1.2B']);
  assert.deepEqual(r('thirty percent of them'), ['30%']);
  assert.deepEqual(r('one and a half percent'), ['1.5%']);
  assert.deepEqual(r('one hundred thousand households, and two million homes'), ['100K', '2M']);
  assert.deepEqual(r('700 servers'), ['700'], 'said bare');
  assert.deepEqual(r('a million requests'), ['1M']);
  assert.deepEqual(r('about zero point two four watt hours'), ['0.24']);
});

test('scaledValues: a spoken decimal keeps its scale (numbersIn reads "one point two billion" as 1.2)', () => {
  const v = scaledValues('one point two billion dollars');
  assert.ok(v.all.has(1.2e9));
  assert.ok(v.money.has(1.2e9));
  assert.ok(scaledValues(ALTMAN).all.has(7e8));
  assert.equal(scaledValues('thirty percent').all.size, 0, 'a percentage has no scale');
});

// ---------------------------------------------------------------- N2: repair cases

test('N2: 700 + "seven hundred million" -> 700M', () => {
  assert.equal(rescaled('700 people a week', ALTMAN), '700M people a week');
  assert.equal(rescaled('700', ALTMAN), '700M');
});

test('N2: "$1.2 billion" or "one point two billion dollars" -> $1.2B (the sign is added when missing)', () => {
  assert.equal(rescaled('$1.2', 'The deal was worth $1.2 billion.'), '$1.2B');
  assert.equal(rescaled('1.2', 'The deal was worth one point two billion dollars.'), '$1.2B');
  assert.equal(rescaled('Paid 1.2 dollars', 'one point two billion dollars'), 'Paid 1.2B dollars', 'a currency word follows: no sign added');
  assert.equal(rescaled('€3', 'three million euros'), '€3M');
});

test('N2: 30 + "thirty percent" -> 30%; thousand -> K; trillion -> T', () => {
  assert.equal(rescaled('30 of users', 'About thirty percent of users pay.'), '30% of users');
  assert.equal(rescaled('100 homes', 'as much as one hundred thousand households'), '100K homes');
  assert.equal(rescaled('2', 'two trillion dollars of debt'), '$2T');
});

// ---------------------------------------------------------------- N4: no-repair cases

test('N4: nothing is rescaled when it is unclear or not said', () => {
  assert.equal(rescaled('700', '700 servers serve seven hundred million users.'), '700', 'also said bare');
  assert.equal(rescaled('700', 'seven hundred thousand here, seven hundred million there'), '700', 'two scales');
  assert.equal(rescaled('750', ALTMAN), '750', 'a different number');
  assert.equal(rescaled('700M', ALTMAN), '700M', 'already scaled');
  assert.equal(rescaled('700 million', ALTMAN), '700 million', 'already has its scale word');
  assert.equal(rescaled('30%', 'thirty percent'), '30%');
  assert.equal(rescaled('£1.2', 'one point two billion dollars'), '£1.2', 'another currency sign');
  assert.equal(rescaled('1.2', 'one point two billion'), '1.2B', 'no currency: no sign');
  assert.equal(rescaled('2025', ALTMAN), '2025', 'a year is not rescaled');
});

// ---------------------------------------------------------------- N5: the scene walk

const recap = (items, extra = {}) => ({ t: 'recap', headline: 'Who uses it', accent: 'uses', items: items.map((text) => ({ text, colour: 'blue', icon: 'user' })), line: ALTMAN, ...extra });

test('N5: shown text fields are rescaled; digits, narration, quotes, phrases, dates and number fields are not', () => {
  const sc = recap(['700 weekly users', 'ChatGPT', 'OpenAI']);
  const r = rescaleScene(sc, ALTMAN);
  assert.equal(r.sc.items[0].text, '700M weekly users');
  assert.deepEqual(r.fixed, [{ from: '700', to: '700M' }]);
  assert.equal(sc.items[0].text, '700 weekly users', 'the original scene is not changed');
  assert.equal(r.sc.line, ALTMAN, 'the narration is never changed');
  assert.deepEqual(sceneProblems(r.sc, ALTMAN, { spelled: true }), [], 'the rescaled scene passes');
  assert.ok(sceneProblems(sc, ALTMAN, { spelled: true }).some((e) => /shows 700/.test(e)), 'today: rejected');

  const bars = { t: 'bars', headline: 'Weekly users', accent: 'users', panel: 'People', bars: [{ label: 'ChatGPT', v: 700, colour: 'blue' }, { label: 'Other', v: 700, colour: 'green' }], line: ALTMAN };
  assert.deepEqual(rescaleScene(bars, ALTMAN), { sc: bars, fixed: [] }, 'a number field is never rescaled');
  const q = { t: 'quote', headline: 'What they said', quote: '700 people', who: 'Sam Altman', line: ALTMAN };
  assert.equal(rescaleScene(q, ALTMAN).sc.quote, '700 people', 'a quote is never changed');
  const title = { t: 'title', headline: 'Weekly users', phrase: '700 people', line: ALTMAN };
  assert.equal(rescaleScene(title, ALTMAN).sc.phrase, '700 people', 'a title phrase is never changed');
  const tl = { t: 'timeline', headline: 'Growth', events: [{ date: '700', text: 'users' }], line: ALTMAN };
  assert.equal(rescaleScene(tl, ALTMAN).sc.events[0].date, '700', 'a date is never changed');
});

test('N5: the headline and its accent are rescaled together, so the accent stays a headline word', () => {
  const sc = recap(['ChatGPT', 'OpenAI', 'Every week'], { headline: '700 people a week', accent: '700' });
  const r = rescaleScene(sc, ALTMAN);
  assert.equal(r.sc.headline, '700M people a week');
  assert.equal(r.sc.accent, '700M');
  assert.deepEqual(sceneProblems(r.sc, ALTMAN, { spelled: true }), []);
});

test('N7: a scene with no scale problem comes back as the same object, nothing fixed', () => {
  const sc = recap(['700M weekly users', 'ChatGPT', 'OpenAI']);
  assert.deepEqual(rescaleScene(sc, ALTMAN), { sc, fixed: [] });
  const plain = recap(['Phone', 'Chip', 'Power'], { line: 'Every phone needs a chip and power.' });
  const r = rescaleScene(plain, plain.line);
  assert.equal(r.sc, plain);
});

// ---------------------------------------------------------------- N3: the check

test('N3: "$1.2B" counts as said for "one point two billion dollars" (sentence mode); an unsaid number still rejects', () => {
  const line = 'Last year the company raised one point two billion dollars from investors.';
  const rc = (text) => ({ t: 'recap', headline: 'The raise', accent: 'raise', items: [{ text, colour: 'blue', icon: 'coin' }, { text: 'Investors', colour: 'green', icon: 'user' }, { text: 'Last year', colour: 'green', icon: 'clock' }], line });
  assert.ok(sceneProblems(rc('$1.2B raised'), line).some((e) => /shows 1\.2/.test(e)), 'off: today');
  assert.deepEqual(sceneProblems(rc('$1.2B raised'), line, { spelled: true }), []);
  assert.ok(sceneProblems(rc('$1.3B raised'), line, { spelled: true }).some((e) => /shows 1\.3/.test(e)), 'not said: rejected');
  assert.ok(sceneProblems(rc('1.2B raised'), line, { spelled: true }).length === 0, 'a plain count of the same value also reads as said');
});

test('N2: a number the scene\'s own sentence never says is looked up in its chapter (the facts check\'s scope)', () => {
  // CI dry run 51353019377 (yt-bot): "shows 100" in "Now look at the biggest ones being built today." — the sentence
  // before it says "one hundred thousand households"
  const line = 'Now look at the biggest ones being built today.';
  const spoken = `A building that eats a city A typical AI data center uses as much electricity as one hundred thousand households. ${line} They will use twenty times as much.`;
  const sc = { t: 'compare', headline: 'Today versus tomorrow', accent: 'tomorrow', left: { title: 'Typical', colour: 'blue', icon: 'zap', rows: ['100 homes', 'One building'] }, right: { title: 'Biggest', colour: 'red', icon: 'zap', rows: ['20 times as much', 'Being built today'] }, line };
  assert.ok(sceneProblems(sc, spoken, { spelled: true }).some((e) => /shows 100/.test(e)), 'today: rejected');
  const r = rescaleScene(sc, line, spoken);
  assert.equal(r.sc.left.rows[0], '100K homes');
  assert.equal(r.sc.right.rows[0], '20 times as much', '"twenty" is said bare: unchanged');
  assert.deepEqual(sceneProblems(r.sc, spoken, { spelled: true }), []);
  assert.equal(rescaleScene(sc, line).sc, sc, 'without the chapter: unchanged');
  const two = `${spoken} One hundred million more by twenty thirty.`;
  assert.equal(rescaleScene(sc, line, two).sc.left.rows[0], '100 homes', 'the chapter says it at two scales: unchanged');
  const own = 'They will use one hundred times as much.';
  assert.equal(rescaleScene({ ...sc, line: own }, own, spoken).sc.left.rows[0], '100 homes', 'its own sentence says it bare: that wins');
});

// ---------------------------------------------------------------- the plan-only dry run plans like the doc lane

import fs from 'node:fs';
test('the plan-only dry run passes the look\'s scene pacing and bias to the planner, as the doc lane does', () => {
  const src = fs.readFileSync(new URL('../longvideo/diagram-episode-dryrun.mjs', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf("if (process.argv.includes('--plan-only'))"), src.indexOf('plan-only OK'));
  assert.match(block, /\.\.\.\(pres\.scenePacing \? \{ scenePacing: pres\.scenePacing \} : \{\}\)/);
  assert.match(block, /\.\.\.\(pres\.sceneBias \? \{ sceneBias: pres\.sceneBias \} : \{\}\)/);
});

// ---------------------------------------------------------------- N1: the prompt

const pinned = (o) => createHash('sha256').update(editorialChapterPrompt({ key: 'ch1', title: 'The bill', sentences: [] }, [['Every phone sends a question.'], ['Every chip needs power.']], { brand: 'B', niche: 'n', ...o })).digest('hex');

test('N1: the sentence-mode prompt asks for numbers at their spoken scale; off = today (hash unchanged)', () => {
  const p = editorialChapterPrompt({ key: 'ch1', title: 'The bill', sentences: [] }, [['a.']], { scenePacing: 'sentence' });
  assert.match(p, /scale the voice says it/);
  assert.match(p, /"seven hundred million" is "700M" \(never "700"\)/);
  assert.match(p, /"\$1\.2B"/);
  assert.match(p, /"30%"/);
  assert.match(p, /never round/);
  // the same pins as tests/editorial-plan-t1a.test.mjs (F16/F17 off)
  assert.equal(pinned({}), '2732884c5bbcc876ccc0e7589967dc0cbb13162e2d2a86ce4535002ea30090bc');
  assert.doesNotMatch(editorialChapterPrompt({ key: 'ch1', title: 'x', sentences: [] }, [['a.']], {}), /700M/);
});

// ---------------------------------------------------------------- N6/N7: the planner

const sk = [{ key: 'ch1', title: 'Who uses it', sentences: [ALTMAN] }];
const answer = { scenes: [{ n: 1, ...recap(['700 weekly users', 'ChatGPT', 'OpenAI']), line: undefined }] };

test('N6: on — the scene is rescaled, kept and logged; no retry', async () => {
  let calls = 0;
  const logs = [];
  const r = await planEditorial(sk, { call: async () => { calls++; return answer; }, attempts: 2, scenePacing: 'sentence', log: (m) => logs.push(m) });
  assert.equal(calls, 1, 'no retry');
  assert.equal(r.fallbacks, 0);
  assert.equal(r.scenes[0].deck.items[0].text, '700M weekly users');
  assert.equal(r.scenes[0].deck.line, ALTMAN);
  assert.ok(logs.some((m) => /chapter 1: S1 number scale 700 → 700M/.test(m)), logs.join('\n'));
  assert.ok(logs.some((m) => /1 scene\(s\) repaired \(scale\)/.test(m)), logs.join('\n'));
});

test('N7: off — nothing is rescaled: the scene is rejected and retried as today', async () => {
  let calls = 0;
  const r = await planEditorial(sk, { call: async () => { calls++; return answer; }, attempts: 2 });
  assert.equal(calls, 2);
  assert.ok(!JSON.stringify(r.scenes).includes('700M'));
  assert.equal(r.fallbacks, 1);
});
