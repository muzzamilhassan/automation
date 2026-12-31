import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { allRivals, channelCard, channelFolders, isKitFile } from '../lib/channel-files.mjs';
import { researchRow } from '../lib/topic-pick.mjs';

test('CF1: a folder row wins over the shared row; other channels stay', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-')); const shared = path.join(dir, 'shared.json');
  fs.writeFileSync(shared, JSON.stringify({ searchNot: 'x', channels: [{ slug: 'a', label: 'old' }, { slug: 'b', label: 'B' }] }));
  for (const s of ['a', 'c', 'empty', 'Not_a_slug']) fs.mkdirSync(path.join(dir, s));
  for (const s of ['a', 'c']) fs.writeFileSync(path.join(dir, s, 'rivals.json'), JSON.stringify({ slug: 'other', label: `own ${s}` }));
  assert.deepEqual(allRivals({ shared, dir }), { searchNot: 'x', channels: [{ slug: 'a', label: 'own a' }, { slug: 'b', label: 'B' }, { slug: 'c', label: 'own c' }] });
  assert.deepEqual(channelFolders(dir), ['a', 'c', 'empty']);
  fs.writeFileSync(path.join(dir, 'c', 'rivals.json'), '{'); assert.throws(() => allRivals({ shared, dir }));
  assert.equal(allRivals({ shared, dir: path.join(dir, 'none') }).channels.length, 2);
  fs.rmSync(dir, { recursive: true });
});
test('CF1: all six channels are still in the daily check, each once', () => {
  assert.deepEqual(allRivals().channels.map((c) => c.slug).sort(), ['debt-free-doctrine', 'fajrofquran', 'investors-compass', 'money-rulebook', 'quotequarry', 'yt-bot']);
  assert.equal(researchRow('yt-bot').label, 'Behind The AI Bill'); assert.equal(researchRow('yt-bot').topicsFrom, 'bank'); assert.ok(researchRow('yt-bot').search.not);
});
test('CF2: kit files only from the two known places, and every choice of the workflow exists', () => {
  assert.ok(isKitFile('channels/yt-bot/branding/description.json')); assert.ok(isKitFile('yt-brands/kits/psychology-tested.json'));
  for (const f of ['channels/../x/branding/a.json', 'channels/yt-bot/channel.json', '/etc/a.json', '', undefined]) assert.equal(isKitFile(f), false);
  const y = fs.readFileSync(new URL('../.github/workflows/channel-branding.yml', import.meta.url), 'utf8');
  const list = y.match(/options: \[([^\]]+)\]/)[1].split(', '); assert.equal(list.length, 2);
  for (const k of list) { assert.ok(isKitFile(`${k}.json`), k); assert.ok(fs.existsSync(new URL(`../${k}.json`, import.meta.url)), k); }
});
test('CF3: the settings copy never carries an e-mail address or a sign-in', () => {
  const card = channelCard({ slug: 's', label: 'L', ownerEmail: 'a@b.c', token: 't', connectedAt: 'x', kit: { tagline: 'T', secret: 'k', ownerEmail: 'a@b.c' } }, { docDays: ['Thu'], updatedBy: 'a@b.c' });
  assert.deepEqual(Object.keys(card), ['note', 'slug', 'label', 'docDays', 'kit']); assert.deepEqual(card.kit, { tagline: 'T' });
  for (const s of channelFolders()) { const f = new URL(`../channels/${s}/channel.json`, import.meta.url); if (fs.existsSync(f)) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /@[a-z0-9-]+\.[a-z]/i); }
});
