// docs/superpowers/specs/2027-01-01-calendar-ready.md
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { STEPS, madeAt, planChannel, runsLow, sameTitle, stepsFromStrip, unusedOf, withSteps } from '../studio/lib/calendar-ready.mjs';
import { isDupTitle, findDup } from '../lib/dup-gate.mjs';
import { buildStock, stockFiles, STOCK_DIR } from '../lib/script-stock.mjs';
import { QUIET_BANK, nextFinished } from '../lib/quiet-bank.mjs';
import { PAGE_LONG_BANK } from '../lib/page-long-bank.mjs';
import { nextPageShort } from '../lib/page-short.mjs';
import { nextQuietShort } from '../lib/quiet-short.mjs';
import { nextSimpleShort } from '../lib/simple-short.mjs';
import { nextCompassShort, compassShortBank } from '../lib/compass-short.mjs';
import { compassBank } from '../lib/compass-write.mjs';
import { SIMPLE_LONG_BANK } from '../channels/yt-bot/scripts/long.mjs';
import { nextUrduDoc, nextUrduShort } from '../lib/urdu-lane.mjs';
import { allowedRoles } from '../studio/lib/route-roles.js';

const { index, texts } = await buildStock();
const NOW = Date.parse('2027-01-05T03:00:00Z');
const slot = (i, lane = 'long') => ({ channel: 'c', lane, date: '', at: new Date(NOW + (i + 1) * 86400000).toISOString() });
const stock = (over = {}) => ({ long: { mode: 'then-ai', match: 'start', items: [{ id: 'long-01', title: 'One Good Thing' }, { id: 'long-02', title: 'Two Good Things' }] }, short: { mode: 'research', match: 'dup', items: [{ id: 'short-01', title: 'Spare' }] }, ...over });

