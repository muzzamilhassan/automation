import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  planImageDoc, assembleImageChapter, imageSceneErrors, imageChapterPrompt, IMAGE_KINDS,
} from '../lib/image-plan.mjs';
import { anachronisticClip, scorePicture, pictureAllowed } from '../lib/scene-media.mjs';
import { IMAGE_SHOW_KINDS, IMAGE_DRAW_STYLES, rotateDrawStyles } from '../lib/scene-show.mjs';

// The owner rejected the Living Map look on 2026-12-08: "dont' add map or impove map
// things ... most all thta type of images". These tests pin the ONE rule that makes
// that true: a beat with no picture cannot reach the screen.

const sk = (sentences, title = 'A chapter') => ({ title, sentences });

// a brain stand-in that answers with a scripted reply per call
const brain = (replies) => {
  let i = 0;
  const prompts = [];
  return {
    prompts,
    call: async (p) => { prompts.push(p); return replies[Math.min(i++, replies.length - 1)]; },
  };
};

test('this look has four shows — no map, no chart; clips are allowed', () => {
  assert.deepEqual(IMAGE_KINDS, ['archive', 'draw', 'paper', 'clip']);
  assert.deepEqual(IMAGE_SHOW_KINDS, ['archive', 'draw', 'paper', 'clip']);
  assert.equal(IMAGE_KINDS.includes('graphic'), false, 'a chart does not exist in this look');
  // the owner asked for footage back: "also can vidoe clips"
  assert.equal(IMAGE_KINDS.includes('clip'), true, 'real footage is allowed when the sentence is about a place');
});

test('the prompt forbids a map outright and demands a show on every beat', () => {
  const p = imageChapterPrompt(sk(['a', 'b']), { index: 0, total: 1, brand: 'X', niche: 'history' });
  assert.match(p, /NO MAP ANYWHERE/);
  assert.match(p, /EVERY beat must have a "show"/);
  assert.match(p, /Do not use a map or a chart/);
  // the owner's own complaint, quoted into the prompt so the planner cannot drift
  assert.match(p, /0% relevant to the words/);
  // the map planner's vocabulary must not leak into this one
  assert.equal(/pin the place|draw a route|light up a land|region\(id\)/.test(p), false, 'no map cues are asked for');
});

test('a beat with no show is refused: the map fallback does not exist here', () => {
  const chapter = sk(['The road was long.', 'Caravans carried silk.']);
  const out = assembleImageChapter(chapter, {
    beats: [
      { from: 1, to: 1, title: 'The *road* was long', show: { kind: 'map' } },
      { from: 2, to: 2, title: 'Caravans *carried* silk', show: { kind: 'archive', find: 'Silk Road caravan painting', want: 'art', caption: 'Caravans' } },
    ],
  }, { chapter: 1 });
  assert.ok(out.errors.some((e) => /no usable show/.test(e)), `a map beat must fail: ${out.errors.join(' | ')}`);
});

test('a chapter of only pictures passes and keeps the sentences verbatim', () => {
  const chapter = sk(['The road was long.', 'Caravans carried silk to Rome.']);
  const out = assembleImageChapter(chapter, {
    beats: [
      { from: 1, to: 1, title: 'The *road* was long', show: { kind: 'archive', find: 'Silk Road caravan painting', want: 'art', caption: 'Caravans on the road' } },
      { from: 2, to: 2, title: 'Caravans *carry* silk', show: { kind: 'draw', draw: 'Han merchants loading bolts of silk onto camels', style: 'engraving', caption: 'Loading silk' } },
    ],
  }, { chapter: 2 });
  assert.deepEqual(out.errors, []);
  assert.equal(out.scenes.length, 2);
  assert.deepEqual(out.scenes.map((s) => s.show.kind), ['archive', 'draw']);
  // the approved narration is never rewritten
  assert.deepEqual(out.scenes.map((s) => s.lines.map((l) => l.say)), [['The road was long.'], ['Caravans carried silk to Rome.']]);
  assert.equal(out.scenes[0].badge, '02', 'the chapter badge is the chapter number');
});

test('the checks catch a beat that lost its show and a chart that slipped through', () => {
  const errs = imageSceneErrors([
    { title: 'The *road* was long', lines: [{ say: 'x', cues: [] }] },
    { title: 'A *chart* of trade', show: { kind: 'graphic', steps: ['a', 'b'] }, lines: [{ say: 'y', cues: [] }] },
  ]);
  assert.ok(errs.some((e) => /has no show/.test(e)), 'a beat with no show is an error');
  assert.ok(errs.some((e) => /does not exist in this film/.test(e)), 'a chart is not a show in this look');
});

