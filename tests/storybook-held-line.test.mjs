// P8 (docs/qa/doc-layouts-qa.md, template audit step 4): one held line per chapter instead of every
// sentence printed as a quote, and stock footage searched from what a camera can film.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  docPresentation, buildStorybookBeats, timeBeats, shotQueriesFor, planShots,
  pickHeldLine, validFootage, heldLinePrompt, HOLD_PAD_MS, CHAPTER_PAD_MS,
} from '../lib/doc-storybook.mjs';
import { avoidHit } from '../explainer/broll-fetch.mjs';

const HELD_META = { doc_presentation: { style: 'landscape-quote', on_screen: 'held-line', footage_avoid: ['laptop', 'router', 'sneakers', 'phone'] } };

const CH = {
  title: 'The Bow',
  text: 'Imagine two figures meeting beneath an ancient palace gate. One bends forward slightly. The deeper the bow, the more respect they are showing. But what happens when you bend too early? If you surrender your posture in daily life, people assume weakness.',
  key_line: 'The deeper the bow, the more respect',
  footage: ['ancient palace gate', 'temple bow ceremony', 'person on laptop'],
};

// ---------------------------------------------------------------- R13: the prompt
test('R13: the prompt asks for key_line and footage only on a held-line template', () => {
  const held = heldLinePrompt(docPresentation(HELD_META, {}));
  assert.match(held, /"key_line"/);
  assert.match(held, /"footage"/);
  assert.match(held, /at most 12 words/);
  assert.match(held, /word for word/);
  assert.match(held, /never screens, phones, computers, offices, brands or logos/i);
  assert.equal(heldLinePrompt(docPresentation({ doc_presentation: { style: 'landscape-quote' } }, {})), '');
  assert.equal(heldLinePrompt(docPresentation(null, {})), '');
});

test('R13/R19: docPresentation carries onScreen and footageAvoid only when declared', () => {
  const p = docPresentation(HELD_META, {});
  assert.equal(p.onScreen, 'held-line');
  assert.deepEqual(p.footageAvoid, ['laptop', 'router', 'sneakers', 'phone']);
  const plain = docPresentation({ doc_presentation: { style: 'landscape-quote', brand: 'X' } }, {});
  assert.equal('onScreen' in plain, false);
  assert.equal('footageAvoid' in plain, false);
  assert.equal('onScreen' in docPresentation({ doc_presentation: { on_screen: 'banner' } }, {}), false, 'only the known mode is read');
});

// ---------------------------------------------------------------- R14: the picker
test('R14: a real key line is used, matched inside its spoken sentence', () => {
  const h = pickHeldLine(CH);
  assert.equal(h.text, 'The deeper the bow, the more respect');
  assert.equal(h.sentence, 2);
  assert.equal(pickHeldLine({ ...CH, key_line: 'the DEEPER the bow the more respect they are showing!' }).sentence, 2, 'case and punctuation are ignored');
});

test('R14: an invented, too-long or too-short key line falls back to the last short sentence', () => {
  const fallback = { text: 'One bends forward slightly.', sentence: 1 };
  // the LAST sentence of 4-12 words, not a question, no digits, not "Imagine": the 11-word closing line
  const last = { text: 'If you surrender your posture in daily life, people assume weakness.', sentence: 4 };
  assert.deepEqual(pickHeldLine({ ...CH, key_line: 'Respect is earned in silence.' }), last, 'not spoken -> fallback');
  assert.deepEqual(pickHeldLine({ ...CH, key_line: 'If you surrender your posture in daily life, people assume weakness and nobody tells you' }), last, 'over 12 words -> fallback');
  assert.deepEqual(pickHeldLine({ ...CH, key_line: 'the bow' }), last, 'under 3 words -> fallback');
  assert.deepEqual(pickHeldLine({ ...CH, key_line: undefined }), last);
  // the question and the "Imagine" opener are never picked
  assert.equal(pickHeldLine({ text: 'Imagine a quiet gate at dawn. Why do we bow to strangers?' }), null);
  assert.notDeepEqual(pickHeldLine({ ...CH, key_line: undefined }), fallback);
});

