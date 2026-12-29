import test from 'node:test';
import assert from 'node:assert/strict';
import { planReset, RESETS } from '../scripts/channel-reset.mjs';

const ID = RESETS.fajrofquran.channelId;
const v = (id, publishedAt, channelId = ID) => ({ id, snippet: { publishedAt, channelId } });
const old = v('a', '2026-07-23T17:19:13Z');
const fresh = v('b', '2026-12-30T10:00:00Z');

test('only videos from before the restart are removed', () => {
  const p = planReset({ slug: 'fajrofquran', ownChannelId: ID, videos: [old, fresh, v('c', '2026-01-01T00:00:00Z', 'UCother')], expected: 1 });
  assert.deepEqual(p.remove.map((x) => x.id), ['a']);
  assert.deepEqual(p.keep.map((x) => x.id), ['b', 'c']);
});
test('live channels can never be emptied', () => {
  for (const slug of ['quotequarry', 'money-rulebook', 'investors-compass', 'debt-free-doctrine', 'yt-bot', 'constructor', undefined]) assert.equal(planReset({ slug, ownChannelId: ID, videos: [old] }).ok, false);
});
test('a sign-in for another channel, or a changed count, stops it', () => {
  assert.equal(planReset({ slug: 'fajrofquran', ownChannelId: 'UCother', videos: [old] }).ok, false);
  assert.equal(planReset({ slug: 'fajrofquran', ownChannelId: ID, videos: [old], expected: 27 }).ok, false);
});
test('a video without a date is kept', () => {
  assert.equal(planReset({ slug: 'fajrofquran', ownChannelId: ID, videos: [v('x', undefined)] }).remove.length, 0);
});
