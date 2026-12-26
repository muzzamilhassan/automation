// D4 (docs/superpowers/specs/2026-12-23-qq-quote-only.md, docs/qa/qq-quote-only-qa.md): a template option
// doc_presentation.text_cards = "quote_only" — the picture shows only the quote / one key line per chapter, never
// the running narration (no burned word-by-word captions). The YouTube caption track is untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  docPresentation, buildStorybookBeats, timeBeats, buildStorybookDoc, heldLinePrompt, heldAttribution, srtFromBeats,
} from '../lib/doc-storybook.mjs';
import { docBurnsCaptions, templateBurnsCaptions } from '../lib/clipper.mjs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const SCRIPT = JSON.parse(read('./fixtures/qq-quote-only-script.json'));
const QUOTE_META = { story_structure: { doc_render: 'storybook' }, doc_presentation: { style: 'landscape-quote', text_cards: 'quote_only' } };
const HELD_META = { story_structure: { doc_render: 'storybook' }, doc_presentation: { style: 'landscape-quote', on_screen: 'held-line' } };

// the same options yt-deepdive renderStorybookVisuals passes
const beatsFor = (pres, script = SCRIPT) => buildStorybookBeats(script, {
  followLine: `Follow ${pres.brand} for more.`, docLayouts: pres.docLayouts, hasChapters: true,
  heldLine: pres.onScreen === 'held-line', quoteOnly: pres.textCards === 'quote_only', footageAvoid: pres.footageAvoid,
  photoSearches: pres.photoSearches === true, photoAvoid: pres.photoAvoid,
});
const fakeDurs = (beats) => beats.map((b) => ({ i: b.i, ms: 1000 + 300 * String(b.text || '').split(/\s+/).length, words: String(b.text || '').split(/\s+/).filter(Boolean).map((w, k) => ({ w, s: k * 0.3, d: 0.28 })) }));

// ---------------------------------------------------------------- Q1
test('Q1: text_cards quote_only turns on quote-only and the held line; absent or any other value adds neither key', () => {
  const p = docPresentation(QUOTE_META, {});
  assert.equal(p.textCards, 'quote_only');
  assert.equal(p.onScreen, 'held-line');
  for (const v of [undefined, '', 'all', 'quote-only', true]) {
    const q = docPresentation({ doc_presentation: { style: 'landscape-quote', text_cards: v } }, {});
    assert.equal('textCards' in q, false, String(v));
    assert.equal('onScreen' in q, false, String(v));
  }
  assert.equal('textCards' in docPresentation(HELD_META, {}), false, 'held-line alone is not quote-only');
});

// ---------------------------------------------------------------- Q2
test('Q2: with quote-only no sentence is written out — quiet slides, one held line per chapter, title-only opening', () => {
  const beats = beatsFor(docPresentation(QUOTE_META, { label: 'Old Verses' }));
  const hero = beats.find((b) => b.layout === 'hero');
  assert.equal(hero.headline, SCRIPT.title);
  assert.equal(hero.sub, '');
  const sent = beats.filter((b) => !['hero', 'chapter', 'end'].includes(b.layout));
  assert.ok(sent.length >= 12);
  assert.ok(sent.every((b) => b.quiet === true || b.hold === true), 'every sentence slide is quiet or held');
  const held = sent.filter((b) => b.hold);
  assert.equal(held.length, SCRIPT.chapters.length, 'one held line per chapter');
  for (const b of held) assert.ok(b.heldText.split(/\s+/).length <= 12, b.heldText);
  assert.deepEqual(held.map((b) => b.heldText), SCRIPT.chapters.map((c) => c.key_line));
});

