// Word by Word (spec docs/superpowers/specs/2026-12-26-word-by-word-template.md WW1–WW14).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PICTURES, ICONS, SMALL_WORDS, NEGATIVES, lookUp, plain } from '../lib/word-pictures.mjs';
import { beatsFor, settle, shotsFor, timedWords, readChoices, planWords, wordMotionProps, wordReport, wordPrompt, aiBudgetMs, WORD_PACING } from '../lib/word-motion.mjs';
import { diagramSkeleton, buildDiagramTimeline } from '../lib/diagram-plan.mjs';
import { isDiagramPlanReply } from '../lib/diagram-episode.mjs';
import { docBurnsCaptions, templateBurnsCaptions } from '../lib/clipper.mjs';
import { docPresentation } from '../lib/doc-storybook.mjs';
import { place, extent, sink, FRAME, LAYOUTS, MAX_SLOTS, CAPTION_TOP, ZOOM, BOB } from '../explainer/remotion/word-layout.mjs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';
import { validateRegistryMeta } from '../studio/lib/template-registry.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const SCRIPT = {
  title: 'Who pays for AI', intro: "You'll see the companies that trim staff, the money that flows to stock gains, and the ripple that reaches your paycheck. First, the firms that announce cuts.",
  chapters: [
    { title: 'The Signal', text: 'When a tech giant posts a layoff notice, the press release becomes a signal. That jump is not a miracle; it reflects investors’ belief that fewer salaries improve margins. A study of 391 S&P 100 downsizing events between 1990 and 2006 showed the pattern.' },
    { title: 'The Bill', text: 'OpenAI committed US$1.4 trillion over 8 years. The survey found 90% of employees believe automation boosted productivity. This money does not stay in the boardroom. Morgan Stanley warned that electricity bills rose 20% near data centers.' },
  ], outro: 'You pay the bill.',
};
const say = (s) => s.split(/\s+/).map((w, i) => ({ w, t: i * 0.35 + 0.1, e: i * 0.35 + 0.4 }));
const slots = (s, choices) => shotsFor(settle(beatsFor(say(s), choices))).flatMap((x) => x.slots);
const voiced = (plan) => {
  const flat = plan.scenes.flatMap((sc, si) => sc.lines.map((l, li) => ({ si, li, say: l.say })));
  const durs = flat.map((f, i) => { let t = 0.1; const words = f.say.split(/\s+/).map((w) => { const d = 0.09 + 0.055 * w.length; const o = { w: w.replace(/[.,;]$/, ''), s: t, d }; t += d + (/[,;]$/.test(w) ? 0.3 : 0.01); return o; }); return { i, ms: t * 1000, words }; });
  return buildDiagramTimeline(flat, durs, (i) => `a/${i}.mp3`, WORD_PACING);
};
const build = async (call) => { const plan = await planWords(diagramSkeleton(SCRIPT), { call }); const tl = voiced(plan); return { plan, ...tl, props: wordMotionProps(plan, tl.lines, { totalMs: tl.totalMs }) }; };

test('WW1: a new template of its own; the editorial decks keep their look', () => {
  const t = REGISTRY_META['word-by-word'];
  assert.ok(validateRegistryMeta(t).ok);
  assert.equal(t.display_name, 'Word by Word');
  assert.equal(docPresentation(t, { label: 'Any Channel' }).style, 'words');
  assert.equal(t.story_structure.doc_render, 'diagram');
  for (const id of ['editorial-deck', 'editorial-deck-dark', 'editorial-deck-ledger', 'editorial-deck-archive']) assert.equal(REGISTRY_META[id].doc_presentation.style, 'editorial', id);
  assert.equal(REGISTRY_META['editorial-deck'].version, '1.20.0');
  assert.deepEqual(Object.entries(REGISTRY_META).filter(([, m]) => m && m.doc_presentation && m.doc_presentation.style === 'words').map(([id]) => id), ['word-by-word']);
});

test('WW2: the voice reads the approved sentences, unchanged and in order', async () => {
  const { plan } = await build();
  assert.deepEqual(plan.scenes.flatMap((s) => s.lines.map((l) => l.say)), diagramSkeleton(SCRIPT).flatMap((s) => s.sentences));
});

