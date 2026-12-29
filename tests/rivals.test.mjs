import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { seconds, breakouts, report } from '../lib/rivals.mjs';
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
test('the rival list is well formed', () => {
  const r = JSON.parse(fs.readFileSync('yt-brands/rivals.json', 'utf8'));
  for (const c of r.channels) { assert.ok(c.label); assert.ok(c.rivals.length >= 3); assert.equal(new Set(c.rivals).size, c.rivals.length); for (const h of c.rivals) assert.match(h, /^(@[\w.-]+|UC[\w-]{22})$/); }
});
