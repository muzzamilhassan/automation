// docs/superpowers/specs/2026-12-29-money-page-template.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_KINDS, cueTime, dryLines, kindsOf, lineWords, pageCaptions, pageFaults, pageOf, askPage, planPage, readPageScene } from '../lib/page-plan.mjs';
import { PAGE_LONG_BANK, finishedPage, pageThumbWords } from '../lib/page-long-bank.mjs';
import { PAGE_SHORTS } from '../lib/page-short-bank.mjs';
import { PAGE_NOTES, isPageShort, nextPageShort, pageShortMeta, pageShortProblems, pageShortSays, pageShortScript, readPageShort } from '../lib/page-short.mjs';
import { pageWrite } from '../lib/page-write.mjs';
import { diagramSkeleton } from '../lib/diagram-plan.mjs';
import { measureEnglish } from '../lib/plain-english.mjs';
import { finishedPackaging, finishedScript, nextFinished } from '../lib/quiet-bank.mjs';

const partsOf = (b) => diagramSkeleton(b).map((p) => ({ key: p.key, title: p.title, says: p.sentences }));
const end = (lines) => (lines.at(-1).startMs + lines.at(-1).ms) / 1000 + 1.2;
// script 6: the lowest payments on all cards, everything else on one card at a time
const race = (pay, order) => { const c = [{ d: 500, r: 19, m: 25 }, { d: 1600, r: 22, m: 50 }, { d: 2400, r: 28, m: 75 }].sort((a, b) => (order === 'high' ? b.r - a.r : a.d - b.d)); let months = 0; let interest = 0; let first = 0; while (c.some((x) => x.d > 0.005) && months < 99) { months++; let left = pay; for (const x of c) { const i = (x.d * x.r) / 1200; x.d += i; interest += i; } for (const x of c) { const p = Math.min(x.d, x.m); x.d -= p; left -= p; } for (const x of c) { const p = Math.min(x.d, left); x.d -= p; left -= p; } if (!first && c.some((x) => x.d <= 0.005)) first = months; } return { months, interest, first }; };
const sum = (s) => { const g = /^SIM\((\d+),(\w+)\)\.(\w+)=([\d.]+)$/.exec(s); if (g) return [race(Number(g[1]), g[2])[g[3]], Number(g[4])]; const [l, r] = s.replace(/[$,\s]/g, '').split('='); assert.match(l, /^[\d.+\-*/()]+$/, s); return [Function(`return ${l}`)(), Number(r)]; };

