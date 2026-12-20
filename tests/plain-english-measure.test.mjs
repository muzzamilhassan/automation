// L1 measuring tool — the VOA story cut (spec P6, P8): calibration must measure the story, not the vocabulary list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { voaStory } from '../scripts/plain-english-measure.mjs';

const para = (s) => `<p>${s}</p>`;
const html = [
  para('Pearl Buck grew up in China with her parents, who worked there for many years before the war began.'),
  para('She wrote many books about the lives of farmers, and her most famous novel won a big prize in 1932.'),
  para('I’m Andrew Smith.'),
  para('Andrew Smith wrote this story for VOA Learning English based on reports from the archive.'),
  '<p>_____________________________________________________</p><h2 class="wsw__h2">Words in This Story</h2>',
  para('<strong>novel</strong> <em>– n.</em> an invented narrative that is usually complex and deals with the human experience'),
].join('\n');

test('P8 voaStory keeps the story and drops the vocabulary list, the sign-off and the credit line', () => {
  const s = voaStory(html);
  assert.match(s, /Pearl Buck grew up in China/);
  assert.match(s, /most famous novel won a big prize/);
  assert.doesNotMatch(s, /invented narrative/);
  assert.doesNotMatch(s, /Andrew Smith/);
});
