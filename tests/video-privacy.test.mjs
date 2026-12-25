// Hide one video (docs/qa/video-privacy-qa.md). No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planPrivacy } from '../scripts/set-video-privacy.mjs';

const video = { id: 'abcdefghijk', snippet: { channelId: 'UC1' }, status: { privacyStatus: 'public', embeddable: true, license: 'youtube', publicStatsViewable: true, selfDeclaredMadeForKids: false, containsSyntheticMedia: true, uploadStatus: 'processed' } };
const plan = (o) => planPrivacy({ video, ownChannelId: 'UC1', privacy: 'private', ...o });

test('hides the video and sends every other setting back unchanged', () => {
  assert.deepEqual(plan({}).body, { id: 'abcdefghijk', status: { privacyStatus: 'private', embeddable: true, license: 'youtube', publicStatsViewable: true, selfDeclaredMadeForKids: false, containsSyntheticMedia: true } });
});
test('never public, never another channel, never a missing video; already private = nothing to do', () => {
  assert.equal(plan({ privacy: 'public' }).ok, false);
  assert.match(plan({ ownChannelId: 'UC2' }).reason, /another channel/);
  assert.equal(plan({ ownChannelId: undefined }).ok, false);
  assert.equal(plan({ video: undefined }).ok, false);
  assert.equal(plan({ video: { ...video, status: { privacyStatus: 'private' } } }).done, true);
});
