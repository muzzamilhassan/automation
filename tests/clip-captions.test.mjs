// No double subtitles on clip Shorts (2026-12-22) — spec + QA: docs/qa/clip-captions-qa.md.
// DFD's 21 Dec documentary has no caption-free copy (lf-clean-*): the diagram lane never
// makes one. The clipper now knows whether the video it cuts already shows captions, and
// burns its own captions only when it does not. Unknown = no clip captions (never two layers).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { docBurnsCaptions, templateBurnsCaptions, clipCaptionPlan, stagedDocMeta, feedDocMeta } from '../lib/clipper.mjs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

describe('R1: which documentary renders show captions (read from the compositions)', () => {
  test('the storybook look (DocV2) burns captions in', () => {
    assert.equal(docBurnsCaptions({ lane: 'storybook' }), true);
  });
  test('the editorial deck (CxbDeck, DFD since 16 Dec) has no caption layer', () => {
    assert.equal(docBurnsCaptions({ lane: 'diagram', style: 'editorial' }), false);
  });
  test('Living Diagram looks (tile / glow / paper) have no caption layer', () => {
    for (const style of [undefined, 'tile', 'glow', 'paper']) assert.equal(docBurnsCaptions({ lane: 'diagram', style }), false, String(style));
  });
  test('map / images looks show captions only when the episode is mixed (lines carry words); unknown without it', () => {
    for (const style of ['map', 'images']) {
      assert.equal(docBurnsCaptions({ lane: 'diagram', style, mixed: true }), true);
      assert.equal(docBurnsCaptions({ lane: 'diagram', style, mixed: false }), false);
      assert.equal(docBurnsCaptions({ lane: 'diagram', style }), null);
    }
  });
  test('the b-roll lane (no doc_render) shows lower-thirds, not captions', () => {
    assert.equal(docBurnsCaptions({ lane: null }), false);
  });
  test('evidence pins: CxbDeck has no caption component, ImageDoc/MixedDoc do, DocV2 gates on captions:false', () => {
    assert.doesNotMatch(read('../explainer/remotion/cxb-deck.tsx'), /const Captions|<Captions/);
    assert.match(read('../explainer/remotion/map/MixedDoc.tsx'), /<Captions /);
    assert.match(read('../explainer/remotion/image-doc/ImageDoc.tsx'), /<Captions /);
    assert.match(read('../explainer/remotion/longscenes2.tsx'), /captions !== false/);
    assert.match(read('../lib/diagram-episode.mjs'), /\.\.\.\(mixed \? \{ words \} : \{\}\)/, 'only mixed episodes give the compositions word times');
  });
});

describe('R2: the template tells older documentaries apart (no flag in their meta)', () => {
  test("DFD's template editorial-deck-dark: no captions in the render", () => {
    assert.ok(REGISTRY_META['editorial-deck-dark'], 'template exists');
    assert.equal(templateBurnsCaptions(REGISTRY_META['editorial-deck-dark']), false);
  });
  test('a storybook template: captions in the render', () => {
    const id = Object.keys(REGISTRY_META).find((k) => REGISTRY_META[k]?.story_structure?.doc_render === 'storybook');
    assert.ok(id);
    assert.equal(templateBurnsCaptions(REGISTRY_META[id]), true);
  });
  test('no template: unknown', () => {
    assert.equal(templateBurnsCaptions(null), null);
  });
});

describe('R3: the clipper burns its own captions only on a caption-free video', () => {
  test('WHEN the clip is cut from the caption-free copy THEN clip captions are burnt', () => {
    assert.equal(clipCaptionPlan({ clean: true, meta: { captionsBurnt: true } }).burn, true);
  });
  test('WHEN the render has no captions of its own THEN clip captions are burnt', () => {
    assert.equal(clipCaptionPlan({ meta: { captionsBurnt: false } }).burn, true);
  });
  test('WHEN the render already shows captions THEN no second caption layer', () => {
    const p = clipCaptionPlan({ meta: { captionsBurnt: true }, templateHint: false });
    assert.equal(p.burn, false);
    assert.match(p.reason, /already shows captions/);
  });
  test('WHEN an older render has no flag THEN the template decides (21 Dec DFD doc: editorial deck => captions burnt)', () => {
    assert.equal(clipCaptionPlan({ meta: { title: 'x', keyword: 'y' }, templateHint: false }).burn, true);
    assert.equal(clipCaptionPlan({ meta: { title: 'x' }, templateHint: true }).burn, false);
  });
  test('WHEN nothing is known THEN clip captions are skipped (never two layers)', () => {
    const p = clipCaptionPlan({ meta: {}, templateHint: null });
    assert.equal(p.burn, false);
    assert.match(p.reason, /not known/);
    assert.equal(clipCaptionPlan({}).burn, false);
  });
});

describe('R4: the flag travels from the render to the clipper', () => {
  test('stagedDocMeta adds captionsBurnt only when the render said so', () => {
    assert.deepEqual(stagedDocMeta({ title: 't', keyword: 'k', render: { captionsBurnt: false } }), { title: 't', keyword: 'k', captionsBurnt: false });
    assert.deepEqual(stagedDocMeta({ title: 't', keyword: 'k', render: null }), { title: 't', keyword: 'k' });
    assert.deepEqual(stagedDocMeta({ title: 't', keyword: 'k', render: { captionsBurnt: null } }), { title: 't', keyword: 'k' });
  });
  test('feedDocMeta: a doc-day feed from the caption-free copy says the video has no captions', () => {
    assert.deepEqual(feedDocMeta({ title: 't', captionsBurnt: true }, { clean: true }), { title: 't', captionsBurnt: false });
    assert.deepEqual(feedDocMeta({ title: 't', captionsBurnt: true }, { clean: false }), { title: 't', captionsBurnt: true });
  });
  test('wiring: every doc lane reports captionsBurnt and shipEpisode writes episode-render.json', () => {
    const deep = read('../yt-deepdive.mjs');
    // D4 (qq-quote-only Q7): the storybook lane now passes the props' own captions flag; absent = true, as before
    assert.match(deep, /captionsBurnt: docBurnsCaptions\(\{ lane: 'storybook', captions: doc\.captions \}\)/);
    assert.match(deep, /captionsBurnt: docBurnsCaptions\(\{ lane: null \}\)/);
    assert.match(deep, /episode-render\.json/);
    assert.match(read('../lib/diagram-episode.mjs'), /captionsBurnt: docBurnsCaptions\(\{ lane: 'diagram', style: pres\.style, mixed \}\)/);
  });
  test('wiring: staging writes the flag into lf-meta; the doc-day feed marks the clean copy', () => {
    const pipe = read('../channel-pipeline.mjs');
    assert.match(pipe, /stagedDocMeta\(\{ title, keyword, render/);
    assert.match(pipe, /feedDocMeta\(/);
  });
  test('wiring: ensure-queue builds the ASS captions only when clipCaptionPlan says burn', () => {
    const src = read('../longvideo/shorts-clips.mjs');
    assert.match(src, /const capPlan = clipCaptionPlan\(\{ clean: usedClean, meta, templateHint \}\);/);
    assert.match(src, /if \(capPlan\.burn\) \{/);
    const at = src.indexOf('if (capPlan.burn) {');
    assert.ok(src.indexOf('buildAssCaptions(', at) > at, 'captions are built inside the burn branch');
  });
});
