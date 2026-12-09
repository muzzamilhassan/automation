import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  contentWords, narrationRelevance, labelText, labelLines,
  annotationOf, annotationsFor, stepped, ANNOTATE_KINDS, dedupeLabels,
} from '../lib/scene-vox.mjs';

// The owner's complaint of 2026-12-08, in his words: "the images you are picks its
// zero% not relateve with that words which carry on that time". These tests pin the
// two answers — a relevance gate, and annotations that point at the detail.

test('contentWords: the words worth matching, plurals folded, stop words gone', () => {
  assert.deepEqual(contentWords('The caravans carried silk to Rome'), ['caravan', 'carried', 'silk', 'rome']);
  assert.deepEqual(contentWords('He was the emperor of China'), ['emperor', 'china']);
  assert.deepEqual(contentWords(''), []);
});

test('narrationRelevance: a picture of the thing being said passes', () => {
  // the beat is about silk; a file called "Silk production in ancient China" is about silk
  const r = narrationRelevance('Silk production in ancient China, engraving', ['Silk begins in China, and for a very long time only in China.']);
  assert.equal(r.ok, true);
  assert.ok(r.shared.includes('silk'));
});

test('narrationRelevance: an unrelated picture is refused — the exact bug reported', () => {
  // the beat is about the emperor sending an envoy; a travel photo of a gate is not that
  assert.equal(narrationRelevance('Yumen Pass gate, photograph 2008', ['The emperor sent his envoy west with a decree.']).ok, false);
  // a stamp of a Han emperor is not a picture of a caravan
  assert.equal(narrationRelevance('Han dynasty postage stamp', ['Silk caravans crossed the desert at night.']).ok, false);
});

test('narrationRelevance: a dense beat needs two shared words, not one', () => {
  const dense = 'The emperor of Han sent an envoy west to find allies against the raiders of the steppe and bring back horses';
  assert.equal(narrationRelevance('A horse', [dense]).ok, false, 'one word is not enough in a dense beat');
});

test('narrationRelevance: a beat with no content words is never blocked', () => {
  assert.equal(narrationRelevance('anything at all', ['It was.']).ok, true);
});

test('labelText: a label is two to six words, never a sentence', () => {
  assert.equal(labelText('SILK IS MONEY'), 'SILK IS MONEY');
  assert.equal(labelText('Ten years'), 'Ten years', 'the renderer uppercases it');
  assert.equal(labelText('Silk'), null, 'one word is not a label');
  assert.equal(labelText('the silk road was not one road at all in any period'), null, 'too long');
  assert.equal(labelText('He walked the whole road.'), null, 'a sentence, not a label');
  assert.equal(labelText(''), null);
});

test('labelLines: a slash sets the label on two lines', () => {
  assert.deepEqual(labelLines('SILK / IS MONEY'), ['SILK', 'IS MONEY']);
  assert.deepEqual(labelLines('TEN YEARS'), ['TEN YEARS']);
});

test('annotationOf: positions are clamped into the frame, junk is refused', () => {
  assert.deepEqual(annotationOf(null), null);
  assert.deepEqual(annotationOf({ kind: 'sparkle', x: 0.5, y: 0.5 }), null, 'an unknown kind is refused');
  const arrow = annotationOf({ kind: 'arrow', x: -2, y: 5, x2: 0.4, y2: 0.3, text: 'the envoy' });
  assert.equal(arrow.x, 0, 'clamped low');
  assert.equal(arrow.y, 1, 'clamped high');
  assert.equal(arrow.x2, 0.4);
  assert.equal(arrow.text, 'the envoy');
  const circle = annotationOf({ kind: 'circle', x: 0.3, y: 0.4, r: 9 });
  assert.equal(circle.r, 0.45, 'the radius is capped');
});

test('annotationsFor: never more than two on screen', () => {
  const show = { annotate: [
    { kind: 'pin', x: 0.2, y: 0.2 }, { kind: 'circle', x: 0.5, y: 0.5 },
    { kind: 'arrow', x: 0.1, y: 0.1, x2: 0.8, y2: 0.8 },
  ] };
  assert.equal(annotationsFor(show).length, 2);
  assert.deepEqual(annotationsFor({}), []);
});

test('every annotation kind the guide names is supported', () => {
  assert.deepEqual(ANNOTATE_KINDS, ['arrow', 'circle', 'pin', 'underline', 'bracket']);
});

test('stepped: graphics step at 12 fps inside a 30 fps cut', () => {
  // 30 fps, 12 fps step => each position holds 2.5 frames; the clock must not move every frame
  const a = stepped(0, 30), b = stepped(33, 30), c = stepped(84, 30);
  assert.equal(a, 0);
  assert.equal(b, 0, 'the second frame is still the first step');
  assert.ok(c > 0, 'by the third frame it has stepped');
  // it must be monotonic and never finer than the video's own frames
  for (let ms = 0; ms < 600; ms += 10) assert.ok(stepped(ms + 10, 30) >= stepped(ms, 30));
});

// run 48341526634 held "WEB OF TRAILS" over five beats in a row
test('dedupeLabels: the same label never repeats within three beats', () => {
  const scenes = [
    { show: { label: 'WEB OF TRAILS' } },
    { show: { label: 'web of trails' } },
    { show: { label: 'Web  of  Trails' } },
    { show: { label: 'A DIFFERENT ONE' } },
    { show: { label: 'WEB OF TRAILS' } },
  ];
  const dropped = dedupeLabels(scenes);
  assert.equal(dropped, 3, 'the three repeats are dropped');
  assert.deepEqual(scenes.map((s) => s.show.label), ['WEB OF TRAILS', undefined, undefined, 'A DIFFERENT ONE', undefined]);
});

test('dedupeLabels: a label may return after three quiet beats', () => {
  const scenes = [
    { show: { label: 'TEN YEARS' } },
    { show: { label: 'SILK MONEY' } },
    { show: { label: 'NO ROAD' } },
    { show: { label: 'THE PRIZE' } },
    { show: { label: 'TEN YEARS' } },
  ];
  dedupeLabels(scenes);
  assert.equal(scenes[4].show.label, 'TEN YEARS', 'four beats later it is allowed again');
});

test('dedupeLabels: a beat with no show or no label is untouched', () => {
  const scenes = [{}, { show: {} }, { show: { label: '' } }, { show: { label: 'ONE THING' } }];
  assert.equal(dedupeLabels(scenes), 0, 'nothing to dedupe');
  assert.equal(scenes[3].show.label, 'ONE THING');
});
