// The quiet documentary (docs/superpowers/specs/2026-12-28-quiet-documentary-template.md)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { QUIET, cardFor, cleanSearch, askQuiet, namesIn, numbersSaid, quietClipAllowed, quietClipFits, quietGap, quietPhotoTitle, quietShots, quietThumbRows, readQuietChoices, wordStarts, isQuietTemplate } from '../lib/quiet-plan.mjs';
import { quietVoicePlans } from '../lib/quiet-render.mjs';
import { QUIET_SUBJECTS, quietPack, quietSubject, quietTheme } from '../lib/quiet-subjects.mjs';
import { personSentences, subjectWords, buildFactPack } from '../lib/fact-pack.mjs';
import { speechTimeline } from '../lib/speech-reel.mjs';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';
import { docPresentation } from '../lib/doc-storybook.mjs';
import { docBurnsCaptions } from '../lib/clipper.mjs';
import { resolveStyle, applyDocStyle } from '../lib/script-styles.mjs';

const PARTS = [
  { key: 'intro', title: 'x', no: 0, says: ['Ronald Read swept floors at a department store in Vermont.', 'When he died, he left almost $8 million to a library and a hospital.', 'Nobody knew.'] },
  { key: 'ch1', title: 'The quiet payment', no: 1, says: ['He drove an old car, wore a coat held by a pin, and cut his own wood every single winter of his long life.', 'Most people around him thought he was poor, and he never once told them anything different about it.', 'In 1959 he bought his first shares, and he held them through good years and bad years alike for decades.', 'About 40 percent of people could not say the same.', 'His savings grew from $2,000 to $8 million.', 'The rest of the town went on with its day, and the library kept its lights on until the evening came.', 'You may know somebody like that, somebody who never talks about money, and you may never find out.'] },
  { key: 'outro', title: 'The takeaway', no: 0, says: ['That is the whole story.', 'Next time, we look at a man who lost everything on one machine.'] },
];
const FLAT = PARTS.flatMap((p, si) => p.says.map((say) => ({ si, say })));
const DURS = FLAT.map((f, i) => { let s = 0.1; return { i, words: f.say.split(' ').map((w) => { const x = { w: w.replace(/[.,?]/g, ''), s, d: 0.3 }; s += 0.4; return x; }) }; });
const T = speechTimeline(FLAT, DURS, { gap: (say, o) => quietGap(say, { ...o, toChapter: Boolean(o.next && PARTS[o.next.si].no) }) });
const TOTAL = Math.round((T.totalMs / 1000) * 30) / 30;
const plan = (o = {}) => quietShots(T.lines, PARTS, TOTAL, { brand: 'Debt-Free Doctrine', ...o });

