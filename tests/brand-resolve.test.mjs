import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveBrand, registryToKit, mergeBrand } from '../lib/brand-resolve.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('resolveBrand resolves all 4 primary channels with required keys', async () => {
  const primarySlugs = ['quotequarry', 'investors-compass', 'money-rulebook', 'debt-free-doctrine'];

  for (const slug of primarySlugs) {
    const brand = await resolveBrand(slug);
    assert.ok(brand, `Brand should resolve for slug: ${slug}`);
    assert.equal(brand.slug, slug, `Brand slug should match: ${slug}`);
    assert.ok(brand.label, `Brand should have a label for: ${slug}`);
    assert.ok(brand.accent, `Brand should have an accent color for: ${slug}`);
    assert.ok(brand.voice, `Brand should have a voice for: ${slug}`);
    assert.ok(Array.isArray(brand.slots), `Brand should have slots array for: ${slug}`);
  }
});

test('registryToKit produces a valid engine-compatible brand kit', () => {
  const mockRegistryEntry = {
    slug: 'stoic-path',
    label: 'STOIC PATH',
    niche: 'Stoic philosophy',
    accent: '#38BDF8',
    voice: 'am_michael',
    slots: ['18:30'],
    kit: {
      theme: 'Stoicism',
      tags: ['stoicism', 'philosophy'],
      keyword: 'stoic philosophy'
    }
  };

  const kit = registryToKit(mockRegistryEntry);
  assert.equal(kit.slug, 'stoic-path');
  assert.equal(kit.label, 'STOIC PATH');
  assert.equal(kit.accent, '#38BDF8');
  assert.equal(kit.theme, 'Stoicism');
  assert.deepEqual(kit.slots, ['18:30']);
  assert.equal(kit.fromRegistry, true);
});

test('resolveBrand returns null for unknown slug (no silent substitution — issue #72)', async () => {
  const fallback = await resolveBrand('non-existent-channel-12345');
  assert.equal(fallback, undefined, 'unknown slugs must NOT silently resolve to quotequarry');
});

// Owner decision 2026-11-15 (supersedes the d72c495-era pin that kept the
// niche-fabricated authority): hand-written kit wording wins. The fabricated
// "<niche> Wisdom" produced live titles like "… | Investing psychology &
// market wisdom Wisdom" and "… | everyday wisdom Wisdom".
// Spec + QA: docs/qa/brand-wording-qa.md.
test('owner 2026-11-15: legacy channels keep their hand-written authority/keyword/kwShort/theme', async () => {
  const want = {
    'investors-compass': { authority: 'Market Wisdom', kwShort: 'investing wisdom', theme: 'Investing' },
    'money-rulebook': { authority: 'Money Rules', kwShort: 'money rules', keyword: 'money rules' },
    quotequarry: { authority: 'Motivational Speeches', kwShort: 'motivation' },
    'debt-free-doctrine': { authority: 'Old Money Philosophy', theme: 'Quiet Wealth' },
  };
  for (const [slug, fields] of Object.entries(want)) {
    const r = resolveBrand(slug);
    for (const [f, v] of Object.entries(fields)) assert.equal(r[f], v, `${slug}.${f}`);
    assert.doesNotMatch(r.authority, /wisdom Wisdom/i, `${slug}: no doubled "Wisdom"`);
  }
});

test('owner 2026-11-15: eyebrow keeps the hand-written phrase but always names the CURRENT channel', () => {
  assert.equal(resolveBrand('investors-compass').eyebrow, "MARKET WISDOM // INVESTOR'S COMPASS");
  assert.equal(resolveBrand('money-rulebook').eyebrow, 'MONEY RULES // THE MONEY RULEBOOK');
  // the legacy kit predates the rename (it says OLD MONEY CODE)
  assert.equal(resolveBrand('debt-free-doctrine').eyebrow, 'QUIET WEALTH // DEBT-FREE DOCTRINE');
});

