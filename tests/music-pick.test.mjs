// Music download fix (23 Dec 2026): Investor's Compass's 23 Dec episode lost its music because
// the random pick landed on a 59-minute meditation track (134 MB) — over the 60 MB download cap —
// and all 3 retries re-tried the SAME track (about 6 minutes wasted). 6 of IC's 33 approved
// entries are over the cap (Elf Meditation, Ebbs and Flows, Deep Relaxation, Garden Music,
// Almost in F, Fluidscape); Quote Quarry's list has two of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trackMinutes, shortEnough, tryOrder, MAX_TRACK_MIN } from '../music-engine.mjs';

const T = (title, length) => ({ title, length, filename: `${title}.mp3` });

test('trackMinutes reads the catalog length (HH:MM:SS or MM:SS); unknown is NaN', () => {
  assert.equal(trackMinutes(T('a', '00:58:54')), 58 + 54 / 60);
  assert.equal(trackMinutes(T('b', '03:41')), 3 + 41 / 60);
  assert.equal(trackMinutes(T('c', '01:02:00')), 62);
  assert.ok(Number.isNaN(trackMinutes(T('d', undefined))));
  assert.ok(Number.isNaN(trackMinutes(T('e', 'long'))));
});

test('shortEnough drops tracks longer than the cap, keeps unknown lengths', () => {
  const pool = [T('Elf Meditation', '00:58:54'), T('Frozen Star', '00:03:41'), T('Garden Music', '00:41:17'), T('No length', undefined)];
  assert.deepEqual(shortEnough(pool).map((t) => t.title), ['Frozen Star', 'No length']);
  assert.equal(MAX_TRACK_MIN, 20);
});

test('shortEnough never empties the pool: all long = the pool unchanged', () => {
  const pool = [T('Elf Meditation', '00:58:54'), T('Deep Relaxation', '00:51:08')];
  assert.deepEqual(shortEnough(pool), pool);
  assert.deepEqual(shortEnough([]), []);
});

test('tryOrder starts at the random pick and then tries OTHER tracks, at most 3, no repeats', () => {
  const pool = ['a', 'b', 'c', 'd', 'e'].map((x) => T(x, '00:03:00'));
  assert.deepEqual(tryOrder(pool, 0.5).map((t) => t.title), ['c', 'd', 'e']);
  assert.deepEqual(tryOrder(pool, 0.99).map((t) => t.title), ['e', 'a', 'b']);
  assert.deepEqual(tryOrder(pool.slice(0, 2), 0).map((t) => t.title), ['a', 'b']);
  assert.deepEqual(tryOrder([], 0.3), []);
});
