// The mixed documentary (issue #128, 2026-12-05): what fills the screen for a beat —
// an old picture, a drawing, a paper card, a chart or a moving clip — and the rule
// that something visibly changes at least every two seconds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SHOW_KINDS, showOf, sameKindRun, rotateDrawStyles, mediaNeeds, motionGaps, fallbackCard, spokenNumbers,
  pictureShots, restlessMoves, saidAt, CHANGE_MS,
} from '../lib/scene-show.mjs';

const S = ['In October 1347 a ship from Caffa reached Messina.', 'Sailors were already dying at their ropes.'];

test('showOf: every scene kind is normalised, text is cleaned and asterisks are removed', () => {
  const a = showOf({ kind: 'archive', find: '  Triumph of  Death   fresco ', caption: '*Death* takes everyone' }, S);
  assert.deepEqual(a, { kind: 'archive', find: 'Triumph of Death fresco', caption: 'Death takes everyone' });
  const d = showOf({ kind: 'draw', draw: 'sailors dying at the ropes of a medieval ship', style: 'paper', caption: 'Weeks at sea' }, S);
  assert.equal(d.kind, 'draw'); assert.equal(d.style, 'paper'); assert.equal(d.draw, 'sailors dying at the ropes of a medieval ship');
  const p = showOf({ kind: 'paper', title: 'One *ship* was enough', lines: ['From Caffa', 'To Messina'], number: '1347' }, S);
  assert.deepEqual(p, { kind: 'paper', title: 'One ship was enough', lines: ['From Caffa', 'To Messina'], number: '1347' });
  const g = showOf({ kind: 'graphic', steps: ['Caffa', 'Messina', 'Europe'] }, S);
  assert.deepEqual(g, { kind: 'graphic', steps: ['Caffa', 'Messina', 'Europe'] });
  const c = showOf({ kind: 'clip', find: 'ocean storm', caption: 'The sea crossing' }, S);
  assert.deepEqual(c, { kind: 'clip', find: 'ocean storm', caption: 'The sea crossing' });
});

test('showOf: an unknown or empty block is nothing (the beat stays a map beat)', () => {
  assert.equal(showOf(null, S), null);
  assert.equal(showOf({ kind: 'hologram' }, S), null);
  assert.equal(showOf({ kind: 'archive' }, S), null); // nothing to look for
  assert.equal(showOf({ kind: 'draw', caption: 'A ship' }, S), null); // nothing to draw
  assert.equal(showOf({ kind: 'clip' }, S), null);
  assert.equal(showOf({ kind: 'graphic', steps: ['Caffa'] }, S), null); // one step is not a flow
  assert.ok(SHOW_KINDS.length === 5);
});

test('showOf: a number nobody said never reaches the screen', () => {
  const p = showOf({ kind: 'paper', title: 'The toll', lines: ['9,000 dead in Messina', 'Sailors died at their ropes'], number: '4,000 miles' }, S);
  assert.deepEqual(p.lines, ['Sailors died at their ropes'], 'the line with 9,000 is dropped');
  assert.equal(p.number, undefined, '4,000 miles is not said');
  // the same number spelled out in the narration may be written as a digit
  const q = showOf({ kind: 'paper', title: 'The fleet', number: '3 ships' }, ['Three ships were lost at sea.']);
  assert.equal(q.number, '3 ships');
  const g = showOf({ kind: 'graphic', bars: [{ label: 'Ships', value: 3, unit: 'ships' }, { label: 'Dead', value: 9000, unit: 'dead' }, { label: 'Towns', value: 2, unit: 'towns' }] }, ['Three ships and two towns were lost.']);
  assert.deepEqual(g.bars.map((b) => b.label), ['Ships', 'Towns']);
  assert.equal(showOf({ kind: 'graphic', bars: [{ label: 'Ships', value: 3, unit: 'ships' }, { label: 'Dead', value: 9000, unit: 'dead' }] }, ['Three ships were lost.']), null, 'one bar left is not a comparison');
});

