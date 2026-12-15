// Script quality beside the facts (2026-12-13, owner: "deeply audit" — the editorial-deck script
// had a 39-word hook and chapters starting mid-thought after unsupported sentences were cut).
// Both are retried with the problem named, then the best version is kept — NEVER a block.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkScript } from '../lib/claim-check.mjs';
import { groundedScript, qualityProblems } from '../lib/grounded-script.mjs';

const PACK = {
  sources: [{ url: 'https://www.iea.org/x', title: 'IEA' }],
  facts: [{ n: 1, text: 'Data centres accounted for around 1.5% of the world’s electricity consumption in 2024, or 415 terawatt-hours (TWh).', source: 0 }],
};
PACK.corpus = PACK.facts.map((f) => f.text).join(' ') + ' International Energy Agency.';

const filler = 'The power moves through the grid and into the building where the chips are waiting for the next question to arrive. ';
const chapter = (first = '') => ({ title: 'The meter', text: `${first}${filler.repeat(5)}In 2024, data centres used about 415 terawatt-hours. [F1]` });
const HOOK = 'A question is never free. ' + 'Someone holds the receipt for every answer you get, and the meter keeps running long after you close the app. '.repeat(3);
const GOOD = { title: 'Who Pays for AI?', intro: HOOK, chapters: [1, 2, 3, 4, 5].map(() => chapter()), outro: 'Subscribe to follow the money. See you next time.' };
const words = (t) => String(t).split(/\s+/).filter(Boolean).length;

test('hookShort: a template asking for a timed hook flags an intro shorter than its floor', () => {
  const r = checkScript(structuredClone(GOOD), PACK, { minIntroWords: 59 });
  assert.equal(r.status, 'passed');
  assert.equal(r.hookShort, false);
  assert.equal(r.hookWords, words(HOOK));
  const short = checkScript({ ...structuredClone(GOOD), intro: 'A question is never free. Someone holds the receipt.' }, PACK, { minIntroWords: 59 });
  assert.equal(short.status, 'passed', 'a short hook is not a fact problem');
  assert.equal(short.hookShort, true);
  assert.equal(checkScript({ ...structuredClone(GOOD), intro: 'Short.' }, PACK).hookShort, false, 'no template floor = never flagged');
});

test('openingsDropped: repair cutting a chapter\'s FIRST sentence is named; a later cut is not', () => {
  const first = structuredClone(GOOD);
  first.chapters[2] = chapter('A Texas family saved $420 in a season. ');
  const r = checkScript(first, PACK, { repair: true });
  assert.equal(r.status, 'passed');
  assert.deepEqual(r.openingsDropped, ['chapter 3']);
  const later = structuredClone(GOOD);
  later.chapters[2].text += ' A Texas family saved $420 in a season.';
  assert.deepEqual(checkScript(later, PACK, { repair: true }).openingsDropped, []);
});

test('the writer is asked again with the quality problem named, and the clean version wins', async () => {
  const cut = structuredClone(GOOD);
  cut.chapters[1] = chapter('A Texas family saved $420 in a season. ');
  const versions = [cut, structuredClone(GOOD)];
  const prompts = [];
  const g = await groundedScript({ prompt: 'P', theme: 't', pack: PACK, write: async (p) => { prompts.push(p); return structuredClone(versions.shift()); } });
  assert.equal(prompts.length, 2, 'asked once more');
  assert.match(prompts[1], /chapter 2: its first sentence could not be verified/);
  assert.equal(g.factCheck.status, 'passed');
  assert.deepEqual(g.factCheck.openingsDropped, []);
});

test('a short hook is retried with its length named; the longer hook wins', async () => {
  const versions = [{ ...structuredClone(GOOD), intro: 'A question is never free.' }, structuredClone(GOOD)];
  const prompts = [];
  const g = await groundedScript({ prompt: 'P', theme: 't', pack: PACK, minIntroWords: 59, write: async (p) => { prompts.push(p); return structuredClone(versions.shift()); } });
  assert.match(prompts[1], /the hook is only 5 words — write a hook of at least 59 words/);
  assert.equal(g.factCheck.hookWords, words(HOOK));
  assert.equal(g.factCheck.hookTarget, 59);
  assert.equal(g.script.intro, HOOK.trim());
});

