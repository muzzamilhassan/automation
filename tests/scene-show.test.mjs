// The mixed documentary (issue #128, 2026-12-05): what fills the screen for a beat —
// an old picture, a drawing, a paper card, a chart or a moving clip — and the rule
// that something visibly changes at least every two seconds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SHOW_KINDS, showOf, sameKindRun, rotateDrawStyles, mediaNeeds, motionGaps, fallbackCard, spokenNumbers,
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
