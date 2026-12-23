// M1 (docs/superpowers/specs/2026-12-23-m1-storyboard-envelope.md, docs/qa/m1-storyboard-envelope-qa.md): the
// storyboard envelope (SceneSpec v1) beside today's props, shadow only. The adapters must rebuild today's props
// byte for byte; a broken storyboard step must never stop a render.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  STORYBOARD_VERSION, PURPOSES, VISUAL_KINDS, validateStoryboard, storyboardFromDeck, toDeckProps,
  storyboardFromStorybook, toStorybookDoc, shadowStoryboard, assetHasher,
} from '../lib/storyboard.mjs';
import { diagramSkeleton, buildDiagramTimeline } from '../lib/diagram-plan.mjs';
import { planEditorial, groupSentences, editorialDeckProps, editorialPacing, editorialTheme, SENTENCE_PAIR_WORDS } from '../lib/editorial-plan.mjs';
import {
  docPresentation, buildStorybookBeats, timeBeats, planShots, planStoryDirectives, planEntityDirectives, buildStorybookDoc,
} from '../lib/doc-storybook.mjs';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const roundTrip = (x) => JSON.parse(JSON.stringify(x));
const YTBOT = json('../longvideo/diagram-demo/ytbot-who-pays.script.json');
const MR = json('../longvideo/diagram-demo/mr-silent-money-leaks.script.json');
const QQ = json('./fixtures/qq-quote-only-script.json');
const short = (s, n = 2) => ({ ...s, chapters: s.chapters.slice(0, n) });
// the writer's per-chapter photo searches (P9), as a photo-search template asks for them
const MRP = { ...MR, chapters: MR.chapters.map((c) => ({ ...c, photos: [{ for: 'a small payment', search: 'hand holding coins' }, 'person reading receipt'] })) };

// ---------------------------------------------------------------- the editorial deck, as the doc lane runs it
// deck scenes the "brain" would answer, by position (all valid for validatePlan)
const DECK = [
  { t: 'flow', headline: 'Where the answer goes', accent: 'answer', steps: [{ text: 'Your phone', colour: 'blue', icon: 'user', cue: 'phone' }, { text: 'Data center', colour: 'violet', icon: 'database' }, { text: 'Chips', colour: 'green', icon: 'zap' }], token: { text: 'Request', icon: 'mail' } },
  { t: 'recap', headline: 'What it takes', accent: 'takes', items: [{ text: 'Chips', colour: 'blue', icon: 'zap' }, { text: 'Power', colour: 'orange', icon: 'zap' }, { text: 'Buildings', colour: 'green', icon: 'database' }] },
  { t: 'bars', headline: 'The bill grows', accent: 'bill', bars: [{ label: 'One', v: 1, colour: 'blue' }, { label: 'Two', v: 2, colour: 'green' }] },
  { t: 'title', headline: 'Someone pays', accent: 'pays', phrase: 'someone pays' },
  { t: 'compare', headline: 'Two sides', accent: 'sides', left: { title: 'You', colour: 'blue', icon: 'user', rows: ['Ask', 'Wait'] }, right: { title: 'Company', colour: 'green', icon: 'bank', rows: ['Pay', 'Bill'], cue: 'company' } },
  { t: 'quote', headline: 'In their words', accent: 'words', quote: 'it is not free', who: 'A spokesperson' },
];
/** A plan in planEditorial's shape: the fixture script's sentences, grouped as the planner groups them. */
function deckPlan(script, { pairWords } = {}) {
  const scenes = [];
  let n = 0;
  diagramSkeleton(script).forEach((sk, i) => {
    groupSentences(sk.sentences, pairWords ? { pairWords } : {}).forEach((g) => {
      const line = g.join(' ');
      scenes.push({ title: sk.title, chapter: i, key: sk.key, deck: { ...DECK[n++ % DECK.length], line }, lines: g.map((say) => ({ say })) });
    });
  });
  return { scenes, fallbacks: 0 };
}
/** Steps 2–5 of renderDiagramEpisode with a fake voice: the timeline and the CxbDeck props. */
function deckRun(script, { sentence = false, dark = false, music = null } = {}) {
  const plan = deckPlan(script, sentence ? { pairWords: SENTENCE_PAIR_WORDS } : {});
  const flat = [];
  plan.scenes.forEach((sc, si) => sc.lines.forEach((ln, li) => flat.push({ si, li, say: ln.say })));
  const durs = flat.map((f, i) => {
    const ws = f.say.split(/\s+/).filter(Boolean);
    return { i, ms: 400 + 310 * ws.length + (i % 3) * 17, words: ws.map((w, k) => ({ w, s: 0.12 + k * 0.31 + (i % 5) * 0.003, d: 0.27 })) };
  });
  const pacing = editorialPacing(sentence ? 'sentence' : undefined);
  const { lines, totalMs } = buildDiagramTimeline(flat, durs, (i) => `lf-audio/demo-diagram/audio/line-${String(i).padStart(2, '0')}.mp3`, pacing);
  const theme = editorialTheme(dark ? { theme: 'dark', brand: 'Brand' } : { brand: 'Brand' }, { accent: '#2266AA' });
  const props = editorialDeckProps(plan, lines, { totalMs, theme, music, leadMs: pacing.leadMs, spread: sentence });
  return { plan, lines, totalMs, props };
}
/** A plan for a saved real props file (no plan was saved): one spoken line per scene, chapters from chapterNo. */
function planForProps(props) {
  let ch = 0;
  return { scenes: props.scenes.map((s, i) => {
    if (s.chapterStart) ch = s.chapterNo;
    const say = (s.words || []).map((w) => w.w).join(' ');
    return { title: '', chapter: ch, key: i === 0 || ch === 0 ? 'intro' : `ch${ch}`, deck: { t: s.t, line: say }, lines: [{ say }] };
  }) };
}

