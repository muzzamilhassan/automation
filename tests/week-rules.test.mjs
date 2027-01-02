// docs/superpowers/specs/2027-01-02-week-rules.md (WR1 to WR5)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { weekStart, countWeek, cadenceProblems } from '../lib/week-rules.mjs';
const json = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const rules = json('yt-mcp/week-rules.json');

test('WR1: every channel has two long-video days and a Short every day', () => {
  assert.equal(rules.longPerWeek, 2); assert.equal(rules.shortsPerDay, 1);
  assert.deepEqual(cadenceProblems(json('yt-mcp/cadence.json'), json('yt-mcp/studio-channels.json').channels.map((c) => c.slug), rules), []);
  assert.equal(cadenceProblems({ a: { docDays: ['Mon'], shortDays: ['Mon'] } }, ['a', 'b'], rules).length, 4);
});
test('WR2: a week runs from Monday to Sunday in Pakistan time', () => {
  for (const t of ['2026-12-27T19:00:00Z', '2027-01-02T12:00:00Z', '2027-01-03T18:59:59Z']) assert.equal(new Date(weekStart(t)).toISOString(), '2026-12-27T19:00:00.000Z', t);
  assert.equal(new Date(weekStart('2027-01-03T19:00:00Z')).toISOString(), '2027-01-03T19:00:00.000Z');
  assert.equal(new Date(weekStart('2027-01-02T12:00:00Z', 1)).toISOString(), '2027-01-03T19:00:00.000Z');
});
test('WR3, WR4: public, scheduled and coming long videos count; private ones, other channels and other weeks do not', () => {
  const now = Date.parse('2027-01-02T12:00:00Z'); const v = (at, kind, lane = 'long', channel = 'a') => ({ at, kind, lane, channel });
  const items = [v('2026-12-30T19:00:00Z', 'published'), v('2026-12-29T19:00:00Z', 'private'), v('2026-12-28T19:00:00Z', 'waiting'), v('2027-01-02T19:00:00Z', 'scheduled', 'long', 'b'), v('2027-01-06T19:00:00Z', 'planned'), v('2027-01-02T21:00:00Z', 'scheduled', 'short')];
  const one = countWeek(items, 'a', { now, rules }); assert.equal(one.longFull, false); assert.equal(one.longLeft, 1); assert.equal(one.short.have.length, 1);
  const two = countWeek([...items, v('2027-01-02T19:00:00Z', 'waiting')], 'a', { now, rules }); assert.equal(two.longFull, true); assert.equal(two.longLeft, 0);
  assert.equal(countWeek(items, 'a', { now, week: 1, rules }).long.coming.length, 1);
});
