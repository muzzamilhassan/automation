// Three GSAP scene types for the editorial deck (fanout, bypass, trend), OFF unless a template asks.
// Spec: docs/superpowers/specs/2026-12-25-gsap-motion-scenes.md (G1–G12).
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { planEditorial, editorialChapterPrompt, sceneProblems, sanitiseScene, rescaleScene, editorialDeckProps, PLANNER_TYPES, HOOK_TYPES, MOTION_TYPES, CAP, FIT_SCALE } from '../lib/editorial-plan.mjs';
import { diagramSkeleton } from '../lib/diagram-plan.mjs';
import { docPresentation } from '../lib/doc-storybook.mjs';
import { storyboardFromDeck, toDeckProps } from '../lib/storyboard.mjs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';
import { withSpread } from '../explainer/remotion/cue-times.mjs';
import { fanoutTimes, bypassTimes, trendTimes, wrapFit, CHAR_W, motionFit } from '../explainer/remotion/motion-times.mjs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const SK = diagramSkeleton(JSON.parse(read('../longvideo/diagram-demo/ic-2026-12-20.script.json')));
const promptsFor = async (opts) => {
  const prompts = [];
  await planEditorial(SK, { call: async (p) => { prompts.push(p); return null; }, attempts: 1, ...opts });
  return prompts;
};
const sha = (ps) => crypto.createHash('sha256').update(ps.join('\n=====\n')).digest('hex');

// the real sentences of the 24 Dec episode the sample was made from
const FAN_LINE = 'This money does not stay in the boardroom; it circulates through dividend payouts, bonus pools, and new venture funding.';
const BY_LINE = 'The flow of capital, however, bypasses the workers who lost their jobs, reinforcing a cycle where profits fund future hiring of automated tools rather than human staff.';
const TREND_LINE = 'Hedge funds that bought the dip can record returns measured in billions, while mutual funds see their net asset values lift.';
const FAN = { t: 'fanout', headline: 'Where the money goes', accent: 'money', line: FAN_LINE,
  origin: { text: 'The boardroom', colour: 'violet', icon: 'bank' },
  targets: [{ text: 'Dividend payouts', colour: 'green', icon: 'coin' }, { text: 'Bonus pools', colour: 'orange', icon: 'box' }, { text: 'New venture funding', colour: 'fuchsia', icon: 'gateway' }] };
const BY = { t: 'bypass', headline: 'Profits bypass workers', accent: 'bypass', line: BY_LINE,
  origin: { text: 'Profits', colour: 'green', icon: 'coin' }, skipped: { text: 'Workers', colour: 'ink', icon: 'user', note: 'Lost their jobs' },
  target: { text: 'Automated tools', colour: 'blue', icon: 'gateway' }, back: { text: 'The cycle', cue: 'cycle' } };
const TREND = { t: 'trend', headline: 'Returns by fund type', accent: 'Returns', line: TREND_LINE,
  lines: [{ text: 'Hedge funds', colour: 'red', icon: 'zap', shape: 'dip-rise', low: 'Bought the dip', end: 'Billions in returns' }, { text: 'Mutual funds', colour: 'blue', icon: 'bank', shape: 'rise', end: 'Net asset values lift' }] };
const on = { motion: true };
const probs = (sc, o = on) => sceneProblems(sc, sc.line, o);
const say = (line, gap = 400) => line.split(' ').map((w, i) => ({ w, t0: i * gap, t1: i * gap + gap - 60 }));
const at = (line, word, gap = 400) => (line.split(' ').findIndex((w) => w.toLowerCase().startsWith(word)) * gap) / 1000;

// ---------------------------------------------------------------- the switch

test('G1: docPresentation passes motion_scenes only for the boolean true', () => {
  assert.equal(docPresentation({ doc_presentation: { style: 'editorial', motion_scenes: true } }, {}).motionScenes, true);
  for (const v of [undefined, false, 'true', 1, 'gsap', null]) assert.ok(!('motionScenes' in docPresentation({ doc_presentation: { style: 'editorial', motion_scenes: v } }, {})), String(v));
});

test('G2: switched off, every prompt is today\'s prompt (the hashes pinned by the T2 tests)', async () => {
  assert.equal(sha(await promptsFor({ motionScenes: false })), 'de5a45aea889da4779cf22aab664674ef326ebe52501a00a4ba3a139680d06db');
  assert.equal(sha(await promptsFor({ scenePacing: 'sentence' })), '058155ee888bbfaf227f4562b3ee5c8b8371be096e3ffbdbd057bbc80df30856');
});

