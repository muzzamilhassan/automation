// P7 R9–R11 (docs/qa/doc-layouts-qa.md, 2026-12-16): storybook slides show the WHOLE spoken
// sentence — the font shrinks to keep the layout's designed text area, instead of "…it was a…".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fitSentence } from '../explainer/remotion/fit-text.mjs';

const LONG = 'The habit that kept a young couple afloat wasn\'t a fancy investment strategy; it was a simple envelope of cash for every bill.'; // 125 chars

test('R11: text within the old limit renders exactly as before', () => {
  assert.deepEqual(fitSentence('Short line.', { base: 66, limit: 88 }), { text: 'Short line.', size: 66 });
  const at = 'x'.repeat(88);
  assert.deepEqual(fitSentence(at, { base: 66, limit: 88 }), { text: at, size: 66 });
});

test('R9: a longer sentence is shown WHOLE, smaller, keeping the designed area', () => {
  const r = fitSentence(LONG, { base: 66, limit: 88 });
  assert.equal(r.text, LONG, 'never "…it was a…"');
  assert.equal(r.size, Math.round(66 * Math.sqrt(88 / LONG.length)));
  assert.ok(r.size < 66 && r.size >= 40);
  const longer = fitSentence(LONG + ' ' + LONG.slice(0, 60), { base: 66, limit: 88 });
  assert.ok(longer.size < r.size, 'longer text, smaller size');
});

test('R9/R10: never below the 40 px floor; only text past the floor capacity is shortened', () => {
  const cap = Math.floor(88 * (66 / 40) ** 2); // ≈ 239 chars
  const atCap = ('word '.repeat(60)).slice(0, cap).trim();
  const r = fitSentence(atCap, { base: 66, limit: 88 });
  assert.equal(r.text, atCap);
  assert.equal(r.size, 40);
  const huge = fitSentence('word '.repeat(100).trim(), { base: 66, limit: 88 });
  assert.equal(huge.size, 40);
  assert.ok(huge.text.length <= cap && huge.text.endsWith('…'), 'the safety cut stays at a word boundary');
});

test('the storybook renderer uses fitSentence for every sentence layout (no fixed cut left)', () => {
  const src = fs.readFileSync('explainer/remotion/longscenes2.tsx', 'utf8');
  assert.match(src, /import \{ fitSentence \} from "\.\/fit-text\.mjs"/);
  assert.doesNotMatch(src, /<Headline text=\{fitText\(/, 'no headline is cut to a fixed length any more');
  for (const layout of ['HeroLayout', 'SplitLayout', 'ProcessLayout', 'VersusLayout', 'TimelineLayout', 'MapLayout', 'TerminalLayout']) {
    // up to the next top-level declaration (a layout can hold inner helpers that end in "};")
    const start = src.indexOf(`const ${layout}`);
    const body = src.slice(start, src.indexOf('\nconst ', start + 10));
    assert.match(body, /fitSentence\(|<FitHeadline /, `${layout} fits the whole sentence`);
  }
});
