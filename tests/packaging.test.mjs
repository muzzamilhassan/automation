// docs/qa/script-intelligence-qa.md — P1–P5 (spec §10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildPackagingPrompt, validatePackaging, chooseTitle, packagingFor, KEYWORD_PROVENANCE } from '../lib/packaging.mjs';

const SCRIPT = {
  title: 'Why Banks Pay You Less Than Inflation',
  intro: 'Your savings account pays almost nothing. Banks lend that money out at 7 percent.',
  chapters: [{ title: 'The spread', text: 'The gap between what banks pay savers and what they charge borrowers is their profit. Inflation eats the rest of your savings.' }],
  outro: 'Know the spread and you know the game.',
};
const SOURCES = ['https://en.wikipedia.org/wiki/Net_interest_margin'];
const reply = (over = {}) => ({
  title_variants: [
    { text: 'Why Your Savings Lose to Inflation', type: 'problem', primary_keyword: 'savings inflation' },
    { text: 'The Bank Spread: How Banks Profit From Your Savings', type: 'educational', primary_keyword: 'bank spread' },
    { text: 'YOU WON\'T BELIEVE What Banks Do!!!', type: 'curiosity', primary_keyword: 'banks' },
    { text: 'Banks Pay 2% and Charge 29%', type: 'search', primary_keyword: 'bank interest' },
  ],
  thumbnail_concepts: [{ text: 'THE SPREAD', visual: 'two arrows, one small one large', pairs_with_title: 1 }, { text: 'Banks Pay 2% Lend 29%', visual: 'x', pairs_with_title: 0 }],
  description: { opening: 'Your savings account pays almost nothing while banks lend that money at 7 percent. Here is where the difference goes.', overview: 'How the bank spread works.', topics: ['the spread', 'inflation'], resources: [...SOURCES, 'https://made-up.example/report'], secondary_keywords: ['net interest margin'] },
  keywords: { primary: { text: 'bank spread', provenance: ['viewer_search_term'] }, secondary: [{ text: 'savings inflation', provenance: ['made_up_source'] }], long_tail: [], questions: [{ text: 'why do banks pay low interest', provenance: ['ai_suggestion'] }] },
  tags: ['bank spread', 'savings', 'inflation', 'celebrity gossip', 'savings'],
  hashtags: ['#banks', '#savings', '#inflation', '#viral', '#money', '#finance', '#extra'],
  ...over,
});

test('prompt: the script, the sources, the allowed title types, JSON-only, no invented numbers', () => {
  const p = buildPackagingPrompt({ script: SCRIPT, channel: 'Money Rulebook', niche: 'personal finance', sources: SOURCES });
  for (const s of ['Why Banks Pay You Less', 'net_interest_margin'.toLowerCase(), 'search', 'curiosity', 'problem', 'educational', 'story']) assert.ok(p.toLowerCase().includes(s.toLowerCase()), s);
  assert.match(p, /ONLY.*JSON/i);
  assert.match(p, /never a number the script does not say/i);
});

test('P1/P2: bait and numbers the script never says are dropped; honest variants kept', () => {
  const v = validatePackaging(reply(), { script: SCRIPT, sources: SOURCES, niche: 'personal finance' });
  const kept = v.titles.filter((t) => t.ok).map((t) => t.text);
  assert.deepEqual(kept, ['Why Your Savings Lose to Inflation', 'The Bank Spread: How Banks Profit From Your Savings']);
  const why = Object.fromEntries(v.titles.filter((t) => !t.ok).map((t) => [t.text, t.reasons.join(' ')]));
  assert.match(why["YOU WON'T BELIEVE What Banks Do!!!"], /bait/);
  assert.match(why['Banks Pay 2% and Charge 29%'], /number/);
  assert.deepEqual(v.thumbnails.map((t) => t.text), ['THE SPREAD'], 'a thumbnail with unsaid numbers is dropped');
});

test('P3: resources only from the saved sources', () => {
  const v = validatePackaging(reply(), { script: SCRIPT, sources: SOURCES });
  assert.deepEqual(v.description.resources, SOURCES);
});

