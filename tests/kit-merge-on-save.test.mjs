// 2026-12-23 kit merge on save. The 23 Nov panel "profile" saves for
// quotequarry, investors-compass and debt-free-doctrine (65eea1d1, 58881c30,
// 85f4aaeb) deleted kit.gateCron from the engine feed (yt-mcp/studio-channels.json):
// the DB -> repo sync (mergeRegistrySync) replaced the WHOLE kit with the Neon
// kit, and the Neon rows never held gateCron. Now the kit is merged: the feed's
// own keys stay, every key Neon carries (an edit or an explicit clear) wins.
// Spec: docs/superpowers/specs/2026-12-23-kit-merge-on-save.md
// QA:   docs/qa/kit-merge-on-save-qa.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mergeRegistrySync, mergeKit, engineFlags } from '../studio/lib/channels-registry.js';

const QQ_TAGS = ['timeless wisdom', 'human psychology', 'self respect', 'power of silence', 'mental strength', 'stoicism', 'philosophy', 'mindset', 'self mastery', 'boundaries'];
const QQ_NICHES = ['human psychology & respect', 'power of silence & solitude', 'dark psychology defense', 'samurai mindset & musashi', 'emotional detachment', 'stoic rules for modern life'];

// the quotequarry feed entry as it stood before 65eea1d1 (kit verbatim)
const repoQQ = () => ({
  slug: 'quotequarry', label: 'Quote Quarry', handle: '@quotequarry302', cron: '13 2 * * *', docDay: 'Tue',
  active: true, autopilot: false, tokenSecretSaved: true,
  kit: {
    niches: [...QQ_NICHES], longSlot: '14:30', slots: ['22:35'], docDay: 'Tue',
    thumbTemplates: ['slab-quote', 'serif-frame', 'plinth'], gateCron: '13 2 * * *', voice: 'am_michael', tags: [...QQ_TAGS],
  },
  destinations: { fbPageId: '114550268199751', threadsHandle: 'quotequarry8' },
});

// what rowToEntry projected for the quotequarry row on 23 Nov (65eea1d1): the
// Neon kit has no gateCron; label/handle mirrors + storyShape are new
const savedQQ = (kitOver = {}, over = {}) => ({
  slug: 'quotequarry', ownerEmail: '', label: 'Quote Quarry', handle: '@quotequarry302', channelId: '',
  niche: 'Timeless wisdom, self-mastery & human psychology', style: '', voice: '', accent: '#F5E31C',
  slots: [], docDay: 'Tue', autopilot: false,
  kit: {
    tags: [...QQ_TAGS], label: 'Quote Quarry', slots: ['22:35'], voice: 'am_michael', docDay: 'Tue', handle: '@quotequarry302',
    niches: [...QQ_NICHES], longSlot: '14:30', storyShape: 'full', hasChapters: false, thumbTemplates: ['slab-quote', 'serif-frame', 'plinth'],
    ...kitOver,
  },
  destinations: null, ytDescription: '', ytKeywords: '', tokenEnc: null, tokenSecret: '', tokenSecretSaved: false,
  subs: 0, connectedAt: '2026-10-27T03:02:49.371Z', consentedAt: null, consent: null, autopilotStartedAt: null,
  status: '', active: false, fromRegistry: true, ...over,
});

const of = (channels, slug) => channels.find((c) => c.slug === slug);
const qqOf = (channels) => of(channels, 'quotequarry');

test('K1 the exact 23 Nov quotequarry save SHALL keep kit.gateCron in the engine feed (65eea1d1 regression)', () => {
  const out = qqOf(mergeRegistrySync([repoQQ()], savedQQ()));
  assert.equal(out.kit.gateCron, '13 2 * * *', 'the file-only gateCron mirror survives the save');
  assert.equal(out.kit.storyShape, 'full', 'what the save carries still lands in the kit');
  assert.equal(out.kit.label, 'Quote Quarry');
  assert.equal(out.niche, 'Timeless wisdom, self-mastery & human psychology', 'the edited profile still lands');
  assert.equal(out.cron, '13 2 * * *', 'top-level cron still guarded');
});

test('K1 investors-compass and debt-free-doctrine keep their gateCron, and other file-only keys stay too', () => {
  const feed = [
    { slug: 'investors-compass', cron: '47 2 * * *', active: true, kit: { gateCron: '47 2 * * *', voice: 'bm_george', audience: 'long-term investors', templateId: 'editorial-deck-dark' } },
    { slug: 'debt-free-doctrine', cron: '53 3 * * *', active: true, kit: { gateCron: '53 3 * * *', voice: 'am_fenrir' } },
  ];
  const ic = of(mergeRegistrySync(feed, { slug: 'investors-compass', label: "Investor's Compass", kit: { voice: 'bm_george', storyShape: 'full', hasChapters: false } }), 'investors-compass');
  assert.equal(ic.kit.gateCron, '47 2 * * *');
  assert.equal(ic.kit.audience, 'long-term investors', 'a key written to the file only (Neon update failed) stays');
  assert.equal(ic.kit.templateId, 'editorial-deck-dark');
  assert.equal(ic.kit.storyShape, 'full');
  const dfd = of(mergeRegistrySync(feed, { slug: 'debt-free-doctrine', label: 'Debt-Free Doctrine', kit: { voice: 'am_fenrir' } }), 'debt-free-doctrine');
  assert.equal(dfd.kit.gateCron, '53 3 * * *');
});

