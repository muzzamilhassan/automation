import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { against, seconds, breakouts, report, widest, worthLooking } from '../lib/rivals.mjs';
const now = Date.parse('2026-12-29T00:00:00Z');
const v = (id, views, days, secs = 600) => ({ id, title: `T ${id}`, views, secs, at: now - days * 864e5 });
const usual = [1000, 1200, 900, 1100, 1000, 950].map((n, i) => v(`u${i}`, n, 30 + i));

test('RC2: finds a young video far above the usual views', () => {
  const b = breakouts([...usual, v('hit', 50000, 3)], now);
  assert.deepEqual(b.map((x) => x.id), ['hit']);
  assert.equal(b[0].times, 50);
  assert.equal(b[0].usual, 1000);
});
test('RC2: too old, too small or only a little better is not a breakout', () => {
  assert.deepEqual(breakouts([...usual, v('old', 50000, 15)], now), []);
  assert.deepEqual(breakouts([...usual, v('small', 4999, 2)], now), []);
  const big = usual.map((x) => ({ ...x, views: x.views * 10 }));
  assert.deepEqual(breakouts([...big, v('meh', 29000, 2)], now), []);
});
test('RC2: Shorts are compared with Shorts only', () => {
  const shorts = usual.map((x) => ({ ...x, id: `s${x.id}`, views: 90000, secs: 60 }));
  assert.deepEqual(breakouts([...usual, ...shorts, v('sh', 100000, 2, 180), v('lg', 20000, 2, 181)], now).map((x) => x.id), ['lg']);
});
test('RC3: too few videos to compare claims nothing', () => {
  assert.deepEqual(breakouts([...usual.slice(0, 4), v('hit', 50000, 3)], now), []);
});
test('seconds reads YouTube durations, live and unknown count as 0', () => {
  assert.equal(seconds('PT1H2M3S'), 3723); assert.equal(seconds('PT45S'), 45); assert.equal(seconds('P1DT1S'), 86401); assert.equal(seconds('P0D'), 0); assert.equal(seconds(undefined), 0);
});
test('RC4 + RC5: strongest first, 6 at most, NEW marks, unread rivals named', () => {
  const hits = Array.from({ length: 8 }, (_, i) => ({ id: `h${i}`, title: `Hit | ${i}`, views: 6000, usual: 1000, times: i + 3, kind: 'long', days: 1, rival: `R${i}` }));
  const md = report([{ label: 'Ours', hits, failed: ['@gone'] }], new Set(['h7']));
  assert.ok(md.indexOf('v=h7') < md.indexOf('v=h6'));
  assert.ok(!md.includes('v=h1)'));
  assert.equal((md.match(/🆕/g) || []).length, 5);
  assert.match(md, /@gone/);
  assert.match(report([{ label: 'Ours', hits: [], failed: [] }], new Set()), /Nothing unusual/);
});
test('RC4: at most 2 videos from one rival', () => {
  const hits = [9, 8, 7].map((t) => ({ id: `h${t}`, title: 'T', views: 6000, usual: 100, times: t, kind: 'long', days: 1, rival: 'A' }));
  assert.equal((report([{ label: 'Ours', hits, failed: [] }], new Set()).match(/Watch/g) || []).length, 2);
});
const s = { title: 'money|debt', lang: 'en' };
const w = (id, o = {}) => ({ id, title: 'Good money habits', views: 50000, likes: 900, secs: 600, at: now - 3 * 864e5, cid: 'UC1', rival: 'A', ...o });
test('RC8: only fresh, seen, on-topic videos in our language, no likely ads', () => {
  assert.deepEqual(worthLooking([w('ok'), w('ok'), w('old', { at: now - 40 * 864e5 }), w('small', { views: 900 }), w('off', { title: 'Farm tour' }), w('te', { title: 'Good money tip \u0C17\u0C4B\u0C32\u0C4D\u0C21\u0C4D' }), w('hi', { lang: 'hi' }), w('ad', { likes: 20 }), w('live', { secs: 0 }), w('emoji', { title: 'Good money habits \u{1F480}\u{1F947}', views: 40000, likes: null, lang: 'en-GB' })], s, now).map((x) => x.id), ['ok', 'emoji']);
  assert.equal(worthLooking([w('ur', { title: '\u0646\u0641\u0633\u06CC\u0627\u062A money habits' })], { ...s, lang: 'ur' }, now).length, 1);
});
test('RC8: hashtags are not a topic, and unwanted subjects are left out', () => {
  const list = [w('tags', { title: 'Watch this #money #debt' }), w('spam', { title: 'Three money habits work #a #b #c #d' }), w('gta', { title: 'Money mistakes in GTA 6' }), w('good', { title: 'Three money habits #shorts' })];
  assert.deepEqual(worthLooking(list, { ...s, not: 'gta' }, now).map((x) => x.id), ['good']);
});
test('RC9: compared with the same kind; a tiny channel is not a "1,000 times" hit', () => {
  const tiny = usual.map((x) => ({ ...x, views: 10 }));
  assert.equal(against(w('a'), tiny, now).times, 50);
  assert.equal(against(w('a'), usual.slice(0, 4), now), null);
  assert.equal(against(w('a', { secs: 60 }), usual, now), null);
  assert.equal(against(w('a'), usual.map((x) => ({ ...x, views: 40000 })), now), null);
});
test('RC10: strongest first, one per channel, 5 at most, own part of the report', () => {
  const hits = Array.from({ length: 8 }, (_, i) => ({ ...w(`w${i}`, { rival: i < 2 ? 'A' : `R${i}` }), kind: 'long', usual: 1000, times: i + 3, days: 1 }));
  assert.deepEqual(widest(hits).map((x) => x.id), ['w7', 'w6', 'w5', 'w4', 'w3']);
  const md = report([{ label: 'Ours', hits: [hits[7]], failed: [], wide: hits, wideFailed: 1 }], new Set());
  assert.match(md, /From all of YouTube/); assert.equal((md.match(/v=w7/g) || []).length, 1); assert.match(md, /did not work: 1/);
});
test('the rival list is well formed', () => {
  const r = JSON.parse(fs.readFileSync('yt-brands/rivals.json', 'utf8'));
  assert.ok(new RegExp(r.searchNot, 'iu').test('GTA 6'));
  assert.ok(r.channels.flatMap((c) => c.search.words).length <= 30, 'searches are limited to 100 a day');
  for (const c of r.channels) { assert.ok(c.label); assert.ok(c.search.words.length); assert.ok(new RegExp(c.search.title, 'iu')); assert.match(c.search.lang + c.search.region, /^[a-z]{2}[A-Z]{2}$/); assert.ok(c.rivals.length >= 3); assert.equal(new Set(c.rivals).size, c.rivals.length); for (const h of c.rivals) assert.match(h, /^(@[\w.-]+|UC[\w-]{22})$/); }
});
