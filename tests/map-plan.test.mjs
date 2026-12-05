// Living Map planner (issue #128): approved chapter sentences -> map beats,
// words verbatim, cues that name only places the chapter's words mention.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  yearsIn, chapterCandidates, mapChapterPrompt, assembleMapChapter, injectYears,
  mapSceneErrors, repairMapScenes, repairKindRuns, repairHeadlines, planMap, placesFor, MAP_MAX_PLACES,
} from '../lib/map-plan.mjs';
import { diagramSkeleton } from '../lib/diagram-plan.mjs';

const SK = {
  key: 'ch1', title: 'The siege',
  sentences: ['In October 1347 a ship from Caffa reached Messina.', 'Sailors were already dying at their ropes.', 'The town panicked within days.'],
};
const RAW = {
  beats: [
    { title: 'One *ship* was enough', from: 1, to: 2,
      lines: [{ n: 1, mood: 'serious', cues: [{ on: 'Caffa', do: 'place', id: 'caffa' }, { on: 'Messina', do: 'route', from: 'caffa', to: 'messina', tone: 'bad' }] },
              { n: 2, mood: 'tense', cues: [{ on: 'dying', do: 'zoom', id: 'messina', k: 4 }] }] },
    { title: 'The town *panics*', from: 3, to: 3,
      lines: [{ n: 3, mood: 'tense', pauseMs: 400, cues: [{ on: 'panicked', do: 'title', text: 'Nobody knew what it was' }] }] },
  ],
};
const PLACES = ['caffa', 'messina'];

const YEARS = [
  ['The plague reached Messina in 1347.', [1347]],
  ['It was the year 1349.', [1349]],
  ['Rome fell in 476 BC, and again in AD 800.', [-476, 800]],
  ['The city fell in 539 BCE.', [-539]],
  ['By 800 AD the raiders had come.', [800]],
  ['In 800 or 801 the raiders came.', [800, 801]],
  ['Around 300 ships sailed west in 814.', [814]],
  ['the year 350', [350]],
  ['It killed 1351 people.', []],
  ['About 1500 soldiers died.', []],
  ['The city held 25,000 people.', []],
  ['Chapter 12', []],
  ['Estimates run from 75 million to as many as 200 million people.', []],
  ['Pirates took from 400 to 800 ships and from 400 to 800 homes.', []],
  ['Scotland caught it in 1349 or 1350.', [1349, 1350]],
  ['Between 1347 and 1351 it spread.', [1347, 1351]],
  ['From 1200 to 1500 soldiers marched north.', []],
  ['Between 800 and 900 ships were lost.', []],
  ['In the 1800s it grew.', []],
  ['1351 was a terrible year.', [1351]],
  ['The code was 9999.', []],
];
test('yearsIn: years, not quantities', () => {
  for (const [say, want] of YEARS) assert.deepEqual(yearsIn(say).map((y) => y.year), want, say);
  assert.deepEqual(yearsIn('The plague reached Messina in 476 BC.')[0], { year: -476, on: '476' });
  assert.deepEqual(yearsIn(''), []);
  assert.deepEqual(yearsIn(null), []);
});

test('chapterCandidates: every place the chapter names once, first mention first, capped', () => {
  const c = chapterCandidates(['In October 1347 a ship from Caffa reached Messina.', 'Messina again.', 'Then Rome.']);
  assert.deepEqual(c.map((x) => x.id), ['caffa', 'messina', 'rome']);
  assert.deepEqual(Object.keys(c[0]).sort(), ['at', 'cc', 'country', 'id', 'kind', 'name', 'surface']);
  assert.equal(c[0].surface, 'Caffa');
  assert.equal(c[0].at, 6);
  const fake60 = () => Array.from({ length: 60 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, cc: 'FR', kind: 'city', country: 'France', at: i, surface: 'X' }));
  assert.equal(chapterCandidates(SK.sentences, fake60).length, MAP_MAX_PLACES);
  assert.equal(chapterCandidates(SK.sentences, fake60, 2).length, 2);
  assert.deepEqual(chapterCandidates([]), []);
});

