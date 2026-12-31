// The panel keeps four things only. Spec: docs/superpowers/specs/2026-12-31-panel-core.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { durationSec, videoRow, listChannelVideos, videoKind, withYoutubeFacts } from '../studio/lib/youtube-videos.mjs';
import { findExisting, connectEntry } from '../studio/lib/connect-entry.mjs';
import { saveChannelGmail, channelGmails, groupByGmail } from '../studio/lib/google-accounts.mjs';
import { mergeItems } from '../studio/lib/calendar-view.mjs';
import { buildBreadcrumbs, phoneCrumbs, tabTitle } from '../studio/lib/breadcrumbs.mjs';

const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const NOW = Date.parse('2026-12-31T12:00:00Z');
const yt = (id, status, extra = {}) => ({ id, status, snippet: { title: id, publishedAt: '2026-12-30T10:00:00Z', thumbnails: { medium: { url: `t/${id}` } } }, contentDetails: { duration: 'PT45S' }, statistics: { viewCount: '7' }, ...extra });

test('PC1: YouTube durations are read, live or broken ones are unknown', () => {
  assert.equal(durationSec('PT10M12S'), 612);
  assert.equal(durationSec('P1DT1H'), 90000);
  assert.equal(durationSec('nonsense'), null);
});

test('PC1: public, scheduled, private and unlisted videos each get their own state', () => {
  const rows = [
    yt('pub', { privacyStatus: 'public' }),
    yt('soon', { privacyStatus: 'private', publishAt: '2027-01-02T10:00:00Z' }),
    yt('late', { privacyStatus: 'private', publishAt: '2026-12-01T10:00:00Z' }),
    yt('priv', { privacyStatus: 'private' }),
    yt('unl', { privacyStatus: 'unlisted' }),
  ].map(videoRow);
  assert.deepEqual(rows.map((r) => videoKind(r, NOW)), ['published', 'scheduled', 'private', 'private', 'private']);
  assert.equal(rows[1].at, '2027-01-02T10:00:00Z', 'a scheduled video sits on the day it goes public');
  assert.equal(rows[3].at, '2026-12-30T10:00:00Z', 'a private one on the day it was uploaded');
  assert.equal(rows[0].lane, 'short');
  assert.equal(videoRow(yt('x', { privacyStatus: 'public' }, { statistics: {} })).views, null, 'hidden views are unknown, not 0');
});

test('PC1/PC2: a private video reaches the calendar with its state, picture and Studio link', () => {
  const rows = [{ ...videoRow(yt('priv', { privacyStatus: 'private' })), channel: 'a' }];
  const [it] = withYoutubeFacts(mergeItems({ published: rows, waiting: [], slots: [] }, { now: NOW }), rows, NOW);
  assert.equal(it.kind, 'private');
  assert.equal(it.thumb, 't/priv');
  assert.match(it.url, /watch\?v=priv|youtu\.be\/priv/);
  assert.equal(it.studioUrl, 'https://studio.youtube.com/video/priv/edit');
});

test('PC1: the uploads list is read page by page and asks for details 50 at a time', async () => {
  const calls = [];
  const fetchImpl = async (u, o) => {
    calls.push(u);
    assert.equal(o.headers.Authorization, 'Bearer tok');
    const q = new URL(u);
    const page = Number(q.searchParams.get('pageToken') || 0);
    const body = q.pathname.endsWith('/channels') ? { items: [{ contentDetails: { relatedPlaylists: { uploads: 'UU' } } }] }
      : q.pathname.endsWith('/playlistItems') ? { items: Array.from({ length: page ? 10 : 50 }, (_, i) => ({ contentDetails: { videoId: `v${page}-${i}` } })), nextPageToken: page ? undefined : '1' }
        : { items: q.searchParams.get('id').split(',').map((id) => yt(id, { privacyStatus: 'public' })) };
    return { ok: true, json: async () => body };
  };
  assert.equal((await listChannelVideos({ accessToken: 'tok', fetchImpl })).length, 60);
  assert.equal(calls.length, 5);
});

test('PC3: a YouTube failure is thrown, never an empty list', async () => {
  await assert.rejects(listChannelVideos({ accessToken: 't', fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({}) }) }), /403/);
  const route = read('studio/app/api/calendar/route.js');
  assert.match(route, /offline/);
  assert.match(read('studio/components/calendar/VideoCalendar.js'), /didn&apos;t answer for \{names\(data\.offline\)\}/);
});

