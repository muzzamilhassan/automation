// docs/qa/script-intelligence-qa.md — T1–T3, K1, K5 (spec §12).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateScriptStyle, validateQuality, STYLE_PRESET_IDS } from '../studio/lib/script-style-schema.mjs';
import { PRESETS, resolveStyle, resolveQuality, styleBlock, applyDocStyle } from '../lib/script-styles.mjs';
import { validateRegistryMeta } from '../studio/lib/template-registry.js';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';

const LEGACY = 'HOW IT MUST SOUND — told out loud by one storyteller to one listener, never read like an article:\n- Open chapters on a moment.';
const PROMPT = `You write premium long-form YouTube documentary episodes for "X" (Niche: n), in the style of top A channels for a US audience.
Episode theme: t.
STRICT RULES: … closes a payoff.
${LEGACY}
Return ONLY valid JSON:
{"title":"…","intro":"…","chapters":[],"outro":"2 sentences with a natural subscribe push"}`;

test('schema: a full valid script_style and quality pass', () => {
  assert.deepEqual(validateScriptStyle({ preset: 'finance-explainer', audience: 'US adults in debt', tone: 'calm', narration: 'analyst', storytelling: 'myth-buster', hook_styles: ['stakes', 'myth'], cta: { style: 'soft', placement: 'end' }, sentence_words: { target: 14, max: 28 }, allow_imagine: false, banned_phrases: ['financial freedom'], language: 'en' }), []);
  assert.deepEqual(validateQuality({ mode: 'shadow', min_overall: 3.6, min_dimension: { accuracy: 4 }, max_refine_rounds: 2 }), []);
});

test('schema: closed vocabularies, ranges and English-only are enforced (T2)', () => {
  const bad = [
    { preset: 'nope' }, { preset: 'educational', language: 'ur' }, { preset: 'educational', cta: { style: 'loud' } },
    { preset: 'educational', sentence_words: { target: 20, max: 10 } }, { preset: 'educational', banned_phrases: [3] },
    { preset: 'educational', hook_styles: ['clickbait'] }, { preset: 'educational', narration: 'robot' }, { audience: 'x' },
    { preset: 'educational', allow_imagine: 'no' },
  ];
  for (const s of bad) assert.ok(validateScriptStyle(s).length > 0, JSON.stringify(s));
  for (const q of [{ mode: 'loud' }, { mode: 'shadow', min_overall: 6 }, { mode: 'shadow', min_dimension: { charm: 3 } }, { mode: 'shadow', max_refine_rounds: 9 }]) {
    assert.ok(validateQuality(q).length > 0, JSON.stringify(q));
  }
});

// Phase 3 (owner-approved 2026-12-17): exactly these 4 templates carry a style; none has a quality block yet.
// the 4 templates live channels use: style + enforcing reviewer (owner 2026-12-17)
const LIVE = { 'editorial-deck': 'explainer-tech', 'editorial-deck-dark': 'finance-explainer', 'red-flags-explained': 'finance-explainer', 'old-verses-storybook': 'documentary' };
// owner 2026-12-17 "turn on styles for all templates": every assignable template has a style; deprecated ones none
const STYLED = { ...LIVE, 'cashflow-challenge-storybook': 'finance-explainer', 'money-flow-diagram': 'finance-explainer', 'mr-case-files-storybook': 'finance-explainer', 'paper-trail-storybook': 'finance-explainer', 'silicon-pulse-storybook': 'explainer-tech', 'switchboard-storybook': 'educational', 'systems-diagram': 'explainer-tech', 'iron-five-storybook': 'motivational', 'night-signal-storybook': 'educational', 'lecture-notes-paper': 'educational', 'living-map-atlas': 'documentary', 'living-images': 'documentary',
  // T2 (2026-12-23): the two looks of the dark deck share its style; not assigned to any channel yet
  'editorial-deck-ledger': 'finance-explainer', 'editorial-deck-archive': 'finance-explainer',
  // 2026-12-26: Word by Word, the editorial deck's script side with its own picture side
  'word-by-word': 'explainer-tech',
  // 2026-12-27: Dark Speech, one speaker to one listener
  'dark-speech': 'speech',
  // 2026-12-28: Quiet Documentary, one true story told calmly
  'quiet-documentary': 'quiet-story',
  // 2026-12-29: Simple Explainer, AI in very easy words
  'simple-explainer': 'easy-words', 'urdu-psychology': 'educational', 'money-page': 'money-page', 'compass-drawings': 'compass' };

