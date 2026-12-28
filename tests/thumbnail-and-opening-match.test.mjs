// Spec: docs/superpowers/specs/2026-12-26-thumbnail-and-opening-match.md (TH1-TH4, OP1-OP8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fitThumbLines, leftStackThumbOverlay } from '../youtube-engine.mjs';
import { docPresentation, buildStorybookBeats, timeBeats, planShots, planStoryDirectives, heroQueryFor, OPENING_SHOT_MS, BEAT_PAD_MS, CHAPTER_PAD_MS } from '../lib/doc-storybook.mjs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';

const script = {
  title: 'How habits silently drain your willpower',
  intro: 'In 1890, William James studied habit. He warned that small acts turn into tracks. Those tracks run without you. Today we follow one of them.',
  chapters: [
    { title: 'One', text: 'A habit is a path. Walk it daily and it deepens.', key_line: 'Walk it daily and it deepens.', footage: ['worn stone path', 'old man walking'], photos: [{ for: 'small acts', search: 'hand turning key' }] },
    { title: 'Two', text: 'The path can move. Start with one step.', footage: ['candle on wooden desk'] },
  ],
  outro: 'Take one step tonight.',
};
const timed = (beats) => timeBeats(beats, beats.filter((b) => b.text).map((b) => ({ i: b.i, ms: 5000, words: b.text.split(' ').map((w, k) => ({ w, s: k * 0.3, d: 0.25 })) })), () => null);

test('TH2: titles that were cut are whole now; a title that fits is unchanged', () => {
  const cases = {
    'HOW HABITS SILENTLY DRAIN YOUR WILLPOWER': 'HOW HABITS SILENTLY DRAIN YOUR WILLPOWER',
    'WHEN LOVE TURNS TO DOUBT: THE HIDDEN PSYCHOLOGY OF UNCERTAINTY': 'WHEN LOVE TURNS TO DOUBT',
    'THE HIDDEN MECHANICS OF UNSHAKABLE RESPECT': 'THE HIDDEN MECHANICS OF UNSHAKABLE RESPECT',
    'WHY SOLITUDE IS THE SECRET WEAPON OF HIGH PERFORMERS': 'WHY SOLITUDE IS THE SECRET WEAPON OF HIGH PERFORMERS',
    'WHY THE RICH KEEP GETTING RICHER (AND THE MIDDLE CLASS STALLS AGAIN)': 'WHY THE RICH KEEP GETTING RICHER (AND THE MIDDLE CLASS STALLS AGAIN)',
  };
  for (const [raw, whole] of Object.entries(cases)) for (const width of [13, 18]) {
    const { lines } = fitThumbLines(raw, width);
    assert.equal(lines.join(' '), whole, `${width}: ${raw}`);
    assert.ok(lines.length <= 4);
  }
  assert.deepEqual(fitThumbLines('HOW SILENT HABITS GROW REAL WEALTH', 18), { lines: ['HOW SILENT HABITS', 'GROW REAL WEALTH'], shrunk: false });
});