test('WW3: every meaningful word starts a change on its own time', async () => {
  const { props } = await build();
  const changes = props.scenes.flatMap((s) => [s.t, ...s.slots.flatMap((x) => [x.t, ...(x.words || []).map((w) => w.t), ...(x.more || []).map((w) => w.t), ...(x.units || []).map((w) => w.t)]), ...s.acts.map((a) => a.t)]);
  const missed = props.captions.flatMap((c) => c.words).filter((w) => { const l = plain(w.w); return l && !SMALL_WORDS.has(l) && !NEGATIVES.has(l); }).filter((w) => !changes.some((t) => Math.abs(t - w.t) <= 0.1));
  assert.deepEqual(missed.map((w) => w.w), []);
});

test('WW5: a number that belongs to a name stays in the name; a real amount after a name is still an amount', () => {
  const of = (x) => slots(x).filter((s) => s.kind === 'name' || s.kind === 'num').map((s) => (s.kind === 'name' ? s.text : `${s.pre}${s.n}${s.suf}`));
  assert.deepEqual(of('A study of 391 S&P 100 events.'), ['391', 'S&P 100']);
  assert.deepEqual(of('It paid Nvidia 20 billion dollars.'), ['Nvidia', '20']);
  assert.deepEqual(of('It gave Nvidia $20 today.'), ['Nvidia', '$20']);
});

test('WW4: the picture changes about every three seconds', async () => {
  const { props } = await build();
  const r = wordReport(props);
  assert.ok(r.medianS <= 4, `median ${r.medianS}`);
  assert.ok(r.longestS <= 6, `longest ${r.longestS}`);
  assert.equal(props.scenes[0].t, 0);
  assert.equal(props.scenes[0].slots[0].t, 0, 'a picture on the first frame');
  props.starts.forEach((t, i) => i && assert.ok(t > props.starts[i - 1], `shot ${i} starts after the one before`));
});

test('WW5: a number on screen is the number said, with its own unit', () => {
  const [ , n] = slots('OpenAI committed US$1.4 trillion today.');
  const num = slots('OpenAI committed US$1.4 trillion today.').find((s) => s.kind === 'num');
  assert.ok(n);
  assert.deepEqual([num.pre, num.n, num.units.map((u) => u.w)], ['$', '1.4', ['trillion']]);
  assert.deepEqual(slots('It rose 20% there.').filter((s) => s.kind === 'num').map((s) => s.n + s.suf), ['20%']);
  assert.deepEqual(slots('Between 1990 and 2006 it held.').filter((s) => s.kind === 'year').map((s) => s.text), ['1990', '2006']);
  assert.deepEqual(slots('It used 2020 megawatts there.').filter((s) => s.kind === 'num').map((s) => s.n), ['2020'], 'a figure with a unit is not a year');
  assert.equal(slots('We cut 300,000 jobs.').find((s) => s.kind === 'num').n, '300,000');
});

test('WW5: the AI can only choose a listed picture for a word of the sentence', () => {
  const s = ['Investors love margins.', 'It rose 20%.'];
  const { choices, kept } = readChoices({ cues: [
    { s: 1, w: 'margins', show: 'chart-pie', label: '50% off' }, { s: 1, w: 'profit', show: 'coins' }, { s: 1, w: 'love', show: 'unicorn' },
    { s: 2, w: '20%', show: 'coins' }, { s: 9, w: 'x', show: 'coins' }, { s: 1, w: 'love', show: 'up' }, null,
  ] }, s);
  assert.equal(kept, 1);
  assert.deepEqual([...choices[0]], [['margins', 'chart-pie']]);
  assert.equal(choices[1].size, 0);
  const got = slots(s[0], choices[0]).find((x) => x.id === 'chart-pie');
  assert.equal(got.label, 'margins', 'the label is the spoken word, never the AI\'s text');
});

test('WW6: up and down follow the voice and land on the right thing', () => {
  const m = slots('Fewer salaries improve margins.');
  assert.deepEqual(m.map((x) => [x.label, x.mark]), [['salaries', 'down'], ['margins', 'up']]);
  assert.deepEqual(slots('Investors buy the dip.').map((x) => [x.label, x.mark]), [['Investors', undefined], ['dip', 'down']]);
  const fall = shotsFor(settle(beatsFor(say('Prices fell again.'), new Map([['fell', 'heart']]))));
  assert.deepEqual(fall[0].acts.map((a) => [a.a, a.on]), [['down', 0]], 'the AI cannot replace a word that says down');
  assert.match(read('../explainer/remotion/word-motion.tsx'), /const Chart[\s\S]*?Illustration[\s\S]*?const Bars[\s\S]*?Illustration/);
});