test('G2: switched off, a motion scene is refused, and the base type lists do not name them', () => {
  for (const sc of [FAN, BY, TREND]) assert.match(probs(sc, {})[0], /is not allowed/, sc.t);
  for (const t of MOTION_TYPES) assert.ok(!PLANNER_TYPES.includes(t) && !HOOK_TYPES.includes(t), t);
});

test('G3: switched on, the prompt gains only the motion lines', async () => {
  const plain = await promptsFor({ scenePacing: 'sentence' });
  const withIt = await promptsFor({ scenePacing: 'sentence', motionScenes: true });
  assert.equal(withIt.length, plain.length);
  withIt.forEach((p, i) => {
    const added = p.split('\n').filter((l) => /^- (fanout|bypass|trend): |^- MOTION SCENES/.test(l));
    assert.equal(added.length, 4);
    assert.equal(p.split('\n').filter((l) => !added.includes(l)).join('\n').replace('split, meter, fanout, bypass, trend. Any other', 'split, meter. Any other'), plain[i]);
  });
});

test('G3: the rule names the scenes whose words clearly match, one per type', () => {
  assert.deepEqual([FAN_LINE, BY_LINE, TREND_LINE].map(motionFit), ['fanout', 'bypass', 'trend']);
  for (const l of ['The stock price climbed all year.', 'Red, white, and blue are colours.', 'Most people never check the fees.', '']) assert.equal(motionFit(l), null, l);
  const p = editorialChapterPrompt({ key: 'ch1', title: 'T', sentences: [] }, [['Hello.'], [FAN_LINE], [BY_LINE], [BY_LINE]], { index: 1, motionScenes: true });
  assert.match(p, /match in S2 \(fanout\), S3 \(bypass\): use/);
  assert.doesNotMatch(editorialChapterPrompt({ key: 'ch1', title: 'T', sentences: [] }, [['Hello.']], { index: 1, motionScenes: true }), /words match in/);
});

test('G3: the opening lists the motion types as allowed only when they are on (E48)', async () => {
  assert.match((await promptsFor({ scenePacing: 'sentence', motionScenes: true }))[0], /Types allowed here: .*meter, fanout, bypass, trend\. Any other/);
  assert.doesNotMatch((await promptsFor({ scenePacing: 'sentence' }))[0], /fanout/);
});

test('G3: the hook allows motion scenes when on, but still opens on flow', () => {
  assert.deepEqual(probs(FAN, { ...on, hook: true }), []);
  assert.ok(probs(FAN, { ...on, hook: true, first: true }).some((e) => /open on a "flow"/.test(e)));
});

test('G4: the doc lane and the plan-only dry run both pass the switch', () => {
  for (const f of ['../lib/diagram-episode.mjs', '../longvideo/diagram-episode-dryrun.mjs']) assert.match(read(f), /pres\.motionScenes \? \{ motionScenes: true \} : \{\}/, f);
});

test('G3/G4: the planner keeps a motion scene when on and falls back when off', async () => {
  const sk = [{ key: 'ch1', title: 'The boardroom', sentences: [FAN_LINE] }];
  const { line, ...raw } = FAN;
  const run = (opts) => planEditorial(sk, { call: async () => ({ scenes: [{ n: 1, ...raw }] }), ...opts });
  const yes = await run({ motionScenes: true, scenePacing: 'sentence' });
  assert.equal(yes.scenes[0].deck.t, 'fanout');
  assert.deepEqual(yes.scenes[0].deck.targets, FAN.targets);
  assert.equal((await run({})).scenes[0].deck.t, 'title');
});

test('G12: no registry template declares the switch', () => {
  for (const [id, m] of Object.entries(REGISTRY_META)) assert.equal(m?.doc_presentation?.motion_scenes, undefined, id);
});

// ---------------------------------------------------------------- shape and size

test('G5: the three real examples are accepted', () => {
  for (const sc of [FAN, BY, TREND]) assert.deepEqual(probs(sc), [], sc.t);
});