// run 48238883286 never rendered: every attempt was rejected for "three draws in a row",
// a rule that belongs to the map look and can never be satisfied by a film of pictures.
test('three pictures in a row are the GOAL here, not an error', () => {
  const beats = [1, 2, 3, 4].map((i) => ({
    title: `Beat *${i}* here`,
    show: { kind: 'draw', draw: 'a scene with people', style: 'engraving' },
    lines: [{ say: 'x', cues: [] }],
  }));
  assert.deepEqual(imageSceneErrors(beats), [], 'a run of drawings must pass');
});

test('a chapter of all pictures plans in one attempt (no impossible retry loop)', async () => {
  const chapter = { title: 'A Thread From China', sentences: ['One.', 'Two.', 'Three.', 'Four.'] };
  const draw = 'Han merchants loading silk onto camels in a dusty market';
  const replies = [{ beats: [
    { from: 1, to: 1, title: 'One *thing* here', show: { kind: 'draw', draw, style: 'engraving' } },
    { from: 2, to: 2, title: 'Two *things* here', show: { kind: 'draw', draw, style: 'engraving' } },
    { from: 3, to: 3, title: 'Three *things* here', show: { kind: 'draw', draw, style: 'engraving' } },
    { from: 4, to: 4, title: 'Four *things* here', show: { kind: 'draw', draw, style: 'engraving' } },
  ] }];
  let calls = 0;
  const plan = await planImageDoc([chapter], { call: async () => { calls++; return replies[0]; }, attempts: 3, log: () => {} });
  assert.equal(calls, 1, 'one attempt is enough');
  assert.equal(plan.scenes.length, 4);
});

test('planImageDoc asks again when a beat has no picture, and succeeds on the second answer', () => {
  const chapter = sk(['The road was long.']);
  const b = brain([
    // first answer: a map beat (the thing this look forbids)
    { beats: [{ from: 1, to: 1, title: 'The *road* was long', show: { kind: 'map' } }] },
    // second answer: a real picture
    { beats: [{ from: 1, to: 1, title: 'The *road* was long', show: { kind: 'archive', find: 'Silk Road caravan painting', want: 'art', caption: 'Caravans' } }] },
  ]);
  return planImageDoc([chapter], { call: b.call, attempts: 3, log: () => {} }).then((plan) => {
    assert.equal(plan.scenes.length, 1);
    assert.equal(plan.scenes[0].show.kind, 'archive');
    assert.equal(b.prompts.length, 2, 'the bad answer cost exactly one attempt');
    assert.match(b.prompts[1], /fix every one/, 'the retry carries the errors back to the planner');
  });
});

test('planImageDoc throws when every attempt is a map beat (the caller falls back)', async () => {
  const chapter = sk(['A sentence.']);
  const b = brain([{ beats: [{ from: 1, to: 1, title: 'A *sentence* here', show: { kind: 'map' } }] }]);
  await assert.rejects(() => planImageDoc([chapter], { call: b.call, attempts: 2, log: () => {} }), /failed after 2 attempts/);
});

// ---- the picture finder's two real-world fixes ---------------------------------

test('anachronisticClip: a modern car is refused for a caravan scene', () => {
  // the exact failure of run 47996140310: "Silk caravans on the steppe" showed a white car
  assert.equal(anachronisticClip('silk caravans on the steppe', 'white car on dirt road, car, vehicle, 4x4'), true);
  assert.equal(anachronisticClip('camel caravan desert', 'camel, caravan, desert'), false, 'a real caravan clip passes');
  assert.equal(anachronisticClip('modern city highway', 'car, traffic, highway'), false, 'a modern scene is not this rule\'s business');
  assert.equal(anachronisticClip('steppe grassland', 'grass, wind, plain'), false, 'no vehicle in the clip');
});

test('scorePicture: a painted portrait outranks a museum study sheet of the same subject', () => {
  const base = { width: 1200, height: 900, licence: 'Public domain', lead: false };
  const study = scorePicture({ ...base, title: 'Conservation study of the Leizu painting', description: '' });
  const painting = scorePicture({ ...base, title: 'Portrait of Leizu, painted scroll', description: '' });
  assert.ok(painting > study, `the painting must win: painting ${painting} vs study ${study}`);
});

// ---- the full-frame look's own guards (run 48133648952's flaws) ----------------

test('an archive beat is always asked for old artwork — never a photograph of today', () => {
  // run 48133648952 showed two tourists in polo shirts for "Watchtowers along the desert"
  const out = assembleImageChapter(sk(['The towers stood far apart.']), {
    beats: [{ from: 1, to: 1, title: 'The *towers* stood far', show: { kind: 'archive', find: 'Yumen Pass', want: 'place', caption: 'The old gate' } }],
  }, { chapter: 1 });
  assert.equal(out.errors.length, 0);
  assert.equal(out.scenes[0].show.want, 'art', 'a place photo is downgraded to artwork-only, so the media step draws it instead');
});

