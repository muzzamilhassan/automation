// #132 Phase 4 — Studio shaping for Reel stats (spec D6, D8, D9; EARS S4-4, S4-6, S4-13..S4-15).
// QA rows 4, 6, 13, 14, 15. Pure handlers: user, access check and stores are injected.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleSocialMetricsGet, handleSocialAnalyticsGet, shapeReel, statsState, WAITING_LINE } from '../studio/lib/social/metrics-view.mjs';

const NOW = () => new Date('2026-12-23T09:00:00Z');
const owner = { email: 'o@x', role: 'owner' };
const staff = { email: 's@x', role: 'staff' };
const client = { email: 'c@x', role: 'client' };
const canAccess = async (u, slug) => u.role !== 'client' || slug === 'mine';

const fbRow = (id, day, age, metrics, outcome = 'ok') => ({ publication_id: id, captured_on: day, platform: 'facebook', age_days: age, metrics, unavailable: [], outcome });
const FB_FULL = { blue_reels_play_count: 1240, post_video_likes_by_reaction_type: { REACTION_LIKE: 50, REACTION_LOVE: 6 }, post_video_social_actions: { COMMENT: 3, SHARE: 2 }, fb_reels_replay_count: 80, post_video_avg_time_watched: 6400 };

function store({ readings = [], states = [], window = { latest: [], baseline: [], earliest: [] }, reels = [], fail = false } = {}) {
  const calls = [];
  return {
    calls,
    readingsForChannel: async (slug, o) => { calls.push(['readings', slug, o]); return fail ? { ok: false } : { ok: true, readings }; },
    insightsStates: async (o) => { calls.push(['states', o]); return fail ? { ok: false } : { ok: true, states }; },
    windowData: async (o) => { calls.push(['window', o]); return fail ? { ok: false } : { ok: true, ...window }; },
    reelsSince: async (o) => { calls.push(['reels', o]); return fail ? { ok: false } : { ok: true, reels }; },
  };
}
const linkedFb = { channel_slug: 'reliq', platform: 'facebook', social_account_id: 'p1', scopes: ['read_insights'], account_status: 'connected', outcome: 'ok' };

test('S4-13: a Published Reel shows plays, likes, comments, shares and the "as of" date', () => {
  const r = shapeReel([fbRow('a', '2026-12-22', 3, { blue_reels_play_count: 900 }), fbRow('a', '2026-12-23', 4, FB_FULL)], { canReconnect: false });
  assert.equal(r.line, '1,240 plays · 56 likes · 3 comments · 2 shares · as of 23 Dec');
  assert.equal(r.early, false);
  assert.equal(r.gone, false);
  assert.equal(r.asOf, '2026-12-23');
  assert.deepEqual(r.series, [{ day: '2026-12-22', total: 900, gained: 900 }, { day: '2026-12-23', total: 1240, gained: 340 }]);
  const d = Object.fromEntries(r.detail.map((x) => [x.label, x.value]));
  assert.equal(d.Replays, '80');
  assert.equal(d['Average watch time'], '6.4 s');
  assert.equal(d['People reached'], '—', 'reach may be gone from Meta: unknown, not 0');
  assert.equal(d['New followers'], '—');
});

test('S4-13 / S4-4: under 2 days is "early numbers"; unknown numbers read "—", never 0', () => {
  const r = shapeReel([fbRow('a', '2026-12-23', 1, { blue_reels_play_count: 12 })], {});
  assert.equal(r.early, true);
  assert.equal(r.line, '12 plays · — likes · — comments · — shares · as of 23 Dec');
  assert.doesNotMatch(r.line, /\b0 likes/);
  const empty = shapeReel([fbRow('b', '2026-12-23', 5, {}, 'empty')], {});
  assert.match(empty.line, /^— plays · — likes/);
});

test('S4-6 / S4-13: a gone Reel says it was removed', () => {
  const r = shapeReel([fbRow('a', '2026-12-22', 3, FB_FULL), fbRow('a', '2026-12-23', 4, {}, 'gone')], {});
  assert.equal(r.gone, true);
  assert.equal(r.line, 'Removed from Facebook');
  const ig = shapeReel([{ ...fbRow('i', '2026-12-23', 4, {}, 'gone'), platform: 'instagram' }], {});
  assert.equal(ig.line, 'Removed from Instagram');
  assert.equal(WAITING_LINE, "Numbers arrive after tonight's update");
});

