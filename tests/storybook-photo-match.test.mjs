// P9 (docs/qa/doc-layouts-qa.md, template audit step 5): The Money Rulebook's sentence photos
// come from the writer's per-chapter photo searches, matched to each sentence, and the photo whose
// description matches the search wins (no repeats, no avoided subjects).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { docPresentation, buildStorybookBeats, photoSearchPrompt, validPhotoItems, photoSearchFor } from '../lib/doc-storybook.mjs';
import { rankPhotos } from '../explainer/assets-photos.mjs';

const META = { doc_presentation: { brand: 'MONEY RULEBOOK', photo_searches: true, photo_avoid: ['bitcoin', 'crypto', 'sign'] } };
const CH = {
  title: 'The Envelope Habit',
  text: 'She kept a cash envelope on the kitchen table. Every Friday she counted it twice. The bank statement told a different story. Nobody noticed.',
  photos: ['cash envelope on kitchen table', 'woman reading bank statement', 'hands counting cash', 'bitcoin on desk'],
};
const SCRIPT = { title: 'Six Silent Rules', intro: 'One rule. One habit.', chapters: [CH, { title: 'Two', text: 'A plan beats a mood. You will see why.' }], outro: 'Bye.' };

// ---------------------------------------------------------------- R20: prompt + presentation
test('R20: the prompt asks for photo searches only when the template declares them', () => {
  const p = photoSearchPrompt(docPresentation(META, {}));
  assert.match(p, /"photos"/);
  assert.match(p, /4 to 6 items like \{"for": "pause a purchase", "search": "woman returning item to shelf"\}/);
  assert.match(p, /copied from the sentence the photo illustrates/);
  assert.match(p, /Never signs, symbols, logos, crypto, maps or ideas/);
  assert.equal(photoSearchPrompt(docPresentation({ doc_presentation: { brand: 'X' } }, {})), '');
  assert.equal(photoSearchPrompt(null), '');
});

test('R20/R23: docPresentation carries photoSearches and photoAvoid only when declared', () => {
  const p = docPresentation(META, {});
  assert.equal(p.photoSearches, true);
  assert.deepEqual(p.photoAvoid, ['bitcoin', 'crypto', 'sign']);
  const plain = docPresentation({ doc_presentation: { brand: 'X', photo_searches: 'yes' } }, {});
  assert.equal('photoSearches' in plain, false, 'only a real true opts in');
  assert.equal('photoAvoid' in plain, false);
});

// ---------------------------------------------------------------- R21: one search per slide
test('R21: each sentence slide gets the chapter search closest to its sentence', () => {
  const beats = buildStorybookBeats(SCRIPT, { photoSearches: true, photoAvoid: ['bitcoin'] });
  const ch1 = beats.filter((b) => b.n === 1 && b.layout !== 'chapter');
  assert.equal(ch1[0].photoQuery, 'cash envelope on kitchen table');
  assert.equal(ch1[1].photoQuery, 'hands counting cash', '"counted" matches "counting"');
  assert.equal(ch1[2].photoQuery, 'woman reading bank statement');
  assert.ok(['cash envelope on kitchen table', 'woman reading bank statement', 'hands counting cash'].includes(ch1[3].photoQuery), 'no word in common -> the next search in turn');
  assert.ok(beats.every((b) => b.photoQuery !== 'bitcoin on desk'), 'the avoided search is dropped');
  assert.ok(beats.filter((b) => b.n === 2).every((b) => !('photoQuery' in b)), 'a chapter without searches keeps today\'s search');
});

test('R21: ties rotate, so neighbouring slides with no match differ', () => {
  const ch = { title: 'T', text: 'Alpha one here. Beta two here. Gamma three here.', photos: ['old wooden chair', 'quiet city street', 'warm coffee mug'] };
  const beats = buildStorybookBeats({ title: 'x', intro: 'y.', chapters: [ch], outro: 'z.' }, { photoSearches: true });
  const qs = beats.filter((b) => b.photoQuery).map((b) => b.photoQuery);
  assert.equal(new Set(qs).size, 3);
});