test('K5: every registry entry still validates; every assignable template has its style and the low-bar enforcing reviewer', () => {
  for (const [id, meta] of Object.entries(REGISTRY_META)) {
    if (!meta) continue;
    assert.equal(meta.script_style?.preset, STYLED[id], id);
    // owner 2026-12-17: enforce with the low bar on every assignable template; deprecated ones have no quality block
    const q = meta.quality && { mode: meta.quality.mode, min_overall: meta.quality.min_overall, min_dimension: meta.quality.min_dimension, lint_blocks_hold: meta.quality.lint_blocks_hold, max_refine_rounds: meta.quality.max_refine_rounds, packaging: meta.quality.packaging, research: meta.quality.research };
    assert.deepEqual(q, meta.deprecated ? undefined : { mode: 'enforce', min_overall: 2.0, min_dimension: { accuracy: 1, hook: 1, human_tone: 1 }, lint_blocks_hold: false, max_refine_rounds: 1, packaging: 'on', research: 'on' }, id);
    if (meta.script_style) assert.equal(validateRegistryMeta(meta).ok, true, id);
  }
  assert.equal(REGISTRY_META['editorial-deck-dark'].script_style.audience, undefined, 'the dark deck never inherits the light deck AI audience');
  const editorial = REGISTRY_META['editorial-deck'];
  assert.equal(validateRegistryMeta(editorial).ok, true);
  const broken = validateRegistryMeta({ ...editorial, script_style: { preset: 'nope' }, quality: { mode: 'x' } });
  assert.equal(broken.ok, false);
  assert.ok(broken.errors.some((e) => e.startsWith('script_style')));
  assert.ok(broken.errors.some((e) => e.startsWith('quality')));
  assert.equal(validateRegistryMeta({ ...editorial, script_style: { preset: 'educational' }, quality: { mode: 'shadow' } }).ok, true);
});

test('presets: one per id, each with narration, hook styles, CTA and sentence lengths', () => {
  assert.deepEqual(Object.keys(PRESETS).sort(), [...STYLE_PRESET_IDS].sort());
  for (const [id, p] of Object.entries(PRESETS)) {
    assert.ok(p.narration && p.hook_styles.length && p.cta?.style && p.sentence_words?.max > p.sentence_words?.target, id);
  }
});

test('K1: a template without script_style → resolveStyle is null and applyDocStyle returns the prompt byte for byte', () => {
  for (const [id, meta] of Object.entries(REGISTRY_META)) if (meta && !meta.script_style) assert.equal(resolveStyle(meta, { audience: 'kit audience' }), null, id);
  assert.equal(resolveStyle(null, {}), null);
  assert.equal(applyDocStyle(PROMPT, null, { storytellerRules: LEGACY }), PROMPT);
});

test('T1: preset ◄ template ◄ kit; banned phrases are merged', () => {
  const s = resolveStyle({ script_style: { preset: 'educational', tone: 'warm', banned_phrases: ['a'] } }, { audience: 'nurses', bannedPhrases: ['b'] });
  assert.equal(s.narration, PRESETS.educational.narration);
  assert.equal(s.tone, 'warm');
  assert.equal(s.audience, 'nurses');
  assert.deepEqual(s.banned_phrases, ['a', 'b']);
  const t = resolveStyle({ script_style: { preset: 'educational', audience: 'teachers' } }, {});
  assert.equal(t.audience, 'teachers');
});

test('applyDocStyle: replaces the shared storyteller rules, the audience and the CTA; T3 bans Imagine openings', () => {
  const style = resolveStyle({ script_style: { preset: 'finance-explainer', audience: 'US adults paying off credit cards', allow_imagine: false, cta: { style: 'question' }, banned_phrases: ['financial freedom'] } }, {});
  const out = applyDocStyle(PROMPT, style, { storytellerRules: LEGACY });
  assert.ok(!out.includes(LEGACY));
  assert.ok(out.includes(styleBlock(style, { storytellerRules: LEGACY })));
  assert.ok(out.includes('for this audience: US adults paying off credit cards'));
  assert.ok(!out.includes('natural subscribe push'));
  assert.ok(/question for the viewer/i.test(out));
  assert.ok(/never open the intro or a chapter with "Imagine" or "Picture"/i.test(out));
  assert.ok(out.includes('financial freedom'));
  assert.ok(out.includes('Return ONLY valid JSON'));
});

