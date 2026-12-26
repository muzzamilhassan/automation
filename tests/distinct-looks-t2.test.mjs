// T2 — two distinct looks for the dark editorial deck (spec docs/superpowers/specs/2026-12-23-distinct-looks-t2.md V1–V8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { DECK_PALETTES, paletteFor, deckPage } from '../explainer/remotion/deck-palettes.mjs';
import { readableAccent, contrast, editorialTheme, editorialChapterPrompt, planEditorial, groupSentences, SENTENCE_PAIR_WORDS, datesIn, chartNumbersIn } from '../lib/editorial-plan.mjs';
import { docPresentation } from '../lib/doc-storybook.mjs';
import { diagramSkeleton } from '../lib/diagram-plan.mjs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';
import { TEMPLATES_DATA } from '../studio/lib/templates-catalog.js';
import { loadRegistryTemplates } from '../studio/lib/template-registry.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const deckSrc = read('../explainer/remotion/cxb-deck.tsx');
const SURFACE_KEYS = ['BG', 'PAPER', 'INK', 'SLATE', 'LINE', 'MUTED', 'SOFT', 'PALE', 'LABEL', 'TERM'];
const pick = (p) => Object.fromEntries(SURFACE_KEYS.map((k) => [k, p[k]]));

// ---------------------------------------------------------------- V1: one palette module, today's values exact

test('V1: the light and dark palettes keep exactly today\'s values', () => {
  assert.deepEqual(pick(DECK_PALETTES.light), { BG: '#FFFFFF', PAPER: '#FFFFFF', INK: '#0F172A', SLATE: '#94A3B8', LINE: '#E2E8F0', MUTED: '#64748B', SOFT: '#F8FAFC', PALE: '#CBD5E1', LABEL: '#475569', TERM: '#0F172A' });
  assert.deepEqual(pick(DECK_PALETTES.dark), { BG: '#0F1216', PAPER: '#181D24', INK: '#E8ECF1', SLATE: '#3A4453', LINE: '#262D37', MUTED: '#94A0B2', SOFT: '#141920', PALE: '#3A4453', LABEL: '#9AA6B8', TERM: '#07090C' });
  // the white and dark decks keep their face, card corners and ghost strength
  assert.deepEqual([DECK_PALETTES.light.dark, DECK_PALETTES.light.serif, DECK_PALETTES.light.radius], [false, false, 16]);
  assert.deepEqual([DECK_PALETTES.dark.dark, DECK_PALETTES.dark.serif, DECK_PALETTES.dark.radius], [true, false, 16]);
});