test('MP12/MP15: ten finished scripts, each with a picture over every sentence and no fault', () => {
  assert.equal(PAGE_LONG_BANK.length, 10); const wrong = [];
  for (const b of PAGE_LONG_BANK) {
    const parts = partsOf(b); const ready = finishedPage(parts); assert.ok(ready, `${b.title}: no scenes`);
    const lines = dryLines(parts.flatMap((p) => p.says)); const r = planPage(parts, ready.scenes, lines, end(lines), { page: b.page, trusted: true });
    wrong.push(...r.problems.map((x) => `${b.title}: ${x}`), ...pageFaults(r.scenes).filter((x) => !/nothing changes for [45]\./.test(x)).map((x) => `${b.title}: ${x}`));
    if (r.filled !== b.page.length) wrong.push(`${b.title}: ${r.filled} of ${b.page.length} lines get filled`);
    if (Object.keys(kindsOf(r.scenes)).length < 8) wrong.push(`${b.title}: only ${Object.keys(kindsOf(r.scenes)).length} kinds`);
  }
  assert.deepEqual(wrong, []);
});
test('MP7/MP8/MP11: titles, thumbnails, sums, sources and words of the finished scripts', () => {
  assert.equal(new Set(PAGE_LONG_BANK.map((b) => b.title.split(' ')[0])).size >= 7, true, 'the titles do not all start alike');
  PAGE_LONG_BANK.forEach((b, i) => {
    assert.equal(b.airs, new Date(Date.UTC(2027, 0, 7) + i * 7 * 864e5).toISOString().slice(0, 10)); assert.ok(b.title.length <= 60, b.title); assert.ok(b.page.length >= 4 && b.page.length <= 7, b.title);
    for (const s of b.sums) { const [x, y] = sum(s); assert.ok(Math.abs(x - y) <= Math.max(0.011, Math.abs(y) * 0.01), `${b.title}: ${s} is ${x}`); }
    for (const u of b.sources) assert.match(u, /^https:\/\//); assert.ok(b.sources.length, b.title); assert.match(b.outro.slice(-140), /\?/, `${b.title}: ends without a question`);
    const m = measureEnglish([b.intro, ...b.chapters.map((c) => c.text), b.outro].join(' '), { glossary: ['ira', 'roth', 'fdic', 'irs', 'fsa', 'apr', 'cushion'] }); assert.ok(m.meanSentence <= 12.5, `${b.title}: ${m.meanSentence} words a sentence`);
    const f = finishedScript(b); assert.equal(f.factCheck.status, 'passed'); assert.equal(finishedPackaging(b).thumbnails[0].text, b.thumb);
  });
  assert.equal(nextFinished([PAGE_LONG_BANK[0].title], PAGE_LONG_BANK), PAGE_LONG_BANK[1]);
});
test('MP12: every finished Short passes the word rules, has a picture over every sentence and right sums', () => {
  assert.ok(PAGE_SHORTS.length >= 20); const wrong = []; const films = new Map();
  for (const b of PAGE_SHORTS) {
    wrong.push(...pageShortProblems(b).map((x) => `${b.title}: ${x}`)); const lines = dryLines(b.says, { start: 0.35 });
    const r = planPage([{ key: 'short', title: b.title, says: b.says }], [b.scenes], lines, end(lines), { trusted: true });
    wrong.push(...r.problems.map((x) => `${b.title}: ${x}`), ...pageFaults(r.scenes, { tall: true }).filter((x) => !/nothing changes for [45]\./.test(x)).map((x) => `${b.title}: ${x}`));
    if (Object.keys(kindsOf(r.scenes)).length < 5) wrong.push(`${b.title}: too few kinds`); if (r.scenes.some((s) => s.kind === 'page')) wrong.push(`${b.title}: a Short has no page`);
    for (const s of b.sums || []) { const [x, y] = sum(s); if (Math.abs(x - y) > Math.max(0.011, Math.abs(y) * 0.01)) wrong.push(`${b.title}: ${s} is ${x}`); }
    for (const s of r.scenes) if (s.pin) { if (films.has(s.pin)) wrong.push(`${b.title}: the film ${s.pin} is also in ${films.get(s.pin)}`); films.set(s.pin, b.title); }
    assert.ok(b.words?.length === 2 && b.words.every((w) => w && w.length <= 18), `${b.title}: thumbnail words`);
  }
  assert.deepEqual(wrong, []); assert.equal(new Set(PAGE_SHORTS.map((b) => b.title)).size, PAGE_SHORTS.length);
});
test('MP12: a Short is used once and not after its date', () => {
  const bank = [{ title: 'Pay this person first', until: '2027-02-01' }, { title: 'The freezer week' }];
  assert.equal(nextPageShort({ bank, now: Date.UTC(2027, 0, 3) }).title, bank[0].title); assert.equal(nextPageShort({ bank, now: Date.UTC(2027, 1, 3) }).title, bank[1].title);
  assert.equal(nextPageShort({ bank, now: 0, recentTitles: ['Pay this person first'] }).title, bank[1].title); assert.equal(nextPageShort({ bank, now: 0, recentTitles: bank.map((b) => b.title) }), null);
});

const says = ['Say your car insurance is $360, and it comes two times a year.', 'That is $720.', 'Rent comes first, then food, then rent again.']; const sent = lineWords(dryLines(says)); const ctx = { sent, says };
test('MP15: a part appears at its spoken word, and only there', () => {
  assert.equal(cueTime('insurance', sent, 0, 1), sent[0][3].t); assert.equal(cueTime('Two Times', sent, 0, 1), sent[0][9].t); assert.equal(cueTime('rent', sent, 0, 1), null); assert.equal(cueTime('insur', sent, 0, 1), null);
  assert.equal(cueTime('rent', sent, 2, 2, sent[2][1].t), sent[2].at(-2).t, 'the second one when the first is past'); assert.equal(cueTime('3:', sent, 0, 2), sent[2][0].t); assert.equal(cueTime('3:rent', sent, 0, 1), null, 'a sentence of another scene');
  const r = readPageScene({ s: [1, 2], kind: 'calc', ops: ['×'], rows: [{ value: '$360', on: '$360' }, { value: '2', on: 'two' }, { value: '$720', on: '$720' }] }, ctx, { trusted: true });
  assert.deepEqual(r.why, []); assert.ok(r.scene.rows[0].t < r.scene.rows[1].t && r.scene.rows[1].t < r.scene.rows[2].t);
});
test('MP15: a number that is not said, a wrong sum and a late cue are refused', () => {
  const bad = (x) => readPageScene(x, ctx, { trusted: true }).why.join(' | ');
  assert.match(bad({ s: [2, 2], kind: 'big', rows: [{ value: '$900', text: 'a year', on: '$720' }] }), /never spoken/); assert.match(bad({ s: [1, 2], kind: 'sum', rows: [{ text: 'Car', n: 360, on: '$360' }, { text: 'A year', n: 720, on: '$720' }] }), /sum is wrong/);
  assert.match(bad({ s: [1, 2], kind: 'calc', ops: ['+'], rows: [{ value: '$360', on: '$360' }, { value: '2', on: 'two' }, { value: '$720', on: '$720' }] }), /calc: 362/); assert.match(bad({ s: [1, 1], kind: 'list', rows: [{ text: 'Times', on: 'times' }, { text: 'Car', on: 'car' }] }), /too early/);
  assert.match(bad({ s: [3, 3], kind: 'dates', rows: [{ text: 'Tax day', month: 'APR', day: 15, on: 'rent' }] }), /never spoken/); assert.match(bad({ s: [9, 9], kind: 'words', say: 9 }), /do not exist/);
  assert.match(readPageScene({ s: [2, 2], kind: 'big', rows: [{ value: '$720', text: 'lost forever', on: '$720' }] }, ctx).why.join(), /not spoken/, 'the AI may show spoken words only');
});
test('MP18: without the AI every sentence still gets a picture', async () => {
  const parts = [{ key: 'ch1', title: 'Rent', says: [...says, 'You save $300.', 'This sentence is much longer than eighteen words, because somebody forgot to stop writing when the thought was already over and done with.'] }];
  assert.deepEqual(await askPage(parts, { call: async () => { throw new Error('down'); } }), [[]]);
  const lines = dryLines(parts[0].says); const r = planPage(parts, [[{ s: [1, 1], kind: 'nonsense' }, { s: [2, 2], kind: 'big', rows: [{ value: '$999', text: 'x', on: 'that' }] }]], lines, end(lines), {});
  assert.equal(r.scenes.length, 5); assert.equal(r.scenes[0].from, 0); for (let i = 1; i < 5; i++) assert.equal(r.scenes[i - 1].to, r.scenes[i].from); assert.ok(r.scenes.every((s) => PAGE_KINDS.includes(s.kind)));
  assert.deepEqual(pageOf({ chapters: [{ title: 'Line 1: What is left' }, { title: 'A very long chapter title about many different things' }] }).map((l) => l.line), ['What is left', 'A very long chapter title']);
});
test('MP17: captions of at most five words, the Short keeps its scenes, its text says where the facts are from', () => {
  for (const c of pageCaptions(dryLines(says))) assert.ok(c.words.length >= 1 && c.words.length <= 5);
  const b = PAGE_SHORTS[0]; const s = JSON.parse(JSON.stringify(pageShortScript(b, 'page-bank'))); assert.ok(isPageShort(s)); assert.deepEqual(pageShortSays(s), b.says); assert.deepEqual(s.scenes, b.scenes);
  assert.match(pageShortMeta({ ...s, sourceUrls: ['https://www.irs.gov/x'] }, { label: 'X', tags: ['a b'] }).description, /irs\.gov[\s\S]*not financial advice/);
  assert.deepEqual(readPageShort({ title: '"Hi there."', says: ['One. Two.', ''] }), { title: 'Hi there', says: ['One.', 'Two.'] });
});
test('MP17: an AI Short with a rate, a name, a sales line or an unmarked amount is refused', () => {
  const p = { title: 'The bill you know', says: ['You open the letter and sigh a little.', ...Array.from({ length: 11 }, (_, i) => `The bill number ${'abcdefghijkl'[i]} comes back to your house every single year.`), 'Which bill comes next for you?'] }; const note = PAGE_NOTES[1].note;
  assert.deepEqual(pageShortProblems(p, { note }), []); const bad = (l) => pageShortProblems({ ...p, says: [p.says[0], l, ...p.says.slice(1)] }, { note }).join(' ');
  assert.match(bad('Banks pay 4.5% now.'), /rate/); assert.match(bad('Then you call Geico about it.'), /name/); assert.match(bad('Now buy some crypto today.'), /sells/); assert.match(bad('It takes $400 from you.'), /example/); assert.match(bad('A study says so.'), /source/);
});
test('MP6: the thumbnail words are written ones, else cut in two', () => {
  assert.deepEqual(pageThumbWords(PAGE_LONG_BANK[0].title), PAGE_LONG_BANK[0].words); assert.deepEqual(pageThumbWords('A title nobody wrote', 'Three small bills'), ['Three small', 'bills']); assert.equal(pageThumbWords('Rent').length, 2);
});
test('MP18: the AI writes in two turns, and a short part is asked for again', async () => {
  const asked = []; const c = (n, k) => Array.from({ length: n }, (_, i) => ({ title: `T${i}`, text: Array(k).fill('word').join(' ') }));
  const s = await pageWrite('P', async (p, ok) => { asked.push(p); const first = /ONLY the title/.test(p); const r = first ? { title: 'T', intro: 'I', chapters: c(3, asked.length === 1 ? 40 : 180) } : { chapters: c(3, 180), outro: 'O?' }; if (!ok(r)) throw new Error('short'); return r; });
  assert.equal(asked.length, 3); assert.equal(s.chapters.length, 6); assert.equal(s.outro, 'O?');
});
test('MP13/MP14: the template picks the maker, the Shorts look and the script style; the others keep theirs', async () => {
  const { REGISTRY_META } = await import('../studio/lib/template-registry.data.js'); const { ownShortsLook } = await import('../lib/speech-lane.mjs'); const { resolveStyle, applyDocStyle } = await import('../lib/script-styles.mjs'); const { isSpeechScript } = await import('../lib/speech-short.mjs'); const { isSimpleShort } = await import('../lib/simple-short.mjs');
  const look = (templateId, shortsSource = 'generated') => ownShortsLook({ slug: 'x', shortsSource, templateId }); assert.equal(look('money-page'), 'page'); assert.equal(look('money-page', 'clips'), null); assert.equal(look('simple-explainer'), 'simple'); assert.equal(look('red-flags-explained'), null);
  const s = pageShortScript(PAGE_SHORTS[0], 'page-bank'); assert.ok(!isSpeechScript(s) && !isSimpleShort(s));
  const out = applyDocStyle('You write episodes for a US audience. episode title <=60 chars, curiosity gap. 2 sentence cold-open that sets stakes. 120-150 words of spoken-style narration', resolveStyle(REGISTRY_META['money-page'], { audience: 'people in the US' }));
  assert.match(out, /kitchen table/); assert.match(out, /Fits on One Page/); assert.match(out, /170 to 210 words/);
});
test('MP20: a picture that would start empty waits, and the one before it stays', () => {
  const parts = [{ key: 'ch1', title: 'Rent', says: ['Here is your rent.', 'Every year the booklet from the city says it is $720.'] }]; const lines = dryLines(parts[0].says);
  const r = planPage(parts, [[{ s: [1, 1], kind: 'words', say: 1 }, { s: [2, 2], kind: 'big', rows: [{ value: '$720', text: 'a year', on: '$720' }] }]], lines, end(lines), { trusted: true });
  assert.deepEqual(r.problems, []); assert.ok(Math.abs(r.scenes[1].rows[0].t - r.scenes[1].from - 0.15) < 0.02); assert.equal(r.scenes[0].to, r.scenes[1].from);
  assert.match(pageFaults(r.scenes).join('|'), /first word comes .* late/); assert.equal(planPage(parts, [[{ s: [1, 1], kind: 'big', rows: [{ value: '$720', text: 'x', on: 'rent' }] }]], lines, end(lines), {}).scenes[0].from, 0);
});
test('MP24: the trim keeps heads: chosen films higher, people a little higher, hands in the middle', async () => {
  const { filmCrop } = await import('../lib/page-render.mjs'); const y = (s) => Number(filmCrop(s, 960, 820).split('*').at(-1));
  assert.equal(y({ pin: 7310864, q: 'woman using phone home' }), 0.15); assert.equal(y({ q: 'woman walking' }), 0.42); assert.equal(y({ q: 'woman hands typing' }), 0.5); assert.equal(y({ q: 'red car' }), 0.5); assert.equal(y({}), 0.5);
});
test('MP25: two weeks in a row never share a thumbnail layout', async () => {
  const { PAGE_LONG_BANK, pageThumbLayout: at } = await import('../lib/page-long-bank.mjs'); const week = 6048e5;
  assert.deepEqual(PAGE_LONG_BANK.slice(0, 4).map((b) => at(b.title)), [0, 1, 2, 0]);
  for (let i = 0; i < 6; i++) assert.notEqual(at('A new one', i * week + 5), at('A new one', (i + 1) * week + 5));
});
test('MP25: every chosen thumbnail photo is a film of that same video; no clip with an old year on it is used', async () => {
  const { PAGE_LONG_BANK: B } = await import('../lib/page-long-bank.mjs'); const { PAGE_SCENES: S } = await import('../lib/page-scenes/index.mjs');
  B.forEach((b, i) => { if (b.photo) assert.ok(JSON.stringify(S[i]).includes('"pin":' + b.photo), b.title); });
  for (const old of [8134590, 6929604, 6962710]) assert.ok(!JSON.stringify(S).includes(String(old)), String(old));
});