test('pictureAllowed with a full-frame floor refuses a picture too small to fill 1920 wide', () => {
  // the portrait of Emperor Wu: fine on a small print, mush at full screen
  assert.equal(pictureAllowed({ title: 'Emperor Wu.jpg', width: 450, height: 613, licence: 'Public domain' }, { minW: 1400 }).ok, false);
  // a proper scan passes
  assert.equal(pictureAllowed({ title: 'Emperor Wu.jpg', width: 1600, height: 2200, licence: 'Public domain' }, { minW: 1400 }).ok, true);
  // without the floor the old rule still allows the tall page
  assert.equal(pictureAllowed({ title: 'Emperor Wu.jpg', width: 450, height: 613, licence: 'Public domain' }).ok, true);
});

test('the look draws in the sepia engraving at least three times in four', () => {
  // the owner pointed at the engravings at 2:38-2:45 and asked for "most all that type of images"
  const engravings = IMAGE_DRAW_STYLES.filter((s) => s === 'engraving').length;
  assert.ok(engravings / IMAGE_DRAW_STYLES.length >= 0.75, `engraving share is ${engravings}/${IMAGE_DRAW_STYLES.length}`);
  assert.equal(IMAGE_DRAW_STYLES.includes('paper'), false, 'the paper-cutout style read as a school project');

  const scenes = Array.from({ length: 8 }, () => ({ show: { kind: 'draw', draw: 'x' } }));
  rotateDrawStyles(scenes, IMAGE_DRAW_STYLES);
  const got = scenes.map((s) => s.show.style);
  assert.equal(got.filter((s) => s === 'engraving').length, 6, `six of eight engrave: ${got.join(',')}`);
  assert.equal(got.includes('paper'), false);
});

test('a postage stamp is never shown as history', () => {
  // run 48231281135 showed a perforated stamp for "Emperor Wu sends Zhang Qian"
  for (const title of ['Emperor Wu of Han postage stamp', 'Han dynasty stamp', 'Philatelic issue']) {
    assert.equal(pictureAllowed({ title, width: 1600, height: 2000, licence: 'Public domain' }, { minW: 1400 }).ok, false, title);
  }
});

test('an archive beat keeps a fallback SCENE, so a failed lookup draws the sentence not the artwork title', () => {
  // run 48341526634 drew pictures titled "Silk bundle in Roman market painting" — an
  // illustration of a painting, because the fallback used the artwork's NAME
  const out = assembleImageChapter(sk(['The envoy carried a bolt of silk into the Roman market.']), {
    beats: [{
      from: 1, to: 1, title: 'The *envoy* carried silk',
      show: {
        kind: 'archive', find: 'Silk Road Caravan painting', want: 'art',
        draw: 'A Han envoy unrolling a bolt of silk for Roman merchants in a stone market',
        caption: 'Silk reaches Rome',
      },
    }],
  }, { chapter: 1 });
  assert.deepEqual(out.errors, []);
  assert.equal(out.scenes[0].show.find, 'Silk Road Caravan painting', 'the artwork is still tried first');
  assert.match(out.scenes[0].show.draw, /Han envoy unrolling/, 'and the fallback describes the sentence');
});

test('the archive fallback scene is optional but validated when present', () => {
  const out = assembleImageChapter(sk(['One.']), {
    beats: [{ from: 1, to: 1, title: 'One *thing* here', show: { kind: 'archive', find: 'Silk Road Caravan painting', draw: 'too short' } }],
  }, { chapter: 1 });
  assert.equal(out.errors.length, 0);
  assert.equal(out.scenes[0].show.draw, undefined, 'a 2-word scene is not a scene');
});

// run 48341526634 drew a flat blue schematic with boxes and radiating lines for
// "a network of desert oases, mountain passes and sea lanes linking continents"
test('every drawing prompt forbids diagrams, maps, charts and connecting lines', async () => {
  const { agnesPrompt } = await import('../lib/scene-media.mjs');
  for (const style of ['engraving', 'flat', 'paper']) {
    const p = agnesPrompt('merchants unloading silk in a stone market', style);
    assert.match(p, /no maps/, `${style} forbids maps`);
    assert.match(p, /no diagrams/, `${style} forbids diagrams`);
    assert.match(p, /no connecting lines/, `${style} forbids the schematic look`);
  }
  // the photo prompt keeps only its own negatives (it is not an illustration)
  assert.match(agnesPrompt('a desert at dusk', 'photo'), /no text/);
});