// ---------------------------------------------------------------- the storybook, as renderStorybookVisuals runs it
const SB_META = {
  plain: { story_structure: { doc_render: 'storybook' } },
  held: { story_structure: { doc_render: 'storybook' }, doc_presentation: { style: 'landscape-quote', on_screen: 'held-line' } },
  quote: { story_structure: { doc_render: 'storybook' }, doc_presentation: { style: 'landscape-quote', text_cards: 'quote_only' } },
  drift: { story_structure: { doc_render: 'storybook' }, doc_presentation: { theme: 'wisdom', photo_motion: 'drift', doc_layouts: ['split', 'quote'], photo_searches: true } },
  broll: { story_structure: { doc_render: 'storybook' }, doc_presentation: { style: 'landscape-quote', background: 'broll', on_screen: 'held-line', footage_avoid: ['office'] } },
};
const fakeDurs = (beats) => beats.filter((b) => String(b.text || '').trim()).map((b) => {
  const ws = String(b.text).split(/\s+/).filter(Boolean);
  return { i: b.i, ms: 900 + 290 * ws.length, words: ws.map((w, k) => ({ w, s: k * 0.29, d: 0.26 })) };
});
/** renderStorybookVisuals' planning + media steps with fake fetches: every 4th slide gets no photo, every 5th reuses
 *  the pool; on a footage template every other shot gets a clip; the hero gets a clip unless `heroPhoto`. */
function storybookRun(script, meta, { music = null, heroPhoto = false } = {}) {
  const pres = docPresentation(meta, { label: 'Brand Name' });
  const beats = buildStorybookBeats(script, {
    followLine: `Follow ${pres.brand} for more.`, docLayouts: pres.docLayouts, hasChapters: true,
    heldLine: pres.onScreen === 'held-line', quoteOnly: pres.textCards === 'quote_only', footageAvoid: pres.footageAvoid,
    photoSearches: pres.photoSearches === true, photoAvoid: pres.photoAvoid,
  });
  const durs = fakeDurs(beats);
  const { totalMs } = timeBeats(beats, durs, (i) => `lf-audio/demo/audio/beat-${String(i).padStart(2, '0')}.mp3`);
  const shots = planShots(beats);
  const pool = [];
  for (const b of beats) {
    if (b.layout !== 'split') continue;
    if (b.i % 5 === 0 && pool.length) b.photo = pool[0];
    else if (b.i % 4 === 0) b.photo = null;
    else { b.photo = `lf-photos/demo/p-${b.i}.jpg`; pool.push(b.photo); }
  }
  const hero = beats[0];
  if (heroPhoto) hero.photo = 'lf-photos/demo/hero-photo.jpg';
  else hero.broll = 'lf-photos/demo/hero-broll.mp4';
  if (pres.background === 'broll') {
    for (const s of shots) {
      const members = s.beats.map((x) => beats[x]);
      if (members.some((m) => m.layout === 'hero')) continue; // the opening keeps its own clip (or photo)
      if (members.some((m) => m.broll)) { for (const m of members) if (!m.broll) m.broll = members.find((x) => x.broll).broll; continue; }
      if (s.k % 2 === 0) for (const m of members) m.broll = `lf-photos/demo/shot-${s.k}.mp4`;
    }
  }
  planStoryDirectives(beats);
  planEntityDirectives(beats);
  const doc = buildStorybookDoc({ title: script.title, presentation: pres, beats, totalMs, music, progressParts: (script.chapters || []).length });
  return { pres, beats, doc };
}
const fakeHash = (rel) => crypto.createHash('sha256').update(String(rel)).digest('hex');