test('D6: Instagram before the reconnect shows likes and comments; the owner sees "views need a reconnect"', () => {
  const rows = [{ publication_id: 'i', captured_on: '2026-12-23', platform: 'instagram', age_days: 4, metrics: { like_count: 9, comments_count: 1 }, unavailable: [], outcome: 'partial' }];
  const o = shapeReel(rows, { needsReconnect: true, canReconnect: true });
  assert.equal(o.line, '— views · 9 likes · 1 comments · — shares · as of 23 Dec');
  assert.equal(o.note, 'views need a reconnect');
  const s = shapeReel(rows, { needsReconnect: true, canReconnect: false });
  assert.equal(s.note, null, 'staff and clients see "—" only');
});

test('S4-14: reconnect state — probe needs_permission / token_invalid, or no probe and no saved scope', () => {
  assert.equal(statsState(linkedFb).needsReconnect, false);
  assert.equal(statsState({ ...linkedFb, outcome: 'needs_permission' }).needsReconnect, true);
  assert.equal(statsState({ ...linkedFb, outcome: 'token_invalid' }).needsReconnect, true);
  assert.equal(statsState({ ...linkedFb, outcome: null, scopes: ['pages_show_list'] }).needsReconnect, true, 'before the job ever ran (rollout step A)');
  assert.equal(statsState({ ...linkedFb, outcome: null }).needsReconnect, false);
  assert.equal(statsState({ ...linkedFb, outcome: 'rate_limited' }).needsReconnect, false);
  assert.equal(statsState({ ...linkedFb, social_account_id: null, outcome: null, scopes: null }).linked, false);
  assert.equal(statsState({ ...linkedFb, social_account_id: null, outcome: null, scopes: null }).needsReconnect, false);
});

test('S4-14: the owner sees "Stats need a reconnect"; staff see the state without the message; a client only their channel', async () => {
  const st = store({ states: [{ ...linkedFb, channel_slug: 'mine', outcome: 'needs_permission' }] });
  const o = await handleSocialMetricsGet({ user: owner, slug: 'mine', canAccess, getStore: async () => st, now: NOW });
  assert.equal(o.status, 200);
  assert.deepEqual(o.body.stats.map((s) => [s.platform, s.needsReconnect, s.message]), [['facebook', true, 'Stats need a reconnect']]);
  assert.equal(o.body.permissions.canReconnect, true);
  const s = await handleSocialMetricsGet({ user: staff, slug: 'mine', canAccess, getStore: async () => st, now: NOW });
  assert.equal(s.body.stats[0].message, null);
  assert.equal(s.body.permissions.canReconnect, false);
  const c = await handleSocialMetricsGet({ user: client, slug: 'theirs', canAccess, getStore: async () => st, now: NOW });
  assert.equal(c.status, 403);
  assert.equal((await handleSocialMetricsGet({ user: null, slug: 'mine', canAccess, getStore: async () => st })).status, 401);
  assert.equal((await handleSocialMetricsGet({ user: owner, slug: 'bad slug!', canAccess, getStore: async () => st })).status, 400);
});

test('D8: the route returns numbers per publication and never Meta-internal fields', async () => {
  const st = store({ readings: [fbRow('a', '2026-12-23', 4, FB_FULL)], states: [{ ...linkedFb, channel_slug: 'mine' }] });
  const r = await handleSocialMetricsGet({ user: client, slug: 'mine', canAccess, getStore: async () => st, now: NOW });
  assert.equal(r.status, 200);
  assert.equal(r.body.byPublication.a.line, '1,240 plays · 56 likes · 3 comments · 2 shares · as of 23 Dec');
  assert.equal(r.body.waitingLine, WAITING_LINE);
  const text = JSON.stringify(r.body);
  assert.doesNotMatch(text, /scopes|token|social_account_id|checked_at|key=/);
  assert.equal(st.calls[0][2].since, '2026-09-19', 'about 95 days of readings');
  const down = await handleSocialMetricsGet({ user: owner, slug: 'mine', canAccess, getStore: async () => store({ fail: true }), now: NOW });
  assert.equal(down.body.available, false);
  assert.deepEqual(down.body.byPublication, {});
  const none = await handleSocialMetricsGet({ user: owner, slug: 'mine', canAccess, getStore: async () => null, now: NOW });
  assert.equal(none.body.available, false);
});

const lrow = (id, slug, platform, day, age, v) => ({ publication_id: id, channel_slug: slug, platform, captured_on: day, age_days: age, metrics: { [platform === 'facebook' ? 'blue_reels_play_count' : 'views']: v } });

