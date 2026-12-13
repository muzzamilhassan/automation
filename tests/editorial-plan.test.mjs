// Editorial Deck planner — spec docs/superpowers/specs/2026-12-13-editorial-deck-template-design.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  groupSentences, planEditorial, editorialChapterPrompt, fallbackScene, sceneProblems, sanitiseScene, numbersIn,
  readableAccent, contrast, editorialDeckProps, PLANNER_TYPES, EDITORIAL_PACING,
} from '../lib/editorial-plan.mjs';
import { validatePlan } from '../lib/cxb-plan.mjs';

const SK = [
  { key: 'intro', title: 'Who pays for AI', sentences: [
    'Every answer costs money.',
    'Someone pays for the chips, the power and the buildings.',
    'In 2025 the four biggest companies spent 300 billion dollars on data centers, and most of it went to one supplier.',
  ] },
  { key: 'ch1', title: 'The chip bill', sentences: [
    'A single training run can use 25000 chips.',
    'Each chip costs about 30000 dollars.',
    'That is the bill before a single user arrives.',
  ] },
];

const words = (s) => s.split(/\s+/).filter(Boolean).length;

test('E3: every approved sentence is in exactly one scene, in order, word for word', async () => {
  const plan = await planEditorial(SK, { call: async () => null });
  const said = plan.scenes.flatMap((sc) => sc.lines.map((l) => l.say));
  assert.deepEqual(said, SK.flatMap((c) => c.sentences));
  // the deck line is exactly the scene's sentences joined
  for (const sc of plan.scenes) assert.equal(sc.deck.line, sc.lines.map((l) => l.say).join(' '));
});

test('E4: a scene carries at most 2 sentences, and two only when short together', () => {
  const long = Array.from({ length: 7 }, (_, i) => `Sentence number ${i} has exactly seven words.`);
  for (const g of groupSentences(long)) {
    assert.ok(g.length <= 2);
    if (g.length === 2) assert.ok(words(g.join(' ')) <= 32);
  }
  // a single long sentence stands alone (the words are never cut)
  const one = 'word '.repeat(40).trim() + '.';
  assert.deepEqual(groupSentences([one, 'Short.']), [[one], ['Short.']]);
});

test('E5: one brain call per chapter; narration the brain writes is thrown away', async () => {
  let calls = 0;
  const call = async () => {
    calls++;
    return { scenes: [
      { n: 1, t: 'title', headline: 'Every answer costs', line: 'REWRITTEN BY THE AI', say: 'nope', phrase: 'Every answer costs money' },
      { n: 2, t: 'recap', headline: 'Three bills', items: [{ text: 'Chips', colour: 'blue', icon: 'box' }, { text: 'Power', colour: 'orange', icon: 'zap' }, { text: 'Buildings', colour: 'green', icon: 'database' }] },
    ] };
  };
  const plan = await planEditorial([SK[0]], { call });
  assert.equal(calls, 1);
  assert.ok(plan.scenes.every((sc) => !/REWRITTEN/.test(JSON.stringify(sc))));
  // the first two sentences are short together, so they share scene 1
  assert.deepEqual(groupSentences(SK[0].sentences).map((g) => g.length), [2, 1]);
  assert.equal(plan.scenes[0].deck.line, SK[0].sentences.slice(0, 2).join(' '));
  assert.equal(plan.scenes[0].deck.phrase, 'Every answer costs money');
  assert.equal(plan.scenes[1].deck.t, 'recap');
});

test('E6: a broken or missing scene becomes a safe title scene that passes the validator', async () => {
  const call = async () => ({ scenes: [{ n: 1, t: 'tree', headline: 'Broken' /* no root, no kids */ }] });
  const plan = await planEditorial([SK[0]], { call, attempts: 1 });
  for (const sc of plan.scenes) {
    assert.equal(sc.deck.t, 'title');
    const { ok } = validatePlan({ scenes: [sc.deck] });
    assert.ok(ok);
    assert.deepEqual(sceneProblems(sc.deck, SK[0].sentences.join(' ')), []);
  }
  assert.equal(plan.fallbacks, plan.scenes.length);
});

test('E7: with the brain down, every chapter still plans (fallback scenes, no throw)', async () => {
  const plan = await planEditorial(SK, { call: async () => { throw new Error('offline'); } });
  assert.ok(plan.scenes.length >= SK.length);
  assert.ok(plan.scenes.every((sc) => sc.deck.t === 'title' && sc.deck.headline));
});

test('the prompt forbids inventing what the voice does not say', () => {
  const p = editorialChapterPrompt({ title: 'T', sentences: ['One.'] }, [['One.']]);
  assert.match(p, /Show ONLY what the narration says/);
  assert.match(p, /NEVER show a number the narration does not say/);
});

