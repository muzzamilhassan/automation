import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { planBranding, planRemoval, keywordString } from '../scripts/set-channel-branding.mjs';

const kit = JSON.parse(fs.readFileSync(new URL('../yt-brands/kits/psychology-tested.json', import.meta.url), 'utf8'));
const channel = { id: kit.channelId, snippet: { title: kit.title }, brandingSettings: { channel: { title: kit.title, unsubscribedTrailer: 'keep', description: 'old' } } };

test('the kit fits YouTube limits and keeps other settings', () => {
  const p = planBranding({ kit, channel });
  assert.equal(p.ok, true, p.reason);
  assert.equal(p.channel.unsubscribedTrailer, 'keep');
  assert.equal(p.channel.country, 'PK');
  assert.ok(fs.statSync(new URL(`../${kit.banner}`, import.meta.url)).size < 6e6);
});
test('another channel, or the old name, stops it', () => {
  assert.equal(planBranding({ kit, channel: { ...channel, id: 'UCother' } }).ok, false);
  assert.equal(planBranding({ kit, channel: { ...channel, snippet: { title: 'Fajr' } } }).ok, false);
});
test('phrases are quoted', () => assert.equal(keywordString(['a b', 'c']), '"a b" c'));
test('taking words out of a description keeps everything else', () => {
  const k = JSON.parse(fs.readFileSync(new URL('../channels/yt-bot/branding/description.json', import.meta.url), 'utf8'));
  const c = { id: k.channelId, brandingSettings: { channel: { title: 'T', country: 'US', description: 'Made with the help of AI tools and reviewed by a person.' } } };
  assert.deepEqual(planRemoval({ kit: k, channel: c }), { ok: true, changed: true, channel: { title: 'T', country: 'US', description: 'Made with the help of AI tools.' } });
  assert.equal(planRemoval({ kit: k, channel: { ...c, id: 'UCother' } }).ok, false);
});