test('P4: keyword provenance is from the allowed list, unknown → ai_suggestion; never a volume', () => {
  const v = validatePackaging(reply({ keywords: { primary: { text: 'bank spread', provenance: ['viewer_search_term'], volume: 9000 }, secondary: [{ text: 'savings inflation', provenance: ['made_up_source'] }], long_tail: [], questions: [] } }), { script: SCRIPT, sources: SOURCES });
  assert.deepEqual(v.keywords.primary, { text: 'bank spread', provenance: ['ai_suggestion'] }, 'a label is not proof: no candidate was supplied');
  assert.deepEqual(v.keywords.secondary[0].provenance, ['ai_suggestion']);
  assert.ok(KEYWORD_PROVENANCE.includes('viewer_search_term') && !KEYWORD_PROVENANCE.includes('search_volume'));
  assert.ok(!JSON.stringify(v.keywords).includes('9000'));
});

test('P5: tags deduped, off-topic dropped, ≤500 chars; hashtags ≤5 and on-topic', () => {
  const v = validatePackaging(reply(), { script: SCRIPT, sources: SOURCES, niche: 'personal finance money' });
  assert.ok(!v.tags.includes('celebrity gossip'));
  assert.equal(new Set(v.tags).size, v.tags.length);
  assert.ok(v.tags.join(',').length <= 500);
  assert.ok(v.hashtags.length <= 5);
  assert.ok(!v.hashtags.includes('#viral'));
  assert.ok(v.hashtags.includes('#savings'));
});

test('chooser: template type order, then the given order; a recent duplicate is skipped', () => {
  const v = validatePackaging(reply(), { script: SCRIPT, sources: SOURCES });
  assert.equal(chooseTitle(v.titles).text, 'Why Your Savings Lose to Inflation');
  assert.equal(chooseTitle(v.titles, { typeOrder: ['educational', 'problem'] }).text, 'The Bank Spread: How Banks Profit From Your Savings');
  assert.equal(chooseTitle(v.titles, { recentTitles: ['Why Your Savings Lose To Inflation'] }).text, 'The Bank Spread: How Banks Profit From Your Savings');
  assert.equal(chooseTitle([]), null);
});

test('packagingFor: one call, one retry, never throws; null when every attempt fails', async () => {
  let n = 0;
  const ok = await packagingFor({ script: SCRIPT, sources: SOURCES, call: async () => (++n === 1 ? 'garbage' : JSON.stringify(reply())) });
  assert.equal(ok.ok, true);
  assert.equal(ok.chosen.text, 'Why Your Savings Lose to Inflation');
  assert.equal(ok.calls, 2);
  const bad = await packagingFor({ script: SCRIPT, sources: SOURCES, call: async () => { throw new Error('down'); } });
  assert.equal(bad.ok, false);
});

test('schema: quality.packaging is off | shadow | on, off by default', async () => {
  const { validateQuality } = await import('../studio/lib/script-style-schema.mjs');
  const { resolveQuality } = await import('../lib/script-styles.mjs');
  assert.deepEqual(validateQuality({ mode: 'off', packaging: 'shadow' }), []);
  assert.ok(validateQuality({ mode: 'off', packaging: 'auto' }).length);
  assert.equal(resolveQuality({}).packaging, 'off');
  assert.equal(resolveQuality({ quality: { mode: 'off', packaging: 'on' } }).packaging, 'on');
});