// ---------------------------------------------------------------- SB1: the validator
function validDeck() {
  const { plan, props, totalMs } = deckRun(short(YTBOT));
  return storyboardFromDeck(plan, props, { totalMs, slug: 'demo' });
}

test('SB1: a storyboard built from a real plan has no problems; the enums are the plan\'s', () => {
  assert.equal(STORYBOARD_VERSION, 1);
  assert.deepEqual(validateStoryboard(validDeck()), []);
  for (const k of ['diagram', 'data_viz', 'text_card', 'map', 'authentic_capture', 'archival', 'stock_video', 'stock_photo', 'ai_image_illustrative', 'ai_video_illustrative']) assert.ok(VISUAL_KINDS.includes(k), k);
  for (const p of ['setup', 'explain', 'evidence', 'example', 'data', 'payoff', 'transition', 'recap', 'callback', 'outro', 'hook_contradiction', 'hook_mystery']) assert.ok(PURPOSES.includes(p), p);
});

test('SB1: rubbish input gives problems, never a throw', () => {
  const loop = { version: 1, family: 'editorial-deck', scenes: [] };
  loop.scenes.push({ id: 'S01', self: loop, visual: loop });
  for (const bad of [null, undefined, 5, 'x', [], {}, { version: 1 }, loop, { version: 1, family: 'storybook', scenes: [null, 7, 'x'] }]) {
    let out;
    assert.doesNotThrow(() => { out = validateStoryboard(bad); });
    assert.ok(Array.isArray(out) && out.length > 0, JSON.stringify(String(bad)));
  }
});

test('SB1: each kind of mistake is named', () => {
  const cases = [
    [(sb) => { sb.version = 2; }, /version/],
    [(sb) => { sb.family = 'paper'; }, /family/],
    [(sb) => { sb.scenes = []; }, /no scenes/],
    [(sb) => { sb.scenes[1].id = 'S9'; }, /S02.*id/],
    [(sb) => { sb.scenes[0].family = 'storybook'; }, /S01.*family/],
    [(sb) => { sb.scenes[0].section = 'middle'; }, /S01.*section/],
    [(sb) => { sb.scenes[0].lines = [-1, 1.5]; }, /S01.*lines/],
    [(sb) => { sb.scenes[0].narration = 5; }, /S01.*narration/],
    [(sb) => { sb.scenes[0].purpose = 'hook_magic'; }, /S01.*purpose/],
    [(sb) => { sb.scenes[0].visual.kind = 'video'; }, /S01.*kind/],
    [(sb) => { sb.scenes[0].visual.fallback_kinds = ['card']; }, /S01.*fallback_kinds/],
    [(sb) => { delete sb.scenes[0].visual.payload; }, /S01.*payload/],
    [(sb) => { sb.scenes[0].timing.start_ms = 1.5; }, /S01.*start_ms/],
    [(sb) => { sb.scenes[0].timing.end_ms = sb.scenes[0].timing.start_ms - 1; }, /S01.*end/],
    [(sb) => { sb.scenes[1].timing.start_ms = sb.scenes[0].timing.start_ms - 10; }, /S02.*before/],
    [(sb) => { sb.scenes[0].evidence = { fact_ids: ['fp:1'], requires_authentic: false, ai_allowed: true }; }, /S01.*ai_allowed/],
    [(sb) => { sb.scenes[0].visual.kind = 'ai_image_illustrative'; sb.scenes[0].evidence.fact_ids = ['fp:1']; }, /S01.*evidence/],
    [(sb) => { sb.scenes[0].qc.fallback_used = 5; }, /S01.*fallback_used/],
    [(sb) => { sb.scenes[0].cues = [{ do: 'show' }]; }, /S01.*cue/],
    [(sb) => { sb.scenes[0].visual.payload = { t: 'flow', headline: 'x' }; }, /S01.*steps/],
    [(sb) => { sb.scenes[0].timing.end_ms += 40; }, /S01.*gap|S01.*overlap/],
  ];
  for (const [mutate, re] of cases) {
    const sb = validDeck();
    mutate(sb);
    const probs = validateStoryboard(sb);
    assert.ok(probs.some((p) => re.test(p)), `${re} not in ${JSON.stringify(probs.slice(0, 4))}`);
  }
  // null purpose is allowed in M1; a known one too
  const sb = validDeck();
  sb.scenes[0].purpose = 'hook_contradiction';
  sb.scenes[1].purpose = null;
  assert.deepEqual(validateStoryboard(sb), []);
});