test('chapterCandidates: a name shared by towns in several countries counts once — the one whose country the sentence names', () => {
  const c = chapterCandidates(['London, Canada, is a city in Ontario.', 'Barcelona is in Spain.', 'Then Valencia and Barcelona.']);
  assert.deepEqual(c.map((x) => x.id), ['london-ca', 'ca', 'barcelona', 'es', 'valencia']);
  assert.deepEqual(chapterCandidates(['London is the capital of England.']).map((x) => x.id), ['london', 'gb']);
});

test('mapChapterPrompt: fixed sentences, the only ids allowed, where they sit, the person and people rules', () => {
  const p = mapChapterPrompt(SK, { index: 1, total: 3, brand: 'ATLAS', niche: 'history' });
  assert.match(p, /1\. In October 1347 a ship from Caffa reached Messina\./);
  assert.match(p, /\n   places here: caffa \("Caffa"\), messina \("Messina"\)/);
  assert.match(p, /^- caffa — Caffa \(Ukraine\) \[city\]$/m);
  assert.match(p, /never rewrite it/);
  assert.match(p, /PERSON's name/);
  assert.match(p, /English merchants in Venice/);
  assert.match(p, /Chapter 2 of 3/);
  assert.match(p, /only the first word and real names capitalised, no apostrophes/);
  assert.match(p, /Bad: "The \*horses\* discovery", "Legend \*Leizu\* and Silk"/);
  assert.match(p, /a big statement over the map \(a short, complete sentence in natural English\)/);
  assert.doesNotMatch(p, /previous answer was rejected/);
  const re = mapChapterPrompt(SK, { errors: ['beat 1: from/to must be consecutive integer sentence numbers continuing at 2'] });
  assert.match(re, /previous answer was rejected\. Fix exactly these problems:\n- beat 1: from\/to must be consecutive/);
});

test('assembleMapChapter: beats cover the approved sentences verbatim; badge on beat 1; chapter = module; places copied', () => {
  const { scenes, errors } = assembleMapChapter(SK, structuredClone(RAW), { chapter: 3, places: PLACES });
  assert.deepEqual(errors, []);
  assert.equal(scenes.length, 2);
  assert.deepEqual(scenes.flatMap((s) => s.lines.map((l) => l.say)), SK.sentences);
  assert.equal(scenes[0].badge, '03');
  assert.equal(scenes[1].badge, undefined);
  assert.ok(scenes.every((s) => s.module === 3));
  assert.deepEqual(scenes[1].places, PLACES);
  assert.equal(scenes[1].lines[0].pauseMs, 400);
  assert.deepEqual(scenes[0].lines[0].cues[1], { on: 'Messina', do: 'route', from: 'caffa', to: 'messina', tone: 'bad' });
  assert.equal(scenes[0].lines[1].cues[0].k, 4);
});

test('assembleMapChapter: gaps, overlaps, short coverage and no beats are named; unknown verbs and cue-less lines are dropped', () => {
  const gap = structuredClone(RAW); gap.beats[1].from = 2;
  assert.match(assembleMapChapter(SK, gap).errors[0], /continuing at 3/);
  const short = structuredClone(RAW); short.beats[0].to = 1; short.beats[1].from = 2; short.beats[1].to = 2; // covers 1-2 of 3
  assert.match(assembleMapChapter(SK, short).errors[0], /cover every sentence once/);
  assert.match(assembleMapChapter(SK, { beats: [] }).errors[0], /no beats/);
  const odd = structuredClone(RAW);
  odd.beats[0].lines[0].cues.push({ on: 'ship', do: 'teleport', id: 'rome' }, { do: 'place', id: 'rome' }, { on: 'ship', do: 'zoom', id: 'messina', k: 99 });
  const { scenes } = assembleMapChapter(SK, odd, { places: [...PLACES, 'rome'] });
  assert.deepEqual(scenes[0].lines[0].cues.map((c) => c.do), ['place', 'route', 'zoom']);
  assert.equal(scenes[0].lines[0].cues[2].k, 6);
  odd.beats[0].lines = [];
  assert.equal(assembleMapChapter(SK, odd).scenes[0].lines[0].mood, undefined);
});

test('mapSceneErrors: missing accent, no cue, unspoken anchor, unspoken year, region without a country, invented place', () => {
  const bad = assembleMapChapter(SK, structuredClone(RAW), { places: PLACES }).scenes;
  bad[1].title = 'The town panics';
  bad[1].lines[0].cues = [];
  bad[0].lines[1].cues.push({ on: 'pizza', do: 'place', id: 'caffa' });
  bad[0].lines[0].cues.push({ on: '1347', do: 'year', to: 1400 });
  bad[0].lines[0].cues.push({ on: 'Caffa', do: 'region', id: 'europe' });
  bad[0].lines[0].cues.push({ on: 'ship', do: 'place', id: 'atlantis' });
  const errs = mapSceneErrors(bad);
  for (const re of [/^beat 2 headline "The town panics" needs exactly one \*accent\* word/, /^beat 2 has no cue/, /^beat 1 line 2 cue 2: anchor "pizza" is not a word/, /^beat 1 line 1 cue 3: year 1400 is not a number that sentence says/, /^beat 1 line 1 cue 4: region "europe" has no single country/, /^beat 1 line 1 cue 5: unknown place "atlantis"/]) {
    assert.ok(errs.some((e) => re.test(e)), `${re} in:\n${errs.join('\n')}`);
  }
  assert.ok(errs.every((e) => /^beat \d+/.test(e)), 'errors speak of beats, not scenes');
  const silent = structuredClone(bad);
  silent[1].lines[0].cues = [];
  assert.ok(!mapSceneErrors(silent, { candidates: false }).some((e) => /has no cue/.test(e)), 'a chapter that names no place may show statements only');
});

test('mapSceneErrors: a headline with an apostrophe or the wrong number of words is sent back', () => {
  const scenes = assembleMapChapter(SK, structuredClone(RAW), { places: PLACES }).scenes;
  scenes[0].title = "The *horses'* discovery";
  scenes[1].title = 'We *know* and map it all the time';
  const errs = mapSceneErrors(scenes);
  assert.ok(errs.some((e) => /^beat 1 headline "The \*horses'\* discovery" must not use apostrophes/.test(e)), errs.join('\n'));
  assert.ok(errs.some((e) => /^beat 2 headline "We \*know\* and map it all the time" must be 3-7 words \(it has 8\)/.test(e)), errs.join('\n'));
  scenes[0].title = 'The discovery of the *horses*';
  scenes[1].title = 'A staggering *toll* across continents'; // 5 words is fine
  assert.ok(!mapSceneErrors(scenes).some((e) => /headline/.test(e)), mapSceneErrors(scenes).join('\n'));
});

test('mapSceneErrors: a real name keeps its apostrophe ("Chang’an"); a possessive still goes back', () => {
  const scenes = assembleMapChapter(SK, structuredClone(RAW), { places: [...PLACES, 'chang-an'] }).scenes;
  scenes[0].title = "The *silk* leaves Chang'an";
  assert.ok(!mapSceneErrors(scenes).some((e) => /apostrophes/.test(e)), mapSceneErrors(scenes).join('\n'));
  scenes[0].title = "The *horses'* discovery";
  assert.ok(mapSceneErrors(scenes).some((e) => /must not use apostrophes/));
});

test('injectYears adds a spoken year the plan left out, never twice, without touching the input', () => {
  const scenes = assembleMapChapter(SK, structuredClone(RAW), { places: PLACES }).scenes;
  const out = injectYears(scenes);
  assert.equal(out.added, 1);
  assert.deepEqual(out.scenes[0].lines[0].cues.at(-1), { on: '1347', do: 'year', to: 1347 });
  assert.deepEqual(scenes[0].lines[0].cues.map((c) => c.do), ['place', 'route'], 'the input is not mutated');
  const again = injectYears(out.scenes);
  assert.equal(again.added, 0);
});

test('repairMapScenes drops only the broken cues; a beat left silent joins the previous one, words verbatim', () => {
  const bad = structuredClone(RAW);
  bad.beats[0].lines[0].cues.push({ on: 'pizza', do: 'place', id: 'caffa' }, { on: '1347', do: 'year', to: 1400 }, { on: 'ship', do: 'place', id: 'atlantis' });
  const fixed = repairMapScenes(assembleMapChapter(SK, bad, { places: PLACES }).scenes);
  assert.deepEqual(mapSceneErrors(fixed), []);
  assert.deepEqual(fixed[0].lines[0].cues.map((c) => c.do), ['place', 'route']);

  const silent = structuredClone(RAW);
  silent.beats[1].lines[0].cues = [];
  const merged = repairMapScenes(assembleMapChapter(SK, silent, { places: PLACES }).scenes);
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].lines.map((l) => l.say), SK.sentences);
});