test('registryToKit never fabricates niche-derived wording; new channels get it from mergeBrand without a doubled "Wisdom"', () => {
  const k = registryToKit({ slug: 'niched', label: 'NICHED', niche: 'Value investing' });
  for (const f of ['authority', 'eyebrow', 'keyword', 'kwShort', 'theme']) assert.equal(k[f], undefined, f);
  const fresh = mergeBrand(null, k);
  assert.equal(fresh.authority, 'Value investing Wisdom');
  assert.equal(fresh.eyebrow, 'VALUE INVESTING // NICHED');
  assert.equal(fresh.keyword, 'value investing');
  assert.equal(fresh.kwShort, 'value investing');
  assert.equal(fresh.theme, 'Value investing');
  assert.equal(mergeBrand(null, registryToKit({ slug: 'w', label: 'W', niche: 'Market wisdom' })).authority, 'Market wisdom', 'no "wisdom Wisdom"');
  assert.equal(mergeBrand(null, registryToKit({ slug: 's', label: 'S' })).authority, undefined, 'skeleton row: nothing to derive from');
  const declared = registryToKit({ slug: 'd', label: 'D', niche: 'x', kit: { authority: 'Declared', eyebrow: 'MINE // D' } });
  assert.equal(mergeBrand({ authority: 'Legacy', eyebrow: 'OLD // D' }, declared).authority, 'Declared', 'a declared kit value still wins');
});

// ---------------------------------------------------------------------------
// P5-T6 — the accent clobber (audit 2026-11-03): every registry row lacked an
// accent, so registryToKit fabricated '#38BDF8' and the merge's
// `regEntry.accent || legacy.accent` let the fabricated default beat each
// legacy channel's hand-tuned accent in EVERY engine-side render. D1 carries
// the legacy accents in the registry rows; C1 round 1 fixes the PRECEDENCE:
// declared registry accent (the Studio accent editor must win) -> legacy kit
// accent (a bare re-saved row falls back to the hand-tuned value) ->
// undefined (registryToKit never fabricates — the '#38BDF8' default survives
// ONLY in resolveBrand's pure-registry branch, so it can never beat a
// declared or legacy accent for genuinely new channels).
// ---------------------------------------------------------------------------

test('P5-T6 C1 pin: the four legacy channels resolve their factory accents (the #38BDF8 clobber is dead)', async () => {
  const FACTORY = {
    quotequarry: '#F5E31C',
    'investors-compass': '#E8C15A',
    'money-rulebook': '#3DDC97',
    'debt-free-doctrine': '#D9C7A7',
  };
  for (const [slug, accent] of Object.entries(FACTORY)) {
    const brand = await resolveBrand(slug);
    assert.equal(brand.accent, accent, `${slug} must keep its hand-tuned legacy accent, got ${brand.accent}`);
  }
});

test('P5-T6 C1 round 1: a DECLARED registry accent beats the legacy kit accent (the Studio accent editor lives)', () => {
  const declared = registryToKit({ slug: 'money-rulebook', label: 'THE MONEY RULEBOOK', accent: '#C1272D' });
  assert.equal(declared.accent, '#C1272D', `the declared registry accent must win, got ${declared.accent}`);
});

test('P5-T6 C1 round 1: bare rows fall back to the legacy accent, and the fabricated default is LAST (registryToKit never fabricates)', () => {
  const bare = registryToKit({ slug: 'money-rulebook', label: 'THE MONEY RULEBOOK' });
  assert.equal(bare.accent, '#3DDC97', 'no declared accent -> the legacy kit accent (never the fabricated default)');
  const noLegacy = registryToKit({ slug: 'stoic-path', label: 'STOIC PATH' });
  assert.equal(noLegacy.accent, undefined, 'no legacy kit -> registryToKit returns undefined (it does not fabricate)');
  // the default lives only in the pure-registry branch (audit #5: now the
  // pure mergeBrand seam, so this is behavioural instead of a source pin)
  assert.equal(mergeBrand(null, noLegacy).accent, '#38BDF8', 'the pure-registry branch keeps the #38BDF8 default for genuinely new channels');
  assert.equal(mergeBrand({ accent: '#3DDC97' }, noLegacy).accent, '#3DDC97', 'the default never reaches a legacy merge');
});

