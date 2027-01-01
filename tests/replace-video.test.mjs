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
test('a public video: a corrected copy with its own time, and only then', () => {
  const pub = old({ privacyStatus: 'public', publishAt: undefined }); const at = '2026-12-31T13:00:00.000Z';
  assert.equal(refusal({ old: pub, ownChannelId: 'UC1', sameTitle: ['aaaaaaaaaaa'], publishAt: at, now }), null);
  assert.match(refusal({ old: old(), ownChannelId: 'UC1', publishAt: at, now }), /only for a video that is public/);
  for (const bad of ['2026-12-30T17:10:00Z', '2027-02-01T00:00:00Z', 'x']) assert.match(refusal({ old: pub, ownChannelId: 'UC1', publishAt: bad, now }), /30 minutes to 14 days/);
  assert.match(refusal({ old: pub, ownChannelId: 'UC1', sameTitle: ['bbbbbbbbbbb'], publishAt: at, now }), /another video/);
  assert.equal(copyOf(pub, '', at).status.publishAt, at);
  const v = old({ uploadStatus: 'processed', publishAt: '2026-12-31T13:00:00Z' });
  assert.equal(ready(v, pub, at), true); assert.equal(ready(v, pub), false);
});
test('a new title is carried when title.txt is given (31 Dec 2026)', () => {
  const o = { id: 'a', snippet: { title: 'Old', description: 'd', categoryId: '27' }, status: { privacyStatus: 'private', publishAt: '2027-01-01T00:00:00Z' } };
  assert.equal(copyOf(o).snippet.title, 'Old'); assert.equal(copyOf(o, '', undefined, 'New one\n').snippet.title, 'New one');
  const v = { snippet: { title: 'New one' }, status: { uploadStatus: 'processed', privacyStatus: 'private', publishAt: o.status.publishAt } };
  assert.equal(ready(v, o), false); assert.equal(ready(v, o, undefined, 'New one'), true);
});

test('a video sent in parts is used only when it is whole (1 Jan 2027)', async () => {
  const yml = (await import('node:fs')).readFileSync('.github/workflows/replace-video.yml', 'utf8');
  const join = yml.indexOf('cat video.mp4.part-* > video.mp4'), check = yml.indexOf('sha256sum --strict -c video.mp4.sha256 || { echo "::error::the joined video is not whole"; exit 1; }');
  assert.ok(join > 0 && check > join && yml.indexOf('node scripts/replace-video.mjs') > check, 'joined, compared, then swapped');
});
