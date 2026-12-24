// 2026-12-23 — Investor's Compass panel controls: the plain-English rewrite mode (L3) and the channel's
// topic words, both in the Audience drawer. Spec: docs/superpowers/specs/2026-12-23-ic-panel-controls.md,
// QA: docs/qa/ic-panel-controls-qa.md. Fixtures only: no network, no database, no AI call.
// The drawer uses @/ aliases plain `node --test` cannot resolve, so its wiring is pinned by source scans.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  PLAIN_ENGLISH_REWRITE_CHOICES, rewriteModeOf, parseTopicWords, topicWordsFromText, topicWordsToText,
  audienceExtras, kitFieldPatch, kitOnlySave, KIT_ONLY_KEYS, TOPIC_WORDS_MAX,
} from '../studio/lib/channel-kit-fields.mjs';
import { topicFit } from '../lib/topic-fit.mjs';
import { registryToKit, mergeBrand } from '../lib/brand-resolve.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PANEL = read('studio/components/AudiencePanel.js');
// IC's real kit shape, read-only (T6)
const IC_ENTRY = JSON.parse(read('yt-mcp/studio-channels.json')).channels.find((c) => c.slug === 'investors-compass');
// the channel file now holds IC's real topic words (saved 24 Dec, 8373ace7): the base kit here is IC WITHOUT them
const { topicWords: _savedTopicWords, ...IC_KIT_BASE } = IC_ENTRY.kit || {};
const IC_KIT = { niche: IC_ENTRY.niche, ...IC_KIT_BASE };
const IC_WORDS = ['gold', 'AI bubble', 'trading', 'trader'];

// ---- P1 / P2: the rewrite mode -------------------------------------------------------------------

test('P1 the rewrite choices are Off / Shadow (store only) / On, and anything unknown reads as Off', () => {
  assert.deepEqual(PLAIN_ENGLISH_REWRITE_CHOICES.map((c) => [c.value, c.label]), [['off', 'Off'], ['shadow', 'Shadow (store only)'], ['on', 'On']]);
  for (const v of ['off', 'shadow', 'on']) assert.equal(rewriteModeOf(v), v);
  for (const v of [undefined, null, '', 'ON', 'enforce', true]) assert.equal(rewriteModeOf(v), 'off');
});