test('G5: missing or too many parts, unknown shapes and colours are refused', () => {
  const bad = [
    [{ ...FAN, targets: FAN.targets.slice(0, 1) }, /2–4 targets/],
    [{ ...FAN, targets: [...FAN.targets, ...FAN.targets] }, /2–4 targets/],
    [{ ...FAN, targets: 'x' }, /2–4 targets/],
    [{ ...FAN, targets: [null, FAN.targets[0]] }, /targets\[0\] needs "text"/],
    [{ ...FAN, origin: undefined }, /missing required field "origin"/],
    [{ ...FAN, origin: { ...FAN.origin, colour: 'pink' } }, /colour "pink"/],
    [{ ...BY, skipped: {} }, /skipped needs "text"/],
    [{ ...BY, target: undefined }, /missing required field "target"/],
    [{ ...BY, back: { cue: 'cycle' } }, /back needs "text"/],
    [{ ...TREND, lines: [] }, /missing required field "lines"/],
    [{ ...TREND, lines: [...TREND.lines, TREND.lines[0]] }, /1–2 lines/],
    [{ ...TREND, lines: [{ ...TREND.lines[0], shape: 'crash' }] }, /"dip-rise" or "rise"/],
    [{ ...TREND, lines: [{ ...TREND.lines[1], low: 'Bought the dip' }] }, /"low" .*only .*"dip-rise"/],
  ];
  for (const [sc, re] of bad) assert.ok(probs(sc).some((e) => re.test(e)), `${re}: ${probs(sc).join(' | ')}`);
});

test('G5: a label that is not plain text is refused (it would crash the render); an empty optional is fine', () => {
  assert.ok(probs({ ...FAN, origin: { ...FAN.origin, tag: { text: 'x' } } }).some((e) => /plain text/.test(e)));
  for (const k of ['measures', 'low', 'end']) assert.ok(probs({ ...TREND, lines: [{ ...TREND.lines[0], [k]: ['x'] }] }).some((e) => /plain text/.test(e)), k);
  assert.deepEqual(probs({ ...BY, back: null }), []);
  assert.deepEqual(probs({ ...TREND, lines: [{ ...TREND.lines[1], low: null }] }), []);
});

test('G5: labels follow the card limits, 1.4x with fit', () => {
  const text = 'Dividend payouts now abcd'.slice(0, CAP.node + 3);
  const sc = { ...FAN, targets: [{ ...FAN.targets[0], text }, FAN.targets[1]] };
  assert.ok(probs(sc).some((e) => /too long/.test(e)));
  assert.deepEqual(probs(sc, { ...on, fit: true }), []);
  const over = 'Dividend '.repeat(5).trim().slice(0, Math.floor(CAP.node * FIT_SCALE) + 1);
  for (const s of [
    { ...FAN, origin: { ...FAN.origin, text: over } }, { ...FAN, origin: { ...FAN.origin, tag: over } }, { ...FAN, targets: [{ ...FAN.targets[0], text: over }, FAN.targets[1]] },
    { ...BY, skipped: { ...BY.skipped, note: over } }, { ...BY, back: { text: over } }, { ...BY, target: { ...BY.target, text: `automated ${over}` } },
    ...['text', 'measures', 'low', 'end'].map((k) => ({ ...TREND, lines: [{ ...TREND.lines[0], [k]: over }] })),
  ]) assert.ok(probs(s, { ...on, fit: true }).some((e) => /too long/.test(e)), JSON.stringify(s));
});

// ---------------------------------------------------------------- facts

test('G5: the labels on the chart itself keep the strict limit', () => {
  const text = 'Bought the big dip early'; // 24 characters: over 22, under 30
  for (const k of ['low', 'end']) assert.ok(probs({ ...TREND, lines: [{ ...TREND.lines[0], [k]: text }] }, { ...on, fit: true }).some((e) => /too long/.test(e)), k);
});

test('G6: an unsaid number is refused on every label of every motion scene', () => {
  for (const s of [
    { ...FAN, origin: { ...FAN.origin, text: 'Boardroom $500' } }, { ...FAN, origin: { ...FAN.origin, tag: '$500' } }, { ...FAN, targets: [{ ...FAN.targets[0], text: 'Dividend $500' }, FAN.targets[1]] },
    { ...BY, origin: { ...BY.origin, text: 'Profits 500' } }, { ...BY, skipped: { ...BY.skipped, note: '500 jobs' } }, { ...BY, target: { ...BY.target, text: 'Tools 500' } }, { ...BY, back: { text: '500 cycle' } },
    ...['text', 'measures', 'low', 'end'].map((k) => ({ ...TREND, lines: [{ ...TREND.lines[0], [k]: 'funds 500' }] })),
  ]) assert.ok(probs(s).some((e) => /shows 500, which the narration never says/.test(e)), JSON.stringify(s));
});

