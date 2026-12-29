import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { planUploads } from '../scripts/channel-publish.mjs';

const kit = JSON.parse(fs.readFileSync(new URL('../yt-brands/kits/psychology-tested-videos.json', import.meta.url), 'utf8'));
const now = Date.parse('2026-12-29T11:00:00Z');
const base = { kit, ownChannelId: kit.channelId, titles: [], now };

test('both videos go up private with a publish time', () => {
  const p = planUploads(base);
  assert.equal(p.ok, true, p.reason);
  assert.equal(p.steps.length, 2);
  for (const s of p.steps) { assert.equal(s.body.status.privacyStatus, 'private'); assert.ok(Date.parse(s.body.status.publishAt) > now); }
});
test('a second run uploads nothing', () => assert.ok(planUploads({ ...base, titles: kit.videos.map((v) => v.title), now: now + 1e10 }).steps.every((s) => s.skip)));
test('another channel, a missing file or a past time stops everything', () => {
  assert.equal(planUploads({ ...base, ownChannelId: 'UCother' }).ok, false);
  assert.equal(planUploads({ ...base, exists: (f) => !f.endsWith('.png') }).ok, false);
  assert.equal(planUploads({ ...base, now: Date.parse('2026-12-30T14:50:00Z') }).ok, false);
});
test('a waiting video gets its new thumbnail, a public one is left alone', () => {
  const titles = kit.videos.map((v) => v.title);
  assert.ok(planUploads({ ...base, titles }).steps.every((s) => s.skip && s.newThumb));
  assert.ok(planUploads({ ...base, titles, now: now + 1e10 }).steps.every((s) => s.skip && !s.newThumb));
});