test('R20/R21: a {for, search} item matches its sentence by the quoted words, even when the search shares none', () => {
  const items = validPhotoItems([
    { for: 'pause a purchase', search: 'woman returning item to shelf' },
    { for: 'quiet engine of wealth', search: 'coins growing in glass jar' },
    { for: 'x', search: 'bitcoin on desk' },
    { search: 'a' },
    'hands counting cash',
  ], ['bitcoin']);
  assert.deepEqual(items.map((x) => x.search), ['woman returning item to shelf', 'coins growing in glass jar', 'hands counting cash']);
  assert.equal(photoSearchFor('When you pause a purchase, the impulse fades.', items, 0), 'woman returning item to shelf');
  assert.equal(photoSearchFor('The habit can be the quiet engine of wealth.', items, 0), 'coins growing in glass jar');
  assert.equal(photoSearchFor('She counted the cash twice.', items, 0), 'hands counting cash', 'plain strings still match on their search words');
});

test('R23: without photoSearches the beats carry no photoQuery', () => {
  const a = buildStorybookBeats(SCRIPT, {});
  assert.ok(a.every((b) => !('photoQuery' in b)));
  assert.deepEqual(a, buildStorybookBeats(SCRIPT, { photoSearches: false }));
});

// ---------------------------------------------------------------- R22: the pick
const PX = [
  { id: 1, alt: 'Close-up of a golden bitcoin coin on a desk', width: 4000, height: 6000 },
  { id: 2, alt: 'Pink piggy bank on a blue background', width: 5000, height: 7000 },
  { id: 3, alt: 'Woman counting cash at a kitchen table', width: 2000, height: 3000 },
  { id: 4, alt: 'Cash envelope and receipts on a kitchen table', width: 2000, height: 3000 },
  { id: 5, alt: '', width: 6000, height: 9000 },
];
const textOf = (p) => p.alt;
const idOf = (p) => `pexels:${p.id}`;

test('R22: the closest description wins, the site order breaks ties, resolution is ignored', () => {
  const r = rankPhotos(PX, 'cash envelope on kitchen table', { textOf, idOf });
  assert.deepEqual(r.map((p) => p.id), [4, 3, 1, 2, 5]);
});

test('R22: used and avoided photos are skipped', () => {
  const used = new Set(['pexels:4']);
  const r = rankPhotos(PX, 'cash on kitchen table', { textOf, idOf, used, avoid: ['bitcoin'] });
  assert.deepEqual(r.map((p) => p.id), [3, 2, 5]);
  assert.deepEqual(rankPhotos(PX, 'x', { textOf, idOf, used: new Set(PX.map(idOf)) }), []);
});

test('R22: Pixabay tags are read the same way', () => {
  const hits = [{ id: 9, tags: 'piggy bank, savings, pink' }, { id: 8, tags: 'envelope, cash, money' }];
  const r = rankPhotos(hits, 'cash envelope', { textOf: (h) => h.tags, idOf: (h) => `pixabay:${h.id}` });
  assert.deepEqual(r.map((h) => h.id), [8, 9]);
});

test('R22/R23: fetchPhoto and fetchPhotoPixabay use rankPhotos only when given match options', () => {
  const src = fs.readFileSync(new URL('../explainer/assets-photos.mjs', import.meta.url), 'utf8');
  assert.match(src, /export async function fetchPhoto\(\{ key, query, outPath, orientation = "landscape", match \}\)/);
  assert.match(src, /export async function fetchPhotoPixabay\(\{ key, query, outPath, orientation = "landscape", match \}\)/);
  assert.match(src, /match \? rankPhotos\(photos, query, \{ \.\.\.match, textOf: \(p\) => p\.alt, idOf: \(p\) => `pexels:\$\{p\.id\}` \}\)\[0\] : pickPremium\(photos\)/);
  assert.match(src, /match \? rankPhotos\(hits, query, \{ \.\.\.match, textOf: \(h\) => h\.tags, idOf: \(h\) => `pixabay:\$\{h\.id\}` \}\)\[0\]/);
});

test('yt-deepdive wires photo searches into the prompt, the beats and the photo fetch', () => {
  const src = fs.readFileSync(new URL('../yt-deepdive.mjs', import.meta.url), 'utf8');
  assert.match(src, /photoSearchPrompt\(docPresentation\(docTemplate, b\)\)/);
  assert.match(src, /photoSearches: pres\.photoSearches === true/);
  assert.match(src, /const q = beat\.photoQuery \|\| photoQueryFor\(/);
  assert.match(src, /const photoMatch = pres\.photoSearches \? \{ used: new Set\(\), avoid: pres\.photoAvoid \} : undefined;/);
});