test('CR2: the calendar hands out the same scripts in the same order as the makers', async () => {
  const compassShorts = await compassShortBank(); const compassLong = await compassBank();
  const makers = {
    'debt-free-doctrine': [(u) => nextFinished(u, QUIET_BANK)?.title, (u) => nextQuietShort({ recentTitles: u, now: NOW })?.title],
    'money-rulebook': [(u) => nextFinished(u, PAGE_LONG_BANK)?.title, null],
    'yt-bot': [(u) => nextFinished(u, SIMPLE_LONG_BANK)?.title, (u) => nextSimpleShort({ recentTitles: u, now: NOW })?.title],
    'investors-compass': [(u) => nextFinished(u, compassLong)?.title, (u) => nextCompassShort({ recentTitles: u, now: NOW, bank: compassShorts })?.title],
    fajrofquran: [(u) => nextUrduDoc(u)?.title, (u) => nextUrduShort(u)?.thumbHeadline],
  };
  for (const [slug, [long, short]] of Object.entries(makers)) for (const [lane, next] of [['long', long], ['short', short]]) {
    if (!next || !index.channels[slug][lane].items.length) continue;
    const used = ['Some old video | Channel', next([])]; const real = [];
    for (let t = next(used); t && real.length < 60; t = next([...used, ...real])) real.push(t);
    const at = Array.from({ length: real.length + 1 }, (_, i) => ({ channel: slug, lane, at: new Date(NOW + 1000 * (i + 1)).toISOString() }));
    const got = planChannel({ slots: at, stock: index.channels[slug], used }).slots.filter((s) => s.plan === 'ready').map((s) => s.title);
    assert.deepEqual(got, real, `${slug} ${lane}`); assert.ok(real.length > 1, slug);
  }
});
test('CR2: a Short with a season is planned only inside it, as the maker does', () => {
  const lane = index.channels['money-rulebook'].short; const used = [];
  const at = Array.from({ length: 40 }, (_, i) => ({ channel: 'm', lane: 'short', at: new Date(NOW + i * 86400000).toISOString() }));
  const got = planChannel({ slots: at, stock: { long: lane, short: lane }, used: [] }).slots;
  for (const s of got) {
    const want = nextPageShort({ recentTitles: used, now: Date.parse(s.at) })?.title || '';
    assert.equal(s.title, want, s.at); if (want) used.push(want);
  }
  assert.ok(used.length > 15);
});
test('the title rule is the one of the duplicate gate', () => {
  const all = Object.values(index.channels).flatMap((c) => [...c.long.items, ...c.short.items]).map((i) => i.title).concat(['Strictest Rule Of Money', 'Ultimate Rule Of Money', 'The', '', 'Pay This Person First | Money']);
  for (const a of all) for (const b of all) assert.equal(sameTitle(a, b), isDupTitle(a, b), `${a} / ${b}`);
});
test('CR3: what a slot says when no finished script waits', () => {
  const plan = (s, lane = 'long', used = []) => planChannel({ slots: [0, 1, 2].map((i) => slot(i, lane)), stock: stock(s), used }).slots.map((x) => x.plan);
  assert.deepEqual(plan({}), ['ready', 'ready', 'daily']);
  assert.deepEqual(plan({ long: { ...stock().long, mode: 'finished' } }), ['ready', 'ready', 'none']);
  assert.deepEqual(plan({}, 'short'), ['research', 'research', 'research']);
  assert.deepEqual(plan({ short: { mode: 'clips', items: [] } }, 'short'), ['clips', 'clips', 'clips']);
  const s = planChannel({ slots: [slot(0)], stock: stock(), used: ['One Good Thing | Debt'] }).slots[0];
  assert.equal(s.title, 'Two Good Things'); assert.equal(s.steps.script, 'done'); assert.equal(s.steps.voice, 'not_yet');
});
test('CR4: nobody knows the used titles, so no title is shown', () => {
  const r = planChannel({ slots: [slot(0)], stock: stock(), used: null });
  assert.equal(r.slots[0].plan, 'unknown'); assert.equal(r.slots[0].title, ''); assert.equal(r.left.long.count, null);
  assert.equal(planChannel({ slots: [slot(0)], stock: null }).slots[0].plan, undefined);
});
test('CR6: how many are left and until when', () => {
  const r = planChannel({ slots: [0, 1, 2].map((i) => slot(i)), stock: stock(), used: [] });
  assert.deepEqual(r.left.long, { mode: 'then-ai', count: 2, until: slot(1).at });
  assert.equal(r.left.short.count, 1);
  assert.equal(runsLow(r.left.long, NOW), true); assert.equal(runsLow({ mode: 'then-ai', count: 9, until: new Date(NOW + 20 * 86400000).toISOString() }, NOW), false);
  assert.equal(runsLow({ mode: 'research', count: 0 }, NOW), false); assert.equal(runsLow({ mode: 'finished', count: 0, until: null }, NOW), true);
});
test('the video is made by the last daily run before its slot', () => {
  assert.equal(new Date(madeAt('2027-01-08T00:05:00Z', '21 3 * * *')).toISOString(), '2027-01-07T03:21:00.000Z');
  assert.equal(new Date(madeAt('2027-01-08T15:00:00Z', '10 9 * * *')).toISOString(), '2027-01-08T09:10:00.000Z');
  assert.equal(madeAt('2027-01-08T15:00:00Z', null), Date.parse('2027-01-08T15:00:00Z'));
});
test('CR8: live steps only for the script of the running job', () => {
  const strip = [{ key: 'script', state: 'done' }, { key: 'voice', state: 'done' }, { key: 'render', state: 'running' }, { key: 'upload', state: 'not_yet' }];
  const it = { kind: 'waiting', scriptId: 7 };
  assert.equal(withSteps(it, { id: 7, stations: strip }).steps.video, 'running'); assert.equal(withSteps(it, { id: 8, stations: strip }).steps.video, 'not_yet');
  assert.equal(withSteps(it, null).steps.script, 'done');
  assert.ok(Object.values(withSteps({ kind: 'published' }).steps).every((s) => s === 'done'));
  assert.equal(stepsFromStrip([{ key: 'approval', state: 'skipped' }]), null); assert.equal(STEPS.length, 5);
});
test('CR9: the files for the panel are not older than the scripts (run: node scripts/script-stock.mjs)', async () => {
  const saved = JSON.parse(fs.readFileSync(path.join(STOCK_DIR, 'index.json'), 'utf8'));
  for (const [slug, c] of Object.entries(index.channels)) for (const lane of ['long', 'short']) {
    if (saved.channels[slug]?.[lane]?.mode !== c[lane].mode) continue; // the owner changed the look in the panel: the daily job writes the files again
    assert.deepEqual(saved.channels[slug][lane].items, c[lane].items, `${slug} ${lane}`);
    const file = JSON.parse(fs.readFileSync(path.join(STOCK_DIR, `${slug}.json`), 'utf8'));
    for (const { id } of c[lane].items) assert.deepEqual(file[id], JSON.parse(JSON.stringify(texts[slug][id])), `${slug} ${id}`);
  }
  assert.equal((await stockFiles()).length, Object.keys(index.channels).length + 1);
  assert.match(fs.readFileSync('.github/workflows/rival-check.yml', 'utf8'), /node scripts\/script-stock\.mjs[^\n]*\n[\s\S]*git add [^\n]*yt-mcp\/script-stock/);
});
test('CR7: every planned script can be read: text, sources, language', () => {
  for (const [slug, t] of Object.entries(texts)) for (const [id, s] of Object.entries(t)) {
    assert.ok(s.parts.length > 1 && s.parts.every((p) => p.text && !/undefined|\[object/.test(p.text)), `${slug} ${id}`);
    assert.ok(s.sources.every((x) => x.name && !/undefined/.test(x.name) && (!x.url || /^https?:\/\//.test(x.url))), `${slug} ${id} sources`);
    assert.equal(s.lang, slug === 'fajrofquran' ? 'ur' : 'en');
  }
  assert.ok(findDup('Do It Tired', ['Do It Tired']));
});
test('CR10: the script route is for the signed-in owner and staff', () => {
  const src = fs.readFileSync('studio/app/api/calendar/script/route.js', 'utf8'); const read = src.indexOf('readRepoJSON(`');
  for (const gate of ["status: 401", "status: 403", 'status: 400']) { const at = src.indexOf(gate); assert.ok(at > 0 && at < read, gate); }
  assert.ok(!allowedRoles('/api/calendar/script').includes('client')); assert.ok(allowedRoles('/api/calendar/script').includes('owner'));
});