test('QD2: the pictures cover the whole video without a gap and take turns', () => {
  const s = plan();
  assert.equal(s[0].f0, 0);
  assert.equal(s.at(-1).f1, Math.round(TOTAL * 30));
  for (let i = 1; i < s.length; i++) assert.equal(s[i].f0, s[i - 1].f1, `gap before picture ${i}`);
  let cards = 0;
  for (const x of s) { cards = x.search ? 0 : cards + 1; assert.ok(cards <= QUIET.maxCards + 1, 'too many cards in a row'); assert.ok(x.to - x.from <= 11, `${x.kind} stays ${(x.to - x.from).toFixed(1)}s`); }
  assert.ok(s.some((x) => x.search) && s.some((x) => x.kind === 'big'));
});
test('QD3: one chapter card, with its number and title, before its first word', () => {
  const c = plan().filter((x) => x.kind === 'chapter');
  assert.deepEqual(c.map((x) => [x.no, x.text]), [[1, 'The quiet payment']]);
  assert.ok(c[0].to - c[0].from >= 2.4 && c[0].to <= T.lines[3].startMs / 1000);
});
test('QD5: everything on a card is in the sentence being spoken, and appears inside the picture', () => {
  const plainOf = (t) => String(t).toLowerCase().replace(/percent/g, '%').replace(/[^a-z0-9$%]/g, '');
  for (const x of plan()) {
    if (['chapter', 'end'].includes(x.kind)) continue;
    const say = plainOf(x.say);
    const texts = [x.num, x.small, x.below, x.name, x.label, x.a?.text, x.b?.text, ...(x.kind === 'dots' ? [String(x.n)] : []), ...(x.kind === 'quote' ? [x.text] : []), ...(x.rows || []).map((r) => r.text)].filter(Boolean);
    for (const t of texts) assert.ok(say.includes(plainOf(t)), `"${t}" is not in "${x.say}"`);
    for (const t of [x.t, x.t1, x.t2, ...(x.rows || []).map((r) => r.at)].filter((v) => v !== undefined)) assert.ok(t >= 0 && t < x.to - x.from, `${x.kind} shows at ${t}s of ${(x.to - x.from).toFixed(1)}s`);
  }
});
test('QD5: the right card for the sentence', () => {
  assert.equal(cardFor('He left almost $8 million to a library.').num, '$8 million');
  assert.equal(cardFor('He left almost $8 million to a library.').small, 'He left almost');
  assert.deepEqual([cardFor('About 40 percent of people agree.').kind, cardFor('About 40 percent of people agree.').n], ['dots', 40]);
  assert.equal(cardFor('It grew from $2,000 to $8 million.').kind, 'rise');
  assert.equal(cardFor('She wrote, “I never told anybody about it at all.”').kind, 'quote');
  assert.equal(cardFor('He owed $94,000 in the end.').c, 'red');
  assert.equal(cardFor('In 1894 his publishing company, which he had built with so much care, failed completely.'), null, 'a year is not an amount');
  assert.deepEqual(numbersSaid('An 85-year-old in the 1950s had 3 cars and 22% interest.').map((x) => [x.text, x.unit]), [['1950', 'year'], ['3', 'count'], ['22%', 'pct']]);
});
test('QD6: without the AI the rules plan everything; two silent parts end the asking', async () => {
  let asked = 0;
  const c = await askQuiet(PARTS, { call: async () => { asked += 1; return null; }, gapMs: 0 });
  assert.equal(asked, 2);
  assert.equal(c.length, FLAT.length);
  assert.ok(plan({ choices: c }).filter((s) => s.search).every((s) => /^[a-z ]+$/.test(s.search)));
});
test('QD6: AI answers are checked: real words, real amounts, no names', () => {
  const say = ['Daniel pays $150 a month and Ruth pays $250 a month.'];
  const good = readQuietChoices({ cues: [{ n: 1, film: 'paying bills at table', compare: [{ label: 'Daniel', value: '$150' }, { label: 'Ruth', value: '$250' }] }] }, say).choices[0];
  assert.equal(good.film, 'paying bills at table');
  assert.deepEqual(good.compare.map((r) => [r.label, r.v]), [['Daniel', 150], ['Ruth', 250]]);
  assert.equal(readQuietChoices({ cues: [{ n: 1, film: 'x', compare: [{ label: 'Daniel', value: '$150' }, { label: 'Ruth', value: '$400' }] }] }, say).choices[0].compare, undefined);
  assert.equal(cleanSearch('Ronald Read old farmhouse', new Set(['Ronald Read'])), 'old farmhouse');
  assert.equal(cleanSearch('nightclub party people'), null);
});
test('QD8: a person gets a name card once and is never searched for', () => {
  assert.deepEqual([...namesIn(['Ronald Read lived in New York.', 'Ronald Read was quiet.'])], ['Ronald Read']);
  assert.deepEqual([...namesIn(['Oseola McCarty washed clothes on Wall Street.'])], ['Oseola McCarty']);
  assert.equal(plan().filter((x) => x.kind === 'name').length, 1);
  assert.equal(quietPhotoTitle({ title: "Ronald Read's Quiet Fortune", intro: 'Ronald Read was a janitor.', chapters: [] }), 'Quiet Fortune');
  assert.match(REGISTRY_META['quiet-documentary'].safety.disclaimers.join(' '), /stock footage/);
  assert.equal(quietClipAllowed('/video/kids-at-school-1234/'), false);
  assert.equal(quietClipAllowed('/video/elderly-man-drinking-coffee-1234/'), true);
});
test('QD4: the British voice twice, then the local British voice', () => {
  const p = quietVoicePlans({ voice: 'am_fenrir' }, { voice: 'en-GB-RyanNeural' });
  assert.deepEqual(p.map((a) => a[3]), ['en-GB-RyanNeural', 'en-GB-RyanNeural', 'bm_george']);
  assert.ok(p[0].includes('--pitch=-14') && p[0].includes('0.92'));
});
test('word times survive words the voice splits or joins', () => {
  assert.deepEqual(wordStarts('A well-known man — quiet.', [{ w: 'A', t0: 0, t1: 100 }, { w: 'well', t0: 200, t1: 300 }, { w: 'known', t0: 300, t1: 400 }, { w: 'man', t0: 500, t1: 600 }, { w: 'quiet', t0: 800, t1: 900 }]), [0, 200, 500, 650, 800]);
});
test('QD9: the thumbnail keeps the words, at most four rows, the last in colour', () => {
  const r = quietThumbRows('The Janitor Nobody Noticed');
  assert.equal(r.map((x) => x.text).join(' '), 'THE JANITOR NOBODY NOTICED');
  assert.ok(r.length <= 4 && r.at(-1).c === 'lime' && r[0].size >= 60);
  assert.equal(quietThumbRows('He Paid Every Debt').at(-1).c, 'red');
});
test('QD7: a list of true stories in turn, and the person page is read whole', async () => {
  assert.equal(new Set(QUIET_SUBJECTS.map((s) => s[0])).size, QUIET_SUBJECTS.length);
  const fri = Math.floor(Date.UTC(2027, 0, 1) / 86400000);
  const seen = [0, 3, 7, 10, 14, 17].map((k) => quietSubject(fri + k).who);
  assert.equal(seen[0], 'Ronald Read');
  assert.equal(new Set(seen).size, 6);
  for (const s of QUIET_SUBJECTS) assert.ok(subjectWords(quietTheme({ who: s[0], idea: s[2] })).length, s[0]);
  const text = Array.from({ length: 40 }, (_, i) => `He did something quite ordinary on day number ${i} of that year${i === 30 ? ' and saved a fortune in debt repayments' : ''}.`).join(' ');
  assert.ok(personSentences(text, 10).some((x) => /fortune/.test(x)) && personSentences(text, 10).length === 10);
  assert.ok(personSentences('Read retired for one year and then took a job at J. C. Penney in the same town.', 5)[0].endsWith('same town.'));
  let got = null;
  await quietPack({ page: 'Mark Twain' }, async (o) => { got = o; })({ theme: 't', queries: ['a'] });
  assert.deepEqual([got.person, got.queries], ['Mark Twain', ['Mark Twain', 'a']]);
  assert.equal(typeof buildFactPack, 'function');
});
test('QD1/QD10: the template carries its look; only this one has it', () => {
  const m = REGISTRY_META['quiet-documentary'];
  assert.ok(isQuietTemplate(m));
  assert.deepEqual(Object.keys(REGISTRY_META).filter((k) => isQuietTemplate(REGISTRY_META[k])), ['quiet-documentary']);
  assert.equal(docPresentation(m, { label: 'X' }).accent, '#D8F92F');
  assert.equal('accent' in docPresentation(REGISTRY_META['editorial-deck-archive'], { label: 'X' }), false);
  assert.equal(docBurnsCaptions({ lane: 'diagram', style: 'quiet' }), false, 'Shorts cut from it need captions');
  const st = resolveStyle(m, { audience: 'people who save' });
  const p = applyDocStyle('{"title":"episode title <=60 chars, curiosity gap","intro":"2 sentence cold-open that sets stakes"}', st);
  assert.match(p, /open on the real person/);
  assert.match(p, /calm, older friend/);
  assert.match(fs.readFileSync(new URL('../lib/diagram-episode.mjs', import.meta.url), 'utf8'), /pres\.style === 'quiet'/);
});