// ---------------------------------------------------------------- SB2: deck -> storyboard
test('SB2: one SceneSpec per deck scene with its words, lines, chapter, section, kind and timing', () => {
  const { plan, props, totalMs } = deckRun(YTBOT);
  const sb = storyboardFromDeck(plan, props, { totalMs, slug: 'demo' });
  assert.equal(sb.version, 1);
  assert.equal(sb.family, 'editorial-deck');
  assert.equal(sb.mode, 'shadow');
  assert.equal(sb.scenes.length, props.scenes.length);
  assert.deepEqual(sb.scenes.map((s) => s.id), props.scenes.map((_, i) => `S${String(i + 1).padStart(2, '0')}`));
  assert.deepEqual(sb.scenes.map((s) => s.narration), plan.scenes.map((sc) => sc.lines.map((l) => l.say).join(' ')));
  assert.deepEqual(sb.scenes.flatMap((s) => s.lines), [...Array(props.lines.length).keys()], 'every voiced line once, in order');
  assert.deepEqual(sb.scenes.map((s) => s.chapter), plan.scenes.map((sc) => sc.chapter));
  assert.deepEqual(sb.scenes.map((s) => s.section), plan.scenes.map((sc) => (sc.key === 'intro' ? 'hook' : sc.key === 'outro' ? 'outro' : 'body')));
  assert.ok(sb.scenes.some((s) => s.section === 'hook') && sb.scenes.some((s) => s.section === 'outro'));
  sb.scenes.forEach((s, i) => {
    assert.deepEqual(s.visual.payload, props.scenes[i]);
    assert.equal(s.visual.scene_type, props.scenes[i].t);
    assert.equal(s.timing.start_ms, Math.round(props.starts[i] * 1000));
    assert.equal(s.timing.end_ms, i + 1 < props.starts.length ? Math.round(props.starts[i + 1] * 1000) : totalMs);
    assert.deepEqual(s.transition, { in: 'cut', ms: 0 });
    assert.equal(s.asset.provider, 'template');
    assert.equal(s.qc.fallback_used, null);
    for (const k of ['gates', 'text_match', 'judge', 'novelty', 'score', 'decision']) assert.equal(s.qc[k], null);
  });
  const kindOf = (t) => sb.scenes.find((s) => s.visual.scene_type === t).visual.kind;
  assert.equal(kindOf('flow'), 'diagram');
  assert.equal(kindOf('compare'), 'diagram');
  assert.equal(kindOf('bars'), 'data_viz');
  assert.equal(kindOf('recap'), 'text_card');
  assert.equal(kindOf('title'), 'text_card');
  assert.equal(kindOf('quote'), 'text_card');
  // purposes only where the deck states them
  sb.scenes.forEach((s) => {
    if (s.section === 'outro') assert.equal(s.purpose, 'outro');
    else if (s.visual.scene_type === 'recap') assert.equal(s.purpose, 'recap');
    else assert.equal(s.purpose, null);
  });
  // cues on spoken words; the title's phrase and the quote are the on-screen words
  const flow = sb.scenes.find((s) => s.visual.scene_type === 'flow');
  assert.deepEqual(flow.cues, [{ on: 'phone', do: 'show' }]);
  const compare = sb.scenes.find((s) => s.visual.scene_type === 'compare');
  assert.deepEqual(compare.cues, [{ on: 'company', do: 'show' }]);
  assert.deepEqual(sb.scenes.find((s) => s.visual.scene_type === 'title').onscreen_text, { text: 'someone pays', at_word: 'someone', role: 'phrase' });
  assert.equal(sb.scenes.find((s) => s.visual.scene_type === 'quote').onscreen_text.role, 'quote');
  assert.equal(flow.onscreen_text, null);
});

// ---------------------------------------------------------------- SB3: storyboard -> deck props, byte for byte
test('SB3: toDeckProps rebuilds the CxbDeck props byte for byte (light/dark, spread on/off, music on/off), after a JSON round trip', () => {
  for (const script of [YTBOT, MR]) {
    for (const opts of [{}, { dark: true }, { sentence: true }, { sentence: true, dark: true, music: 'lf-audio/demo-diagram/music.mp3' }]) {
      const { plan, props, totalMs } = deckRun(script, opts);
      const sb = storyboardFromDeck(plan, props, { totalMs });
      assert.deepEqual(validateStoryboard(sb), [], JSON.stringify(opts));
      assert.equal(JSON.stringify(toDeckProps(sb)), JSON.stringify(props), JSON.stringify(opts));
      assert.equal(JSON.stringify(toDeckProps(roundTrip(sb))), JSON.stringify(props), `round trip ${JSON.stringify(opts)}`);
    }
  }
});