test('showOf: lengths are capped — a caption is a caption, not a paragraph', () => {
  const c = showOf({ kind: 'archive', find: 'Triumph of Death', caption: 'This caption goes on and on and on and on and on and on and it is far too long to sit under a picture' }, S);
  assert.equal(c.caption, undefined);
  assert.equal(showOf({ kind: 'archive', find: 'a b c d e f g h i j k l m n o p q r s t', caption: 'x' }, S), null, 'a search text of 20 words is not a search');
  assert.ok(showOf({ kind: 'archive', find: 'a b c d e f g h', caption: 'x' }, S), 'eight words is the limit');
  const d = showOf({ kind: 'draw', draw: 'a', style: 'flat' }, S);
  assert.equal(d, null, 'one word is not a scene to draw');
  const p = showOf({ kind: 'paper', lines: ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'] }, S);
  assert.ok(p.lines.length <= 3);
});

test('sameKindRun: three beats in a row with the same non-map kind are reported once', () => {
  const sc = (kind) => ({ show: kind ? { kind } : null });
  assert.equal(sameKindRun([sc('archive'), sc('draw'), sc('archive')]), -1);
  assert.equal(sameKindRun([sc('archive'), sc('archive'), sc(null), sc('archive')]), -1);
  assert.equal(sameKindRun([sc('archive'), sc('archive'), sc('archive')]), 0);
  assert.equal(sameKindRun([sc('paper'), sc('paper'), sc('paper'), sc('clip')]), 0);
});

test('rotateDrawStyles: drawings without a style cycle through the three styles', () => {
  const scenes = [{ show: { kind: 'draw' } }, { show: { kind: 'draw', style: 'flat' } }, { show: { kind: 'draw' } }, { show: { kind: 'draw' } }, { show: { kind: 'archive' } }, {}];
  rotateDrawStyles(scenes);
  assert.deepEqual(scenes.map((s) => s.show && s.show.style), ['engraving', 'flat', 'paper', 'engraving', undefined, undefined]);
});

test('mediaNeeds + fallbackCard: what has to be fetched, and what a beat shows when nothing was found', () => {
  const scenes = [{ show: { kind: 'archive', find: 'Triumph of Death', caption: 'Death takes everyone' } }, { show: { kind: 'paper', title: 'The toll' } }, {}, { show: { kind: 'clip', find: 'ocean storm', caption: 'The crossing' } }];
  assert.deepEqual(mediaNeeds(scenes), [0, 3]);
  assert.deepEqual(fallbackCard(scenes[0], 'Death *takes* all'), { title: 'Death takes all', caption: 'Death takes everyone' });
  assert.deepEqual(fallbackCard({}, 'A quiet *year*'), { title: 'A quiet year', caption: '' });
});

test('motionGaps: spoken words, cues and beat starts are events; a picture beats itself counts as always moving', () => {
  const lines = [
    { startMs: 0, words: [{ w: 'In', t0: 200, t1: 400 }, { w: 'October', t0: 400, t1: 900 }, { w: '1347', t0: 900, t1: 1500 }] },
    { startMs: 1600, words: [{ w: 'a', t0: 0, t1: 200 }, { w: 'ship', t0: 200, t1: 800 }] }, // word times are relative to their line
  ];
  const scenes = [{ startMs: 0, endMs: 2000 }, { startMs: 2000, endMs: 6000, show: { kind: 'archive' } }];
  const cues = [{ t: 400, do: 'place' }];
  const ok = motionGaps({ scenes, cues, lines, totalMs: 6000 });
  assert.equal(ok.maxGapMs, 700, 'scene 1: from the word "1347" (900) to the word "a" (1600); then the picture covers the rest');
  // a silent map with one cue and nothing else for 5 seconds
  const still = motionGaps({ scenes: [{ startMs: 0, endMs: 9000 }], cues: [{ t: 1000, do: 'place' }], lines: [{ startMs: 0, words: [{ w: 'Silence', t0: 200, t1: 1000 }] }], totalMs: 9000 });
  assert.equal(still.maxGapMs, 8000);
  assert.deepEqual(still.gaps.map((g) => [g.from, g.to]), [[1000, 9000]]);
});

test('spokenNumbers: a paper note learns the word its number is said on — never a "0" long before', () => {
  const lines = [ // word times are relative to their line
    { startMs: 30000, ms: 3000, words: [{ w: 'Two', t0: 100, t1: 350 }, { w: 'empires', t0: 350, t1: 900 }] },
    { startMs: 33000, ms: 4000, words: [{ w: 'Between', t0: 50, t1: 300 }, { w: 'them', t0: 300, t1: 500 }, { w: 'lay', t0: 500, t1: 700 }, { w: 'four', t0: 1020, t1: 1250 }, { w: 'thousand', t0: 1250, t1: 1750 }, { w: 'miles', t0: 1750, t1: 2100 }] },
    { startMs: 37000, ms: 2000, words: [{ w: 'Few', t0: 100, t1: 300 }, { w: 'travellers', t0: 300, t1: 1000 }] },
  ];
  const scenes = [
    { startMs: 30000, endMs: 33000, show: { kind: 'paper', title: 'Two empires', number: '2 empires' } },
    { startMs: 33000, endMs: 37000, show: { kind: 'paper', title: 'The road', number: '4,000 miles' } },
    { startMs: 37000, endMs: 39000, show: { kind: 'paper', title: 'The cost', number: '75 percent' } }, // said by nobody
    { startMs: 39000, endMs: 41000, show: { kind: 'paper', title: 'A note', lines: ['No number here'] } },
    { startMs: 41000, endMs: 43000 },
    { startMs: 43000, endMs: 45000, show: { kind: 'archive', caption: 'A picture', number: '12' } },
  ];
  assert.equal(spokenNumbers(scenes, lines), scenes);
  assert.deepEqual(scenes.map((s) => s.numAt), [30100, 33000 + 1020, null, undefined, undefined, null], 'only paper notes with a number get a time; the words of the next note are not borrowed');
});

// THE OWNER'S RULE (6 Dec 2026): nothing on the screen stays the same longer than two seconds
test('pictureShots: a picture beat changes every two seconds — a new picture about every six, in between the camera closer to a detail', () => {
  const scenes = [
    { startMs: 0, endMs: 18000, show: { kind: 'archive' } }, // the engraving that stayed 18 seconds in the first sample
    { startMs: 18000, endMs: 21000, show: { kind: 'draw' } },
    { startMs: 21000, endMs: 40000, show: { kind: 'clip' } }, // footage moves by itself
    { startMs: 40000, endMs: 60000 },                        // a map beat
  ];
  assert.equal(pictureShots(scenes), scenes);
  const s = scenes[0].show.shots;
  assert.deepEqual(s.map((x) => x.at), [0, 2000, 4000, 6000, 8000, 10000, 12000, 14000, 16000]);
  assert.deepEqual(s.map((x) => x.pic), [0, 0, 0, 1, 1, 1, 2, 2, 2], 'three pictures, six seconds each');
  assert.deepEqual(s.map((x) => x.punch), [0, 1, 2, 0, 1, 2, 0, 1, 2], 'whole picture, closer to a detail, another detail');
  for (let i = 1; i < s.length; i++) assert.ok(s[i].at - s[i - 1].at <= CHANGE_MS, 'never more than two seconds between two changes');
  assert.ok(scenes[0].endMs - s[s.length - 1].at <= CHANGE_MS + 400, 'and no still tail before the next beat');
  assert.deepEqual(scenes[1].show.shots, [{ at: 0, pic: 0, punch: 0 }, { at: 2000, pic: 0, punch: 1 }], 'a short beat: one picture, one jump closer');
  assert.equal(scenes[2].show.shots, undefined);
  assert.equal(scenes[3].show, undefined);
  assert.deepEqual(pictureShots([{ startMs: 0, endMs: 24000, show: { kind: 'draw' } }])[0].show.shots.map((x) => x.pic), [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3], '24 seconds: four pictures, six seconds each');
});

test('saidAt: when the narration of a beat first says a word of a text', () => {
  const lines = [ // word times are relative to their line
    { startMs: 1000, words: [{ w: 'A', t0: 0, t1: 100 }, { w: 'plague', t0: 100, t1: 600 }, { w: 'reached', t0: 600, t1: 900 }, { w: 'Messina', t0: 900, t1: 1500 }] },
    { startMs: 4000, words: [{ w: 'Ships', t0: 0, t1: 400 }, { w: 'sailed', t0: 400, t1: 900 }] },
  ];
  const sc = { startMs: 900, endMs: 4000 };
  assert.equal(saidAt(sc, lines, 'A plague in Messina'), 1100, 'the first of its words that is said');
  assert.equal(saidAt(sc, lines, 'Messina'), 1900);
  assert.equal(saidAt(sc, lines, 'sailed on'), null, 'said by the next beat: not borrowed');
  assert.equal(saidAt(sc, lines, 'an of it'), null, 'no word long enough to look for');
  assert.equal(saidAt(sc, [{ startMs: 1000 }], 'plague'), null, 'no word times');
});

test('restlessMoves: every beat changes at least every two seconds — a map looks somewhere else, a note moves its light on, a chart its bar', () => {
  const scenes = [
    { startMs: 0, endMs: 10000 }, // a quiet map beat: one pin at 1 s, then nothing
    { startMs: 10000, endMs: 16000, show: { kind: 'paper', title: 'The toll', lines: ['Nine in ten died'], number: '9 in 10' }, numAt: 12900 },
    { startMs: 16000, endMs: 26000, show: { kind: 'graphic', bars: [{ label: 'Before', value: 4 }, { label: 'After', value: 9 }] } },
    { startMs: 26000, endMs: 36000, show: { kind: 'clip', ready: { source: 'stock', file: 'a.mp4' } } },
    { startMs: 36000, endMs: 54000, show: { kind: 'draw', ready: { file: 'a.png' }, shots: [{ at: 0, pic: 0, punch: 0 }, { at: 2000, pic: 0, punch: 1 }, { at: 4000, pic: 1, punch: 0 }] } },
  ];
  const cues = [{ t: 1000, scene: 0, do: 'place', id: 'messina' }];
  const lines = [{ startMs: 16000, words: [{ w: 'Before', t0: 0, t1: 300 }, { w: 'the', t0: 300, t1: 500 }, { w: 'plague', t0: 500, t1: 1000 }, { w: 'came', t0: 1000, t1: 1500 }, { w: 'after', t0: 9000, t1: 9500 }] }];
  const out = restlessMoves(scenes, cues, lines, { totalMs: 54000 });
  assert.deepEqual(scenes[0].moves, [3000, 5000, 7000, 9000], 'the map: a move two seconds after the pin, then every two seconds');
  assert.deepEqual(scenes[1].moves, [12520, 14900], 'the note: its line arrives at 0.5 s and its number at 2.9 s; between and after, the light moves on');
  assert.deepEqual(scenes[2].moves, [18000, 20000, 22000, 24000], 'the bars arrive on their words (0 s and 9 s): a move every two seconds in between');
  assert.equal(scenes[3].moves, undefined, 'real footage never stands still');
  assert.deepEqual(scenes[4].moves, [42000, 44000, 46000, 48000, 50000, 52000], 'a beat whose second picture is missing: its changes become camera jumps, then a jump every two seconds');
  assert.deepEqual(scenes[4].show.shots, [{ at: 0, pic: 0, punch: 0 }, { at: 2000, pic: 0, punch: 1 }, { at: 4000, pic: 0, punch: 2 }], 'a change to a picture that is not there becomes the next camera jump');
  assert.deepEqual(out, { maxGapMs: 2000, gaps: [] }, 'the longest moment without a change in the whole video is two seconds');
});

test('restlessMoves: a step chart is not left to its travelling dot — the light moves from box to box', () => {
  const scenes = [
    { startMs: 0, endMs: 14000, show: { kind: 'graphic', steps: ['capture', 'travel', 'return'] } }, // the boxes are said at 0.3 s, 3.6 s and 6.2 s
    { startMs: 14000, endMs: 20000, show: { kind: 'graphic', steps: ['A', 'B'] } },                    // nobody says them: one after another
  ];
  const lines = [{ startMs: 0, words: [{ w: 'They', t0: 0, t1: 200 }, { w: 'capture', t0: 300, t1: 800 }, { w: 'the', t0: 800, t1: 1100 }, { w: 'horses', t0: 1100, t1: 1800 }, { w: 'travel', t0: 3600, t1: 4200 }, { w: 'home', t0: 4200, t1: 4800 }, { w: 'return', t0: 6200, t1: 6800 }, { w: 'by', t0: 13000, t1: 13400 }] }];
  const out = restlessMoves(scenes, [], lines, { totalMs: 20000 });
  assert.deepEqual(scenes[0].moves, [2300, 5600, 8200, 10200, 12200], 'a move two seconds after each box, then every two seconds until the beat ends');
  assert.deepEqual(scenes[1].moves, [17600, 19600], 'boxes nobody says arrive one after another (0.6 s and 1.6 s into the beat): a move from 3.6 s');
  assert.ok(out.maxGapMs <= 2000, `longest moment without a change ${out.maxGapMs} ms`);
});

test('restlessMoves: a moment that really is still longer than two seconds is reported, never hidden', () => {
  // a short note (2.7 s) with one line: the next change would fall where the next panel already enters
  const scenes = [{ startMs: 0, endMs: 2700, show: { kind: 'paper', title: 'Short', lines: ['One line'] } }];
  const out = restlessMoves(scenes, [], [], { totalMs: 2700 });
  assert.deepEqual(scenes[0].moves, undefined);
  assert.deepEqual(out.gaps, [{ from: 520, to: 2700 }]);
  assert.equal(out.maxGapMs, 2180);
});