test('NEVER a block: if every try keeps the quality problem, the best passed script is still used', async () => {
  const g = await groundedScript({ prompt: 'P', theme: 't', pack: PACK, minIntroWords: 59, write: async () => ({ ...structuredClone(GOOD), intro: 'A question is never free.' }) });
  assert.equal(g.factCheck.status, 'passed');
  assert.equal(g.factCheck.hookWords, 5);
  // and a quality retry never swaps a passed script for one that fails the facts
  const versions = [{ ...structuredClone(GOOD), intro: 'A question is never free.' }, { ...structuredClone(GOOD), title: 'How 42% Vanished' }, { ...structuredClone(GOOD), title: 'How 42% Vanished' }];
  const h = await groundedScript({ prompt: 'P', theme: 't', pack: PACK, minIntroWords: 59, write: async () => structuredClone(versions.shift()) });
  assert.equal(h.factCheck.status, 'passed');
  assert.equal(h.script.title, 'Who Pays for AI?');
});

test('a clean first answer costs ONE call, exactly as before', async () => {
  let calls = 0;
  await groundedScript({ prompt: 'P', theme: 't', pack: PACK, minIntroWords: 59, write: async () => { calls++; return structuredClone(GOOD); } });
  assert.equal(calls, 1);
  assert.deepEqual(qualityProblems({ hookShort: false, openingsDropped: [] }, 59), []);
});

// E45 (editorial-deck spec, 2026-12-15 "longer flagship videos"): a template that declares a chapter
// word RANGE gets short chapters sent back like a short hook — still never a block.
const longChapter = () => ({ title: 'The meter', text: `${filler.repeat(7)}In 2024, data centres used about 415 terawatt-hours. [F1]` });
const LONG = { ...structuredClone(GOOD), chapters: [1, 2, 3, 4, 5].map(() => longChapter()) };

test('E45: shortChapters names each chapter under the target; no target = no new field', () => {
  const r = checkScript(structuredClone(GOOD), PACK, { chapterTarget: 153 });
  assert.equal(r.status, 'passed', 'a short chapter is not a fact problem');
  assert.equal(r.shortChapters.length, 5);
  assert.deepEqual(r.shortChapters[0], { n: 1, words: words(GOOD.chapters[0].text.replace(/\s*\[F1\]/, '')) });
  assert.deepEqual(checkScript(structuredClone(LONG), PACK, { chapterTarget: 153 }).shortChapters, []);
  assert.equal('shortChapters' in checkScript(structuredClone(GOOD), PACK), false, 'without a target the result is unchanged');
});

test('E45: short chapters are retried with their lengths named; the longer version wins', async () => {
  const versions = [structuredClone(GOOD), structuredClone(LONG)];
  const prompts = [];
  const g = await groundedScript({ prompt: 'P', theme: 't', pack: PACK, chapterTarget: 153, write: async (p) => { prompts.push(p); return structuredClone(versions.shift()); } });
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /chapter 1 is only \d+ words — write at least 153 words/);
  assert.equal(g.factCheck.chapterTarget, 153);
  assert.deepEqual(g.factCheck.shortChapters, []);
  assert.equal(words(g.script.chapters[0].text), words(LONG.chapters[0].text.replace(/\s*\[F1\]/, '')));
});

test('E45: NEVER a block — short chapters on every try still ship the best passed script', async () => {
  const g = await groundedScript({ prompt: 'P', theme: 't', pack: PACK, chapterTarget: 153, write: async () => structuredClone(GOOD) });
  assert.equal(g.factCheck.status, 'passed');
  assert.equal(g.factCheck.shortChapters.length, 5);
});

test('E45: without a chapter target nothing changes (no note, no new fact-check fields)', async () => {
  const prompts = [];
  const g = await groundedScript({ prompt: 'P', theme: 't', pack: PACK, write: async (p) => { prompts.push(p); return structuredClone(GOOD); } });
  assert.equal(prompts.length, 1);
  assert.equal('chapterTarget' in g.factCheck, false);
  assert.equal('shortChapters' in g.factCheck, false);
  assert.deepEqual(qualityProblems({ hookShort: false, openingsDropped: [] }), []);
});