test('SB3: real dry-run props (trimmed, light and dark) rebuild byte for byte', () => {
  for (const f of ['./fixtures/storyboard-deck-light.props.json', './fixtures/storyboard-deck-dark.props.json']) {
    const raw = read(f);
    const props = JSON.parse(raw);
    const sb = roundTrip(storyboardFromDeck(planForProps(props), props, {}));
    assert.deepEqual(validateStoryboard(sb), [], f);
    assert.equal(JSON.stringify(toDeckProps(sb)), raw, f);
  }
});

test('SB3: the adapter reads the envelope (timing, header), not a stored copy of the props', () => {
  const { plan, props, totalMs } = deckRun(short(YTBOT));
  const sb = roundTrip(storyboardFromDeck(plan, props, { totalMs }));
  sb.scenes[1].timing.start_ms += 1000;
  sb.scenes[0].timing.end_ms += 1000;
  const moved = toDeckProps(sb);
  assert.ok(Math.abs(moved.starts[1] - props.starts[1] - 1) < 1e-9);
  assert.notEqual(JSON.stringify(moved), JSON.stringify(props));
  sb.render.theme = { accent: '#000000' };
  assert.deepEqual(toDeckProps(sb).theme, { accent: '#000000' });
});

// ---------------------------------------------------------------- SB4: storybook -> storyboard
test('SB4: one SceneSpec per DocV2 beat with its kind, timing, file hash, search and fallback', () => {
  const { beats, doc, pres } = storybookRun(MRP, SB_META.drift);
  const sb = storyboardFromStorybook(doc, { pres, slug: 'demo', hashOf: fakeHash });
  assert.equal(sb.family, 'storybook');
  assert.equal(sb.scenes.length, beats.length);
  assert.deepEqual(validateStoryboard(sb), []);
  sb.scenes.forEach((s, i) => {
    const b = doc.beats[i];
    assert.deepEqual(s.visual.payload, roundTrip(b));
    assert.equal(s.visual.scene_type, b.layout);
    assert.equal(s.narration, String(b.text || ''));
    assert.deepEqual(s.lines, String(b.text || '').trim() ? [b.i] : []);
    assert.equal(s.timing.start_ms, b.startMs);
    assert.equal(s.timing.end_ms, b.startMs + b.ms);
    const file = b.broll || b.photo || null;
    assert.equal(s.asset.file, file);
    assert.equal(s.asset.sha256, file ? fakeHash(file) : null);
    assert.equal(s.visual.kind, b.broll ? 'stock_video' : b.photo ? 'stock_photo' : 'text_card');
    if (b.photoQuery) assert.equal(s.asset.request.photo_query, b.photoQuery);
    if (b.pop) assert.deepEqual(s.cues, [{ on: b.pop.text, do: `pop_${b.pop.kind}`, w: b.pop.w }]);
  });
  assert.equal(sb.scenes[0].section, 'hook');
  assert.equal(sb.scenes[0].chapter, 0);
  assert.equal(sb.scenes.at(-1).section, 'outro');
  assert.equal(sb.scenes.at(-1).purpose, 'outro');
  assert.equal(sb.scenes.at(-1).chapter, MR.chapters.length + 1);
  assert.ok(sb.scenes.filter((s) => s.visual.scene_type === 'chapter').every((s) => s.purpose === 'transition'));
  assert.ok(sb.scenes.some((s) => s.asset.request && s.asset.request.photo_query), 'the writer\'s photo searches are recorded');
  // fallbacks: a slide with no photo is text; a pool photo is a reuse
  const slides = sb.scenes.filter((s) => s.visual.scene_type !== 'hero' && s.visual.scene_type !== 'chapter' && s.visual.scene_type !== 'end');
  assert.ok(slides.some((s) => /stock_photo→text_card/.test(s.qc.fallback_used || '')));
  assert.ok(slides.some((s) => /pool/.test(s.qc.fallback_used || '')));
  assert.ok(slides.filter((s) => s.asset.file && new RegExp(`/p-${s.visual.payload.i}\\.jpg$`).test(s.asset.file)).every((s) => s.qc.fallback_used === null));
  assert.equal(sb.scenes[0].qc.fallback_used, null, 'the opening clip was found');
});

