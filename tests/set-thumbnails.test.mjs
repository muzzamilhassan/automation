import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { planThumbnails, MAX_BYTES } from '../scripts/set-thumbnails.mjs';

const v = (id, channelId = 'me') => ({ id, snippet: { title: 'T', channelId }, status: { privacyStatus: 'public' } });
const one = (name, bytes, videos, own = 'me') => planThumbnails({ files: [{ name, bytes }], videos, ownChannelId: own })[0];

test('sets only the channel\'s own videos, with a picture YouTube accepts', () => {
  assert.equal(one('aaaaaaaaaaa.jpg', 10, [v('aaaaaaaaaaa')]).ok, true);
  assert.match(one('aaaaaaaaaaa.jpg', 10, [v('aaaaaaaaaaa', 'other')]).reason, /another channel/);
  assert.match(one('aaaaaaaaaaa.jpg', 10, [v('aaaaaaaaaaa')], null).reason, /another channel/);
  assert.match(one('aaaaaaaaaaa.jpg', 10, []).reason, /not found/);
  assert.match(one('photo.jpg', 10, []).reason, /not a video id/);
  assert.match(one('aaaaaaaaaaa.jpg', MAX_BYTES + 1, [v('aaaaaaaaaaa')]).reason, /2 MB/);
  assert.match(one('aaaaaaaaaaa.jpg', 0, [v('aaaaaaaaaaa')]).reason, /empty/);
});

test('by hand only, looks unless told to apply', () => {
  const y = fs.readFileSync(new URL('../.github/workflows/set-thumbnails.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(y, /schedule:|push:/);
  assert.match(y, /apply: \{[^}]*default: false/);
});