test('TH3/TH4: the blurred layer never carries the accent colour, the small line is upper case', () => {
  const svg = leftStackThumbOverlay({ lines: ['DRAIN YOUR', 'WILLPOWER'], size: 112, accent: '#F5E31C', eyebrow: '', b64: Buffer.from('x'), td: {} });
  for (const t of svg.match(/<text[^>]*url\(#soft\)[\s\S]*?<\/text>/g)) assert.doesNotMatch(t, /F5E31C|tspan/);
  const src = fs.readFileSync(new URL('../youtube-engine.mjs', import.meta.url), 'utf8');
  const center = src.slice(src.indexOf('let size = shrunk'), src.indexOf('// Main renderer'));
  assert.match(center, /translate\(0,10\)">\$\{escapeXml\(line\)\}<\/text>/);
  assert.match(center, /String\(eyebrow\)\.toUpperCase\(\)/);
});

test('TH1/OP1: the two templates declare it; absent or another value adds no key', () => {
  const qq = REGISTRY_META['old-verses-storybook'], mr = REGISTRY_META['red-flags-explained'];
  assert.equal(qq.thumb_design.layout, 'left-stack');
  assert.equal(docPresentation(qq, {}).opening, 'match');
  assert.equal(docPresentation(mr, {}).opening, 'match');
  for (const v of [undefined, '', true, 'on']) assert.ok(!('opening' in docPresentation({ doc_presentation: { opening: v } }, {})));
});

test('OP2/OP3: one beat per intro sentence, every word kept, sentence pauses, then the chapter pause', () => {
  const { beats } = timed(buildStorybookBeats(script, { opening: 'match', hasChapters: false, heldLine: true, quoteOnly: true }));
  const intro = beats.filter((b) => b.opening);
  assert.equal(intro.map((b) => b.text).join(' '), script.intro);
  assert.deepEqual(intro.map((b) => b.layout), ['hero', 'split', 'split', 'split']);
  assert.equal(intro[0].sub, '');
  assert.ok(intro.slice(1).every((b) => b.quiet), 'a held-line template writes no sentence out');
  assert.equal(intro[0].ms, 5000 + BEAT_PAD_MS);
  assert.equal(intro.at(-1).ms, 5000 + CHAPTER_PAD_MS);
  const one = buildStorybookBeats({ ...script, intro: 'Only one line here.' }, { opening: 'match', hasChapters: false });
  assert.equal(one.filter((b) => b.opening).length, 1);
  const none = buildStorybookBeats({ ...script, intro: '' }, { opening: 'match', hasChapters: false });
  assert.equal(none[0].layout, 'hero');
});

test('OP4: a photo template gives the title page and each opening slide a photo search', () => {
  const beats = buildStorybookBeats(script, { opening: 'match', hasChapters: false, photoSearches: true });
  assert.ok(beats.filter((b) => b.opening).every((b) => b.photoQuery === 'hand turning key'));
  assert.ok(beats.filter((b) => b.opening).every((b) => !b.quiet));
});

test('OP5: the opening changes its clip about every 8 s, with the writer\'s searches', () => {
  const { beats } = timed(buildStorybookBeats(script, { opening: 'match', hasChapters: false, heldLine: true }));
  const shots = planShots(beats).filter((s) => beats[s.beats[0]].opening);
  assert.ok(shots.length >= 3);
  assert.ok(shots.slice(1).every((s) => s.ms <= OPENING_SHOT_MS + 3000), shots.map((s) => s.ms).join());
  assert.deepEqual(beats[0].footage, ['worn stone path', 'candle on wooden desk']);
});

test('OP6: whole words only — "drain" is not "ai"', () => {
  assert.equal(heroQueryFor('How habits silently drain your willpower', 'Small acts.', [], 'habits'), 'habits');
  assert.match(heroQueryFor('What AI does next', '', [], 'x'), /data center/);
  assert.match(heroQueryFor('A stoic morning', '', [], 'x'), /roman statue/);
});

test('OP7: a number chip drops the sentence punctuation', () => {
  const b = { words: [{ w: 'In' }, { w: '1890,' }] };
  planStoryDirectives([b]);
  assert.equal(b.pop.text, '1890');
});

test('OP8: without the option the beats are the old ones', () => {
  const old = buildStorybookBeats(script, {});
  assert.equal(old[0].text, script.intro);
  assert.ok(old.every((b) => !('opening' in b)));
});

// ---- second request, same day (TH5, CA1, CA2) ----
test('TH5: only the decks and the quiet documentary ask for a clean photo; searches go from the title to the niche', async () => {
  const { REGISTRY_META: R } = await import('../studio/lib/template-registry.data.js');
  const asking = Object.keys(R).filter((k) => R[k].thumb_design?.photo === 'stock').sort();
  assert.deepEqual(asking, ['editorial-deck', 'editorial-deck-archive', 'editorial-deck-dark', 'editorial-deck-ledger', 'quiet-documentary', 'word-by-word']);
  const { thumbPhotoQueries } = await import('../lib/thumb-photos.mjs');
  assert.deepEqual(thumbPhotoQueries('Why Investor Herding Breaks Valuation Models', { theme: 'Investing', niches: ['value investing'] }), ['investor herding valuation models', 'investor herding investing', 'value investing', 'investing']);
  assert.deepEqual(thumbPhotoQueries('', {}), []);
  // subjects whose plain words find the wrong thing have their own searches; the same words elsewhere do not
  const first = (s) => thumbPhotoQueries(s, {})[0];
  assert.match(first('The AI Chip Shortage Raising Your Laptop Price'), /processor|circuit|microchip/);
  assert.match(first('Who Really Pays the AI Data Center Power Bill?'), /power|electric/);
  assert.match(first("Why OpenAI Burns Billions Every Year"), /server|data center/);
  assert.doesNotMatch(first('The Quiet Power of Blue Chip Stocks'), /power lines|pylon|substation|processor|circuit|microchip/);
  // a named person is never searched; an accusing title never gets a company's app or screen
  assert.ok(!/buffett|warren/.test(thumbPhotoQueries('The Hidden Rules That Made Warren Buffett a Legend', { theme: 'Investing', niches: ['Warren Buffett rules'] }).join(' ').toLowerCase()));
  assert.ok(!/app|trading/.test(thumbPhotoQueries('How Fake Trading Apps Threaten Your Returns', { theme: 'Investing', niches: ['Warren Buffett rules'] }).join(' ').toLowerCase()));
});

test('TH5: different photos, the next site and search when one has none, nothing on failure', async () => {
  const { fetchThumbPhotos } = await import('../lib/thumb-photos.mjs');
  const asked = [];
  let n = 0;
  const some = async (o) => { asked.push(o.query); assert.ok(o.match.avoid.includes('text')); return ++n <= 3 ? { file: o.outPath } : null; };
  const got = await fetchThumbPhotos({ title: 'Family Wealth', kit: { theme: 'Quiet Wealth' }, dir: 'd', n: 3, fetchers: [async () => null, some] });
  assert.equal(new Set(got).size, 3);
  assert.ok(new Set(asked).size >= 2);
  let avoid = [];
  await fetchThumbPhotos({ title: 'Fake Apps', dir: 'd', n: 1, fetchers: [async (o) => { avoid = o.match.avoid; return { file: o.outPath }; }] });
  assert.ok(avoid.includes('phone') && avoid.includes('app') && avoid.includes('text'));
  assert.deepEqual(await fetchThumbPhotos({ title: 'Family Wealth', dir: 'd', n: 2, fetchers: [async () => { throw new Error('x'); }] }), []);
});

test('CA1: the ink captions key exists only for the template that asks, in the document too', async () => {
  const { REGISTRY_META: R } = await import('../studio/lib/template-registry.data.js');
  const S = await import('../lib/doc-storybook.mjs');
  assert.deepEqual(Object.keys(R).filter((k) => R[k].doc_presentation?.caption_style), ['red-flags-explained']);
  const doc = (tid) => S.buildStorybookDoc({ title: 'T', presentation: S.docPresentation(R[tid], { label: 'X' }), beats: [], totalMs: 1 });
  assert.equal(doc('red-flags-explained').captionStyle, 'ink');
  assert.ok(!('captionStyle' in doc('old-verses-storybook')));
});