test('QD7b: the script is written in two halves and put together once', async () => {
  const { quietWrite } = await import('../lib/quiet-write.mjs');
  const ch = (n, from) => Array.from({ length: 4 }, (_, i) => ({ title: `part ${from + i}`, text: 'word '.repeat(n) }));
  const seen = [];
  const s = await quietWrite('BASE', async (p, ok) => {
    seen.push(p);
    const second = /first half is done/.test(p);
    const r = second ? { chapters: ch(seen.length === 2 ? 80 : 190, 5), outro: 'one two three four five six seven eight' } : { title: 'the janitor of a small town', intro: 'word '.repeat(80), chapters: ch(190, 1) };
    if (!ok(r)) throw new Error('short');
    return r;
  });
  assert.equal(seen.length, 3, 'the short second half was asked for once more');
  assert.equal(s.title, 'The Janitor of a Small Town');
  assert.deepEqual(s.chapters.map((c) => c.title), [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `Part ${n}`));
  assert.ok(seen.every((p) => p.startsWith('BASE')));
});

test('QD7c: a sentence about the real person that the facts do not hold is rewritten or removed', async () => {
  const { keepToFacts, supported } = await import('../lib/quiet-write.mjs');
  const facts = ['Read grew up in Dummerston, Vermont, in an impoverished farming household.', 'He took a part-time janitor job at J. C. Penney where he worked for 17 years until 1997.', 'His estate was nearly $8 million, much of which was in shares of stock.'];
  const ok = (s) => supported(s, facts, 'Ronald Read');
  assert.equal(ok('He grew up poor, in a farming household in Dummerston, Vermont.'), true);
  assert.equal(ok('He worked there as a janitor for 17 years.'), true);
  assert.equal(ok('Neighbors described him as a modest man who never bragged about his savings.'), false);
  assert.equal(ok('He avoided social circles that discussed money openly.'), false);
  assert.equal(ok('He worked there as a janitor for 21 years.'), false, 'a number the facts do not say');
  assert.equal(ok('Think about your own street tonight.'), true, 'lines to the listener are free');
  assert.equal(ok('You could picture him driving an old car to simple shops.'), false, 'not even as something to picture');
  assert.equal(ok('Choose familiar companies that pay steady dividends.'), false, 'never advice');
  const script = { title: 't', intro: 'He grew up in a farming household in Vermont.', chapters: [{ title: 'a', text: 'He avoided social circles that discussed money openly. His neighbors described a modest man. Who lives on your street?' }], outro: 'That is all.' };
  const r = await keepToFacts(script, { facts, who: 'Ronald Read', ask: async () => ({ fixes: [{ n: 1, text: 'You do not have to tell anybody what you have.' }, { n: 2, text: 'His sister Mary Jones said he was kind.' }] }) });
  assert.equal(r.script.chapters[0].text, 'You do not have to tell anybody what you have. Who lives on your street?');
  assert.deepEqual([r.found.length, r.fixed, r.dropped], [2, 1, 1]);
  assert.equal((await keepToFacts(script, { facts, who: 'Ronald Read' })).script.chapters[0].text, 'Who lives on your street?');
});
test('initials do not end a sentence', async () => {
  const { sentences } = await import('../lib/doc-storybook.mjs');
  assert.deepEqual(sentences('He worked at J. C. Penney. Harry S. Truman paid.'), ['He worked at J. C. Penney.', 'Harry S. Truman paid.']);
});