test('WW7: "not" crosses out what follows, never what came before', () => {
  const a = slots('That jump is not a miracle.');
  assert.deepEqual(a.map((x) => [x.label, Boolean(x.cross)]), [['jump', false], ['miracle', true]]);
  const b = slots('This money does not stay here.');
  assert.deepEqual(b.map((x) => [x.label, Boolean(x.cross)]), [['money', false], ['stay', true]]);
  assert.ok(!slots('It is not only money.').some((x) => x.cross), '"not only" is not a no');
});

test('WW8: names are text', () => {
  assert.deepEqual(slots('Then Morgan Stanley warned OpenAI about risk.').filter((s) => s.kind === 'name').map((s) => s.text), ['Morgan Stanley', 'OpenAI']);
  assert.ok(!ICONS.some((i) => i.startsWith('brand-')), 'no company marks in the icon set');
});

test('WW9: with no AI, or an AI that throws, the dictionary plans the whole video', async () => {
  const logs = [];
  const plan = await planWords(diagramSkeleton(SCRIPT), { call: async () => { throw new Error('quota'); }, log: (m) => logs.push(m) });
  assert.equal(plan.fallbacks, 0, 'never held');
  assert.equal(plan.scenes.length, 4);
  assert.ok(logs.every((l) => /no answer from the AI/.test(l)));
  const r = wordReport((await build(async () => null)).props);
  assert.ok(r.pictures > r.wordCards * 2, `${r.pictures} pictures, ${r.wordCards} word cards`);
});

test('WW9: an outage is not waited for chapter after chapter', async () => {
  let calls = 0;
  await planWords(Array.from({ length: 12 }, (_, i) => ({ key: `ch${i + 1}`, title: 'T', sentences: ['Money moves.'] })), { call: async () => { calls++; return null; } });
  assert.equal(calls, 4);
});

test('WW10: every place in every layout stays in the frame and off its neighbours', () => {
  for (const l of LAYOUTS) for (let k = 1; k <= MAX_SLOTS; k++) {
    const b = Array.from({ length: k }, (_, i) => extent(place(l, k, i)));
    b.forEach((r, i) => {
      assert.ok(r.x0 >= 20 && r.x1 <= FRAME.w - 20 && r.y0 >= FRAME.top && r.y1 <= FRAME.bottom, `${l} ${k}/${i} ${JSON.stringify(r)}`);
      b.slice(i + 1).forEach((q, j) => assert.ok(r.x1 <= q.x0 || q.x1 <= r.x0 || r.y1 <= q.y0 || q.y1 <= r.y0, `${l} ${k}: ${i} covers ${i + 1 + j}`));
    });
  }
});

test('WW10: zoomed, floating and dropping on a "down" word, no label reaches the caption line', () => {
  for (const l of LAYOUTS) for (let k = 1; k <= MAX_SLOTS; k++) for (let i = 0; i < k; i++) {
    const p = place(l, k, i);
    const low = 500 + (extent(p).y1 + (sink(p) + BOB) * p.s - 500) * ZOOM;
    assert.ok(low < CAPTION_TOP, `${l} ${k}/${i} reaches ${low.toFixed(0)}`);
    assert.ok(sink(p) >= 0);
  }
});

test('WW10: a shot never holds more pictures than it has places, and actions point at a picture', async () => {
  const { props } = await build();
  for (const s of props.scenes) {
    assert.ok(s.slots.length >= 1 && s.slots.length <= MAX_SLOTS, `${s.t}: ${s.slots.length}`);
    for (const a of s.acts) assert.ok(s.slots[a.on] && (a.to === undefined || s.slots[a.to]), `${s.t}: ${JSON.stringify(a)}`);
  }
});

test('WW11: the video shows its own captions, so clips do not add a second line', () => {
  assert.equal(docBurnsCaptions({ lane: 'diagram', style: 'words' }), true);
  assert.equal(templateBurnsCaptions(REGISTRY_META['word-by-word']), true);
  assert.equal(templateBurnsCaptions(REGISTRY_META['editorial-deck']), false);
});

