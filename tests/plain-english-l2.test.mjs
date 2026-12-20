// L2 plain English — write simply, warn only (spec docs/superpowers/specs/2026-12-20-plain-english-l2-write-simply.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePlainEnglish, parseGlossary, kitFieldPatch, kitOnlySave, GLOSSARY_MAX } from '../studio/lib/channel-kit-fields.mjs';
import { registryToKit, mergeBrand } from '../lib/brand-resolve.mjs';
import { resolveStyle, styleBlock } from '../lib/script-styles.mjs';
import { plainEnglishReport, PLAIN_ENGLISH_WARN } from '../lib/plain-english.mjs';
import { saveGeneratedScript } from '../lib/review-seams.mjs';

const GLOSSARY = [
  { term: 'investor', plain: 'a person who buys things like stocks to make money over time' },
  { term: 'stock', plain: 'a small piece of a company that you can buy' },
];
const META = { script_style: { preset: 'finance-explainer', allow_imagine: false } };

// ---------------------------------------------------------------- E1 kit fields
test('E1 plainEnglish accepts B1 or empty (off) and refuses anything else', () => {
  assert.deepEqual(parsePlainEnglish('B1'), { ok: true, value: 'B1' });
  assert.deepEqual(parsePlainEnglish(null), { ok: true, value: null });
  assert.deepEqual(parsePlainEnglish(''), { ok: true, value: null });
  for (const bad of ['A1', 'b2', 7, true]) assert.equal(parsePlainEnglish(bad).ok, false);
});

test('E1 glossary: up to 8 items of { term, plain }, tidied; bad items refused with a clear message', () => {
  const ok = parseGlossary([{ term: '  investor ', plain: ' a person who buys   stocks ' }]);
  assert.deepEqual(ok, { ok: true, value: [{ term: 'investor', plain: 'a person who buys stocks' }] });
  assert.deepEqual(parseGlossary(null), { ok: true, value: null });
  assert.deepEqual(parseGlossary([]), { ok: true, value: null });
  assert.equal(GLOSSARY_MAX, 8);
  const nine = Array.from({ length: 9 }, (_, i) => ({ term: `term${'abcdefghi'[i]}`, plain: 'a simple short meaning' }));
  assert.match(parseGlossary(nine).error, /at most 8/);
  assert.match(parseGlossary([{ term: 'one two three four', plain: 'a simple short meaning' }]).error, /1–3 words/);
  assert.match(parseGlossary([{ term: 'stock', plain: 'a piece' }]).error, /3–20 words/);
  assert.match(parseGlossary([{ term: 'stock', plain: 'a piece of a company', extra: 1 }]).error, /only term and plain/);
  assert.match(parseGlossary([{ term: 'stock', plain: 'x' }, { term: 'Stock', plain: 'a piece of a company' }]).error, /.+/);
  assert.match(parseGlossary([{ term: 'stock', plain: 'a piece of a company' }, { term: 'Stock', plain: 'a piece of a company' }]).error, /twice/);
});

test('E1/E7 both fields go through the one-key kit save, together with the audience', () => {
  const body = { slug: 'investors-compass', kit: { audience: 'calm long-term investors', plainEnglish: 'B1', glossary: GLOSSARY } };
  assert.equal(kitOnlySave(body), true);
  const { patch, error } = kitFieldPatch(body.kit);
  assert.equal(error, undefined);
  assert.equal(patch.plainEnglish, 'B1');
  assert.equal(patch.glossary.length, 2);
  assert.match(kitFieldPatch({ plainEnglish: 'C2' }).error, /plainEnglish/);
});

// ---------------------------------------------------------------- E2 kit → style
test('E2 registryToKit carries the fields only when declared', () => {
  const on = registryToKit({ slug: 'investors-compass', kit: { plainEnglish: 'B1', glossary: GLOSSARY } });
  assert.equal(on.plainEnglish, 'B1');
  assert.deepEqual(on.glossary, GLOSSARY);
  const off = registryToKit({ slug: 'debt-free-doctrine', kit: {} });
  assert.equal(off.plainEnglish, undefined);
  assert.equal(off.glossary, undefined);
});

test('E2 the merged brand (legacy kit + registry entry) still carries the switch to the writer', () => {
  const merged = mergeBrand({ label: 'Investor\'s Compass', niche: 'Investing' }, registryToKit({ slug: 'investors-compass', kit: { plainEnglish: 'B1', glossary: GLOSSARY } }));
  assert.equal(merged.plainEnglish, 'B1');
  assert.deepEqual(merged.glossary, GLOSSARY);
});

test('E2 only a channel with the switch on gets plain English; the template stays the same', () => {
  const on = resolveStyle(META, { plainEnglish: 'B1', glossary: GLOSSARY });
  assert.deepEqual(on.plain_english, { level: 'B1', glossary: GLOSSARY });
  const sameTemplateOtherChannel = resolveStyle(META, {});
  assert.equal(sameTemplateOtherChannel.plain_english, undefined);
  assert.equal(META.script_style.plain_english, undefined);
});

