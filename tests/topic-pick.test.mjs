import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fromResearch, longTheme, pickProblems, pickTopic, researchRow, researchTopic, sameSubject, seedOf, usedFinds, searchedToday, storedHits, storeHits } from '../lib/topic-pick.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pick-')); const file = path.join(dir, 's.json');
const h = (id, o = {}) => ({ id, title: `Seven family money mistakes that keep you poor ${id}`, rival: `R${id}`, kind: 'long', views: 50000, usual: 1000, times: 50, days: 3, ...o });
const good = { n: 1, topic: 'The small family money habits parents pass on without noticing', why: 'fits' };
const log = () => {};
test('TR3: a copied, dated, linked or repeated subject is refused', () => {
  const p = (o, used = []) => pickProblems({ ...good, ...o }, { hits: [h('a')], used, look: 'page' });
  assert.deepEqual(p({}), []);
  assert.match(p({ topic: 'Why seven family money mistakes happen to all of us' })[0], /copies four words/);
  assert.match(p({ topic: 'How to plan your money well in 2027 with ease' }).join(), /a year/);
  assert.match(p({ topic: 'Read this https://x.y now for good money' }).join(), /link/);
  assert.match(p({}, [good.topic]).join(), /already made/);
  assert.match(p({ n: 5 })[0], /not a number/); assert.match(p({ topic: 'Money' })[0], /1 words/);
  assert.match(pickProblems(good, { hits: [h('a')], look: 'quiet' }).join(), /who, page/);
});
test('TR3: a refused answer is asked again, "none fits" ends it, bad JSON never throws', async () => {
  const row = { label: 'Ours' }; const run = (answers) => { let i = 0; return pickTopic({ row, kind: 'long', look: 'page', wide: [h('a')], log, ask: async () => answers[Math.min(i++, answers.length - 1)] }); };
  assert.equal((await run(['nonsense', JSON.stringify({ ...good, n: 9 }), JSON.stringify(good)])).from.id, 'a');
  assert.equal(await run(['{"n":0}']), null); assert.equal(await run(['nonsense']), null);
  assert.equal(await pickTopic({ row, kind: 'long', look: 'page', wide: [], log, ask: async () => assert.fail() }), null);
});
test('TR1: stored, not used when old, an empty day keeps the last list', () => {
  const day = new Date('2026-12-30T05:00:00Z');
  storeHits({ a: [h('1'), h('2')], b: [] }, { file, now: day });
  assert.equal(storedHits('a', { file, now: +day + 864e5 }).length, 2); assert.equal(storedHits('b', { file, now: +day }).length, 0);
  assert.equal(storedHits('a', { file, now: +day + 7 * 864e5 }).length, 0);
  assert.equal(searchedToday({ file, now: +day + 36e5 }), true); assert.equal(searchedToday({ file, now: +day + 864e5 }), false);
  storeHits({ a: [] }, { file, now: new Date(+day + 864e5) }); assert.equal(storedHits('a', { file, now: +day }).length, 2);
});
test('TR4: a broken AI gives null, never an error', async () => {
  storeHits({ 'money-rulebook': [h('1')] }, { file });
  assert.equal(await researchTopic({ slug: 'money-rulebook', kind: 'long', look: 'page', file, log, ask: async () => { throw new Error('down'); } }), null);
  assert.equal(await researchTopic({ slug: 'nobody', kind: 'long', look: 'page', file, log }), null);
});
test('TR2: every channel has a row and a known switch; the environment wins', () => {
  for (const s of ['money-rulebook', 'investors-compass', 'debt-free-doctrine', 'yt-bot', 'quotequarry', 'fajrofquran']) assert.ok(['bank', 'shorts', 'research'].includes(researchRow(s).topicsFrom), s);
  assert.equal(researchRow('fajrofquran').topicsFrom, 'bank');
  assert.equal(fromResearch('yt-bot', { env: { TOPICS_FROM: 'research' } }), true); assert.equal(fromResearch('yt-bot', { env: { TOPICS_FROM: 'bank' } }), false);
  assert.match(longTheme({ topic: 'When you feel late in life.' }, 'speech', 'X'), /late in life\. Speak to someone/);
});
test('TR4: the long lane goes back to the usual way at each failure', () => {
  const s = fs.readFileSync('yt-deepdive.mjs', 'utf8');
  assert.equal((s.match(/await ownWayInstead\(/g) || []).length, 3); assert.match(s, /TOPICS_FROM: 'bank'/);
});
test('TR3: the topic stays on the subject of the video it came from', () => {
  assert.equal(sameSubject('What does it really cost to run AI services behind the scenes?', 'What Is Harness Engineering?'), false);
  assert.equal(sameSubject('The hidden credit-card fee you pay every day', "Once You Understand Economics, You Can't Be Fooled Again"), false);
  assert.equal(sameSubject('How to choose an index fund in five calm steps', 'Index Funds Look Simple. But Are You Choosing the Right One?'), true);
  assert.equal(sameSubject('Money and motivation for people like you', 'Motivational speech about money'), false);
  const p = pickProblems({ n: 1, topic: 'Why one AI model costs far more than another' }, { hits: [h('a', { title: 'What Is Harness Engineering?' })], look: 'simple' });
  assert.match(p.join(), /not about the same thing/);
});
test('TR3: a true story has no made-up number and no person we already told', () => {
  const story = { n: 1, topic: 'How quiet family habits outlive every pay cheque', who: 'Ronald Read', page: 'Ronald Read (philanthropist)', idea: 'small savings grow for a very long time' };
  const p = (o, used = []) => pickProblems({ ...story, ...o }, { hits: [h('a')], look: 'quiet', used });
  assert.deepEqual(p({}), []); assert.match(p({ topic: 'A family that kept $1,500 a month quietly' }).join(), /a number/);
  assert.match(p({}, ['The Man In The Old Jacket: Ronald Read']).join(), /already told/);
});
test("TR3: the owner's own topic comes first, then the research, then each look's own list", () => {
  const s = fs.readFileSync('yt-deepdive.mjs', 'utf8').replace(/\r\n/g, '\n'); const at = (t) => { const i = s.indexOf(t); assert.ok(i > 0, t); return i; };
  assert.ok(at('if (FACTORY_DOC_TOPIC) {') < at('} else if (researched) {')); assert.ok(at('} else if (researched) {') < at('} else if (isUrduTemplate(docTemplate)) {'));
});
test('TR3: a find is used once, by the long or by the Short, and a told person stays told', async () => {
  storeHits({ 'money-rulebook': [h('one'), h('two')] }, { file }); const seen = [];
  const taken = usedFinds({ usedTrendSeeds: ['speech:x', 'research:one'], usedLongSeeds: ['A title', 'research:zzz:Hetty Green'] });
  assert.deepEqual(taken, ['research:one', 'research:zzz:Hetty Green']);
  const r = await researchTopic({ slug: 'money-rulebook', kind: 'long', look: 'page', file, log, taken, ask: async (p) => { seen.push(p); return JSON.stringify(good); } });
  assert.equal(r.from.id, 'two'); assert.match(seen[0], /Hetty Green/); assert.doesNotMatch(seen[0], /poor one/);
  assert.equal(seedOf(r), 'research:two'); assert.equal(seedOf({ from: { id: 'q' }, who: 'Ada Lovelace' }), 'research:q:Ada Lovelace');
});
test('TR2: "shorts" switches on the Shorts only', () => {
  const rows = path.join(dir, 'r.json'); fs.writeFileSync(rows, JSON.stringify({ channels: [{ slug: 'x', topicsFrom: 'shorts' }] }));
  assert.equal(fromResearch('x', { kind: 'short', env: {}, file: rows }), true); assert.equal(fromResearch('x', { env: {}, file: rows }), false);
});
test('TR3: a video whose subject the judge cannot hold is taken off the list', async () => {
  const asked = []; const wide = [h('a', { title: '10 Money Rules Rich People Follow', times: 90 }), h('b')];
  const r = await pickTopic({ row: { label: 'Ours' }, kind: 'long', look: 'page', wide, log, ask: async (p) => { asked.push(p); return JSON.stringify(good); } });
  assert.equal(r.from.id, 'b'); assert.equal(asked.length, 2); assert.doesNotMatch(asked[1], /10 Money Rules/);
});