test('R14: no sentence fits -> no held line', () => {
  assert.equal(pickHeldLine({ text: 'In 1783 a professor gave 12 lectures. Why did he stop? Imagine the empty hall at night tonight.' }), null);
  assert.equal(pickHeldLine({ text: '' }), null);
});

// ---------------------------------------------------------------- R15/R16: beats and timing
const SCRIPT = { title: 'Unshakable Respect', intro: 'True authority is rarely demanded. It is granted.', chapters: [CH, { title: 'Two', text: 'Many codes revolve around age and status. Respect follows the calm person in the room. Nobody noticed.' }], outro: 'Subscribe.' };

test('R15/R16: quiet sentence slides, one held slide per chapter, title-only opening', () => {
  const beats = buildStorybookBeats(SCRIPT, { heldLine: true, footageAvoid: ['laptop'] });
  const hero = beats.find((b) => b.layout === 'hero');
  assert.equal(hero.sub, '', 'R16: no subline');
  assert.equal(hero.headline, 'Unshakable Respect');
  const sent = beats.filter((b) => !['hero', 'chapter', 'end'].includes(b.layout));
  const held = sent.filter((b) => b.hold);
  assert.equal(held.length, 2, 'one held slide per chapter');
  assert.equal(held[0].heldText, 'The deeper the bow, the more respect');
  assert.equal(held[0].text, 'The deeper the bow, the more respect they are showing.', 'the voice still says the whole sentence');
  assert.equal(held[1].heldText, 'Respect follows the calm person in the room.');
  assert.ok(sent.filter((b) => !b.hold).every((b) => b.quiet === true), 'every other sentence slide is quiet');
  assert.ok(held.every((b) => !b.quiet));
  assert.deepEqual(sent.find((b) => b.n === 1).footage, ['ancient palace gate', 'temple bow ceremony'], 'the avoided search is dropped');
});

test('R15: the held slide holds 2.4 s after the voice; at a chapter end the longer pause wins', () => {
  assert.equal(HOLD_PAD_MS, 2400);
  const beats = buildStorybookBeats({ ...SCRIPT, chapters: [{ ...CH, key_line: 'people assume weakness' }] }, { heldLine: true });
  const durs = beats.map((b) => ({ i: b.i, ms: 2000, words: [] }));
  timeBeats(beats, durs, () => null);
  const held = beats.find((b) => b.hold);
  assert.equal(held.ms, 2000 + Math.max(HOLD_PAD_MS, CHAPTER_PAD_MS), 'last sentence of the chapter: max, not sum');
  const mid = buildStorybookBeats(SCRIPT, { heldLine: true });
  timeBeats(mid, mid.map((b) => ({ i: b.i, ms: 2000, words: [] })), () => null);
  assert.equal(mid.find((b) => b.hold).ms, 2000 + HOLD_PAD_MS);
});

test('R19: without heldLine the beats and timing are exactly as before', () => {
  const a = buildStorybookBeats(SCRIPT, {});
  assert.ok(a.every((b) => !('quiet' in b) && !('hold' in b) && !('heldText' in b) && !('footage' in b)));
  assert.equal(a[0].sub, 'True authority is rarely demanded.');
  const b = buildStorybookBeats(SCRIPT, { heldLine: false });
  assert.deepEqual(a, b);
});

// ---------------------------------------------------------------- R17/R18: footage
test('R17: valid footage searches only', () => {
  assert.deepEqual(validFootage(['ancient palace gate', 'temple', 'a b c d e f', 'sneakers on street', 'roman forum 1783', 'x'.repeat(45), 'candle on desk'], ['sneakers']), ['ancient palace gate', 'candle on desk']);
  assert.deepEqual(validFootage('not a list', []), []);
  assert.deepEqual(validFootage(['Old Stone Bridge'], []), ['old stone bridge']);
});