test('PC7: signing in again keeps the settings, the name in our system and the automatic videos', () => {
  const live = { slug: 'yt-bot', handle: '@SomeChannel', label: 'BEHIND', kit: { gateCron: '1 2 * * *' }, slots: ['17:00'], autopilot: true, voice: 'v', status: 'live', ownerEmail: '' };
  const fresh = { slug: 'somechannel', channelId: 'UC1', handle: '@somechannel', label: 'NEW NAME', slots: [], voice: '', kit: undefined, connectedAt: 'now', tokenSecret: 'S', status: 'connected' };
  assert.equal(findExisting([live], { channelId: 'UC1', handle: '@somechannel' }), live, 'an old entry with no id is found by its handle');
  assert.equal(findExisting([{ ...live, channelId: 'UC9' }], { channelId: 'UC1', handle: '@somechannel' }), null, 'another channel id is another channel');
  const e = connectEntry({ existing: live, fresh });
  for (const k of ['slug', 'label', 'slots', 'autopilot', 'voice', 'kit', 'status']) assert.deepEqual(e[k], live[k], k);
  assert.equal(e.channelId, 'UC1');
  assert.equal(e.connectedAt, 'now');
  assert.equal(connectEntry({ fresh }).autopilot, false, 'a new channel never starts by itself');
});

test('PC6: channels are grouped by Gmail, unknown last; the address is stored lower case', async () => {
  const calls = [];
  const sql = async (t, p) => { calls.push([t, p]); return [{ slug: 'a', email: 'a@x.com' }]; };
  assert.equal(await saveChannelGmail(sql, 'a', 'A@X.com'), true);
  assert.deepEqual(calls.at(-1)[1], ['a', 'a@x.com']);
  assert.equal(await saveChannelGmail(sql, 'a', 'not an email'), false);
  assert.deepEqual(await channelGmails(sql), { a: 'a@x.com' });
  assert.deepEqual(await channelGmails(async () => { throw new Error('no table'); }), {});
  const g = groupByGmail([{ id: 1 }, { id: 2, gmail: 'a@x.com' }, { id: 3, gmail: 'a@x.com' }]);
  assert.deepEqual(g.map((x) => [x.gmail || null, x.rows.length]), [['a@x.com', 2], [null, 1]]);
});

test('PC9: no Gmail address is written to the public repository', () => {
  const team = read('studio/app/api/team/route.js').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(team, /writeRepoJSON|commitRepo|putFile|studio-users\.json/);
  assert.match(read('studio/app/api/oauth/callback/route.js'), /connector\?\.role === 'client' && connector\.email/);
  assert.doesNotMatch(read('studio/lib/google-accounts.mjs'), /writeRepoJSON|fs\./);
});

test('PC4/PC5: the channel page has the scheduler, a confirm before pausing, five platforms, its calendar and its posts', () => {
  const page = read('studio/app/channels/[slug]/page.js');
  assert.match(page, /<UploadTimes slug=\{slug\}/);
  assert.match(page, /<VideoCalendar slug=\{slug\} \/>/);
  assert.match(page, /<DistributionPanel slug=\{slug\} \/>/);
  assert.match(page, /await confirm\([\s\S]*?if \(!ok\) return;[\s\S]*?\/api\/channels\/flow/);
  const cards = read('studio/components/PlatformCards.js');
  for (const p of ['youtube', 'facebook', 'instagram', 'threads', 'tiktok']) assert.match(cards, new RegExp(`key: '${p}'`));
  assert.match(cards, /v == null \? '–'/, 'an unread number is a dash');
});

test('PC11: the TikTok app is reachable from the Gmail accounts page and its pages are all there', () => {
  const acc = read('studio/app/accounts/page.js');
  assert.match(acc, /href="\/app"/);
  assert.match(acc, /href="\/svc-admin"/);
  for (const p of ['welcome', 'privacy', 'terms', 'data-deletion', 'app', 'app/new', 'app/accounts', 'app/settings', 'app/sign-in', 'app/compose/[id]', 'svc-admin']) assert.ok(fs.existsSync(`studio/app/${p}/page.js`), p);
});

test('the trail of a channel page starts at the calendar; long trails fold on phones', () => {
  const shell = read('studio/components/shell/AppShell.js');
  assert.match(shell, /c\.href === '\/channels' \? \{ label: 'Calendar', href: '\/', current: false \} : c/);
  assert.equal(tabTitle(buildBreadcrumbs('/channels/a', { channelNames: { a: 'My Channel' } })), 'My Channel · Quarry Studio');
  const c = (n) => Array.from({ length: n }, (_, i) => ({ label: `c${i}`, href: i === n - 1 ? null : `/${i}`, current: i === n - 1 }));
  assert.ok(!phoneCrumbs(c(2)).some((x) => x.ellipsis));
  assert.equal(phoneCrumbs(c(3))[0].href, '/0');
});