test('planMap: re-asks a chapter with its errors; beats flatten; chapters become modules with their places', async () => {
  const prompts = [];
  const bad = structuredClone(RAW); bad.beats[1].from = 2;
  const other = { ...SK, key: 'ch2', title: 'After', sentences: ['Rome survived.', 'Trade resumed.'] };
  const plan = await planMap([SK, other], {
    call: async (p) => { prompts.push(p); return structuredClone(prompts.length === 1 ? bad : prompts.length === 2 ? RAW : { beats: [{ title: 'Life goes *on*', from: 1, to: 2, lines: [{ n: 1, mood: 'calm', cues: [{ on: 'Rome', do: 'place', id: 'rome' }] }, { n: 2, mood: 'calm', cues: [{ on: 'resumed', do: 'zoom', id: 'rome', k: 2 }] }] }] }); },
  });
  assert.equal(plan.scenes.length, 3);
  assert.match(prompts[1], /continuing at 3/);
  // a later chapter is told what the video has shown so far, so it prefers the kinds not used yet
  assert.doesNotMatch(prompts[0], /Kinds shown so far/);
  assert.match(prompts[2], /Kinds shown so far in this video: map 2 — not used yet: archive, draw, paper, graphic, clip\./);
  assert.equal(plan.scenes[2].badge, '02');
  assert.deepEqual(plan.scenes[2].places, ['rome']);
  assert.ok(plan.scenes.every((s) => s.nodes.length === 0 && s.widgets.length === 0));
});