test('SB4: a missing opening clip and a shot without a clip on a footage template are named fallbacks', () => {
  const { doc, pres } = storybookRun(QQ, SB_META.broll, { heroPhoto: true });
  const sb = storyboardFromStorybook(doc, { pres, hashOf: fakeHash });
  assert.deepEqual(validateStoryboard(sb), []);
  assert.match(sb.scenes[0].qc.fallback_used, /^stock_video→stock_photo/);
  assert.equal(sb.scenes[0].visual.kind, 'stock_photo');
  const noClip = sb.scenes.filter((s) => s.visual.scene_type !== 'hero' && s.visual.scene_type !== 'chapter' && s.visual.scene_type !== 'end' && !s.visual.payload.broll);
  assert.ok(noClip.length > 0);
  assert.ok(noClip.every((s) => /^stock_video→/.test(s.qc.fallback_used)));
  assert.ok(sb.scenes.some((s) => s.visual.kind === 'stock_video' && s.qc.fallback_used === null));
  // the held line is the on-screen text of its slide; the footage searches are recorded
  const held = sb.scenes.find((s) => s.visual.payload.hold);
  assert.deepEqual(held.onscreen_text, { text: held.visual.payload.heldText, at_word: null, role: 'held_line' });
  assert.ok(sb.scenes.filter((s) => s.visual.payload.quiet).every((s) => s.onscreen_text === null));
  assert.ok(sb.scenes.some((s) => s.asset.request && Array.isArray(s.asset.request.footage)));
});

// ---------------------------------------------------------------- SB5: storyboard -> DocV2 doc, byte for byte
test('SB5: toStorybookDoc rebuilds the DocV2 doc byte for byte for every presentation, with and without music, after a JSON round trip', () => {
  for (const script of [MRP, QQ]) {
    for (const [name, meta] of Object.entries(SB_META)) {
      for (const music of [null, 'lf-audio/demo/music.mp3']) {
        const { doc, pres } = storybookRun(script, meta, { music });
        const want = JSON.stringify(doc, null, 2); // the lane writes the doc in this format
        const sb = storyboardFromStorybook(doc, { pres, hashOf: fakeHash });
        assert.deepEqual(validateStoryboard(sb), [], name);
        assert.equal(JSON.stringify(toStorybookDoc(sb), null, 2), want, `${name} music=${!!music}`);
        assert.equal(JSON.stringify(toStorybookDoc(roundTrip(sb)), null, 2), want, `${name} music=${!!music} round trip`);
      }
    }
  }
});

// ---------------------------------------------------------------- SB6: the shadow step
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sb-m1-'));

test('SB6: one log line, the file written, the storyboard returned', () => {
  const { plan, props, totalMs } = deckRun(short(YTBOT));
  const dir = tmp();
  const file = path.join(dir, 'storyboard.json');
  const logs = [];
  const sb = shadowStoryboard(() => storyboardFromDeck(plan, props, { totalMs }), { props, toProps: toDeckProps, file, log: (m) => logs.push(m) });
  assert.ok(sb);
  assert.deepEqual(logs, [`[storyboard] v1: ${props.scenes.length} scenes, 0 problems`]);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), roundTrip(sb));
});

test('SB6: props the adapter cannot rebuild count as a problem, named on the same line', () => {
  const { plan, props, totalMs } = deckRun(short(YTBOT));
  const logs = [];
  const other = { ...props, fps: 25 };
  shadowStoryboard(() => storyboardFromDeck(plan, props, { totalMs }), { props: other, toProps: toDeckProps, file: path.join(tmp(), 'sb.json'), log: (m) => logs.push(m) });
  assert.equal(logs.length, 1);
  assert.match(logs[0], /^\[storyboard\] v1: \d+ scenes, 1 problems — .*props/);
});