test('QD7d: finished scripts come first, each once, in the episode shape; an empty bank means the AI writes', async () => {
  const { QUIET_BANK, nextFinished, finishedScript, finishedPackaging } = await import('../lib/quiet-bank.mjs');
  assert.equal(QUIET_BANK.length, 0, 'its channel was removed on 1 Jan 2027'); assert.equal(nextFinished([]), null);
  const one = (title) => ({ title, who: 'A Person', thumb: 'Nobody Knew', topics: ['one thing'], sources: ['https://example.org/A_Person'], intro: 'He sat down. Who was he?', chapters: [{ title: 'First', text: 'A day.' }], outro: 'And you?' });
  const bank = [one('The First Story'), one('The Second Story')];
  assert.equal(nextFinished([], bank), bank[0]); assert.equal(nextFinished(['The First Story | Channel'], bank), bank[1]);
  assert.equal(nextFinished(bank.map((b) => b.title), bank), null);
  const s = finishedScript(bank[0]); assert.equal(s.factCheck.status, 'passed'); assert.deepEqual(s.script.chapters, bank[0].chapters);
  assert.equal(finishedPackaging(bank[0]).description.resources[0], bank[0].sources[0]);
});

test('QD10: Shorts cut from it use the template accent; other templates keep the channel accent', async () => {
  const { REGISTRY_META } = await import('../studio/lib/template-registry.data.js');
  const own = Object.entries(REGISTRY_META).filter(([, m]) => m.doc_presentation?.accent).map(([id]) => id);
  assert.deepEqual(own, ['simple-explainer', 'money-page', 'compass-drawings', 'quiet-documentary']);
  const src = fs.readFileSync(new URL('../longvideo/shorts-clips.mjs', import.meta.url), 'utf8');
  assert.match(src, /clipAccent = REGISTRY_META\[clipTemplateId\]\?\.doc_presentation\?\.accent \|\| clipAccent/);
  assert.equal(src.split('accent: clipAccent').length - 1, 2);
  const { buildAssCaptions } = await import('../youtube-engine.mjs');
  const w = [{ w: 'nobody', s: 0, d: 0.4 }, { w: 'knew', s: 0.4, d: 0.4 }];
  assert.match(buildAssCaptions(w, { keyColour: '&H002FF9D8&' }), /\\c&H002FF9D8&\}NOBODY/);
  assert.doesNotMatch(buildAssCaptions(w), /2FF9D8/);
});