test('R17: a chapter\'s footage searches come first and rotate across its shots; none = today\'s queries', () => {
  const beats = buildStorybookBeats(SCRIPT, { heldLine: true, footageAvoid: ['laptop'] });
  let t = 0;
  for (const b of beats) { b.startMs = t; b.ms = 20000; t += 20000; }
  const shots = planShots(beats, { maxMs: 30000 });
  const ch1 = shots.filter((s) => s.n === 1);
  assert.ok(ch1.length >= 2, 'the test needs two shots in chapter 1');
  const q0 = shotQueriesFor(ch1[0], beats, ['wisdom'], ch1[0].k);
  const q1 = shotQueriesFor(ch1[1], beats, ['wisdom'], ch1[1].k);
  assert.ok(['ancient palace gate', 'temple bow ceremony'].includes(q0[0]));
  assert.notEqual(q0[0], q1[0], 'consecutive shots start on different searches');
  assert.ok(q0.includes('wisdom'), "today's queries still follow");
  const ch2 = shots.find((s) => s.n === 2);
  const plainBeats = buildStorybookBeats(SCRIPT, {});
  t = 0; for (const b of plainBeats) { b.startMs = t; b.ms = 20000; t += 20000; }
  const plainShots = planShots(plainBeats, { maxMs: 30000 });
  const p2 = plainShots.find((s) => s.n === 2);
  assert.deepEqual(shotQueriesFor(ch2, beats, ['wisdom'], ch2.k), shotQueriesFor(p2, plainBeats, ['wisdom'], p2.k), 'no footage -> identical queries');
});

test('R18: avoided words skip a clip by its title or tags, as whole words; untagged clips are kept', () => {
  assert.equal(avoidHit('man using laptop in office', ['laptop']), true);
  assert.equal(avoidHit('wifi, router, internet', ['router']), true);
  assert.equal(avoidHit('ancient laptopia ruins', ['laptop']), false, 'whole words only');
  assert.equal(avoidHit('', ['laptop']), false);
  assert.equal(avoidHit(undefined, ['laptop']), false);
  assert.equal(avoidHit('man using laptop', []), false);
  assert.equal(avoidHit('man using laptop', undefined), false);
});

test('R18: fetchBestBroll filters candidates on the avoid list before choosing', () => {
  const src = fs.readFileSync(new URL('../explainer/broll-fetch.mjs', import.meta.url), 'utf8');
  assert.match(src, /export async function fetchBestBroll\(\{[^}]*\bavoid\b/);
  assert.match(src, /avoidHit\(c\.text, avoid\)/);
  assert.match(src, /all candidates avoided/);
});

// ---------------------------------------------------------------- the renderer
test('R15: the landscape-quote family draws nothing on a quiet slide and the held line on a held one; captions skip a held slide', () => {
  const fam = fs.readFileSync(new URL('../explainer/remotion/families/landscapeQuote.tsx', import.meta.url), 'utf8');
  assert.match(fam, /if \(b\.quiet\) return null;/);
  assert.match(fam, /b\.hold \? b\.heldText/);
  const engine = fs.readFileSync(new URL('../explainer/remotion/longscenes2.tsx', import.meta.url), 'utf8');
  assert.match(engine, /showCaptions && !b\.hold && b\.words && b\.words\.length/);
});

test('yt-deepdive wires the held line into the prompt, the beats and the footage search', () => {
  const src = fs.readFileSync(new URL('../yt-deepdive.mjs', import.meta.url), 'utf8');
  assert.match(src, /heldLinePrompt\(/);
  assert.match(src, /heldLine: pres\.onScreen === 'held-line'/);
  assert.match(src, /avoid: pres\.footageAvoid/);
});