test('G6: a place the money goes, or a card on the route, that is never said is refused', () => {
  assert.ok(probs({ ...FAN, targets: [...FAN.targets.slice(0, 2), { text: 'Offshore accounts', colour: 'red', icon: 'bank' }] }).some((e) => /"Offshore accounts" is never said/.test(e)));
  for (const k of ['origin', 'skipped', 'target']) assert.ok(probs({ ...BY, [k]: { ...BY[k], text: 'Offshore accounts' } }).some((e) => /"Offshore accounts" is never said/.test(e)), k);
});

test('G6: a bypass needs narration that says someone is passed over', () => {
  const line = 'Profits pay the workers and buy automated tools.';
  assert.ok(probs({ ...BY, line, skipped: { text: 'Workers', colour: 'ink', icon: 'user' }, back: undefined }).some((e) => /passed over/.test(e)));
  assert.deepEqual(probs({ ...BY, line: 'Profits never reach the workers and buy automated tools.', skipped: { text: 'Workers', colour: 'ink', icon: 'user' }, back: undefined }), []);
});

test('G6: a line goes up only when a rise is said and dips only when a fall is said', () => {
  const one = (shape, line) => probs({ t: 'trend', headline: 'Fund returns', line, lines: [{ text: 'Funds', colour: 'red', icon: 'zap', shape }] });
  assert.deepEqual(one('rise', 'The funds climbed all year.'), []);
  assert.ok(one('rise', 'The funds fell all year.').some((e) => /never says .*rise/.test(e)));
  assert.ok(one('dip-rise', 'The funds climbed all year.').some((e) => /never says .*fall/.test(e)));
  assert.ok(one('dip-rise', 'The funds fell all year.').some((e) => /never says .*rise/.test(e)));
  assert.deepEqual(one('dip-rise', 'The funds dropped, then recovered.'), []);
  assert.ok(one('rise', 'The support group met upstairs in the uptown office.').some((e) => /rise/.test(e)), 'up inside another word is not a rise');
});

test('G6: a bare number in a label gets the scale the voice says (no field is skipped)', () => {
  const line = 'The fund sends thirty percent to workers and nothing else.';
  const { sc } = rescaleScene({ t: 'fanout', origin: { text: 'The fund', tag: '30' }, targets: [{ text: '30 to workers' }] }, line);
  assert.equal(sc.origin.tag, '30%');
  assert.equal(sc.targets[0].text, '30% to workers');
});

test('G7: "Illustration" is drawn by the renderer and cannot be planned away', () => {
  assert.match(read('../explainer/remotion/motion-scenes.tsx'), />Illustration</i);
  assert.ok(!('illustration' in sanitiseScene({ ...TREND, illustration: false })));
});

// ---------------------------------------------------------------- timing

const timed = (fn, sc, words) => fn(words, sc);
for (const spread of [false, true]) {
  const words = (line) => (spread ? withSpread(say(line), line.split(' ').length * 0.4) : say(line));
  test(`G8 fanout (spread ${spread}): targets on their words, coins leave before, nothing before the origin`, () => {
    const x = timed(fanoutTimes, FAN, words(FAN_LINE));
    assert.deepEqual(x.targets, [at(FAN_LINE, 'dividend'), at(FAN_LINE, 'bonus'), at(FAN_LINE, 'new')]);
    x.leave.forEach((l, i) => { assert.ok(l < x.targets[i]); assert.ok(l > x.origin); });
    assert.ok(x.origin <= 0.6);
  });
  test(`G8 bypass (spread ${spread}): drawn, then bends, then the skipped card fades, then the loop`, () => {
    const x = timed(bypassTimes, BY, words(BY_LINE));
    assert.ok(x.draw + x.drawDur <= x.bend, 'never bends before it is drawn');
    assert.ok(x.skipped < x.bend, 'you see who is there before the route leaves them');
    assert.ok(x.dim >= x.bend && x.dim >= at(BY_LINE, 'workers'));
    assert.equal(x.back, at(BY_LINE, 'cycle'), 'the loop is on its word');
    assert.ok(x.back >= x.flow && x.target < x.back, 'the loop never starts from a card that is not there');
    assert.equal(bypassTimes(words(BY_LINE), { ...BY, back: undefined }).target, at(BY_LINE, 'automated'), 'no loop: the target is on its own word');
  });
  test(`G8 trend (spread ${spread}): dip, low label, rise, end label, in that order and on the words`, () => {
    const x = timed(trendTimes, TREND, words(TREND_LINE));
    assert.equal(x[0].at, at(TREND_LINE, 'hedge') || 0.5);
    assert.equal(x[1].at, at(TREND_LINE, 'mutual'));
    assert.ok(x[0].dip >= x[0].at && x[0].dip + x[0].dipDur <= x[0].rise && x[0].low <= x[0].rise);
    assert.ok(x[0].end >= at(TREND_LINE, 'returns') && x[0].end > x[0].rise);
    assert.ok(x[1].rise >= x[1].at && x[1].end > x[1].rise);
  });
}