test('applyDocStyle: the documentary preset keeps the legacy storyteller rules verbatim', () => {
  const style = resolveStyle({ script_style: { preset: 'documentary' } }, {});
  const out = applyDocStyle(PROMPT, style, { storytellerRules: LEGACY });
  assert.ok(out.includes(LEGACY));
});

test('applyDocStyle: if the prompt drifted and the rules are not found, the style block is appended, never dropped', () => {
  const style = resolveStyle({ script_style: { preset: 'educational' } }, {});
  const out = applyDocStyle('A different prompt.', style, { storytellerRules: LEGACY });
  assert.ok(out.startsWith('A different prompt.'));
  assert.ok(out.includes(styleBlock(style, { storytellerRules: LEGACY })));
});

test('resolveQuality: off by default; template values over defaults', () => {
  assert.deepEqual(resolveQuality(REGISTRY_META['documentary-frames']).mode, 'off'); // deprecated: no quality block
  assert.equal(resolveQuality(REGISTRY_META['editorial-deck']).mode, 'enforce');
  const q = resolveQuality({ quality: { mode: 'shadow', min_overall: 3.2 } });
  assert.equal(q.mode, 'shadow');
  assert.equal(q.min_overall, 3.2);
  assert.ok(q.min_dimension.accuracy >= 1);
});

test('wiring: the doc lane passes its prompt through applyDocStyle with the template and the legacy rules', async () => {
  const fs = await import('node:fs');
  const dd = fs.readFileSync(new URL('../yt-deepdive.mjs', import.meta.url), 'utf8');
  const src = dd.replace(/\r\n/g, '\n');
  assert.match(src, /const LONG_PROMPT = \(b, theme, docPlan = null\) => applyDocStyle\(`You write premium/);
  assert.match(src, /'Exactly 8 chapters\. Every chapter text MUST be 120-150 words\.'\}`, DOC_STYLE, \{ storytellerRules: STORYTELLER_RULES, brief: DOC_BRIEF \}\);/);
  const set = src.indexOf('DOC_STYLE = styleForTurn(resolveStyle(docTemplate,');
  assert.ok(set > 0 && set < src.indexOf('await groundedScript({'), 'the style is resolved before the script is written');
});

test('drafts approve route refuses an invalid script_style / quality before committing (§12.3)', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../studio/app/api/templates/drafts/route.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const approve = src.indexOf("if (action === 'approve')");
  const check = src.indexOf('validateScriptStyle(draft.script_style)');
  const commit = src.indexOf('commitDraftApproval(draft)');
  assert.ok(approve > 0 && check > approve && commit > check, 'validation sits between the approve branch and the commit');
  assert.match(src, /status: 422/);
});

test('storyteller + allow_imagine:false: the legacy "open on a moment / Imagine" rule is replaced, never contradicted', () => {
  const RULES = 'HOW IT MUST SOUND — told out loud:\n- Open chapters on a moment, not a definition: a time, a place, a person doing something ("Before dawn. The camp is still asleep."). A made-up scene starts with "Imagine".\n- Talk to the listener as "you".';
  const banned = styleBlock(resolveStyle({ script_style: { preset: 'documentary', allow_imagine: false } }, {}), { storytellerRules: RULES });
  assert.ok(!banned.includes('A made-up scene starts with "Imagine"'));
  assert.ok(!banned.includes('Before dawn'));
  assert.match(banned, /Open chapters on a real moment from the FACTS/);
  assert.ok(banned.includes('- Talk to the listener as "you".'), 'every other legacy line stays');
  const kept = styleBlock(resolveStyle({ script_style: { preset: 'documentary' } }, {}), { storytellerRules: RULES });
  assert.ok(kept.includes(RULES), 'without the ban the legacy rules stay word for word');
});

test('owner 2026-12-17: enforce on the 4 live templates with the LOW bar (overall < 2.0 holds; no dimension floors; lint never holds alone)', async () => {
  const { validateQuality } = await import('../studio/lib/script-style-schema.mjs');
  for (const id of Object.keys(STYLED)) {
    const q = resolveQuality(REGISTRY_META[id]);
    assert.equal(q.mode, 'enforce', id);
    assert.equal(q.min_overall, 2.0, id);
    assert.deepEqual(q.min_dimension, { accuracy: 1, hook: 1, human_tone: 1 }, id);
    assert.equal(q.lint_blocks_hold, false, id);
    assert.deepEqual(validateQuality(REGISTRY_META[id].quality), [], id);
  }
  assert.ok(validateQuality({ mode: 'enforce', lint_blocks_hold: 'no' }).length, 'lint_blocks_hold must be a boolean');
});