test('P1 the drawer shows the rewrite select only while plain English is ticked', () => {
  assert.match(PANEL, /PLAIN_ENGLISH_REWRITE_CHOICES/);
  assert.match(PANEL, /rewriteModeOf\(d\.channel\.kit\?\.plainEnglishRewrite\)/, 'starts at the saved mode');
  const at = PANEL.indexOf('{draftPe ? (');
  assert.ok(at > 0, 'the select sits behind the plain-English switch');
  const block = PANEL.slice(at, at + 1600);
  assert.match(block, /<select\b[\s\S]*id=\{`\$\{id\}-rewrite`\}/);
  assert.match(block, /htmlFor=\{`\$\{id\}-rewrite`\}[^>]*>Rewrite hard sentences</);
  assert.match(block, /PLAIN_ENGLISH_REWRITE_CHOICES\.map\(/);
});

test('P2 the save sends plainEnglishRewrite only when plain English is ticked and the choice changed', () => {
  const base = { pe: true, rewrite: 'shadow', savedRewrite: 'off', words: null, savedWords: null };
  assert.deepEqual(audienceExtras(base), { plainEnglishRewrite: 'shadow' });
  assert.deepEqual(audienceExtras({ ...base, rewrite: 'off', savedRewrite: 'off' }), {}, 'unchanged');
  assert.deepEqual(audienceExtras({ ...base, pe: false }), {}, 'plain English off: never sent');
  assert.deepEqual(audienceExtras({ ...base, rewrite: 'off', savedRewrite: 'on' }), { plainEnglishRewrite: 'off' });
  assert.match(PANEL, /kit: \{ audience: value \|\| null, plainEnglish: draftPe \? 'B1' : null, glossary: terms\.value, \.\.\.extras \}/);
  assert.equal(kitOnlySave({ slug: 'investors-compass', kit: { audience: 'x', plainEnglish: 'B1', glossary: null, plainEnglishRewrite: 'shadow', topicWords: ['gold'] } }), true);
});

// ---- T1–T3: topic words in the kit ---------------------------------------------------------------

test('T1 topicWords: tidy text accepted; empty clears; bad lists refused naming topicWords', () => {
  assert.deepEqual(parseTopicWords(['  gold ', 'AI   bubble', 'trading']), { ok: true, value: ['gold', 'AI bubble', 'trading'] });
  assert.deepEqual(parseTopicWords(null), { ok: true, value: null });
  assert.deepEqual(parseTopicWords([]), { ok: true, value: null });
  assert.deepEqual(parseTopicWords(['  ', 'gold']), { ok: true, value: ['gold'] }, 'blank lines dropped');
  const bad = [
    'gold',                                   // not a list
    [1],                                      // not text
    ['g'],                                    // too short
    ['x'.repeat(41)],                         // too long
    ['one two three four five'],              // too many words
    ['gold', 'Gold'],                         // repeat ignoring case
    ['gold\tbars'],                           // not one line
    Array.from({ length: TOPIC_WORDS_MAX + 1 }, (_, i) => `word${i}`),
  ];
  for (const v of bad) assert.match(parseTopicWords(v).error, /topicWords/, JSON.stringify(v));
  assert.equal(TOPIC_WORDS_MAX, 20);
});

test('T1 the text box reads one per line, commas also split; and writes one per line', () => {
  assert.deepEqual(topicWordsFromText('gold\nAI bubble, trading\r\n\n trader '), { ok: true, value: IC_WORDS });
  assert.deepEqual(topicWordsFromText('   \n'), { ok: true, value: null });
  assert.match(topicWordsFromText('gold\ngold').error, /topicWords/);
  assert.equal(topicWordsToText(IC_WORDS), 'gold\nAI bubble\ntrading\ntrader');
  assert.equal(topicWordsToText(undefined), '');
});

test('T2 topicWords is a one-key kit save key and patches the kit', () => {
  assert.ok(KIT_ONLY_KEYS.includes('topicWords'));
  assert.equal(kitOnlySave({ slug: 'investors-compass', kit: { topicWords: IC_WORDS } }), true);
  assert.deepEqual(kitFieldPatch({ topicWords: [' gold '] }), { patch: { topicWords: ['gold'] } });
  assert.deepEqual(kitFieldPatch({ topicWords: [] }), { patch: { topicWords: null } });
  assert.match(kitFieldPatch({ topicWords: 'gold' }).error, /topicWords/);
});

test('T3 the save sends topicWords only when the list changed (null when emptied)', () => {
  const base = { pe: true, rewrite: 'off', savedRewrite: 'off' };
  assert.deepEqual(audienceExtras({ ...base, words: IC_WORDS, savedWords: null }), { topicWords: IC_WORDS });
  assert.deepEqual(audienceExtras({ ...base, words: [...IC_WORDS], savedWords: IC_WORDS }), {}, 'unchanged');
  assert.deepEqual(audienceExtras({ ...base, words: null, savedWords: ['gold'] }), { topicWords: null });
  assert.deepEqual(audienceExtras({ ...base, pe: false, words: ['gold'], savedWords: null }), { topicWords: ['gold'] }, 'topic words do not need plain English');
});

test('T3 the drawer shows the Topic words box and blocks Save on a bad list', () => {
  assert.match(PANEL, /topicWordsToText\(d\.channel\.kit\?\.topicWords\)/, 'loads the saved list');
  assert.match(PANEL, /htmlFor=\{`\$\{id\}-topics`\}[^>]*>Topic words/);
  assert.match(PANEL, /<textarea\s+id=\{`\$\{id\}-topics`\}/);
  assert.match(PANEL, /const wordsCheck = topicWordsFromText\(draftWords\);/);
  assert.match(PANEL, /isDisabled=\{[^}]*!wordsCheck\.ok/);
});

// ---- T4–T6: the engine side ----------------------------------------------------------------------

test('T4 registryToKit carries topicWords only when it is a non-empty list; mergeBrand keeps it', () => {
  const base = { slug: 'x', label: 'X', niche: 'Investing' };
  assert.deepEqual(registryToKit({ ...base, kit: { topicWords: IC_WORDS } }).topicWords, IC_WORDS);
  assert.equal(registryToKit({ ...base, kit: { topicWords: [] } }).topicWords, undefined);
  assert.equal(registryToKit({ ...base, kit: {} }).topicWords, undefined);
  assert.deepEqual(mergeBrand({ label: 'IC', tags: ['a'] }, registryToKit({ ...base, kit: { topicWords: ['gold'] } })).topicWords, ['gold']);
});

test('T5 a one-word topic word counts (with word forms); a phrase counts only whole', () => {
  const kit = { niche: 'Investing', topicWords: ['trader', 'AI bubble'] };
  assert.equal(topicFit({ title: 'Why every trade needs a stop loss' }, kit).fit, true, 'trader ~ trade');
  assert.equal(topicFit({ title: 'Is the AI bubble about to burst?' }, kit).reason, 'kit phrase "ai bubble"');
  assert.equal(topicFit({ title: 'This new AI tool writes your emails' }, kit).fit, false, '"AI" alone never counts');
  assert.equal(topicFit({ title: 'The bubble tea shop that went viral' }, kit).fit, false, '"bubble" alone never counts');
  assert.equal(topicFit({ title: 'The GTA 6 trader glitch everyone uses' }, kit).fit, false, 'markers still reject first');
  assert.equal(topicFit({ title: 'The and of the' }, { niche: 'x', topicWords: ['the'] }).fit, false, 'stop words ignored');
});

test('T5 no topic words = exactly the old result', () => {
  const titles = ['Gold hits record high as investors flee stocks', 'Is the AI bubble about to burst?', 'One losing trade doesn\'t invalidate a tested strategy', 'GTA 6 trailer breakdown', 'Market Talk - SNL'];
  for (const t of titles) {
    assert.deepEqual(topicFit({ title: t }, { ...IC_KIT, topicWords: [] }), topicFit({ title: t }, IC_KIT), t);
    assert.deepEqual(topicFit({ title: t }, { ...IC_KIT, topicWords: null }), topicFit({ title: t }, IC_KIT), t);
  }
});

test('T6 IC with gold / AI bubble / trading / trader: the three titles fit, GTA is still rejected', () => {
  const kit = { ...IC_KIT, topicWords: IC_WORDS };
  for (const t of ['Gold hits record high as investors flee stocks', 'Is the AI bubble about to burst?', 'One losing trade doesn\'t invalidate a tested strategy']) {
    assert.equal(topicFit({ title: t }, kit).fit, true, t);
  }
  assert.equal(topicFit({ title: 'Gold hits record high as investors flee stocks' }, kit).reason, 'niche word "gold"');
  assert.deepEqual(topicFit({ title: 'GTA 6 trailer breakdown' }, kit), { fit: false, reason: 'game title "GTA"' });
  // without the words the AI-bubble and trade titles are rejected: the words are what changes it
  assert.equal(topicFit({ title: 'Is the AI bubble about to burst?' }, IC_KIT).fit, false);
  assert.equal(topicFit({ title: 'One losing trade doesn\'t invalidate a tested strategy' }, IC_KIT).fit, false);
});
