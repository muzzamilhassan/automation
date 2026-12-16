// Editorial Deck planner — spec docs/superpowers/specs/2026-12-13-editorial-deck-template-design.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  groupSentences, planEditorial, editorialChapterPrompt, mergeIntoDiagrams, sentenceCase, HOOK_TYPES, fallbackScene, sceneProblems, sanitiseScene, numbersIn,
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
  // a normal chapter (the hook has its own rules, tested below)
  const plan = await planEditorial([{ ...SK[0], key: 'ch1' }], { call });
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

const FLOW = { t: 'flow', headline: 'Who pays for the answer', accent: 'pays', token: { text: 'Answer', icon: 'zap' },
  steps: [{ text: 'Chips', colour: 'blue', icon: 'box' }, { text: 'Power', colour: 'orange', icon: 'zap' }, { text: 'Buildings', colour: 'green', icon: 'database' }] };

test('E19: the hook never shows a text-only scene and opens on a flow', () => {
  const spoken = SK[0].sentences.join(' ');
  assert.ok(!HOOK_TYPES.includes('title'));
  assert.deepEqual(sceneProblems({ ...FLOW, line: spoken }, spoken, { hook: true, first: true }), []);
  assert.match(sceneProblems({ t: 'title', headline: 'Hi', line: spoken }, spoken, { hook: true }).join(' '), /never a "title"/);
  const map = { t: 'map', headline: 'The path', cols: [[{ text: 'Phone', colour: 'blue' }], [{ text: 'Server', colour: 'green' }]], links: [[0, 0, 1, 0]], line: spoken };
  assert.match(sceneProblems(map, spoken, { hook: true, first: true }).join(' '), /open on a "flow"/);
  assert.deepEqual(sceneProblems(map, spoken, { hook: true, first: false }), []);
});

test('E19: the hook prompt asks for pictures only and a flow first; other chapters do not', () => {
  const hook = editorialChapterPrompt({ key: 'intro', title: 'T', sentences: ['One.'] }, [['One.']], { index: 0 });
  assert.match(hook, /THIS CHAPTER IS THE HOOK/);
  const ch = editorialChapterPrompt({ key: 'ch1', title: 'T', sentences: ['One.'] }, [['One.']], { index: 1 });
  assert.doesNotMatch(ch, /THIS CHAPTER IS THE HOOK/);
});

test('E20: a scene the AI got wrong joins the diagram next to it instead of becoming text', () => {
  const ok = (t) => ({ sc: { t, headline: t, line: '' }, ok: true });
  const bad = { sc: { t: 'title', headline: 'x', line: '' }, ok: false };
  const out = mergeIntoDiagrams([
    { ...ok('flow'), sentences: ['A.'] },
    { ...bad, sentences: ['B.'] },
    { ...ok('map'), sentences: ['C.'] },
  ]);
  assert.deepEqual(out.map((o) => o.sc.t), ['flow', 'map']);
  assert.deepEqual(out[0].sentences, ['A.', 'B.']);
  assert.equal(out[0].sc.line, 'A. B.');
  // a failure at the start joins the NEXT diagram, words still in order
  const first = mergeIntoDiagrams([{ ...bad, sentences: ['A.'] }, { ...ok('tree'), sentences: ['B.'] }]);
  assert.deepEqual(first.map((o) => [o.sc.t, o.sentences]), [['tree', ['A.', 'B.']]]);
  // no diagram at all: text stays, nothing is lost
  const none = mergeIntoDiagrams([{ ...bad, sentences: ['A.'] }, { ...bad, sentences: ['B.'] }]);
  assert.equal(none.length, 2);
});

test('E6/E23: a title the brain writes with nothing under its headline is unusable (it renders a blank screen)', () => {
  const spoken = 'Why does the government get involved at all? Because the grid is shared.';
  const bare = { t: 'title', headline: 'Why government gets involved', accent: 'government' };
  assert.ok(sceneProblems(bare, spoken).length > 0, 'a headline-only title is rejected');
  assert.deepEqual(sceneProblems({ ...bare, phrase: 'the grid is shared' }, spoken), []);
});