test('QD6b: a clip must show what the search is about, not only the place', () => {
  const v = (s) => `https://www.pexels.com/video/${s}-12345678/`;
  assert.equal(quietClipFits(v('close-up-of-creme-brulee-on-a-granite-countertop'), 'receipt on countertop'), false);
  assert.equal(quietClipFits(v('carvings-on-a-dirty-wall'), 'name engraved on wall'), false);
  assert.equal(quietClipFits(v('person-interacting-with-piggy-bank-at-souvenir-stall'), 'personal keychain'), false);
  assert.equal(quietClipFits(v('money-and-coins-on-the-table'), 'paycheck on table'), true);
  assert.equal(quietClipFits(v('a-person-chopping-wood'), 'person chopping firewood'), true);
  assert.equal(quietClipFits(v('anything'), 'old hands table'), true);
  assert.equal(quietClipAllowed(v('denim-jacket-with-pride-pins'), 'old jacket'), false);
  assert.equal(quietClipAllowed('https://www.pexels.com/video/counting-money-close-up-of-hands-handling-bills-34579090/', 'hands counting cash'), false);
  assert.equal(quietClipAllowed(v('hands-counting-dollar-bills'), 'hands counting cash'), true);
  // seen in the first real video: both stood for an old jacket with a safety pin
  assert.equal(quietClipAllowed('https://www.pexels.com/video/a-close-up-video-of-a-denim-jacket-with-pin-back-buttons-10503761/', 'old jacket'), false);
  assert.equal(quietClipAllowed('https://www.pexels.com/video/vote-pin-removed-from-a-jacket-4669317/', 'old jacket'), false);
  assert.equal(quietClipAllowed(v('vote-badge-on-a-coat'), 'old coat'), false);
  assert.equal(quietClipAllowed(v('old-jacket-on-a-hook'), 'old jacket'), true);
});

test('QD6c: every AI film search has a second, built-in one; a firm keeps its whole name', () => {
  const says = ['He walked past the bank every morning on his way to the old workshop, and he never told a soul.'];
  const line = { i: 0, si: 0, say: says[0], startMs: 0, ms: 6000, words: [] };
  const shots = quietShots([line], [{ key: 'intro', says, no: 0 }], 9, { choices: [{ film: 'man walking past bank' }] });
  const own = shots.find((s) => s.search === 'man walking past bank');
  assert.ok(own.alt && own.alt !== own.search);
  assert.deepEqual([...namesIn(['He bought shares in Pacific Gas and Electric.'])].filter((n) => /Pacific/.test(n)), []);
  const firm = ['On January 13, 1959, he bought shares in Pacific Gas and Electric.'];
  assert.equal(quietShots([{ ...line, say: firm[0] }], [{ key: 'intro', says: firm, no: 0 }], 9, {}).some((s) => /Pacific/.test(s.label || '')), false);
  assert.ok([...namesIn(['He owned Charles L. Webster and Company.'])].includes('Charles L. Webster and Company'));
});
