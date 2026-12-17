// docs/qa/script-intelligence-qa.md — P1–P5 (spec §10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
  assert.deepEqual(v.keywords.primary, { text: 'bank spread', provenance: ['viewer_search_term'] });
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