test('V1: the renderer takes its palettes from the shared module (no second copy)', () => {
  assert.match(deckSrc, /from "\.\/deck-palettes\.mjs"/);
  assert.doesNotMatch(deckSrc, /const PALETTES = \{/);
  assert.match(deckSrc, /applyPalette\(theme\.mode\)/);
});

test('V1: unknown or missing palette names are the white deck, as today', () => {
  for (const m of [undefined, '', 'vox', 'light', 'DARK']) assert.equal(paletteFor(m), DECK_PALETTES.light, String(m));
  assert.equal(paletteFor('dark'), DECK_PALETTES.dark);
});

// ---------------------------------------------------------------- V2/V3: the two new palettes

test('V2: ledger is a cool dark page, Montserrat, today\'s card corners, dark-page ghosts', () => {
  const p = paletteFor('ledger');
  assert.equal(p, DECK_PALETTES.ledger);
  assert.deepEqual([p.dark, p.serif, p.radius], [true, false, 16]);
  const [r, , b] = [1, 3, 5].map((i) => parseInt(p.BG.slice(i, i + 2), 16));
  assert.ok(b > r + 10, `cool page: more blue than red (${p.BG})`);
});

test('V3: archive is a warm sepia page with the bundled serif and squarer cards, dark-page ghosts', () => {
  const p = paletteFor('archive');
  assert.equal(p, DECK_PALETTES.archive);
  assert.deepEqual([p.dark, p.serif, p.radius], [true, true, 6]);
  const [r, , b] = [1, 3, 5].map((i) => parseInt(p.BG.slice(i, i + 2), 16));
  assert.ok(r > b + 6, `warm page: more red than blue (${p.BG})`);
  assert.ok(fs.existsSync(new URL('../explainer/public/fonts/playfair-display.ttf', import.meta.url)), 'the serif is already bundled');
});

test('V3: the deck sets the display face and card corners from the palette; the serif loads only when asked', () => {
  assert.match(deckSrc, /let DISPLAY = /);
  assert.match(deckSrc, /const SANS = "Montserrat, Arial, sans-serif"/, 'body labels stay Montserrat');
  assert.match(deckSrc, /DISPLAY = p\.serif \? SERIF : MONTSERRAT/);
  assert.match(deckSrc, /RADIUS = p\.radius/);
  assert.match(deckSrc, /borderRadius: RADIUS/);
  assert.match(deckSrc, /if \(serif\) fonts\.push\(load\("Playfair Display", "fonts\/playfair-display\.ttf"/);
  assert.match(deckSrc, /DARK = p\.dark; GHOST = DARK \? 0\.3 : 0\.18;/);
});

// ---------------------------------------------------------------- V4: empty pages still caught, text readable

// blackdetect: a pixel is black when its limited-range luma is ≤ 16 + pix_th × 219 (37.9 at pix_th 0.10)
const luma = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return 16 + (219 * (0.2126 * r + 0.7152 * g + 0.0722 * b)) / 255; };

test('V4: every dark-family page is dark enough for blackdetect to catch an empty page; ink and muted text read', () => {
  for (const name of ['dark', 'ledger', 'archive']) {
    const p = DECK_PALETTES[name];
    assert.ok(luma(p.BG) <= 36, `${name} page luma ${luma(p.BG).toFixed(1)} ≤ 36`);
    assert.ok(contrast(p.INK, p.BG) >= 7, `${name} ink ${contrast(p.INK, p.BG).toFixed(1)}:1`);
    assert.ok(contrast(p.MUTED, p.BG) >= 4.5, `${name} muted ${contrast(p.MUTED, p.BG).toFixed(1)}:1`);
    assert.ok(contrast(p.INK, p.PAPER) >= 7, `${name} ink on a card ${contrast(p.INK, p.PAPER).toFixed(1)}:1`);
  }
});

// ---------------------------------------------------------------- V5: the theme the doc lane hands the deck

const oldTheme = (presTheme, kit, pres) => { // today's expression in lib/diagram-episode.mjs, verbatim
  const dark = presTheme === 'dark';
  return { accent: dark ? readableAccent(kit.accent, { bg: '#0F1216' }) : readableAccent(kit.accent), label: pres.brand || kit.label || '', badge: pres.badge || '', ...(dark ? { mode: 'dark' } : {}) };
};

test('V5: for the dark and white decks the theme is exactly today\'s', () => {
  for (const accent of ['#D9C7A7', '#E8C15A', '#1F74A6', '#7C3AED', undefined, 'oops']) {
    for (const t of ['dark', undefined, 'vox', 'brief']) {
      const kit = { accent, label: 'Kit Label' };
      const pres = { brand: t ? 'Brand' : '', badge: 'BR', theme: t };
      assert.deepEqual(editorialTheme(pres, kit), oldTheme(t, kit, pres), `${accent} ${t}`);
    }
  }
});

test('V5: a ledger or archive template makes the accent readable on ITS page and names the palette', () => {
  for (const name of ['ledger', 'archive']) {
    const page = deckPage(name);
    assert.deepEqual(page, { mode: name, bg: DECK_PALETTES[name].BG });
    for (const accent of ['#D9C7A7', '#E8C15A', '#1F74A6', '#7C3AED']) {
      const th = editorialTheme({ theme: name, brand: 'B', badge: 'B' }, { accent });
      assert.equal(th.mode, name);
      assert.equal(th.accent, readableAccent(accent, { bg: page.bg }));
      assert.ok(contrast(th.accent, page.bg) >= 4.5, `${accent} on ${name}`);
    }
  }
  assert.equal(deckPage('dark').bg, '#0F1216');
  assert.equal(deckPage(undefined), null);
  assert.equal(deckPage('light'), null);
});

test('V5: the doc lane builds the deck theme with editorialTheme (no second copy of the rule)', () => {
  const src = read('../lib/diagram-episode.mjs');
  assert.match(src, /const theme = editorialTheme\(pres, kit\);/);
  assert.doesNotMatch(src, /pres\.theme === 'dark'/);
});

// ---------------------------------------------------------------- V6: the planner bias

test('V6: docPresentation passes scene_bias only when it is charts or history', () => {
  assert.equal(docPresentation({ doc_presentation: { style: 'editorial', scene_bias: 'charts' } }, {}).sceneBias, 'charts');
  assert.equal(docPresentation({ doc_presentation: { style: 'editorial', scene_bias: 'history' } }, {}).sceneBias, 'history');
  for (const v of [undefined, '', 'maps', 'CHARTS']) assert.ok(!('sceneBias' in docPresentation({ doc_presentation: { style: 'editorial', scene_bias: v } }, {})), String(v));
});

test('V6: dates and chart numbers are told apart (a year is a date, never a chart number)', () => {
  assert.deepEqual(datesIn('Brazil had a bubble in the late 1880s and early 1890s.'), ['1880s', '1890s']);
  assert.deepEqual(datesIn('The first exchange opened in the 17th century, in 1602.'), ['17th century', '1602']);
  assert.deepEqual(datesIn('Fees take 2% of 1,200 dollars.'), []);
  assert.deepEqual(chartNumbersIn('Fees take 2% of 1,200 dollars in 2024.'), ['2', '1200']);
  assert.deepEqual(chartNumbersIn('The 17th century and the 1980s.'), []);
});

const fixture = JSON.parse(read('../longvideo/diagram-demo/ic-2026-12-20.script.json'));
const SK = diagramSkeleton(fixture);
const promptsFor = async (opts) => {
  const prompts = [];
  await planEditorial(SK, { call: async (p) => { prompts.push(p); return null; }, attempts: 1, ...opts });
  return prompts;
};
const sha = (ps) => crypto.createHash('sha256').update(ps.join('\n=====\n')).digest('hex');

test('V6: with no bias every planner prompt is byte-identical to today\'s (fixture hashes, both pacings)', async () => {
  // hashes taken from the planner BEFORE T2 (origin/main 4424ac17), 14 chapters × 3 calls each
  assert.equal(sha(await promptsFor({})), 'de5a45aea889da4779cf22aab664674ef326ebe52501a00a4ba3a139680d06db');
  // sentence pacing re-pinned 23 Dec: T1a F16/F17 (spec 2026-12-20-motion-floor-t1a-editorial.md) add two sentence-mode rules;
  // re-pinned again 23 Dec: number scale N1 (spec 2026-12-23-number-scale-hint.md) adds one sentence-mode rule;
  // and 25 Dec: E48 (motion-floor-t1a spec) names the scene types the hook accepts
  assert.equal(sha(await promptsFor({ scenePacing: 'sentence' })), '058155ee888bbfaf227f4562b3ee5c8b8371be096e3ffbdbd057bbc80df30856');
  assert.equal(sha(await promptsFor({ scenePacing: 'sentence', sceneBias: 'maps' })), '058155ee888bbfaf227f4562b3ee5c8b8371be096e3ffbdbd057bbc80df30856', 'an unknown bias is ignored');
});

test('V6 charts: each chapter prompt gets one chart-first rule naming the scenes that say a number', () => {
  const sk = { key: 'ch2', title: 'What the fees cost', sentences: ['A fund charges 2% a year.', 'Over 30 years that takes 1,200 dollars from every 5,000.', 'Most people never check.', 'It opened in 1990.'] };
  const groups = groupSentences(sk.sentences, { pairWords: SENTENCE_PAIR_WORDS });
  const p = editorialChapterPrompt(sk, groups, { index: 2, total: 5, bias: 'charts' });
  const rules = p.split('\n').filter((l) => /CHART-FIRST/.test(l));
  assert.equal(rules.length, 1);
  assert.match(rules[0], /bars, dots, split, receipt or meter/);
  assert.match(rules[0], /S1 \(2\), S2 \(30, 1200, 5000\)/);
  assert.doesNotMatch(rules[0], /S4/, 'a year is not a chart number');
  const none = editorialChapterPrompt({ ...sk, sentences: ['Most people never check.'] }, [['Most people never check.']], { bias: 'charts' });
  assert.match(none, /CHART-FIRST: no scene in this chapter says a number/);
});

test('V6 history: the rule names the scenes with dates and offers a timeline when the chapter says 3 or more', async () => {
  const prompts = await promptsFor({ scenePacing: 'sentence', sceneBias: 'history' });
  assert.equal(prompts.length, 42);
  const ch3 = prompts[3 * 3]; // chapter index 3 ("ch3": the bubbles from the 1880s to the 1980s)
  const rule = ch3.split('\n').filter((l) => /HISTORY-FIRST/.test(l));
  assert.equal(rule.length, 1);
  assert.match(rule[0], /S1 \(1880s, 1890s\)/);
  assert.match(rule[0], /S6 \(1987, 1989\)/);
  assert.match(rule[0], /timeline/);
  assert.match(rule[0], /7 dates \(1880s, 1890s, 1960s, 1970s, 1987, 1989, 1980s\)/);
  assert.match(rule[0], /quote/);
  // the hook never offers quote or news (they are not allowed there)
  const hook = prompts[0].split('\n').find((l) => /HISTORY-FIRST/.test(l));
  assert.ok(hook, 'the hook gets the rule too');
  assert.doesNotMatch(hook, /quote|news/);
  assert.match(hook, /S1 \(17th century\)/);
});

test('V6 charts on the fixture: the planner passes the bias to every chapter call', async () => {
  const prompts = await promptsFor({ scenePacing: 'sentence', sceneBias: 'charts' });
  assert.equal(prompts.length, 42);
  assert.ok(prompts.every((p) => p.split('\n').filter((l) => /CHART-FIRST/.test(l)).length === 1));
  // the rest of each prompt is today's prompt, word for word
  const plain = await promptsFor({ scenePacing: 'sentence' });
  prompts.forEach((p, i) => assert.equal(p.split('\n').filter((l) => !/CHART-FIRST/.test(l)).join('\n'), plain[i]));
});

// ---------------------------------------------------------------- V8: the two templates

const LOOKS = { 'editorial-deck-ledger': { theme: 'ledger', bias: 'charts' }, 'editorial-deck-archive': { theme: 'archive', bias: 'history' } };

test('V8: ledger and archive are valid templates spreading the dark deck, each version with its changelog row', () => {
  const dark = REGISTRY_META['editorial-deck-dark'];
  for (const [id, want] of Object.entries(LOOKS)) {
    const m = REGISTRY_META[id];
    assert.ok(m, id);
    const { invalid } = loadRegistryTemplates(TEMPLATES_DATA, { [id]: m });
    assert.deepEqual(invalid, [], id);
    assert.equal(m.template_id, id);
    assert.equal(m.version, '1.1.0'); // TH5 (26 Dec): photo thumbnails
    assert.deepEqual(m.changelog.map((c) => c.version).sort(), ['1.0.0', '1.1.0']);
    assert.deepEqual(m.doc_presentation, { ...dark.doc_presentation, theme: want.theme, scene_bias: want.bias });
    assert.equal(docPresentation(m, {}).sceneBias, want.bias);
    assert.equal(docPresentation(m, {}).scenePacing, 'sentence');
    for (const k of ['script_style', 'quality', 'niches', 'formats', 'family', 'variation_rules', 'safety']) assert.deepEqual(m[k], dark[k], `${id}.${k}`);
    assert.deepEqual(m.story_structure.sections, dark.story_structure.sections);
    assert.notEqual(m.story_structure.format_label, dark.story_structure.format_label, 'its own label in the panel');
  }
});

test('V8: the new templates name no channel and no audience', () => {
  const kits = {
    ...JSON.parse(read('../lib/brands.json')),
    ...Object.fromEntries(JSON.parse(read('../yt-mcp/studio-channels.json')).channels.map((c) => [c.slug, c])),
  };
  for (const id of Object.keys(LOOKS)) {
    const text = JSON.stringify(REGISTRY_META[id]).toLowerCase();
    for (const [slug, k] of Object.entries(kits)) {
      for (const v of [slug, k && k.label, k && k.handle, k && k.accent, k && k.label && k.label.replace(/'/g, '')]) {
        if (!v || String(v).length < 4) continue;
        assert.ok(!text.includes(String(v).toLowerCase()), `${id} mentions "${v}"`);
      }
    }
    assert.equal(REGISTRY_META[id].script_style.audience, undefined);
    const own = JSON.stringify(REGISTRY_META[id].changelog) + REGISTRY_META[id].story_structure.format_description;
    assert.doesNotMatch(own, /audience|viewers who|for (people|investors|savers|readers|retirees)/i);
  }
});

test('V8: every assigned template exists (the owner picks looks in the panel), and the dark deck is unchanged', () => {
  // the owner assigned both looks on 25 Dec 2026; not pinned here, so a later pick in the panel cannot fail the suite
  for (const c of JSON.parse(read('../yt-mcp/studio-channels.json')).channels) if (c.kit?.templateId) assert.ok(REGISTRY_META[c.kit.templateId], `${c.slug}: ${c.kit.templateId}`);
  const dark = REGISTRY_META['editorial-deck-dark'];
  assert.equal(dark.version, '1.9.0');
  assert.deepEqual(dark.doc_presentation, { style: 'editorial', music_mood: 'calming', scene_pacing: 'sentence', theme: 'dark' });
});

// ---------------------------------------------------------------- V10: "ink" and "muted" follow the page
// Follow-up 23 Dec: COLOURS.ink/muted were fixed at load to the white deck's values, so an "ink" tile was navy
// #0F172A on every dark page (invisible) and toneOf never matched on dark. The white deck's values are unchanged.
test('V10: the named colours "ink" and "muted" are set by applyPalette, from the same palette as INK and MUTED', () => {
  const body = deckSrc.slice(deckSrc.indexOf('function applyPalette('), deckSrc.indexOf('\n}\n', deckSrc.indexOf('function applyPalette(')));
  assert.match(body, /COLOURS\.ink = INK;/);
  assert.match(body, /COLOURS\.muted = MUTED;/);
  assert.ok(body.indexOf('COLOURS.ink = INK;') > body.indexOf('INK = p.INK;'), 'after INK is set');
  // toneOf compares with the live palette, so an ink entity gets the page's slate shadow on every palette
  assert.match(deckSrc, /const toneOf = \(colour: string\) => \(colour === INK \|\| colour === MUTED \? SLATE : colour\);/);
  // the white deck: the load-time values are the light palette's, so a white render is unchanged
  assert.match(deckSrc, /let INK = "#0F172A";/);
  assert.match(deckSrc, /let MUTED = "#64748B";/);
  assert.deepEqual([DECK_PALETTES.light.INK, DECK_PALETTES.light.MUTED], ['#0F172A', '#64748B']);
});
