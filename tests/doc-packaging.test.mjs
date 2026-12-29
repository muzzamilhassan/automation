// Titles and chapters packaging — spec docs/superpowers/specs/2026-12-13-editorial-deck-template-design.md (E40–E42)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { docPackagingOf, packagedTitle, packagedChapterLines, packagedDescription, dayNames } from '../lib/doc-packaging.mjs';
import { docTitleFor } from '../lib/titles.mjs';
import { docStoryPlan, docStoryPlanLines } from '../lib/doc-template.mjs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';

const PKG_META = { story_structure: { sections: ['hook', 'chapters:8', 'outro'], chapter_min_words: 110,
  title_patterns: ['who-really-pays ("Who Really Pays for X?")'], packaging: { title_suffix: false, title_shapes: true, description: 'plain' } } };

test('packaging is read only when declared (default-inert)', () => {
  assert.equal(docPackagingOf(null), null);
  assert.equal(docPackagingOf({ story_structure: { sections: [] } }), null);
  assert.deepEqual(docPackagingOf(PKG_META), { titleSuffix: false, titleShapes: true, description: 'plain' });
});

test('E40: no authority tail when the template turns it off; everyone else keeps docTitleFor exactly', () => {
  const title = 'Who Really Pays the AI Data Center Power Bill?';
  assert.equal(packagedTitle(title, 'AI & future tech Wisdom', docPackagingOf(PKG_META)), title);
  assert.equal(packagedTitle(title, 'AI & future tech Wisdom', null), docTitleFor(title, 'AI & future tech Wisdom'));
  assert.equal(packagedTitle(title, 'Market Wisdom', { titleSuffix: true }), docTitleFor(title, 'Market Wisdom'));
  const long = 'word '.repeat(40).trim();
  const out = packagedTitle(long, 'X', docPackagingOf(PKG_META));
  assert.ok(out.length <= 100 && !/\bwor…$/.test(out), 'still capped at 100, never cut mid-word');
});

test('E41: the title shapes reach the doc prompt only for a template that asks for them', () => {
  const line = docStoryPlanLines(docStoryPlan(PKG_META));
  assert.match(line, /TITLE/);
  assert.match(line, /Who Really Pays for X\?/);
  assert.match(line, /60 characters/);
  const plain = { story_structure: { ...PKG_META.story_structure, packaging: undefined } };
  assert.equal(docStoryPlanLines(docStoryPlan(plain)), 'Episode section plan: hook -> outro; exactly 8 chapters. Every chapter text MUST be at least 110 words.');
});

test('E41: editorial-deck (and its dark twin) declares packaging and the proven title shapes; only Dark Speech, Quiet Documentary and Simple Explainer have their own (Word by Word shares the script side of the deck)', () => {
  const declaring = Object.entries(REGISTRY_META).filter(([, m]) => m && m.story_structure && m.story_structure.packaging).map(([k]) => k);
  assert.deepEqual(declaring.sort(), ['compass-drawings', 'dark-speech', 'editorial-deck', 'editorial-deck-archive', 'editorial-deck-dark', 'editorial-deck-ledger', 'money-page', 'quiet-documentary', 'simple-explainer', 'urdu-psychology', 'word-by-word']); // + the two T2 looks of the dark deck (2026-12-23)
  const pats = REGISTRY_META['editorial-deck'].story_structure.title_patterns.join(' ');
  for (const shape of ['Nobody Has Explained', 'Who Really Pays', 'The Entire', 'Most Confused', 'Finally Make Sense']) assert.match(pats, new RegExp(shape));
  assert.doesNotMatch(pats, /Cloud X Berry|CxB/i, 'shapes, never another channel');
  assert.deepEqual(docPackagingOf(REGISTRY_META['editorial-deck']), { titleSuffix: false, titleShapes: true, description: 'plain' });
});

test('E42: the first chapter is "Intro"; the rest are untouched', () => {
  const lines = ['00:00 Who Really Pays the AI Data Center Power Bill?', '00:28 The Rack That Drinks Like a City', '06:23 The takeaway'];
  assert.deepEqual(packagedChapterLines(lines), ['00:00 Intro', '00:28 The Rack That Drinks Like a City', '06:23 The takeaway']);
  assert.deepEqual(packagedChapterLines([]), []);
});

test('E42: day names read in full', () => {
  assert.equal(dayNames(['Thu']), 'Thursday');
  assert.equal(dayNames(['Mon', 'Thu']), 'Monday and Thursday');
  assert.equal(dayNames(['Mon', 'Wed', 'Fri']), 'Monday, Wednesday and Friday');
  assert.equal(dayNames([]), '');
});

test('E42: the plain description is honest — no "daily", the real days, chapters with "Intro"', () => {
  const d = packagedDescription({
    title: 'Who Really Pays the AI Data Center Power Bill?', label: 'Behind The AI Bill',
    intro: 'One AI rack can pull the power of a small town.', outro: 'Subscribe for the next one.',
    chapterLines: ['00:00 Who Really Pays the AI Data Center Power Bill?', '00:28 The Rack That Drinks Like a City'],
    hashtags: '#aimoney #aibusiness', docDays: ['Thu'], musicCredit: null,
  });
  const lines = d.split('\n');
  assert.equal(lines[0], 'Behind The AI Bill explains: Who Really Pays the AI Data Center Power Bill?');
  assert.ok(lines.includes('Chapters:'));
  assert.ok(lines.includes('00:00 Intro'));
  assert.ok(lines.includes('New episodes every Thursday.'));
  assert.doesNotMatch(d, /daily|every day/i);
  assert.match(d, /#aimoney/);
  const none = packagedDescription({ title: 'T', label: 'L', intro: 'I', outro: 'O', chapterLines: [], hashtags: '', docDays: [], musicCredit: '🎵 Track by Artist' });
  assert.doesNotMatch(none, /New episodes/, 'no days configured: no promise made');
  assert.doesNotMatch(none, /Chapters:/, 'no chapters: no empty heading');
  assert.match(none, /Track by Artist/);
});