test('WW11: the caption line is the approved text, word for word', async () => {
  const { props } = await build();
  assert.equal(props.captions.flatMap((c) => c.words.map((w) => w.w)).join(' '), diagramSkeleton(SCRIPT).flatMap((s) => s.sentences).join(' '));
});

test('WW11: no caption line is longer than 44 characters or leaves a single word alone after a long one', async () => {
  const { props } = await build();
  const len = (c) => c.words.map((w) => w.w).join(' ').length;
  assert.ok(props.captions.every((c) => len(c) <= 44), props.captions.map(len).join());
  props.captions.forEach((c, i) => { const p = props.captions[i - 1]; if (p && c.words.length === 1 && c.words[0].t - p.words[p.words.length - 1].e < 0.3) assert.fail(`"${c.words[0].w}" is alone`); });
});

test('WW12: the renderer has no clock and no chance in it', () => {
  assert.doesNotMatch(read('../explainer/remotion/word-motion.tsx'), /Math\.random|Date\.now|new Date|performance\.now/);
});

test('WW13: no channel is named in the code', () => {
  const src = ['../lib/word-motion.mjs', '../lib/word-pictures.mjs', '../explainer/remotion/word-motion.tsx'].map(read).join('\n');
  assert.doesNotMatch(src, /yt-bot|Behind The AI|money-rulebook|quotequarry|investors-compass|debt-free-doctrine/i);
});

test('WW14: every picture the dictionary names can be drawn; the licence is beside the icons', () => {
  const tsx = read('../explainer/remotion/word-motion.tsx');
  for (const p of PICTURES) assert.match(tsx, new RegExp(`\\n  ${p}: \\(`), `${p} is drawn`);
  const ids = read('../lib/word-pictures.mjs').split('const NOUNS = `')[1].split('`;')[0].trim().split('\n').map((l) => l.split(':')[0]);
  assert.deepEqual(ids.filter((i) => !PICTURES.includes(i) && !ICONS.includes(i)), []);
  assert.match(read('../explainer/remotion/TABLER-ICONS-LICENSE.txt'), /MIT License/);
});

test('a voice that times a phrase as one piece still gives every word its own time', () => {
  const w = timedWords('Held between 1990 and 2006, then up.', [{ w: 'Held', t0: 0, t1: 300 }, { w: 'between 1990 and 2006', t0: 300, t1: 2700 }, { w: 'then', t0: 2800, t1: 3000 }, { w: 'up', t0: 3000, t1: 3200 }], 1000);
  assert.deepEqual(w.map((x) => x.w), ['Held', 'between', '1990', 'and', '2006,', 'then', 'up.']);
  assert.ok(w.every((x, i) => !i || x.t >= w[i - 1].t));
});

test('the AI reply shape is accepted by the doc lane; the prompt lists the ids and asks for no text', () => {
  assert.equal(isDiagramPlanReply({ cues: [] }), true);
  const p = wordPrompt(diagramSkeleton(SCRIPT)[1], { index: 1, total: 4 });
  assert.match(p, /datacenter/); assert.match(p, /No other text/); assert.doesNotMatch(p, /Actions[^\n]*\bup\b/);
  assert.deepEqual(lookUp('companies'), { pic: 'building' });
});

test('WW9: a slow AI gets a limited time, then the dictionary finishes the plan', async () => {
  const sk = diagramSkeleton(SCRIPT);
  let clock = 0; let calls = 0; const said = [];
  const plan = await planWords(sk, { now: () => clock, budgetMs: 100, call: async () => { calls++; clock += 120; return { cues: [] }; }, log: (m) => said.push(m) });
  assert.equal(calls, 1);
  assert.deepEqual(plan.scenes.flatMap((s) => s.lines.map((l) => l.say)), sk.flatMap((s) => s.sentences));
  assert.equal(said.filter((m) => /the AI is slow/.test(m)).length, 1);
  const long = (words) => [{ sentences: [Array(words).fill('word').join(' ')] }];
  assert.equal(aiBudgetMs(long(1100)), 24 * 60000, 'a usual video: enough for every chapter');
  const min = aiBudgetMs(long(2400)) / 60000;
  assert.ok(min >= 15 && min < 20, `a 17-minute video: ${min}`);
  assert.equal(aiBudgetMs(long(4000)), 6 * 60000);
});
