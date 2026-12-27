// 2026-12-23 destinations wipe fix. The 23 Nov panel "profile" saves for
// quotequarry, investors-compass and debt-free-doctrine (65eea1d1, 58881c30,
// 85f4aaeb) wrote `"destinations": null` into the engine feed
// (yt-mcp/studio-channels.json): the Neon rows carry no kit.destinations, so
// rowToEntry projected `destinations: null`, and the DB -> repo sync
// (mergeRegistrySync) spread that null over the repo's stored block. That
// wiped quotequarry's Threads handle (quotequarry8) and three stored FB page ids.
// Spec: docs/superpowers/specs/2026-12-23-destinations-wipe-fix.md
// QA:   docs/qa/destinations-wipe-fix-qa.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mergeRegistrySync, engineFlags, overlayRepoFlags } from '../studio/lib/channels-registry.js';
import { fbPageId, LEGACY_SLUGS } from '../lib/registry.mjs';

const QQ_DEST = { fbPageId: '114550268199751', threadsHandle: 'quotequarry8' };

// the repo feed entry as it stood before 65eea1d1
const repoQQ = () => ({
  slug: 'quotequarry', label: 'Quote Quarry', handle: '@quotequarry302', cron: '13 2 * * *', docDay: 'Tue',
  active: true, autopilot: false, tokenSecretSaved: true,
  kit: { slots: ['22:35'], gateCron: '13 2 * * *' },
  destinations: { ...QQ_DEST },
});

// exactly what rowToEntry projected for the quotequarry row on 23 Nov (the
// shape 65eea1d1 committed): no token columns, empty strings, destinations null
const savedQQ = (over = {}) => ({
  slug: 'quotequarry', ownerEmail: '', label: 'Quote Quarry', handle: '@quotequarry302', channelId: '',
  niche: 'Timeless wisdom, self-mastery & human psychology', style: '', voice: '', accent: '#F5E31C',
  slots: [], docDay: 'Tue', autopilot: false, kit: { slots: ['22:35'], storyShape: 'full', hasChapters: false },
  destinations: null, ytDescription: '', ytKeywords: '', tokenEnc: null, tokenSecret: '', tokenSecretSaved: false,
  subs: 0, connectedAt: '2026-10-27T03:02:49.371Z', consentedAt: null, consent: null, autopilotStartedAt: null,
  status: '', active: false, fromRegistry: true, ...over,
});

const qqOf = (channels) => channels.find((c) => c.slug === 'quotequarry');

test('R1 WHEN a profile save syncs a channel whose Neon row has no destinations, the engine feed SHALL keep the stored destinations (23 Nov regression)', () => {
  const out = qqOf(mergeRegistrySync([repoQQ()], savedQQ()));
  assert.deepEqual(out.destinations, QQ_DEST, 'the 65eea1d1 save shape must not wipe FB page id + Threads handle');
  assert.equal(out.niche, 'Timeless wisdom, self-mastery & human psychology', 'the edited profile still lands');
});

test('R1 WHEN the Neon row omits the destinations key entirely, the engine feed SHALL keep the stored destinations', () => {
  const { destinations: _none, ...noKey } = savedQQ();
  assert.deepEqual(qqOf(mergeRegistrySync([repoQQ()], noKey)).destinations, QQ_DEST);
});

test('R2 WHEN a profile save carries edited destinations, the engine feed SHALL take the edited block', () => {
  const edited = { fbPageId: '114550268199751', threadsHandle: 'quotequarry8', igHandle: 'quotequarry8' };
  assert.deepEqual(qqOf(mergeRegistrySync([repoQQ()], savedQQ({ destinations: edited }))).destinations, edited);
});

test('R3 WHEN the owner explicitly clears every destination (empty block), the engine feed SHALL hold the cleared block', () => {
  assert.deepEqual(qqOf(mergeRegistrySync([repoQQ()], savedQQ({ destinations: {} }))).destinations, {});
});

test('R4 WHEN the DB write fails and the save falls back to the repo, engineFlags SHALL keep the stored destinations', () => {
  assert.deepEqual(engineFlags(repoQQ(), savedQQ()).destinations, QQ_DEST, 'null from the DB keeps the repo block');
  assert.equal('destinations' in engineFlags(repoQQ(), savedQQ({ destinations: {} })), false, 'an explicit clear is not overridden');
  assert.equal('destinations' in engineFlags({ ...repoQQ(), destinations: null }, savedQQ()), false, 'nothing stored = nothing invented');
  assert.equal('destinations' in engineFlags(null, savedQQ()), false, 'a brand-new channel gets no invented destinations');
});

test('R5 WHEN the panel reads a channel whose Neon row has no destinations, it SHALL show the engine feed destinations', () => {
  const [qq, mr, ic] = overlayRepoFlags(
    [savedQQ(), savedQQ({ slug: 'money-rulebook', destinations: { fbPageId: '999999999' } }), savedQQ({ slug: 'investors-compass', destinations: {} })],
    [repoQQ(), { slug: 'money-rulebook', destinations: { fbPageId: '1077306835630491' } }, { slug: 'investors-compass', destinations: { fbPageId: '116157974886564' } }],
  );
  assert.deepEqual(qq.destinations, QQ_DEST, 'empty DB value -> the feed block (edit form prefill, accounts, overview)');
  assert.deepEqual(mr.destinations, { fbPageId: '999999999' }, 'a DB value wins');
  assert.deepEqual(ic.destinations, {}, 'an explicit clear stays cleared');
});

test('R6 the engine feed SHALL carry the restored destinations of the 3 wiped channels (values from before 23 Nov)', () => {
  const feed = JSON.parse(fs.readFileSync('yt-mcp/studio-channels.json', 'utf8')).channels;
  const dest = (slug) => feed.find((c) => c.slug === slug)?.destinations;
  assert.deepEqual(dest('quotequarry'), { fbPageId: '114550268199751', threadsHandle: 'strongerbymorning' });
  assert.deepEqual(dest('investors-compass'), { fbPageId: '116157974886564' });
  assert.deepEqual(dest('debt-free-doctrine'), { fbPageId: '106473735839651' });
  for (const slug of LEGACY_SLUGS) {
    assert.equal(dest(slug)?.fbPageId, fbPageId(slug), `${slug}: stored FB page id equals the engine's canonical one`);
  }
});