test('SB6: a failing build, adapter or write logs "skipped", leaves no file and never throws', () => {
  const { plan, props, totalMs } = deckRun(short(YTBOT));
  const dir = tmp();
  const file = path.join(dir, 'storyboard.json');
  const runs = [
    () => { throw new Error('boom'); },
    () => storyboardFromDeck(plan, props, { totalMs }),
  ];
  for (const [k, build] of runs.entries()) {
    fs.writeFileSync(file, '{"old":true}'); // an old file from an earlier run must not survive
    const logs = [];
    let out;
    assert.doesNotThrow(() => {
      out = shadowStoryboard(build, { props, toProps: k === 0 ? toDeckProps : () => { throw new Error('adapter broke'); }, file, log: (m) => logs.push(m) });
    });
    assert.equal(out, null);
    assert.equal(logs.length, 1);
    assert.match(logs[0], /^\[storyboard\] skipped: (boom|adapter broke)/);
    assert.equal(fs.existsSync(file), false);
  }
  // the write itself fails (the folder is missing)
  const logs = [];
  const out = shadowStoryboard(() => storyboardFromDeck(plan, props, { totalMs }), { props, toProps: toDeckProps, file: path.join(dir, 'missing', 'x', 'storyboard.json'), log: (m) => logs.push(m) });
  assert.equal(out, null);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /^\[storyboard\] skipped: /);
  // a builder that throws something that is not an Error
  assert.equal(shadowStoryboard(() => { throw 'str'; }, { log: () => {} }), null); // eslint-disable-line no-throw-literal
  // even a log function that throws cannot escape
  assert.doesNotThrow(() => shadowStoryboard(() => { throw new Error('x'); }, { log: () => { throw new Error('log'); } }));
});

// ---------------------------------------------------------------- SB7: wiring in both live looks
const DEEPDIVE = read('../yt-deepdive.mjs');
const EPISODE = read('../lib/diagram-episode.mjs');

test('SB7: the editorial deck lane runs the shadow step right after writing its props, before the render, inside a try', () => {
  const write = EPISODE.indexOf('fs.writeFileSync(jsonPath, JSON.stringify(deckProps));');
  const shadow = EPISODE.indexOf("await import('./storyboard.mjs')");
  const render = EPISODE.indexOf("spawnSync('npx', ['remotion', 'browser', 'ensure']");
  assert.ok(write > 0 && shadow > write && shadow < render, 'order: props written -> storyboard -> render');
  const block = EPISODE.slice(write, render);
  assert.match(block, /try \{[\s\S]*await import\('\.\/storyboard\.mjs'\)[\s\S]*\} catch/);
  assert.match(block, /storyboardFromDeck\(plan, deckProps, \{ totalMs, slug \}\)/);
  assert.match(block, /props: deckProps, toProps: sbm\.toDeckProps, file: path\.join\(workDir, 'storyboard\.json'\)/);
  assert.match(EPISODE, /fs\.writeFileSync\(jsonPath, JSON\.stringify\(deckProps\)\);/, 'the props are written exactly as before');
});

test('SB7: the storybook lane runs the shadow step right after writing its doc, before the render, inside a try', () => {
  const fn = DEEPDIVE.slice(DEEPDIVE.indexOf('async function renderStorybookVisuals('), DEEPDIVE.indexOf('// ---------- SHIP TAIL'));
  const write = fn.indexOf('fs.writeFileSync(jsonPath, JSON.stringify(doc, null, 2));');
  const shadow = fn.indexOf("await import('./lib/storyboard.mjs')");
  const render = fn.indexOf("spawnSync('npx', ['remotion', 'browser', 'ensure']");
  assert.ok(write > 0 && shadow > write && shadow < render, 'order: doc written -> storyboard -> render');
  const block = fn.slice(write, render);
  assert.match(block, /try \{[\s\S]*await import\('\.\/lib\/storyboard\.mjs'\)[\s\S]*\} catch/);
  assert.match(block, /storyboardFromStorybook\(doc, \{ pres, slug, hashOf: sbm\.assetHasher\(PUB\) \}\)/);
  assert.match(block, /props: doc, toProps: sbm\.toStorybookDoc, file: path\.join\(work, 'storyboard\.json'\)/);
  // no static import: a broken module cannot stop the doc lane from loading
  assert.doesNotMatch(DEEPDIVE, /^import[^\n]*storyboard\.mjs/m);
  assert.doesNotMatch(EPISODE, /^import[^\n]*storyboard\.mjs/m);
});

