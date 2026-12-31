// Spec: docs/superpowers/specs/2026-12-31-premium-panel.md (PP3, PP4)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { railWindow, railQuery, railTicks, railMarks, nextUp, markLabel, clock } from '../studio/lib/programme-rail.mjs';

const now = new Date(2026, 11, 31, 22, 17);
const win = railWindow(now);
const at = (h) => new Date(+now + h * 3600000).toISOString();
const items = [
  { channel: 'a', kind: 'scheduled', lane: 'short', at: at(4), title: 'Later' },
  { channel: 'a', kind: 'published', lane: 'long', at: at(-2), title: 'Out' },
  { channel: 'a', kind: 'free', lane: 'long', at: at(20), title: '' },
  { channel: 'b', kind: 'scheduled', lane: 'short', at: at(1), title: 'Other' },
  { channel: 'a', kind: 'published', lane: 'short', at: at(-9), title: 'Old' },
];

test('PP3: the window is 24 hours, 6 back, on a whole local hour', () => {
  assert.equal(win.end - win.start, 24 * 3600000);
  assert.equal(new Date(win.start).getHours(), 16);
  assert.equal(new Date(win.start).getMinutes(), 0);
  assert.match(railQuery(win), /^\/api\/calendar\?from=\d{4}-\d\d-\d\d&to=\d{4}-\d\d-\d\d$/);
});

test('PP3: ticks every 3 local hours, midnight marked once', () => {
  const t = railTicks(win);
  assert.deepEqual(t.map((x) => x.hour), [18, 21, 0, 3, 6, 9, 12, 15]);
  assert.equal(t.filter((x) => x.midnight).length, 1);
});

test('PP3: only this channel, only inside the window, in time order', () => {
  const m = railMarks(items, 'a', win);
  assert.deepEqual(m.map((x) => x.title), ['Out', 'Later']);
  assert.ok(m[0].pct > 0 && m[1].pct > m[0].pct && m[1].pct < 100);
});

test('PP3: marks that would cover each other are stacked, others stay in the middle', () => {
  const near = [1, 2, 9].map((h) => ({ channel: 'a', kind: 'scheduled', lane: 'short', at: at(h), title: String(h) }));
  assert.deepEqual(railMarks(near, 'a', win).map((m) => m.line), [-1, 1, 0]);
});

test('next upload skips what is already out; bad input gives nothing', () => {
  assert.equal(nextUp(items, 'a', now).title, 'Later');
  assert.equal(nextUp(null, 'a', now), null);
  assert.deepEqual(railMarks(undefined, 'a', win), []);
});

test('labels read as plain words', () => {
  assert.equal(markLabel(railMarks(items, 'a', win)[0]), '20:17, Long video, published: Out');
  assert.equal(clock(new Date(2026, 0, 1, 3, 5)), '03:05');
});