// ---------------------------------------------------------------------------
// Audit 2026-11-13 #5 (content-growth-02 = scale-config-01). registryToKit
// fabricated voice 'am_michael', slots ['22:35'], a generic script, bg/ink,
// musicFeels, cpmTier and empty description/tagline; the legacy+registry merge
// spreads the registry entry LAST, so every invented default beat the
// hand-made kit — all 4 live channels spoke with one voice. Same rule as #101 /
// P5-T6 C1: registryToKit never fabricates; defaults live only in the
// pure-registry branch. Spec + QA: docs/qa/brand-resolve-defaults-qa.md.
// ---------------------------------------------------------------------------
import { bySlug } from '../yt-brands/brands.mjs';

const LIVE4 = ['money-rulebook', 'quotequarry', 'investors-compass', 'debt-free-doctrine'];
const registryRow = (slug) => JSON.parse(fs.readFileSync(path.join(ROOT, 'yt-mcp', 'studio-channels.json'), 'utf8')).channels.find((c) => c.slug === slug);

test('#5 pilot pin: money-rulebook resolves its own voice and slot (bm_daniel @ 00:05), not the fabricated am_michael @ 22:35', () => {
  const mr = resolveBrand('money-rulebook');
  assert.equal(mr.voice, 'bm_daniel');
  assert.deepEqual(mr.slots, ['00:05']);
});

test('#5 registryToKit never fabricates undeclared fields', () => {
  const bare = registryToKit({ slug: 'stoic-path', label: 'STOIC PATH' });
  for (const f of ['voice', 'slots', 'script', 'bg', 'ink', 'musicFeels', 'musicPool', 'description', 'tagline', 'hashtags', 'cpmTier', 'shortsSource']) {
    assert.equal(bare[f], undefined, `${f} must be undefined when the registry row does not declare it`);
  }
});

test('#5 registry kit.slots is a declared value (the Studio writes slots under kit)', () => {
  assert.deepEqual(registryToKit({ slug: 'x', kit: { slots: ['21:20'] } }).slots, ['21:20']);
  assert.deepEqual(registryToKit({ slug: 'x', slots: ['10:00'], kit: { slots: ['21:20'] } }).slots, ['10:00'], 'top-level slots still win');
});

test('#5 legacy channels keep every hand-tuned field the registry does not declare', () => {
  for (const slug of LIVE4) {
    const legacy = bySlug[slug];
    const row = registryRow(slug);
    const r = resolveBrand(slug);
    assert.equal(r.voice, row.voice || row.kit?.voice || legacy.voice, `${slug} voice`);
    assert.deepEqual(r.slots, row.slots?.length ? row.slots : (row.kit?.slots?.length ? row.kit.slots : legacy.slots), `${slug} slots`);
    for (const f of ['script', 'bg', 'ink', 'musicFeels', 'tagline', 'cpmTier']) {
      if (row.kit?.[f] === undefined) assert.deepEqual(r[f], legacy[f], `${slug} ${f} must be the legacy value`);
    }
    if (legacy.description && !row.kit?.description && !row.ytDescription) assert.equal(r.description, legacy.description, `${slug} description`);
  }
});

test('#5 the four live channels no longer collapse onto one voice', () => {
  const voices = new Set(LIVE4.map((s) => resolveBrand(s).voice));
  assert.ok(voices.size > 1, `expected distinct per-channel voices, got ${[...voices]}`);
  assert.equal([...voices].includes('am_michael') && voices.size === 1, false);
});