test('K2 a kit key Neon carries SHALL overwrite the file value', () => {
  const out = qqOf(mergeRegistrySync([repoQQ()], savedQQ({ tags: ['new tag'], thumbTemplates: ['marquee', 'left-stack'] })));
  assert.deepEqual(out.kit.tags, ['new tag']);
  assert.deepEqual(out.kit.thumbTemplates, ['marquee', 'left-stack']);
  assert.equal(out.kit.gateCron, '13 2 * * *');
});

test('K3 explicit clears from the panel (empty text, empty list, null, empty object) SHALL win over the file value', () => {
  const repo = repoQQ();
  repo.kit = { ...repo.kit, tagline: 'old tagline', audience: 'old audience', hasChapters: true, destinations: { fbPageId: '114550268199751' } };
  const out = qqOf(mergeRegistrySync([repo], savedQQ({ tagline: '', tags: [], audience: null, hasChapters: null, destinations: {} })));
  assert.equal(out.kit.tagline, '', 'Edit setup clear (body.clear) sends empty text');
  assert.deepEqual(out.kit.tags, [], 'a cleared list stays cleared');
  assert.equal(out.kit.audience, null, 'Audience drawer clear = null');
  assert.equal(out.kit.hasChapters, null, 'Template default = null');
  assert.deepEqual(out.kit.destinations, {}, 'a cleared destinations block is not refilled from the file');
  assert.equal(out.kit.gateCron, '13 2 * * *', 'keys the save does not carry still stay');
});

test('K4 kit.gateCron: the Neon value wins when it has one, else the file value; top-level cron follows engineFlags', () => {
  const fresh = qqOf(mergeRegistrySync([repoQQ()], savedQQ({ gateCron: '5 4 * * *' })));
  assert.equal(fresh.kit.gateCron, '5 4 * * *', 'Neon kit.gateCron (a schedule save) is freshest');
  assert.equal(fresh.cron, '13 2 * * *', 'top-level cron rule unchanged (the repo cron)');
  const noCron = { ...repoQQ() };
  delete noCron.cron;
  const fallback = qqOf(mergeRegistrySync([noCron], savedQQ({ gateCron: '5 4 * * *' })));
  assert.equal(fallback.cron, '5 4 * * *', 'no repo cron -> kit.gateCron becomes the cron, as before');
});

test('K5 mergeKit (the DB-down fallback rule) keeps file keys, ignores undefined, and writes clears', () => {
  const stored = { gateCron: '13 2 * * *', label: 'Quote Quarry', handle: '@quotequarry302', tagline: 'x' };
  const merged = mergeKit(stored, { label: undefined, handle: undefined, tagline: '', voice: 'am_michael' });
  assert.deepEqual(merged, { gateCron: '13 2 * * *', label: 'Quote Quarry', handle: '@quotequarry302', tagline: '', voice: 'am_michael' });
  assert.deepEqual(mergeKit(null, { a: 1 }), { a: 1 });
  assert.deepEqual(mergeKit({ a: 1 }, null), { a: 1 });
  assert.deepEqual(mergeKit(['not', 'a', 'kit'], { a: 1 }), { a: 1 });
  assert.deepEqual(mergeKit({ a: 1 }, { a: null }), { a: null }, 'null is an explicit clear, not "absent"');
});

test('K5 wiring: the DB-down fallback in upsertChannel merges the kit with the stored entry', () => {
  const src = fs.readFileSync('studio/lib/channels-registry.js', 'utf8');
  const fallback = src.slice(src.indexOf('// repo fallback (original logic)'), src.indexOf('return writeRegistry({ channels }'));
  assert.match(fallback, /mergeKit\(\s*stored\?\.kit,\s*kit\s*\)/, 'the fallback merges the kit with the stored entry');
  assert.doesNotMatch(fallback, /push\(\{ \.\.\.repoEntry, kit \}\)/, 'the kit is no longer replaced wholesale');
});

test('K6 a brand-new channel gets exactly its Neon kit', () => {
  const out = of(mergeRegistrySync([repoQQ()], { slug: 'new-one', label: 'New', kit: { voice: 'am_adam' } }), 'new-one');
  assert.deepEqual(out.kit, { voice: 'am_adam' });
});

test('K7 engineFlags is unchanged by the kit merge (destinations + cron rules)', () => {
  const f = engineFlags(repoQQ(), savedQQ());
  assert.equal(f.cron, '13 2 * * *');
  assert.deepEqual(f.destinations, { fbPageId: '114550268199751', threadsHandle: 'quotequarry8' });
  assert.equal('kit' in f, false, 'the kit merge lives in mergeRegistrySync, not in the engine flags');
});

test('data: the engine feed holds kit.gateCron = cron for every channel with a daily cron (values the 23 Nov saves dropped are back)', () => {
  const feed = JSON.parse(fs.readFileSync('yt-mcp/studio-channels.json', 'utf8')).channels;
  const kit = (slug) => feed.find((c) => c.slug === slug)?.kit || {};
  assert.equal(kit('quotequarry').gateCron, '13 2 * * *');
  assert.equal(kit('investors-compass').gateCron, '47 2 * * *');
  assert.equal(kit('debt-free-doctrine').gateCron, '53 3 * * *');
  for (const c of feed) if (c.cron) assert.equal(c.kit?.gateCron, c.cron, `${c.slug}: kit.gateCron mirrors the top-level cron`);
});