test('G8: silent or empty word lists still give finite, ordered times', () => {
  for (const words of [undefined, [], [{ w: 'Hm', t0: 0, t1: 200 }]]) {
    const all = [fanoutTimes(words, FAN), bypassTimes(words, BY), trendTimes(words, TREND)];
    JSON.stringify(all, (k, v) => { if (typeof v === 'number') assert.ok(Number.isFinite(v) && v >= 0); return v; });
    assert.ok(!JSON.stringify(all).includes('null'));
  }
});

// ---------------------------------------------------------------- text fit

test('G10: wrapped labels stay inside their width at every allowed length', () => {
  const longest = Math.floor(CAP.node * FIT_SCALE);
  const samples = ['Workers', 'Dividend payouts', 'New venture funding', 'Institutional investors and co', 'Internationalisation', 'W'.repeat(longest), 'A of the big one bank and more'];
  for (const s of samples) for (const [width, base, lines] of [[400, 38, 2], [410, 35, 2], [310, 36, 2], [600, 36, 1], [390, 28, 1]]) {
    const f = wrapFit(s.slice(0, longest), width, base, lines);
    assert.ok(f.lines.length <= lines && f.size <= base);
    assert.equal(f.lines.join(' '), s.slice(0, longest));
    for (const l of f.lines) assert.ok(l.length * f.size * CHAR_W <= width + 0.01, `${l} @${f.size} in ${width}`);
  }
});

test('G11: the deck still falls back to a title for unknown types, and knows the three new ones', () => {
  const src = read('../explainer/remotion/cxb-deck.tsx');
  for (const t of MOTION_TYPES) assert.match(src, new RegExp(`\\b${t}: `));
  assert.match(src, /RENDERERS\[s\.t\] \|\| STitle/);
});

test('G9: GSAP is pinned to one exact version and never plays by itself', () => {
  assert.equal(JSON.parse(read('../explainer/package.json')).dependencies.gsap, '3.14.2');
  assert.equal(JSON.parse(read('../explainer/package-lock.json')).packages['node_modules/gsap'].version, '3.14.2');
  const src = read('../explainer/remotion/motion-scenes.tsx');
  assert.match(src, /timeline\(\{ paused: true \}\)/);
  assert.doesNotMatch(src, /Math\.random|Date\.now|random\(/);
});

test('motion scenes reach the renderer with their words, and the storyboard calls them diagrams', () => {
  const plan = { scenes: [FAN, BY, TREND].map((deck) => ({ title: 'x', chapter: 1, key: 'ch1', deck, lines: [{ say: deck.line }] })) };
  let ms = 0;
  const lines = plan.scenes.map((s) => { const words = say(s.deck.line); const l = { startMs: ms, ms: words.length * 400, words, audio: 'a.mp3' }; ms += l.ms + 700; return l; });
  const props = editorialDeckProps(plan, lines, { totalMs: ms, spread: true });
  assert.deepEqual(props.scenes.map((s) => s.t), ['fanout', 'bypass', 'trend']);
  assert.ok(props.scenes.every((s) => s.words.length && !('line' in s)));
  const sb = storyboardFromDeck(plan, props, { totalMs: ms, slug: 'test' });
  assert.ok(sb.scenes.every((s) => s.visual.kind === 'diagram'));
  assert.deepEqual(toDeckProps(sb).scenes, props.scenes);
});