test('SB7: offline end to end — the storybook shadow step on a fixture writes a valid storyboard that hashes the real files and rebuilds the doc', () => {
  const { doc, pres } = storybookRun(QQ, SB_META.broll, { music: 'lf-audio/demo/music.mp3' });
  const pub = tmp();
  const files = [...new Set(doc.beats.flatMap((b) => [b.photo, b.broll]).filter(Boolean))];
  files.forEach((rel, k) => { fs.mkdirSync(path.dirname(path.join(pub, rel)), { recursive: true }); fs.writeFileSync(path.join(pub, rel), `bytes of ${rel} #${k}`); });
  fs.rmSync(path.join(pub, files[files.length - 1])); // one file missing on disk -> no hash, no crash
  const work = tmp();
  const file = path.join(work, 'storyboard.json');
  const logs = [];
  const out = shadowStoryboard(() => storyboardFromStorybook(doc, { pres, slug: 'demo', hashOf: assetHasher(pub) }), { props: doc, toProps: toStorybookDoc, file, log: (m) => logs.push(m) });
  assert.ok(out);
  assert.deepEqual(logs, [`[storyboard] v1: ${doc.beats.length} scenes, 0 problems`]);
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(validateStoryboard(saved), []);
  assert.equal(JSON.stringify(toStorybookDoc(saved), null, 2), JSON.stringify(doc, null, 2));
  for (const s of saved.scenes) {
    if (!s.asset.file) { assert.equal(s.asset.sha256, null); continue; }
    const abs = path.join(pub, s.asset.file);
    assert.equal(s.asset.sha256, fs.existsSync(abs) ? crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex') : null, s.asset.file);
  }
});

// ---------------------------------------------------------------- SB8: kept with the run
test('SB8: the dry run attaches storyboard.json; a shipped episode stages it and the channel workflow uploads it when present', () => {
  const dry = read('../.github/workflows/diagram-dryrun.yml');
  assert.match(dry, /longvideo\/out\/diagram-demo\/\$\{\{ inputs\.slug \}\}-dryrun\/storyboard\.json/);
  const pipe = read('../channel-pipeline.mjs');
  const staged = pipe.slice(pipe.indexOf("const srtSrc = path.join('demos', `deepdive-${slug}`, 'episode.srt');"), pipe.indexOf('✓ staged doc render for TikTok clips'));
  assert.match(staged, /path\.join\('demos', `deepdive-\$\{slug\}`, 'storyboard\.json'\)/);
  assert.match(staged, /path\.join\('tt-lf', `lf-storyboard-\$\{slug\}\.json`\)/);
  const wf = read('../.github/workflows/channel-autopilot.yml');
  assert.match(wf, /if: \$\{\{ hashFiles\(format\('tt-lf\/lf-storyboard-\{0\}\.json', matrix\.slug\.slug\)\) != '' \}\}/);
  assert.match(wf, /name: lf-storyboard-\$\{\{ matrix\.slug\.slug \}\}/);
});

// ---------------------------------------------------------------- SB9: the planner marks its safe titles
test('SB9: a scene the planner replaced with its safe title is marked fallback, and the props never carry the mark', async () => {
  const script = { title: 'T', intro: 'You type a question. An answer appears.', chapters: [{ title: 'Alone', text: 'One sentence only here.' }], outro: '' };
  const call = async (prompt) => (/THIS CHAPTER IS THE HOOK/.test(prompt)
    ? { scenes: [{ n: 1, ...DECK[0] }] }
    : { scenes: [{ n: 1, t: 'bogus' }] });
  const plan = await planEditorial(diagramSkeleton(script), { call });
  assert.equal(plan.scenes.length, 2);
  assert.equal(plan.scenes[0].fallback, undefined, 'a good scene carries no mark');
  assert.equal(plan.scenes[1].fallback, true);
  assert.equal(plan.fallbacks, 1);
  const lines = [{ startMs: 350, ms: 2000, audio: null, words: [{ w: 'You', t0: 0, t1: 200 }] }, { startMs: 2500, ms: 1500, audio: null, words: [{ w: 'An', t0: 0, t1: 200 }] }, { startMs: 4200, ms: 1500, audio: null, words: [{ w: 'One', t0: 0, t1: 200 }] }];
  const props = editorialDeckProps(plan, lines, { totalMs: 8000 });
  assert.doesNotMatch(JSON.stringify(props), /fallback/);
  const sb = storyboardFromDeck(plan, props, { totalMs: 8000 });
  assert.equal(sb.scenes[0].qc.fallback_used, null);
  assert.match(sb.scenes[1].qc.fallback_used, /→text_card/);
});

// ---------------------------------------------------------------- SB10/SB11: no calls, no DB, no channel names
test('SB10/SB11: the module makes no calls, writes no database and names no channel', () => {
  const src = read('../lib/storyboard.mjs');
  const imports = [...src.matchAll(/^import[^\n]*from '([^']+)'/gm)].map((m) => m[1]).sort();
  assert.deepEqual(imports, ['./cxb-plan.mjs', './doc-storybook.mjs', 'node:crypto', 'node:fs', 'node:path']);
  assert.doesNotMatch(src, /fetch\(|routeAndCall|postgres|neon|INSERT|UPDATE /i);
  assert.doesNotMatch(src, /money.?rulebook|quote.?quarry|debt.?free|yt-bot|behind the ai|infinite.?curio|\b(MR|QQ|DFD|IC)\b/i);
});