test('planMap: a chapter that never validates throws with the chapter named (the lane falls back)', async () => {
  await assert.rejects(planMap([SK], { call: async () => ({ beats: [] }), attempts: 2 }), /chapter 1 \("The siege"\) failed after 2 attempts: no beats returned/);
  await assert.rejects(planMap([SK], { call: async () => null, attempts: 1 }), /chapter 1 \("The siege"\) failed after 1 attempts: no usable JSON returned/);
});

test('planMap: an injected lookup decides the candidates (the planner never invents a place the words do not say)', async () => {
  const fake = () => [{ id: 'rome', name: 'Rome', cc: 'IT', kind: 'city', country: 'Italy', at: 6, surface: 'Caffa' }];
  const answer = { beats: [{ title: 'One *ship* was enough', from: 1, to: 3, lines: [{ n: 1, mood: 'serious', cues: [{ on: 'Caffa', do: 'place', id: 'rome' }] }] }] };
  const plan = await planMap([SK], { call: async () => structuredClone(answer), placesOf: fake, attempts: 1 });
  assert.deepEqual(plan.scenes[0].places, ['rome']);
  assert.equal(plan.scenes[0].lines[0].cues[0].id, 'rome');
});

test('placesFor: the places a plan uses, once each, with real coordinates and the country map id', () => {
  const scenes = [{ lines: [{ cues: [{ do: 'place', id: 'caffa' }, { do: 'region', id: 'it' }, { do: 'route', from: 'caffa', to: 'messina' }, { do: 'place', id: 'caffa' }, { do: 'place', id: 'atlantis' }, { do: 'world' }] }] }];
  const out = placesFor(scenes);
  assert.deepEqual(out.map((p) => p.id), ['caffa', 'it', 'messina']);
  assert.ok(out.every((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)));
  assert.equal(out[1].n3, '380');
  assert.equal(out[0].n3, undefined);
  assert.deepEqual(placesFor([]), []);
});