// ---------------------------------------------------------------- Q3
test('Q3: quote-only asks the writer to use a quoted person\'s words as the key line; held-line alone gets today\'s prompt', () => {
  const held = heldLinePrompt(docPresentation(HELD_META, {}));
  const quote = heldLinePrompt(docPresentation(QUOTE_META, {}));
  assert.ok(quote.startsWith(held), 'the held-line prompt is kept word for word');
  const extra = quote.slice(held.length);
  assert.match(extra, /^\n- /);
  assert.match(extra, /quotes a person's words/);
  assert.match(extra, /key_line/);
  assert.doesNotMatch(held, /quotes a person's words/);
});

// ---------------------------------------------------------------- Q4
test('Q4: heldAttribution names the speaker only when the sentence clearly says who said the quoted line', () => {
  assert.equal(heldAttribution('Marcus Aurelius wrote, "Waste no more time arguing about what a good man should be."', 'Waste no more time arguing about what a good man should be'), 'MARCUS AURELIUS');
  assert.equal(heldAttribution('"We suffer more often in imagination than in reality," Seneca wrote.', 'We suffer more often in imagination than in reality'), 'SENECA');
  assert.equal(heldAttribution('As Epictetus put it, “It is not things that disturb us.”', 'It is not things that disturb us'), 'EPICTETUS');
  assert.equal(heldAttribution('Seneca once wrote, "Luck is what happens when preparation meets opportunity."', 'preparation meets opportunity'), 'SENECA', 'a part of the quote');
  // no guessing
  assert.equal(heldAttribution('He said, "We suffer more in imagination than in reality."', 'We suffer more in imagination than in reality'), null, 'pronoun');
  assert.equal(heldAttribution('Carl Jung called that knot the shadow, the blind spot of the psyche.', 'Carl Jung called that knot the shadow'), null, 'no quotation');
  assert.equal(heldAttribution('Seneca wrote, "Luck favours the ready." Small words become a habit.', 'Small words become a habit'), null, 'held line outside the quote');
  assert.equal(heldAttribution('"Know yourself," the old oracle said.', 'Know yourself'), null, 'lower-case speaker');
  assert.equal(heldAttribution('', 'x'), null);
  assert.equal(heldAttribution(undefined, undefined), null);
});

test('Q4: the held slide carries the attribution only with quote-only, and only for a quote', () => {
  const beats = beatsFor(docPresentation(QUOTE_META, { label: 'Old Verses' }));
  const held = beats.filter((b) => b.hold);
  assert.deepEqual(held.map((b) => b.sub), ['— MARCUS AURELIUS', '— SENECA', undefined]);
  assert.equal('sub' in held[2], false, 'no key for a plain key line');
  const heldOnly = beatsFor(docPresentation(HELD_META, { label: 'Old Verses' }));
  assert.ok(heldOnly.filter((b) => b.hold).every((b) => !('sub' in b)), 'held-line alone: no attribution');
});

// ---------------------------------------------------------------- Q5
test('Q5: with quote-only the DocV2 props carry captions:false; absent = no captions key', () => {
  const on = buildStorybookDoc({ title: 't', presentation: docPresentation(QUOTE_META, {}), beats: [], totalMs: 0 });
  assert.equal(on.captions, false);
  const off = buildStorybookDoc({ title: 't', presentation: docPresentation(HELD_META, {}), beats: [], totalMs: 0 });
  assert.equal('captions' in off, false);
});

test('Q5: DocV2 skips its burned captions when the props say captions:false', () => {
  const engine = read('../explainer/remotion/longscenes2.tsx');
  assert.match(engine, /const showCaptions = input\?\.captions !== false && doc\?\.captions !== false;/);
  assert.match(engine, /showCaptions && !b\.hold && b\.words && b\.words\.length \? <Captions b=\{b\} ink=\{ink\.has\(b\.i\)\} \/> : null/);
});

// ---------------------------------------------------------------- Q6
test('Q6: the YouTube caption track is the same with quote-only on or off', () => {
  const srtOf = (meta) => {
    const beats = beatsFor(docPresentation(meta, { label: 'Old Verses' }));
    const durs = fakeDurs(beats);
    timeBeats(beats, durs, () => null);
    return srtFromBeats(beats, durs);
  };
  const on = srtOf(QUOTE_META);
  assert.ok(on.length > 500);
  assert.equal(on, srtOf(HELD_META));
  for (const c of SCRIPT.chapters) assert.ok(on.includes(c.text.split(' ').slice(0, 3).join(' ')), 'every chapter is in the subtitles');
});

// ---------------------------------------------------------------- Q7
test('Q7: the captions flag says no captions for a quote-only render and template', () => {
  assert.equal(docBurnsCaptions({ lane: 'storybook', captions: false }), false);
  assert.equal(docBurnsCaptions({ lane: 'storybook', captions: undefined }), true);
  assert.equal(docBurnsCaptions({ lane: 'storybook' }), true);
  assert.equal(templateBurnsCaptions(QUOTE_META), false);
  assert.equal(templateBurnsCaptions(HELD_META), true);
});

test('Q7: yt-deepdive passes quoteOnly, reports captionsBurnt from the props and skips the caption-free copy', () => {
  const src = read('../yt-deepdive.mjs');
  assert.match(src, /quoteOnly: pres\.textCards === 'quote_only'/);
  assert.match(src, /captionsBurnt: docBurnsCaptions\(\{ lane: 'storybook', captions: doc\.captions \}\)/);
  // the render commands moved to lib/storybook-single-render.mjs (2026-12-24-storybook-single-render.md)
  assert.match(read('../lib/storybook-single-render.mjs'), /if \(shortsSource === 'clips'\) \{\r?\n\s+if \(doc\.captions === false\) log\([^\n]*\);\r?\n\s+else try \{/);
});

// ---------------------------------------------------------------- Q8
// tests/fixtures/qq-quote-only-off-snapshot.json was made from origin/main (4424ac17) BEFORE this change, with the
// same computation as below: every template, text_cards removed, run through the storybook path.
test('Q8: with text_cards absent every template is byte-identical to before (presentation, prompt, beats, timing, props, SRT, captions flag)', () => {
  const snap = JSON.parse(read('./fixtures/qq-quote-only-off-snapshot.json'));
  // every template that existed when the snapshot was made is still here and unchanged; templates added later
  // (e.g. editorial-deck-ledger / -archive, 23 Dec) are covered by their own tests
  const ids = Object.keys(snap).filter((k) => !k.startsWith('__')).sort();
  for (const id of ids) assert.ok(REGISTRY_META[id], `${id} still in the registry`);
  for (const id of ids) {
    const meta = JSON.parse(JSON.stringify(REGISTRY_META[id]));
    if (meta.doc_presentation) { delete meta.doc_presentation.text_cards; delete meta.doc_presentation.opening; delete meta.doc_presentation.caption_style; } // opening, caption_style: their own options (2026-12-26), own tests
    const pres = docPresentation(meta, { label: 'Brand' });
    const beats = buildStorybookBeats(SCRIPT, { followLine: `Follow ${pres.brand} for more.`, docLayouts: pres.docLayouts, hasChapters: true, heldLine: pres.onScreen === 'held-line', footageAvoid: pres.footageAvoid, photoSearches: pres.photoSearches === true, photoAvoid: pres.photoAvoid });
    const durs = fakeDurs(beats);
    const { totalMs } = timeBeats(beats, durs, () => null);
    const doc = buildStorybookDoc({ title: SCRIPT.title, presentation: pres, beats, totalMs, music: 'm.mp3', progressParts: 3 });
    const rec = { pres, prompt: heldLinePrompt(pres), doc, srt: srtFromBeats(beats, durs), burnt: templateBurnsCaptions(meta) };
    assert.equal(crypto.createHash('sha256').update(JSON.stringify(rec)).digest('hex'), snap[id], id);
  }
  assert.equal(docBurnsCaptions({ lane: 'storybook' }), snap.__docBurnsStorybook);
});

test('Q8: quoteOnly without the held line changes nothing; the held-line beats are deep-equal without quoteOnly', () => {
  assert.deepEqual(buildStorybookBeats(SCRIPT, { quoteOnly: true }), buildStorybookBeats(SCRIPT, {}));
  const heldPres = docPresentation(HELD_META, { label: 'x' });
  assert.deepEqual(beatsFor(heldPres), buildStorybookBeats(SCRIPT, { followLine: 'Follow x for more.', hasChapters: true, heldLine: true }));
});

// ---------------------------------------------------------------- Q9
test('Q9: old-verses-storybook turns quote-only on in a minor bump with a changelog row that names no channel', () => {
  const t = REGISTRY_META['old-verses-storybook'];
  assert.ok(Number(t.version.split('.')[1]) >= 10);
  assert.equal(t.doc_presentation.text_cards, 'quote_only');
  assert.equal(t.doc_presentation.on_screen, 'held-line', 'the held line stays declared');
  const row = t.changelog.find((r) => r.version === '1.10.0');
  assert.equal(row.version, '1.10.0');
  assert.match(row.note, /text_cards = quote_only/);
  assert.doesNotMatch(row.note, /quote quarry|quotequarry|\bQQ\b|old verses/i);
  assert.equal(templateBurnsCaptions(t), false, 'its Shorts get the clip lane\'s own captions');
  // every other template keeps its captions and has no quote-only key
  for (const [id, m] of Object.entries(REGISTRY_META)) {
    if (id === 'old-verses-storybook') continue;
    assert.equal('textCards' in docPresentation(m, {}), false, id);
  }
});