test('wiring: packaging runs only when the template sets quality.packaging; "on" replaces the title before the duplicate gate', async () => {
  const fs = await import('node:fs');
  const dd = fs.readFileSync(new URL('../yt-deepdive.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const gate = dd.indexOf("if (docQuality.packaging !== 'off')");
  const swap = dd.indexOf("if (docQuality.packaging === 'on' && pk.chosen) script.title = pk.chosen.text;");
  const dup = dd.indexOf('const docDupGen = findDup(script.title');
  assert.ok(gate > 0 && swap > gate && dup > swap, 'packaging sits before the title duplicate gate');
  assert.match(dd, /packaging: packagingRecord,/);
});

test('owner 2026-12-17: packaging on the 4 live doc templates only (was shadow); only "on" swaps the title; cooldown after the call', async () => {
  const fs = await import('node:fs');
  const { REGISTRY_META } = await import('../studio/lib/template-registry.data.js');
  const { resolveQuality } = await import('../lib/script-styles.mjs');
  const ON = new Set(['editorial-deck', 'editorial-deck-dark', 'red-flags-explained', 'old-verses-storybook']);
  for (const [id, m] of Object.entries(REGISTRY_META)) if (m) assert.equal(resolveQuality(m).packaging, m.deprecated ? 'off' : 'on', id); // owner 2026-12-17: on for every assignable template
  const dd = fs.readFileSync(new URL('../yt-deepdive.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const call = dd.indexOf('const pk = await packagingFor({');
  const cool = dd.indexOf('if (pk.calls > 0) await new Promise((r) => setTimeout(r, Number(process.env.QUALITY_COOLDOWN_MS ?? 60000)));');
  assert.ok(call > 0 && cool > call, 'the packaging call is followed by the per-minute cooldown');
  assert.match(dd, /if \(docQuality\.packaging === 'on' && pk\.chosen\) script\.title = pk\.chosen\.text;/, 'only "on" replaces the title');
});

test('P2 (number words): a title or thumbnail with "million"/"thousand"/… the script never says is dropped', () => {
  const v = validatePackaging(reply({ title_variants: [
    { text: 'From Paycheck One to a Million-Dollar Net Worth', type: 'story', primary_keyword: 'net worth' },
    { text: 'Why Your Savings Lose to Inflation', type: 'problem', primary_keyword: 'savings' },
  ], thumbnail_concepts: [{ text: 'MILLION DOLLAR HABIT', visual: 'x', pairs_with_title: 0 }, { text: 'THE SPREAD', visual: 'y', pairs_with_title: 1 }] }), { script: SCRIPT, sources: SOURCES });
  const drop = v.titles.find((t) => t.text.startsWith('From Paycheck'));
  assert.equal(drop.ok, false);
  assert.match(drop.reasons.join(' '), /number not in the script: million/);
  assert.deepEqual(v.thumbnails.map((t) => t.text), ['THE SPREAD']);
  const said = validatePackaging(reply({ title_variants: [{ text: 'How Banks Turn a Thousand Savers Into Profit', type: 'educational', primary_keyword: 'banks' }] }), { script: { ...SCRIPT, intro: `${SCRIPT.intro} A thousand savers fund one loan.` }, sources: SOURCES });
  assert.equal(said.titles[0].ok, true, 'a number word the script says is allowed');
});

test('P4 (provenance): only a keyword that came in as a candidate may keep a non-AI provenance', () => {
  const raw = reply({ keywords: {
    primary: { text: 'personal balance sheet', provenance: ['viewer_search_term'] },
    secondary: [{ text: 'high yield savings', provenance: ['viewer_search_term'] }, { text: 'bank spread', provenance: ['competitor_title', 'ai_suggestion'] }],
    long_tail: [], questions: [],
  } });
  const v = validatePackaging(raw, { script: SCRIPT, sources: SOURCES, candidates: [{ text: 'High Yield Savings', provenance: ['viewer_search_term'] }] });
  assert.deepEqual(v.keywords.primary.provenance, ['ai_suggestion'], 'claimed but never supplied → ai_suggestion');
  assert.deepEqual(v.keywords.secondary[0].provenance, ['viewer_search_term'], 'a supplied candidate keeps its real provenance');
  assert.deepEqual(v.keywords.secondary[1].provenance, ['ai_suggestion']);
});

test('F4 for titles: an investment-advice title is dropped, using claim-check\'s own advice rule', () => {
  const v = validatePackaging(reply({ title_variants: [
    { text: 'You Should Buy Bank Stocks Before Inflation Hits', type: 'search', primary_keyword: 'bank stocks' },
    { text: 'Guaranteed Returns From Your Savings Account', type: 'curiosity', primary_keyword: 'savings' },
    { text: 'Why Your Savings Lose to Inflation', type: 'problem', primary_keyword: 'savings' },
  ] }), { script: SCRIPT, sources: SOURCES });
  const kept = v.titles.filter((t) => t.ok).map((t) => t.text);
  assert.deepEqual(kept, ['Why Your Savings Lose to Inflation']);
  for (const t of v.titles.filter((x) => !x.ok)) assert.match(t.reasons.join(' '), /advice/, t.text);
});

test('owner 2026-12-17: titles ON for every assignable template (deprecated stay off)', async () => {
  const { REGISTRY_META } = await import('../studio/lib/template-registry.data.js');
  const { resolveQuality } = await import('../lib/script-styles.mjs');
  const ON = new Set(['editorial-deck', 'editorial-deck-dark', 'red-flags-explained', 'old-verses-storybook']);
  for (const [id, m] of Object.entries(REGISTRY_META)) if (m) assert.equal(resolveQuality(m).packaging, m.deprecated ? 'off' : 'on', id);
});

test('checkTitleAgainst: the long-video title checks against any source text (used for clip titles)', async () => {
  const { checkTitleAgainst } = await import('../lib/packaging.mjs');
  const src = 'Banks lend your savings out at 7 percent. That gap is their profit.';
  assert.equal(checkTitleAgainst('Why Banks Profit From Your Savings', 'search', src).ok, true);
  assert.equal(checkTitleAgainst('Banks Lend At 9 Percent', 'search', src).ok, false);
  assert.equal(checkTitleAgainst('SHOCKING Bank Secret!!!', 'curiosity', src).ok, false);
  assert.equal(checkTitleAgainst('You Should Buy Bank Stocks Now', 'search', src).ok, false);
  assert.equal(checkTitleAgainst('Why Banks Profit From Your Savings', 'clickbait', src).ok, false, 'unknown type');
});

// Descriptions and tags (owner 2026-12-19: "turn on descriptions and tags too").
test('seoDescription: opening, overview, topics, real chapters, sources, days + subscribe, ≤3 hashtags, music', async () => {
  const { seoDescription } = await import('../lib/doc-packaging.mjs');
  const pkg = { description: { opening: 'Your savings pay almost nothing; here is where the difference goes.', overview: 'How the bank spread works.', topics: ['the spread', 'inflation'], resources: ['https://en.wikipedia.org/wiki/Net_interest_margin'] }, hashtags: ['#banks', '#savings', '#inflation', '#money'] };
  const d = seoDescription({ pkg, label: 'Money Rulebook', chapterLines: ['00:00 Cold open', '01:10 The spread'], docDays: ['Thu'], musicCredit: '🎵 Track by X' });
  const lines = d.split('\n');
  assert.equal(lines[0], pkg.description.opening);
  assert.ok(d.includes('How the bank spread works.'));
  assert.match(d, /In this episode:\n• the spread\n• inflation/);
  assert.match(d, /Chapters:\n00:00 Intro\n01:10 The spread/);
  assert.match(d, /Sources:\nhttps:\/\/en\.wikipedia\.org\/wiki\/Net_interest_margin/);
  assert.match(d, /New episodes every Thursday\. Subscribe to Money Rulebook/);
  assert.ok(d.includes('#banks #savings #inflation') && !d.includes('#money'), 'three hashtags at most');
  assert.ok(d.trim().endsWith('🎵 Track by X'));
  assert.equal(seoDescription({ pkg: { description: { opening: '' } }, label: 'X', chapterLines: [] }), null, 'no checked opening = keep today\'s description');
});

test('wiring: the upload uses the stored packaging description and tags only when its mode is on', () => {
  const src = fs.readFileSync(new URL('../yt-deepdive.mjs', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /let DOC_PACKAGING = null;/);
  assert.match(src, /DOC_PACKAGING = stored\.packaging \|\| null;/);
  assert.match(src, /DOC_PACKAGING = packagingRecord;/);
  assert.match(src, /const seoDesc = DOC_PACKAGING\?\.mode === 'on' \? seoDescription\(/);
  assert.match(src, /tags: uploadTags,/);
});

test('numbers in description topics must be said: dropped by the validator and again at upload (sourceText)', async () => {
  const { seoDescription } = await import('../lib/doc-packaging.mjs');
  const v = validatePackaging(reply({ description: { opening: 'Your savings pay almost nothing.', overview: 'How the spread works.', topics: ['the spread', 'the 10,000-hour rule', 'a million savers'], resources: [] } }), { script: SCRIPT, sources: SOURCES });
  assert.deepEqual(v.description.topics, ['the spread']);
  const src = 'Banks lend at 7 percent. The spread is their profit.';
  const pkg = { description: { opening: 'Why banks profit from savings.', overview: 'They lend at 9 percent.', topics: ['the spread', 'the 10,000-hour rule'] } };
  const d = seoDescription({ pkg, label: 'X', chapterLines: [], sourceText: src });
  assert.ok(d.includes('• the spread') && !d.includes('10,000'), 'an unsaid number in a topic is dropped at upload');
  assert.ok(!d.includes('9 percent'), 'an overview with an unsaid number is left out');
  assert.equal(seoDescription({ pkg: { description: { opening: 'Banks lend at 12 percent.' } }, label: 'X', chapterLines: [], sourceText: src }), null, 'an opening with an unsaid number = keep today\'s description');
});
