// docs/qa/review-keeps-chapters-qa.md: the review save keeps each chapter's key_line / footage /
// photos, and the approved resume gives them back in the shape lib/doc-storybook.mjs reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { docPointsOf, docChaptersOf, saveGeneratedScript, storedInputOf } from '../lib/review-seams.mjs';
import { pickHeldLine, buildStorybookBeats } from '../lib/doc-storybook.mjs';

const RICH = {
  title: 'The Bow',
  text: 'Imagine two figures meeting beneath an ancient palace gate. The deeper the bow, the more respect they are showing. Nobody waits for a stranger in a hurry.',
  key_line: 'The deeper the bow, the more respect',
  footage: ['ancient palace gate', 'temple bow ceremony'],
  photos: [
    { for: 'palace gate', search: 'ancient palace gate' },
    { for: 'deeper the bow', search: 'man bowing low' },
    'stranger walking fast',
  ],
};
const PLAIN = { title: 'The Wage', text: 'Chapter two narration. Exactly the stored words here.' };

// a fake store that keeps the record the way pg jsonb would (a JSON round trip)
function fakeStore() {
  const rows = [];
  return {
    rows,
    async saveScript(f) { rows.push({ full_render_input: JSON.parse(JSON.stringify(f.fullRenderInput)) }); return { ok: true, id: `s${rows.length}` }; },
  };
}
async function roundTrip(chapters) {
  const store = fakeStore();
  const saved = await saveGeneratedScript({
    scriptStore: store, channelId: 'quotequarry', kind: 'doc', title: 'T', disclaimers: [],
    script: { hook: 'T', intro: 'Intro.', points: docPointsOf(chapters), closing: 'Bye.', thumbHeadline: 'T' },
  });
  assert.equal(saved.ok, true, saved.error);
  const stored = storedInputOf(store.rows[0]);
  assert.ok(stored, 'the stored record is usable for a resume');
  return { stored, chapters: docChaptersOf(stored.points) };
}

test('R1: key_line, footage and photos survive save -> stored record -> resume rebuild, exactly', async () => {
  const { stored, chapters } = await roundTrip([RICH, PLAIN]);
  assert.deepEqual(stored.points[0], { title: RICH.title, line: RICH.text, key_line: RICH.key_line, footage: RICH.footage, photos: RICH.photos });
  assert.deepEqual(chapters[0], RICH, 'the rebuilt chapter is the writer\'s chapter, field for field');
});

test('R1: after the round trip the video holds the writer\'s line, not the fallback sentence', async () => {
  const { chapters } = await roundTrip([RICH]);
  assert.deepEqual(pickHeldLine(chapters[0]), { text: RICH.key_line, sentence: 1 });
  const { key_line: _k, ...noKey } = RICH;
  assert.notEqual(pickHeldLine(noKey).text, RICH.key_line, 'without the key_line the fallback picks another line (the bug)');
});

test('R1: after the round trip the photo searches and footage are the writer\'s', async () => {
  const { chapters } = await roundTrip([RICH]);
  const beats = buildStorybookBeats({ title: 'T', intro: 'Intro.', chapters, outro: 'Bye.' }, { photoSearches: true, heldLine: true });
  const lines = beats.filter((b) => b.n === 1 && b.layout !== 'chapter');
  assert.deepEqual(lines.map((b) => b.photoQuery), ['ancient palace gate', 'man bowing low', 'stranger walking fast']);
  assert.deepEqual(lines[0].footage, RICH.footage);
});

test('R2: a chapter with no extras is stored as {title, line} and rebuilt as {title, text} — no new keys', async () => {
  const { stored, chapters } = await roundTrip([PLAIN]);
  assert.deepEqual(Object.keys(stored.points[0]), ['title', 'line']);
  assert.deepEqual(stored.points[0], { title: PLAIN.title, line: PLAIN.text });
  assert.deepEqual(Object.keys(chapters[0]), ['title', 'text']);
  assert.deepEqual(chapters[0], { title: PLAIN.title, text: PLAIN.text });
});

test('R2: the mappings keep today\'s fallbacks (missing title, a legacy point with text)', () => {
  assert.deepEqual(docPointsOf([{ text: 'x' }]), [{ title: undefined, line: 'x' }]);
  assert.deepEqual(docPointsOf(undefined), []);
  assert.deepEqual(docChaptersOf([{ text: 'legacy' }, null]), [{ title: '', text: 'legacy' }, { title: '', text: '' }]);
  assert.deepEqual(docChaptersOf('not a list'), []);
});

test('R3: wrong-type extras are dropped and never crash the save', async () => {
  const bad = [
    { ...PLAIN, key_line: 42, footage: 'ancient palace gate', photos: { for: 'a', search: 'b c' } },
    { ...PLAIN, key_line: null, footage: [1, null, { q: 'x' }, ''], photos: [7, null, { for: 3 }, { search: 9 }, ['x']] },
    { ...PLAIN, key_line: '   ', footage: null, photos: null },
  ];
  const { stored, chapters } = await roundTrip(bad);
  for (const p of stored.points) assert.deepEqual(Object.keys(p), ['title', 'line']);
  for (const c of chapters) assert.deepEqual(Object.keys(c), ['title', 'text']);
});

test('R3: a photo item keeps a good search when its "for" is the wrong type', () => {
  const [p] = docPointsOf([{ ...PLAIN, photos: [{ for: 3, search: 'man bowing low' }] }]);
  assert.deepEqual(p.photos, [{ search: 'man bowing low' }]);
});

test('R4: huge strings are dropped and huge lists cut to 12 items — the save does not crash', async () => {
  const huge = 'x'.repeat(100000);
  const many = Array.from({ length: 500 }, (_, i) => `search number ${i}`);
  const { stored, chapters } = await roundTrip([{
    ...PLAIN, key_line: huge, footage: [huge, ...many], photos: [{ for: huge, search: 'man bowing low' }, { search: huge }, ...many],
  }]);
  const p = stored.points[0];
  assert.equal(p.key_line, undefined, 'an over-long key_line is dropped');
  assert.deepEqual(p.footage, many.slice(0, 12), 'over-long items dropped, at most 12 kept');
  assert.deepEqual(p.photos, [{ search: 'man bowing low' }, ...many.slice(0, 11)], 'an over-long "for" is dropped, the item keeps its search');
  assert.deepEqual(chapters[0].footage, p.footage);
  assert.deepEqual(chapters[0].photos, p.photos);
});

test('R5: a photo item keeps only "for" and "search"', () => {
  const [p] = docPointsOf([{ ...PLAIN, photos: [{ for: 'a b', search: 'c d', url: 'http://x', n: 1 }] }]);
  assert.deepEqual(p.photos, [{ for: 'a b', search: 'c d' }]);
});

test('R1: the resume rebuild cleans a stored record the same way (a hand-edited row cannot crash the render)', () => {
  const [c] = docChaptersOf([{ title: 'A', line: 'B.', key_line: ['no'], footage: 'no', photos: [{ search: 'ok search', extra: 1 }] }]);
  assert.deepEqual(c, { title: 'A', text: 'B.', photos: [{ search: 'ok search' }] });
});
