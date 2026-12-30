import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyOf, ready, refusal } from '../scripts/replace-video.mjs';

const now = Date.parse('2026-12-30T17:00:00Z');
const old = (s = {}, sn = {}) => ({ id: 'aaaaaaaaaaa', snippet: { channelId: 'UC1', title: 'T', description: 'D', tags: ['x'], categoryId: '27', defaultLanguage: 'en', defaultAudioLanguage: 'en', ...sn }, status: { privacyStatus: 'private', publishAt: '2027-01-01T16:35:00Z', containsSyntheticMedia: true, ...s } });
test('only a waiting video of this channel can be swapped', () => {
  assert.equal(refusal({ old: old(), ownChannelId: 'UC1', sameTitle: ['aaaaaaaaaaa'], now }), null);
  assert.match(refusal({ old: null, ownChannelId: 'UC1', now }), /not on YouTube/);
  assert.match(refusal({ old: old(), ownChannelId: 'UC2', now }), /another channel/);
  assert.match(refusal({ old: old({ privacyStatus: 'public', publishAt: undefined }), ownChannelId: 'UC1', now }), /not waiting/);
  assert.match(refusal({ old: old({ publishAt: '2026-12-30T17:20:00Z' }), ownChannelId: 'UC1', now }), /30 minutes/);
  assert.match(refusal({ old: old(), ownChannelId: 'UC1', sameTitle: ['aaaaaaaaaaa', 'bbbbbbbbbbb'], now }), /another video/);
});
test('the new video carries the old text, time and AI label', () => {
  const c = copyOf(old());
  assert.deepEqual(c.snippet, { title: 'T', description: 'D', tags: ['x'], categoryId: '27', defaultLanguage: 'en', defaultAudioLanguage: 'en' });
  assert.deepEqual(c.status, { privacyStatus: 'private', publishAt: '2027-01-01T16:35:00Z', selfDeclaredMadeForKids: false, containsSyntheticMedia: true });
});
test('the old one goes only when the new one is processed with the same time and title', () => {
  const v = (s) => old({ uploadStatus: 'processed', ...s });
  assert.equal(ready(v(), old()), true);
  for (const s of [{ uploadStatus: 'uploaded' }, { uploadStatus: 'rejected' }, { publishAt: undefined }, { publishAt: '2027-01-02T16:35:00Z' }]) assert.equal(ready(v(s), old()), false);
  assert.equal(ready(undefined, old()), false);
});