test('the demo scripts pass the real pre-checks: intro + chapters + outro, a place in every chapter, the stated years only', () => {
  const read = (f) => JSON.parse(fs.readFileSync(new URL(`../longvideo/diagram-demo/${f}`, import.meta.url), 'utf8'));
  const yearsOf = (script) => diagramSkeleton(script).flatMap((s) => s.sentences.flatMap((say) => yearsIn(say).map((y) => y.year)));
  const silk = read('living-map-silk-road.script.json');
  const plague = read('living-map-black-death.script.json');
  for (const script of [silk, plague]) {
    const sk = diagramSkeleton(script);
    assert.equal(sk[0].key, 'intro');
    assert.equal(sk.at(-1).key, 'outro');
    assert.equal(sk.length, script.chapters.length + 2);
    assert.ok(sk.every((s) => s.sentences.length >= 3), 'every part splits into full sentences');
    for (const c of sk.filter((s) => s.key.startsWith('ch'))) {
      assert.ok(chapterCandidates(c.sentences).length >= 1, `${c.title}: names no place the list knows`);
      for (const say of c.sentences) assert.ok(yearsIn(say).length <= 2, 'injectYears keeps two years per sentence');
    }
  }
  assert.deepEqual(yearsOf(silk), [-138, -126, -60, 166, 366, 635, 781, 105, 751, 800, 1206, 1347, 552, 1147, 1498, 1368, 1877, 2014, 2013]);
  assert.deepEqual(yearsOf(plague), [1315, 1317, 1338, 1339, 1346, 1347, 1348, 1348, 1348, 1349, 1349, 1350, 1351, 1352, 1353, 1349, 1351, 1381, 1361, 1369, 1665, 1720, 1894, 1338, 1339, 2017, 1348]);
});

// ---- the mixed documentary (2026-12-05): every beat also chooses what fills the screen ----
const SHOW_RAW = {
  beats: [
    { title: 'One *ship* was enough', from: 1, to: 2, show: { kind: 'archive', find: 'Triumph of Death fresco', caption: 'Death took rich and poor' },
      lines: [{ n: 1, mood: 'serious', cues: [{ on: 'Caffa', do: 'place', id: 'caffa' }, { on: 'Messina', do: 'route', from: 'caffa', to: 'messina', tone: 'bad' }] },
              { n: 2, mood: 'tense', cues: [{ on: 'dying', do: 'zoom', id: 'messina', k: 4 }] }] },
    { title: 'The town *panics*', from: 3, to: 3, show: { kind: 'paper', title: 'The panic', lines: ['Everyone feared the sailors'] },
      lines: [{ n: 3, mood: 'tense', cues: [] }] },
  ],
};