// ---------------------------------------------------------------- E3/E4 writer instructions
test('E3 with the switch off the writer instructions are byte-for-byte unchanged (glossary alone does nothing)', () => {
  const base = styleBlock(resolveStyle(META, {}));
  assert.equal(styleBlock(resolveStyle(META, { plainEnglish: null, glossary: GLOSSARY })), base);
  assert.doesNotMatch(base, /Plain English|CEFR/);
});

test('E3 with the switch on: B1 rules, the key terms, and a sentence rule of ~13 words, never over 20', () => {
  const block = styleBlock(resolveStyle(META, { plainEnglish: 'B1', glossary: GLOSSARY }));
  assert.match(block, /Plain English \(CEFR B1\)/);
  assert.match(block, /investor — a person who buys things like stocks/);
  assert.match(block, /stock — a small piece of a company/);
  assert.match(block, /about 13 words on average and never more than 20/);
  assert.doesNotMatch(block, /never more than 28/); // the preset's own cap is replaced, not repeated
});

test('E4 numbers stay exactly as in the FACTS; the rules never ask for rounding', () => {
  const block = styleBlock(resolveStyle(META, { plainEnglish: 'B1', glossary: GLOSSARY }));
  assert.match(block, /exactly as (?:it is |they are )?in the FACTS/);
  assert.doesNotMatch(block, /round/i);
});

// ---------------------------------------------------------------- E5/E6 the stored report
const SCRIPT = {
  intro: 'Prices rise. The bank pays the fee.',
  chapters: [{ title: 'One', text: 'Investors buy stocks. Valuation models decouple from earnings.' }],
  outro: 'You can save money.',
};

test('E5 the report measures intro, chapters and outro; glossary terms count as known; warnings use the L1 limits', () => {
  const r = plainEnglishReport(SCRIPT, { level: 'B1', glossary: GLOSSARY });
  assert.equal(r.mode, 'warn');
  assert.equal(r.level, 'B1');
  assert.ok(r.metrics.words >= 17);
  assert.ok(!r.top_off_list.some((o) => o.word === 'investors' || o.word === 'stocks'), JSON.stringify(r.top_off_list));
  assert.ok(r.top_off_list.some((o) => o.word === 'valuation'));
  assert.ok(r.top_off_list.length <= 20);
  assert.ok(r.warnings.some((w) => w.code === 'known_words_low' && w.limit === PLAIN_ENGLISH_WARN.knownMin));
  assert.deepEqual(PLAIN_ENGLISH_WARN, { knownMin: 0.93, aboveB1Max: 0.13, meanSentenceMax: 18, longShareMax: 0.31, abbreviationsMax: 3, glossaryMax: 8 });
});

test('E5 without the switch the report still runs (level null) so every channel has a baseline', () => {
  const r = plainEnglishReport(SCRIPT, {});
  assert.equal(r.level, null);
  assert.ok(r.top_off_list.some((o) => o.word === 'investors'));
});

test('E6 a broken input gives { error } instead of throwing', () => {
  const evil = { get intro() { throw new Error('boom'); } };
  const r = plainEnglishReport(evil, { level: 'B1' });
  assert.match(r.error, /boom/);
});

test('E5/E6 the save stores the report beside quality; a report with an error is still saved', async () => {
  const saved = [];
  const store = { async saveScript(f) { saved.push(f); return { ok: true, id: 's1' }; } };
  const base = { scriptStore: store, channelId: 'investors-compass', kind: 'doc', script: { hook: 'T', points: [{ title: 'a', line: 'b' }], closing: 'c' } };
  const r1 = await saveGeneratedScript({ ...base, plainEnglish: { version: 1, mode: 'warn', level: 'B1', warnings: [] } });
  assert.equal(r1.ok, true);
  assert.equal(saved[0].fullRenderInput.plain_english.level, 'B1');
  const r2 = await saveGeneratedScript({ ...base, plainEnglish: { error: 'boom' } });
  assert.equal(r2.ok, true);
  assert.deepEqual(saved[1].fullRenderInput.plain_english, { error: 'boom' });
  const r3 = await saveGeneratedScript(base);
  assert.equal(r3.ok, true);
  assert.equal(saved[2].fullRenderInput.plain_english, undefined);
});

// ---------------------------------------------------------------- E7 the panel's text box ⇄ glossary
import { glossaryFromText, glossaryToText } from '../studio/lib/channel-kit-fields.mjs';

test('E7 the key-terms box reads one term per line ("term — meaning", also " - " or ":"), skipping blank lines', () => {
  const r = glossaryFromText('investor — a person who buys stocks to make money\n\n  stock - a small piece of a company  \ninflation: when prices go up over time');
  assert.deepEqual(r, { ok: true, value: [
    { term: 'investor', plain: 'a person who buys stocks to make money' },
    { term: 'stock', plain: 'a small piece of a company' },
    { term: 'inflation', plain: 'when prices go up over time' },
  ] });
  assert.deepEqual(glossaryFromText('   '), { ok: true, value: null });
  assert.match(glossaryFromText('investor a person who buys stocks').error, /line 1/);
});

test('E7 the saved glossary shows back in the box exactly as it parses', () => {
  const text = glossaryToText(GLOSSARY);
  assert.equal(text, 'investor — a person who buys things like stocks to make money over time\nstock — a small piece of a company that you can buy');
  assert.deepEqual(glossaryFromText(text).value, GLOSSARY);
});