test('S4-15: per channel — YouTube views gained, Facebook plays gained, Instagram views gained, Reels posted; "not linked" when no Page', async () => {
  const st = store({
    states: [linkedFb, { channel_slug: 'reliq', platform: 'instagram', social_account_id: 'i1', scopes: ['instagram_manage_insights'], outcome: 'ok' }, { channel_slug: 'quotes', platform: 'facebook', social_account_id: null, scopes: null, outcome: null }],
    window: {
      latest: [lrow('a', 'reliq', 'facebook', '2026-12-23', 3, 300), lrow('i', 'reliq', 'instagram', '2026-12-23', 3, 90)],
      baseline: [],
      earliest: [lrow('a', 'reliq', 'facebook', '2026-12-10', 0, 0), lrow('i', 'reliq', 'instagram', '2026-12-21', 1, 10)],
    },
    reels: [{ id: 'a', channel_slug: 'reliq', platform: 'facebook' }, { id: 'i', channel_slug: 'reliq', platform: 'instagram' }],
  });
  const yt = async (days) => ({ ok: true, dataThrough: '2026-12-21', rows: [{ channelId: 'reliq', views: 5000 }, { channelId: 'quotes', views: 700 }] });
  const r = await handleSocialAnalyticsGet({ user: owner, days: '7', slugsForUser: async () => null, getStore: async () => st, getYouTube: yt, now: NOW });
  assert.equal(r.status, 200);
  assert.equal(r.body.days, 7);
  assert.equal(r.body.windowStart, '2026-12-16');
  const by = Object.fromEntries(r.body.rows.map((x) => [x.slug, x]));
  assert.deepEqual(by.reliq.youtube, 5000);
  assert.deepEqual([by.reliq.facebook.gained, by.reliq.facebook.linked], [300, true]);
  assert.deepEqual([by.reliq.instagram.gained, by.reliq.instagram.linked], [90, true]);
  assert.equal(by.reliq.reelsPosted, 2);
  assert.equal(by.quotes.facebook.linked, false);
  assert.equal(by.quotes.facebook.gained, null, 'not linked is never 0');
  assert.equal(by.quotes.instagram.linked, false);
  assert.equal(r.body.covered, true);
  assert.equal(r.body.sinceLabel, null);
  assert.equal(r.body.youtubeThrough, '2026-12-21');
  // Neon only: the injected stores are the only sources (no fetch is passed or used)
  assert.deepEqual(st.calls.map((c) => c[0]).sort(), ['reels', 'states', 'window']);
});

test('S4-15: "since tracking began on …" when readings do not cover the window; bad days → 28; client scoping', async () => {
  const st = store({
    states: [linkedFb, { ...linkedFb, channel_slug: 'mine', social_account_id: 'p2', outcome: 'needs_permission' }],
    window: { latest: [lrow('a', 'reliq', 'facebook', '2026-12-23', 3, 300), lrow('m', 'mine', 'facebook', '2026-12-23', 3, 50)], baseline: [], earliest: [lrow('a', 'reliq', 'facebook', '2026-12-20', 0, 0)] },
  });
  const r = await handleSocialAnalyticsGet({ user: client, days: '13', slugsForUser: async () => ['mine'], getStore: async () => st, getYouTube: async () => ({ ok: false, rows: [] }), now: NOW });
  assert.equal(r.body.days, 28);
  assert.equal(r.body.covered, false);
  assert.equal(r.body.sinceLabel, 'since tracking began on 20 Dec');
  assert.deepEqual(r.body.rows.map((x) => x.slug), ['mine'], 'a client only sees their own channels');
  assert.equal(r.body.rows[0].youtube, null, 'YouTube unreadable → unknown, not 0');
  assert.equal(r.body.rows[0].facebook.needsReconnect, true);
  assert.equal(r.body.stats.message, null, 'only the owner gets the reconnect message');
  const o = await handleSocialAnalyticsGet({ user: owner, days: '28', slugsForUser: async () => null, getStore: async () => st, getYouTube: async () => ({ ok: false, rows: [] }), now: NOW });
  assert.equal(o.body.stats.message, 'Stats need a reconnect');
  assert.equal(o.body.stats.reconnectSlug, 'mine');
  assert.equal((await handleSocialAnalyticsGet({ user: null, days: '7', slugsForUser: async () => null, getStore: async () => st })).status, 401);
  const none = await handleSocialAnalyticsGet({ user: owner, days: '7', slugsForUser: async () => null, getStore: async () => null, getYouTube: async () => ({ ok: false, rows: [] }), now: NOW });
  assert.equal(none.body.available, false);
});