test('E20: a title is never a host: a rejected scene joins a diagram or stays its own text scene', () => {
  const title = { sc: { t: 'title', headline: 'T', phrase: 'a b', line: 'A.' }, ok: true, sentences: ['A.'] };
  const bad = (s) => ({ sc: { t: 'title', headline: 'x', phrase: s, line: s }, ok: false, sentences: [s] });
  // the 14 Dec yt-bot chapter 9: one good title + two rejects became one 19-second title
  const out = mergeIntoDiagrams([title, bad('B.'), bad('C.')]);
  assert.equal(out.length, 3, 'nothing joined the title');
  assert.deepEqual(out.map((o) => o.sentences), [['A.'], ['B.'], ['C.']]);
  // a diagram further away in the chapter is still the host
  const withMap = mergeIntoDiagrams([title, bad('B.'), { sc: { t: 'map', headline: 'm', line: 'C.' }, ok: true, sentences: ['C.'] }]);
  assert.deepEqual(withMap.map((o) => [o.sc.t, o.sentences]), [['title', ['A.']], ['map', ['B.', 'C.']]]);
});

test('E20: with merging, every sentence is still in exactly one scene, in order', async () => {
  const call = async () => ({ scenes: [{ n: 1, ...FLOW }, { n: 2, t: 'tree', headline: 'Broken' }] });
  const plan = await planEditorial([SK[0]], { call, attempts: 1 });
  assert.deepEqual(plan.scenes.flatMap((sc) => sc.lines.map((l) => l.say)), SK[0].sentences);
  assert.equal(plan.scenes[0].deck.t, 'flow');
  assert.ok(plan.scenes.every((sc) => sc.deck.t !== 'title'), 'the failed hook scene joined the flow, no text screen');
});

test('E21: fallback headlines are sentence case, names keep their capitals', () => {
  assert.equal(sentenceCase('What Happens When You Send a Message'), 'What happens when you send a message');
  assert.equal(sentenceCase('Why Nvidia Owns The AI Boom', 'Today Nvidia sells most chips.'), 'Why Nvidia owns the AI boom');
  assert.equal(sentenceCase('How OpenAI Pays'), 'How OpenAI pays');
});

test('flow scenes are validated: 3–5 steps, a real counter number, short labels', () => {
  assert.deepEqual(validatePlan({ scenes: [{ ...FLOW, line: 'x' }] }).errors, []);
  assert.ok(validatePlan({ scenes: [{ ...FLOW, steps: FLOW.steps.slice(0, 2), line: 'x' }] }).errors.length > 0);
  assert.ok(validatePlan({ scenes: [{ ...FLOW, counter: { label: 'Cost', v: 0 }, line: 'x' }] }).errors.length > 0);
  const spoken = 'It costs 300 dollars.';
  assert.match(sceneProblems({ ...FLOW, counter: { label: 'Cost', v: 999 }, line: spoken }, spoken).join(' '), /999/);
});

// ---------------------------------------------------------------- E26–E28: the money scenes
import { ICON_NAMES } from '../lib/cxb-plan.mjs';

const WEB_LINE = 'You pay OpenAI 20 dollars a month, OpenAI pays Microsoft for compute, and Microsoft sends GPU orders to Nvidia.';
const WEB = { t: 'web', headline: 'Follow the money', accent: 'money',
  nodes: [{ text: 'You', colour: 'green', icon: 'user' }, { text: 'OpenAI', colour: 'violet', icon: 'box' }, { text: 'Microsoft', colour: 'blue', icon: 'layers' }, { text: 'Nvidia', colour: 'orange', icon: 'database' }],
  edges: [{ from: 0, to: 1, label: '$20 a month' }, { from: 1, to: 2, label: 'compute' }, { from: 2, to: 3, label: 'GPU orders' }] };