test('#5 a pure-registry channel (no legacy kit) still gets complete engine defaults', () => {
  const kit = mergeBrand(null, registryToKit({ slug: 'brand-new', label: 'BRAND NEW', niche: 'Gardening' }));
  assert.equal(kit.voice, 'am_michael');
  assert.deepEqual(kit.slots, ['22:35']);
  assert.equal(kit.script.targetSeconds, 32);
  assert.equal(kit.bg, '#0A0A0E');
  assert.equal(kit.ink, '#F5F7FA');
  assert.deepEqual(kit.musicFeels, ['inspir', 'calming']);
  assert.equal(kit.shortsSource, 'generated');
  assert.equal(kit.accent, '#38BDF8');
  assert.equal(kit.cpmTier, 'registry channel');
  assert.equal(kit.description, '');
  // declared values still beat the defaults
  const declared = mergeBrand(null, registryToKit({ slug: 'b', voice: 'bm_lewis', kit: { slots: ['09:00'], bg: '#111111' } }));
  assert.equal(declared.voice, 'bm_lewis');
  assert.deepEqual(declared.slots, ['09:00']);
  assert.equal(declared.bg, '#111111');
});

test('#5 mergeBrand: an undefined registry field never erases a legacy value (spread-undefined trap)', () => {
  const legacy = { slug: 'l', voice: 'bm_daniel', slots: ['00:05'], bg: '#101314', tagline: 'Rules beat motivation.' };
  const merged = mergeBrand(legacy, registryToKit({ slug: 'l', label: 'L' }));
  assert.equal(merged.voice, 'bm_daniel');
  assert.deepEqual(merged.slots, ['00:05']);
  assert.equal(merged.bg, '#101314');
  assert.equal(merged.tagline, 'Rules beat motivation.');
  assert.equal(merged.fromRegistry, true);
});

// Script Intelligence (owner 2026-12-17 "turn on styles for yt-bot's channel kit audience"): the channel-level
// style overrides travel kit → brand → resolveStyle; declared-only, like every other kit field here.
test('registryToKit carries kit.audience / ctaStyle / bannedPhrases only when declared', async () => {
  const { registryToKit } = await import('../lib/brand-resolve.mjs');
  const withKit = registryToKit({ slug: 'demo-x', niche: 'AI & future tech', kit: { audience: 'curious adults', ctaStyle: 'question', bannedPhrases: ['game changer'] } });
  assert.equal(withKit.audience, 'curious adults');
  assert.equal(withKit.ctaStyle, 'question');
  assert.deepEqual(withKit.bannedPhrases, ['game changer']);
  const bare = registryToKit({ slug: 'demo-y', niche: 'AI & future tech', kit: {} });
  assert.equal(bare.audience, undefined);
  assert.equal(bare.ctaStyle, undefined);
  assert.equal(bare.bannedPhrases, undefined);
});

test('yt-bot: its kit audience reaches the writer style, and the shared editorial-deck template no longer carries one', async () => {
  const { resolveBrand } = await import('../lib/brand-resolve.mjs');
  const { resolveStyle } = await import('../lib/script-styles.mjs');
  const { REGISTRY_META } = await import('../studio/lib/template-registry.data.js');
  const b = resolveBrand('yt-bot');
  assert.equal(b.audience, 'curious adults who use AI tools and want to know who pays for them');
  assert.equal(REGISTRY_META['editorial-deck'].script_style.audience, undefined, 'the template serves 14 niches: no AI audience on it');
  const style = resolveStyle(REGISTRY_META['editorial-deck'], { audience: b.audience, ctaStyle: b.ctaStyle, bannedPhrases: b.bannedPhrases });
  assert.equal(style.audience, b.audience);
});

test('owner 2026-12-19: no template carries an audience — every audience lives in a channel kit, and each live channel keeps its own', async () => {
  const { REGISTRY_META } = await import('../studio/lib/template-registry.data.js');
  const { resolveBrand } = await import('../lib/brand-resolve.mjs');
  const { resolveStyle } = await import('../lib/script-styles.mjs');
  for (const [id, m] of Object.entries(REGISTRY_META)) if (m?.script_style) assert.equal(m.script_style.audience, undefined, id);
  const mr = resolveBrand('money-rulebook');
  assert.equal(mr.audience, 'people in the US fixing everyday money habits');
  assert.equal(resolveStyle(REGISTRY_META['red-flags-explained'], { audience: mr.audience }).audience, mr.audience, 'its prompt is unchanged');
});