test('E8: the WebGL `three` and the login `mockup` scenes are never planned', () => {
  assert.ok(!PLANNER_TYPES.includes('three'));
  assert.ok(!PLANNER_TYPES.includes('mockup'));
  const three = { t: 'three', headline: 'Layers', layers: [{ text: 'A', colour: 'blue' }], line: 'x' };
  assert.ok(sceneProblems(three, 'x').length > 0);
});

test('E18: a number on screen that the narration never says rejects the scene', () => {
  const spoken = SK[1].sentences.join(' ');
  const good = { t: 'bars', headline: 'The chip bill', bars: [{ label: 'Chips', v: 25000, colour: 'blue' }, { label: 'Dollars each', v: 30000, colour: 'violet' }], line: spoken };
  assert.deepEqual(sceneProblems(good, spoken), []);
  const invented = { ...good, bars: [{ label: 'Chips', v: 25000, colour: 'blue' }, { label: 'Users', v: 999, colour: 'green' }] };
  assert.match(sceneProblems(invented, spoken).join(' '), /999/);
  assert.deepEqual(numbersIn('1,200 and 3.5'), ['1200', '3.5']);
});

test('phrase words must be spoken, accent words must be in the headline', () => {
  const sc = { t: 'title', headline: 'The chip bill', accent: 'bill', phrase: 'single training run', line: SK[1].sentences[0] };
  assert.deepEqual(sceneProblems(sc, SK[1].sentences[0]), []);
  assert.ok(sceneProblems({ ...sc, phrase: 'never said words' }, SK[1].sentences[0]).length > 0);
  assert.ok(sceneProblems({ ...sc, accent: 'missing' }, SK[1].sentences[0]).length > 0);
});

test('sanitise keeps only the fields the renderer knows for the type', () => {
  const s = sanitiseScene({ t: 'title', headline: 'H', phrase: 'p', kicker: 'K', line: 'L', foo: 1 });
  assert.deepEqual(s, { t: 'title', headline: 'H', phrase: 'p' });
});

test('fallback: chapter title on top, the first spoken clause word by word', () => {
  const f = fallbackScene('The chip bill', 'A single training run can use 25000 chips, which is a lot.');
  assert.equal(f.headline, 'The chip bill');
  // a long clause keeps its END (where the point is), never a cut-off start or a filler word first
  assert.equal(f.phrase, 'training run can use 25000 chips');
  assert.equal(fallbackScene('Intro', 'You type a message and press send. Then more.').phrase, 'type a message and press send');
  assert.equal(fallbackScene('Intro', 'Every answer costs money.').phrase, 'Every answer costs money');
});

test('E11: every live channel accent becomes readable on white (≥ 4.5:1); readable ones keep their hue', () => {
  const kits = [
    ...Object.values(JSON.parse(fs.readFileSync(new URL('../lib/brands.json', import.meta.url), 'utf8'))),
    ...JSON.parse(fs.readFileSync(new URL('../yt-mcp/studio-channels.json', import.meta.url), 'utf8')).channels,
  ];
  const accents = [...new Set(kits.map((k) => k && k.accent).filter(Boolean))];
  assert.ok(accents.length > 3);
  for (const a of accents) assert.ok(contrast(readableAccent(a), '#FFFFFF') >= 4.5, `${a} -> ${readableAccent(a)}`);
  assert.equal(readableAccent('#7C3AED'), '#7C3AED');
  assert.equal(readableAccent('not a colour'), '#7C3AED');
});

test('E10: each scene gets the word timings of its own lines, in ms from the scene start', () => {
  const plan = { scenes: [
    { deck: { t: 'title', headline: 'A', line: 'one two' }, lines: [{ say: 'one two' }] },
    { deck: { t: 'title', headline: 'B', line: 'three. four.' }, lines: [{ say: 'three.' }, { say: 'four.' }] },
  ] };
  const lines = [
    { startMs: 350, ms: 1000, audio: 'a/0.mp3', words: [{ w: 'one', t0: 0, t1: 300 }, { w: 'two', t0: 400, t1: 700 }] },
    { startMs: 2000, ms: 800, audio: 'a/1.mp3', words: [{ w: 'three.', t0: 0, t1: 400 }] },
    { startMs: 3000, ms: 800, audio: 'a/2.mp3', words: [{ w: 'four.', t0: 100, t1: 500 }] },
  ];
  const p = editorialDeckProps(plan, lines, { totalMs: 6000, leadMs: EDITORIAL_PACING.leadMs, theme: { accent: '#123456' } });
  assert.deepEqual(p.starts, [0, 1.65]);
  assert.deepEqual(p.durs, [1.65, 4.35]);
  // scene 2 starts at 1650 ms: "three." at 2000 -> 350, "four." at 3000+100 -> 1450
  assert.deepEqual(p.scenes[1].words.map((w) => w.t0), [350, 1450]);
  assert.equal(p.scenes[0].line, undefined, 'the words travel as audio + timings, not as on-screen text');
  assert.equal(p.lines.length, 3);
  assert.equal(p.theme.accent, '#123456');
});