const RECEIPT_LINE = 'One answer costs 4 cents: 3 cents of GPU time and 1 cent of power, and investors pay it.';
const RECEIPT = { t: 'receipt', headline: 'The real bill', accent: 'bill', title: 'One AI answer',
  lines: [{ label: 'GPU time', value: '3 cents' }, { label: 'Electricity', value: '1 cent' }],
  total: { label: 'Total', value: '4 cents' }, payer: { text: 'Investors', colour: 'violet', icon: 'bank' } };

test('E28: web and receipt are planner types, allowed in the hook, with money icons', () => {
  for (const t of ['web', 'receipt']) {
    assert.ok(PLANNER_TYPES.includes(t), `${t} can be planned`);
    assert.ok(HOOK_TYPES.includes(t), `${t} is a picture, so it may appear in the hook`);
  }
  assert.ok(ICON_NAMES.includes('coin') && ICON_NAMES.includes('bank'));
  const prompt = editorialChapterPrompt(SK[1], [['A.'], ['B.']], { index: 1, total: 2 });
  assert.match(prompt, /- web: \{/);
  assert.match(prompt, /- receipt: \{/);
  assert.match(prompt, /receipt[^\n]*ONLY when the narration says the amounts/);
});

test('E26/E28: a good web passes; broken edges and counts are rejected', () => {
  assert.deepEqual(sceneProblems({ ...WEB, line: WEB_LINE }, WEB_LINE), []);
  const bad = (patch) => sceneProblems({ ...WEB, ...patch, line: WEB_LINE }, WEB_LINE);
  assert.match(bad({ edges: [...WEB.edges, { from: 1, to: 9, label: 'x' }] }).join(' '), /missing node|does not exist/);
  assert.match(bad({ edges: [...WEB.edges, { from: 2, to: 2, label: 'x' }] }).join(' '), /itself/);
  assert.ok(bad({ nodes: WEB.nodes.slice(0, 2), edges: [{ from: 0, to: 1, label: 'x' }, { from: 1, to: 0, label: 'y' }] }).length > 0, '2 nodes is too few');
  assert.ok(bad({ edges: WEB.edges.slice(0, 1) }).length > 0, '1 edge is too few');
  assert.match(bad({ nodes: [{ ...WEB.nodes[0], text: 'A very long company name here' }, ...WEB.nodes.slice(1)] }).join(' '), /too long/);
  assert.match(bad({ edges: [{ from: 0, to: 1, label: 'a label that is far too long' }, ...WEB.edges.slice(1)] }).join(' '), /too long/);
  assert.match(bad({ edges: [{ from: 0, to: 1, label: '$99 a month' }, ...WEB.edges.slice(1)] }).join(' '), /99/, 'E18: a number never said');
});

test('E27/E28: a good receipt passes; caps, counts and unsaid amounts are rejected', () => {
  assert.deepEqual(sceneProblems({ ...RECEIPT, line: RECEIPT_LINE }, RECEIPT_LINE), []);
  const bad = (patch) => sceneProblems({ ...RECEIPT, ...patch, line: RECEIPT_LINE }, RECEIPT_LINE);
  assert.ok(bad({ lines: RECEIPT.lines.slice(0, 1) }).length > 0, '1 line is too few');
  assert.ok(bad({ lines: Array.from({ length: 7 }, () => ({ label: 'GPU time', value: '3 cents' })) }).length > 0, '7 lines is too many');
  assert.match(bad({ lines: [{ label: 'A label that is much too long', value: '3 cents' }, RECEIPT.lines[1]] }).join(' '), /too long/);
  assert.match(bad({ lines: [{ label: 'GPU time', value: '3 cents each!!' }, RECEIPT.lines[1]] }).join(' '), /too long/);
  assert.match(bad({ total: { label: 'Total', value: '$0.0058' } }).join(' '), /0\.0058/, 'E18: the total must be said');
  assert.match(bad({ title: '' }).join(' '), /title/);
});

// ---------------------------------------------------------------- E29–E31: number and quote scenes
const DOTS_LINE = 'Only 6 in 100 AI projects earn back what they cost.';
const DOTS = { t: 'dots', headline: 'Few of them pay off', accent: 'pay off', count: 6, of: 100, value: '6 in 100', label: 'AI projects earn back their cost' };
const QUOTE_LINE = 'In 1987 the economist Robert Solow wrote: you can see the computer age everywhere but in the productivity statistics.';
const QUOTE = { t: 'quote', headline: 'An old puzzle', accent: 'puzzle', quote: 'You can see the computer age everywhere but in the productivity statistics.',
  who: 'Robert Solow', role: 'economist', year: '1987', accentWords: ['productivity'] };

test('E31: dots and quote are planner types; dots may appear in the hook, quote never', () => {
  assert.ok(PLANNER_TYPES.includes('dots') && PLANNER_TYPES.includes('quote'));
  assert.ok(HOOK_TYPES.includes('dots'), 'a dot grid is a picture');
  assert.ok(!HOOK_TYPES.includes('quote'), 'the hook stays pictures, not words');
  const prompt = editorialChapterPrompt(SK[1], [['A.'], ['B.']], { index: 1, total: 2 });
  assert.match(prompt, /- dots: \{/);
  assert.match(prompt, /- quote: \{/);
  assert.match(prompt, /dots[^\n]*ONLY when the narration says the number/);
  assert.match(prompt, /quote[^\n]*ONLY when the narration reads a real person's words aloud/);
});

test('E29/E31: a good dot grid passes; impossible or unsaid counts are rejected', () => {
  assert.deepEqual(sceneProblems({ ...DOTS, line: DOTS_LINE }, DOTS_LINE), []);
  const pct = 'Adoption reached 53% in three years.';
  assert.deepEqual(sceneProblems({ ...DOTS, count: 53, of: 100, value: '53%', label: 'adoption in three years', line: pct }, pct), [], 'a percentage may use 100 unsaid');
  const bad = (patch, line = DOTS_LINE) => sceneProblems({ ...DOTS, ...patch, line }, line);
  assert.match(bad({ count: 120 }).join(' '), /count/);
  assert.match(bad({ of: 3, count: 2, value: '2 in 3' }).join(' '), /of/);
  assert.match(bad({ count: 0 }).join(' '), /count/);
  assert.match(bad({ count: 7, value: '7 in 100' }).join(' '), /7/, 'a count the voice never says');
  assert.match(bad({ of: 50, value: '6 in 50' }).join(' '), /50/, 'a total the voice never says (not a percentage)');
  assert.match(bad({ label: 'a label that is very much longer than forty characters allows' }).join(' '), /too long/);
});

test('E30/E31: a quote must be words the narration reads; caps and numbers are checked', () => {
  assert.deepEqual(sceneProblems({ ...QUOTE, line: QUOTE_LINE }, QUOTE_LINE), []);
  const bad = (patch) => sceneProblems({ ...QUOTE, ...patch, line: QUOTE_LINE }, QUOTE_LINE);
  assert.match(bad({ quote: 'AI will replace every job within a decade.' }).join(' '), /quote/, 'an invented quote');
  assert.match(bad({ year: '1999' }).join(' '), /1999/, 'a year never said');
  assert.match(bad({ who: 'A person with a very long name indeed' }).join(' '), /too long/);
  assert.match(bad({ quote: 'x '.repeat(80).trim() }).join(' '), /quote/);
  assert.match(bad({ accentWords: ['banana'] }).join(' '), /accent/);
  assert.ok(sceneProblems({ ...QUOTE, line: QUOTE_LINE }, QUOTE_LINE, { hook: true }).length > 0, 'never in the hook');
});

// ---------------------------------------------------------------- E32–E34: chapter badge + timeline
test('E32: every planned scene carries its skeleton key', async () => {
  const plan = await planEditorial(SK, { call: async () => null });
  assert.deepEqual([...new Set(plan.scenes.map((s) => s.key))], ['intro', 'ch1']);
});

test('E32: deck props number the chapters, mark each chapter\'s first scene, and leave hook and outro at 0', () => {
  const sc = (key, t = 'recap') => ({ key, deck: { t, headline: 'H', items: [], line: 'x' }, lines: [{ say: 'x' }] });
  const plan = { scenes: [sc('intro', 'flow'), sc('ch1'), sc('ch1'), sc('ch2'), sc('ch3'), sc('ch3'), sc('outro')] };
  const lines = plan.scenes.map((_, i) => ({ startMs: 1000 + i * 3000, ms: 2500, audio: null, words: [] }));
  const p = editorialDeckProps(plan, lines, { totalMs: 25000 });
  assert.deepEqual(p.scenes.map((s) => s.chapterNo), [0, 1, 1, 2, 3, 3, 0]);
  assert.deepEqual(p.scenes.map((s) => !!s.chapterStart), [false, true, false, true, true, false, false]);
  assert.equal(p.chapterCount, 3);
  // a plan without keys (older callers) draws no chapter chrome
  const bare = editorialDeckProps({ scenes: [{ deck: { t: 'title', headline: 'A', line: 'x' }, lines: [{ say: 'x' }] }] }, [lines[0]], { totalMs: 4000 });
  assert.equal(bare.scenes[0].chapterNo, 0);
  assert.equal(bare.chapterCount, 0);
});

const TL_LINE = 'The transformer paper came out in 2017, GPT-3 in June 2020, and ChatGPT launched in November 2022.';
const TIMELINE = { t: 'timeline', headline: 'How we got here', accent: 'got here', events: [
  { date: '2017', text: 'Transformer paper' }, { date: 'Jun 2020', text: 'GPT-3' }, { date: 'Nov 2022', text: 'ChatGPT launches' }] };

test('E34: timeline is a planner type, allowed in the hook, asked for only when dates are said', () => {
  assert.ok(PLANNER_TYPES.includes('timeline') && HOOK_TYPES.includes('timeline'));
  const prompt = editorialChapterPrompt(SK[1], [['A.'], ['B.']], { index: 1, total: 2 });
  assert.match(prompt, /- timeline: \{/);
  assert.match(prompt, /timeline[^\n]*ONLY when the narration says the dates/);
});

test('E33/E34: a good timeline passes; event counts, caps and unsaid dates are rejected', () => {
  assert.deepEqual(sceneProblems({ ...TIMELINE, line: TL_LINE }, TL_LINE), []);
  const bad = (patch) => sceneProblems({ ...TIMELINE, ...patch, line: TL_LINE }, TL_LINE);
  assert.ok(bad({ events: TIMELINE.events.slice(0, 2) }).length > 0, '2 events is too few');
  assert.ok(bad({ events: Array.from({ length: 7 }, () => TIMELINE.events[0]) }).length > 0, '7 events is too many');
  assert.match(bad({ events: [{ date: 'Mar 2023', text: 'GPT-4' }, ...TIMELINE.events.slice(1)] }).join(' '), /2023/, 'a date never said');
  assert.match(bad({ events: [{ date: '2017', text: 'The transformer paper is published' }, ...TIMELINE.events.slice(1)] }).join(' '), /too long/);
  assert.match(bad({ events: [{ date: 'Sometime in 2017', text: 'Paper' }, ...TIMELINE.events.slice(1)] }).join(' '), /too long/);
  assert.match(bad({ events: [{ date: '', text: 'Paper' }, ...TIMELINE.events.slice(1)] }).join(' '), /date/);
});

// ---------------------------------------------------------------- E35–E37: money split + news page
const SPLIT_LINE = 'Of your 20 dollars, about 9 dollars pays for GPUs, 6 dollars for staff, 3 dollars for sales and 2 dollars is left over.';
const SPLIT = { t: 'split', headline: 'Where your $20 goes', accent: '$20', total: { value: '$20', label: 'one subscription' },
  parts: [{ label: 'Compute (GPUs)', value: '$9', colour: 'orange' }, { label: 'Staff and research', value: '$6', colour: 'violet' },
    { label: 'Sales and other', value: '$3', colour: 'blue' }, { label: 'Left over', value: '$2', colour: 'muted' }] };
const NEWS_LINE = 'Reuters reported in March 2026 that spending on AI data centers beat every forecast. That means chip makers win first.';
const NEWS = { t: 'news', headline: 'The line that moved markets', accent: 'moved markets',
  title: 'AI data centers beat every forecast', sentence: 'spending on AI data centers beat every forecast',
  source: 'Reuters, March 2026', points: [{ text: 'Chip makers win first', colour: 'green', icon: 'zap' }] };

test('E37: split and news are planner types; split may be in the hook, news never', () => {
  assert.ok(PLANNER_TYPES.includes('split') && PLANNER_TYPES.includes('news'));
  assert.ok(HOOK_TYPES.includes('split'));
  assert.ok(!HOOK_TYPES.includes('news'));
  const prompt = editorialChapterPrompt(SK[1], [['A.'], ['B.']], { index: 1, total: 2 });
  assert.match(prompt, /- split: \{/);
  assert.match(prompt, /- news: \{/);
  assert.match(prompt, /split[^\n]*ONLY when the narration says the amounts/);
  assert.match(prompt, /news[^\n]*ONLY when the narration reads a reported sentence word for word and names who reported it/);
  assert.match(prompt, /never a website, domain or outlet name/i, 'the page never imitates a real outlet');
});

test('E35/E37: a good split passes; part counts, caps and unsaid amounts are rejected', () => {
  assert.deepEqual(sceneProblems({ ...SPLIT, line: SPLIT_LINE }, SPLIT_LINE), []);
  const bad = (patch) => sceneProblems({ ...SPLIT, ...patch, line: SPLIT_LINE }, SPLIT_LINE);
  assert.ok(bad({ parts: SPLIT.parts.slice(0, 1) }).length > 0, '1 part is too few');
  assert.ok(bad({ parts: [...SPLIT.parts, ...SPLIT.parts.slice(0, 2)] }).length > 0, '6 parts is too many');
  assert.match(bad({ parts: [{ label: 'Compute', value: '$11', colour: 'orange' }, ...SPLIT.parts.slice(1)] }).join(' '), /11/, 'an amount never said');
  assert.match(bad({ total: { value: '$25' } }).join(' '), /25/);
  assert.match(bad({ parts: [{ label: 'A part label that is too long', value: '$9', colour: 'orange' }, ...SPLIT.parts.slice(1)] }).join(' '), /too long/);
  assert.match(bad({ total: {} }).join(' '), /total/);
});

test('E36/E37: a news page shows only words the voice reads, with a source; no invented headline', () => {
  assert.deepEqual(sceneProblems({ ...NEWS, line: NEWS_LINE }, NEWS_LINE), []);
  const bad = (patch) => sceneProblems({ ...NEWS, ...patch, line: NEWS_LINE }, NEWS_LINE);
  assert.match(bad({ sentence: 'AI spending will crash the market next year' }).join(' '), /sentence/, 'an invented sentence');
  assert.match(bad({ title: 'Shocking AI bubble about to burst' }).join(' '), /title/, 'an invented headline');
  assert.match(bad({ source: undefined }).join(' '), /source/);
  assert.match(bad({ source: 'Reuters, March 2025' }).join(' '), /2025/, 'a date never said');
  assert.ok(bad({ points: [NEWS.points[0], NEWS.points[0], NEWS.points[0]] }).length > 0, '3 points is too many');
  assert.match(bad({ sentence: 'x '.repeat(50).trim() }).join(' '), /sentence/);
  assert.ok(sceneProblems({ ...NEWS, line: NEWS_LINE }, NEWS_LINE, { hook: true }).length > 0, 'never in the hook');
});

// ---------------------------------------------------------------- E38–E39: usage meter
const METER_LINE = 'A short question costs about 1 cent, a long answer 3 cents, and a picture 4 cents. For one small app that adds up to 41 dollars a day.';
const METER = { t: 'meter', headline: 'Every question has a meter', accent: 'meter', title: 'API usage, one day',
  rows: [{ label: 'Short question', value: '1 cent' }, { label: 'Long answer', value: '3 cents' }, { label: 'One picture', value: '4 cents' }],
  meter: { label: "Today's bill", value: '$41' } };

test('E39: meter is a planner type, allowed in the hook, asked for only when amounts add up over uses', () => {
  assert.ok(PLANNER_TYPES.includes('meter') && HOOK_TYPES.includes('meter'));
  const prompt = editorialChapterPrompt(SK[1], [['A.'], ['B.']], { index: 1, total: 2 });
  assert.match(prompt, /- meter: \{/);
  assert.match(prompt, /meter[^\n]*ONLY when the narration says the amounts and they add up over uses/);
});

test('E38/E39: a good meter passes; row counts, a missing total, caps and unsaid amounts are rejected', () => {
  assert.deepEqual(sceneProblems({ ...METER, line: METER_LINE }, METER_LINE), []);
  const bad = (patch) => sceneProblems({ ...METER, ...patch, line: METER_LINE }, METER_LINE);
  assert.ok(bad({ rows: METER.rows.slice(0, 1) }).length > 0, '1 row is too few');
  assert.ok(bad({ rows: [...METER.rows, ...METER.rows, METER.rows[0]] }).length > 0, '7 rows is too many');
  assert.match(bad({ meter: { label: "Today's bill" } }).join(' '), /meter/);
  assert.match(bad({ meter: { label: "Today's bill", value: '$41.80' } }).join(' '), /41\.80/, 'a total never said');
  assert.match(bad({ rows: [{ label: '09:02 request', value: '1 cent' }, ...METER.rows.slice(1)] }).join(' '), /09|02/, 'no invented timestamps');
  assert.match(bad({ rows: [{ label: 'A row label that is far too long', value: '1 cent' }, ...METER.rows.slice(1)] }).join(' '), /too long/);
  assert.match(bad({ title: 'An API usage window title too long' }).join(' '), /too long/);
});

// E46: tighter gaps must never cut a scene before the previous scene's last word has ended
test('E46: a scene cut never comes before the previous scene\'s last spoken word', () => {
  const plan = { scenes: [
    { key: 'ch1', deck: { t: 'title', headline: 'A', line: 'x' }, lines: [{ say: 'x' }] },
    { key: 'ch1', deck: { t: 'title', headline: 'B', line: 'y' }, lines: [{ say: 'y' }] },
  ] };
  // scene 2's clip has a long 500 ms lead-in: its clip starts 200 ms after scene 1's last word,
  // so "clip start - leadMs (350)" would cut 150 ms BEFORE that word ends
  const lines = [
    { startMs: 350, ms: 2000, audio: null, words: [{ w: 'x', t0: 250, t1: 1600 }] },   // last word ends at 1950
    { startMs: 2150, ms: 2000, audio: null, words: [{ w: 'y', t0: 500, t1: 1200 }] },  // first word at 2650
  ];
  const p = editorialDeckProps(plan, lines, { totalMs: 6000, leadMs: 350 });
  assert.ok(p.starts[1] * 1000 >= 1950, `scene 2 starts at ${p.starts[1] * 1000} ms, before the last word of scene 1 ends (1950)`);
  assert.ok(p.starts[1] * 1000 <= 2650, 'and still before its own first word');
  assert.equal(p.scenes[1].words[0].t0, 2650 - Math.round(p.starts[1] * 1000), 'word times stay relative to the scene start');
});

// ---------------------------------------------------------------- E47: dark editorial deck
test('E47: on a dark page an accent is LIGHTENED until readable; on white it is unchanged behaviour', () => {
  const DARK = '#0F1216';
  for (const hex of ['#1F74A6', '#7C3AED', '#2E2A26', '#D9C7A7', '#E8C15A']) {
    const a = readableAccent(hex, { bg: DARK });
    assert.ok(contrast(a, DARK) >= 4.5, `${hex} -> ${a} reads on dark (${contrast(a, DARK).toFixed(2)})`);
  }
  assert.equal(readableAccent('#E8C15A', { bg: DARK }), '#E8C15A', 'an accent already readable on dark keeps its hue exactly');
  assert.equal(readableAccent('#1F74A6'), readableAccent('#1F74A6', { bg: '#FFFFFF' }), 'white stays the default');
});