test('mixed: the prompt asks for one show per beat, the kinds, and never three of one kind in a row', () => {
  const p = mapChapterPrompt(SK, { index: 0, total: 1, brand: 'ATLAS' });
  assert.match(p, /Every beat picks exactly ONE "show"/);
  for (const k of ['archive', 'draw', 'paper', 'graphic', 'clip']) assert.match(p, new RegExp(`"kind":"${k}"`));
  assert.match(p, /never the same non-map kind three beats in a row/);
  assert.match(p, /must be a number that the SAME beat's sentences say/);
  assert.match(p, /never people of the past/);
  assert.doesNotMatch(p, /Kinds shown so far/, 'the first chapter has nothing to be told about');
  const later = mapChapterPrompt(SK, { index: 2, total: 3, brand: 'ATLAS', used: 'map 2, clip 3 — not used yet: paper, graphic' });
  assert.match(later, /Kinds shown so far in this video: map 2, clip 3 — not used yet: paper, graphic\. The whole video must use many kinds/);
});

test('assembleMapChapter: a usable show block is kept and cleaned; an unusable one leaves a map beat', () => {
  const raw = structuredClone(SHOW_RAW);
  raw.beats[1].show.lines.push('9,000 people fled'); // a number nobody says
  const { scenes } = assembleMapChapter(SK, raw, { places: PLACES });
  assert.deepEqual(scenes[0].show, { kind: 'archive', find: 'Triumph of Death fresco', caption: 'Death took rich and poor' });
  assert.deepEqual(scenes[1].show, { kind: 'paper', title: 'The panic', lines: ['Everyone feared the sailors'] });
  assert.deepEqual(scenes[0].lines.map((l) => l.say), SK.sentences.slice(0, 2), 'the words stay the approved sentences');
  raw.beats[0].show = { kind: 'archive' }; // nothing to look for
  assert.equal('show' in assembleMapChapter(SK, raw, { places: PLACES }).scenes[0], false);
});

test('mixed: a beat with a show needs no map cue; three beats of one kind go back to the planner', () => {
  const { scenes } = assembleMapChapter(SK, structuredClone(SHOW_RAW), { places: PLACES });
  assert.ok(!mapSceneErrors(scenes).some((e) => /has no cue/.test(e)), mapSceneErrors(scenes).join('\n'));
  const three = { beats: [1, 2, 3].map((k) => ({ title: `Note *number* ${k}`, from: k, to: k, show: { kind: 'paper', title: `Note ${k}` }, lines: [{ n: k, cues: [] }] })) };
  const s3 = assembleMapChapter(SK, three, { places: PLACES }).scenes;
  assert.ok(mapSceneErrors(s3).some((e) => /beats 1-3 all show "paper"/.test(e)), mapSceneErrors(s3).join('\n'));
});

test('mixed: a beat with a show and no cue survives repairMapScenes', () => {
  const raw = structuredClone(SHOW_RAW);
  raw.beats[1].lines[0].cues = [{ on: 'nowhere', do: 'place', id: 'london-ca' }]; // a broken cue is all it has
  const fixed = repairMapScenes(assembleMapChapter(SK, raw, { places: PLACES }).scenes);
  assert.equal(fixed.length, 2, 'the paper beat is not merged away');
  assert.equal(fixed[1].show.kind, 'paper');
});

test('a map beat must react in its FIRST sentence — a beat never opens on an empty map', () => {
  const late = { beats: [{ title: 'The *road* opens', from: 1, to: 2, lines: [{ n: 1, mood: 'calm', cues: [] }, { n: 2, mood: 'calm', cues: [{ on: 'dying', do: 'zoom', id: 'messina', k: 4 }] }] }] };
  const errs = mapSceneErrors(assembleMapChapter(SK, late, { places: PLACES }).scenes);
  assert.ok(errs.some((e) => /beat 1 is a map beat but nothing happens in its first sentence/.test(e)), errs.join('\n'));
  const quiet = { beats: [{ title: 'The *road* opens', from: 1, to: 2, show: { kind: 'paper', title: 'The road' }, lines: [{ n: 1, mood: 'calm', cues: [] }, { n: 2, mood: 'calm', cues: [] }] }] };
  assert.ok(!mapSceneErrors(assembleMapChapter(SK, quiet, { places: PLACES }).scenes).some((e) => /first sentence/.test(e)), 'a beat that shows a picture may start quietly');
  assert.match(mapChapterPrompt(SK), /must react in its FIRST sentence/);
});

test('a headline is a phrase a person would say; a clip caption and an archive search never promise what the picture cannot be', () => {
  const p = mapChapterPrompt(SK);
  assert.match(p, /a headline is a phrase a person would say, not a newspaper telegram/);
  assert.match(p, /"Strange \*truth\* about road"/, 'the broken headlines of the second sample are named as bad');
  assert.match(p, /never a place, a people or a season it cannot show/);
  assert.match(p, /never a description of it and never a map \(the video draws its own maps/);
  // short beats (the third sample froze on one map corner for twenty seconds) and a minimum of variety
  assert.match(p, /into SHORT beats of ONE or TWO consecutive sentences/);
  assert.match(p, /a chapter with five or more beats uses at least three different kinds besides map/);
  assert.match(p, /never repeat the style of the drawing before/);
});

test('repairKindRuns + repairHeadlines: two slips of the planner are repaired, not asked again', () => {
  const paper = (title, cue) => ({ title, lines: [{ say: 'A line.', cues: cue ? [{ on: 'A', do: 'place', id: 'caffa' }] : [] }], show: { kind: 'paper', title: 'A note', lines: ['One fact'] } });
  const scenes = [paper('One *fact* after another'), paper('Two *facts* now'), paper('Three *facts* here', true), paper('Four *facts* again'), { title: 'A *map* beat', lines: [{ say: 'A line.', cues: [{ on: 'A', do: 'place', id: 'caffa' }] }] }];
  const fixed = repairKindRuns(scenes);
  assert.deepEqual(fixed.map((s) => (s.show ? s.show.kind : 'map')), ['paper', 'paper', 'map', 'paper', 'map'], 'the third paper in a row opens on a cue, so it stays a map beat');
  assert.equal(repairKindRuns([paper('One *fact*'), paper('Two *facts*'), paper('Three *facts*')])[2].show.kind, 'paper', 'with no cue to open on, the beat keeps its note (the planner is asked again)');
  assert.equal(scenes[2].show.kind, 'paper', 'the input is not changed');
  const heads = repairHeadlines([{ title: 'Protectorate *established*' }, { title: 'The *siege*' }, { title: 'A *long* headline that goes on and on for words' }, { title: 'A *long headline that goes on and on and on for the last* word' }]);
  assert.deepEqual(heads.map((s) => s.title), ['The Protectorate *established*', 'The *siege*', 'A *long* headline that goes on and', 'A *long headline that goes on and on and on for the last* word'], 'a two-word headline gets "The"; a long one is cut only while its accent word stays inside');
});

test('planMap: a minute without an answer costs no attempt; three notes in a row and a two-word headline are repaired without a re-ask', async () => {
  // run 47555990025 died like this: two blank minutes (rate limits) had used half of the four attempts
  let n = 0;
  const plan = await planMap([SK], { call: async () => (++n <= 2 ? null : structuredClone(RAW)), attempts: 1 });
  assert.equal(plan.scenes.length, 2);
  assert.equal(n, 3);
  const papers = { beats: [
    { title: 'Protectorate *established*', from: 1, to: 1, show: { kind: 'paper', title: 'The ship', lines: ['A ship from Caffa'] }, lines: [{ n: 1, mood: 'serious', cues: [{ on: 'Caffa', do: 'place', id: 'caffa' }] }] },
    { title: 'Sailors *dying* at the ropes', from: 2, to: 2, show: { kind: 'paper', title: 'The sailors', lines: ['Already dying'] }, lines: [{ n: 2, mood: 'tense', cues: [{ on: 'ropes', do: 'zoom', id: 'messina', k: 4 }] }] },
    { title: 'The town *panics* now', from: 3, to: 3, show: { kind: 'paper', title: 'The town', lines: ['Panic within days'] }, lines: [{ n: 3, mood: 'tense', cues: [{ on: 'town', do: 'zoom', id: 'messina', k: 3 }] }] },
  ] };
  const prompts = [];
  const p2 = await planMap([SK], { call: async (pr) => { prompts.push(pr); return structuredClone(papers); }, attempts: 2 });
  assert.equal(prompts.length, 1, 'no re-ask');
  assert.deepEqual(p2.scenes.map((s) => (s.show ? s.show.kind : 'map')), ['paper', 'paper', 'map']);
  assert.equal(p2.scenes[0].title, 'The Protectorate *established*');
});
