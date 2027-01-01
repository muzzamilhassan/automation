import test from 'node:test';
import assert from 'node:assert/strict';
import { channelLine, median } from '../scripts/niche-study.mjs';
test('niche study: usual views, pace and best videos, long and Short apart, nothing younger than two days', () => {
  const now = Date.parse('2027-01-30T00:00:00Z'), v = (id, days, secs, views) => ({ id, title: id, secs, views, at: now - days * 864e5 });
  const r = channelLine([v('a', 3, 600, 100), v('b', 10, 600, 300), v('c', 17, 600, 200), v('new', 1, 600, 9e6), v('s', 5, 40, 7)], now);
  assert.deepEqual([r.long.n, r.long.views, r.long.week, r.long.mins, r.long.best[0].id, r.short.n, r.short.views], [3, 200, 1.5, 10, 'b', 1, 7]);
  assert.equal(median([]), 0); assert.equal(median([1, 3]), 2);
});
