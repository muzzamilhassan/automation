// #132 Phase 4 — pure stats logic (spec D1, D2, D6, D7, D9, D10; EARS S4-1, S4-2, S4-4, S4-15, S4-16).
// QA: docs/qa/social-phase4-qa.md rows 1, 2, 4, 15, 16.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FB_METRICS, FB_OPTIONAL_METRICS, IG_METRICS, NEVER_REQUEST, MAIN_METRIC, INSIGHTS_SCOPE,
  metricsFor, insightsUrl, mediaFieldsUrl, parseInsights, parseMediaFields, classifyGraphError, usageOver,
  ageDays, isDue, summarize, fmtCount, fmtCompact, median, windowGains, reachCheck, reachLine, hasInsightsScope,
} from '../lib/social/metrics.mjs';
import { GRAPH_BASE } from '../lib/social/graph-version.mjs';

test('S4-2: only the D1 metrics are requested; the retired ones never are', () => {
  const fb = metricsFor('facebook');
  const ig = metricsFor('instagram');
  assert.deepEqual(fb, [...FB_METRICS, ...FB_OPTIONAL_METRICS]);
  assert.deepEqual(ig, IG_METRICS);
  for (const bad of ['plays', 'clips_replays_count', 'ig_reels_aggregated_all_plays_count', 'impressions', 'crossposted_views', 'post_video_retention_graph']) {
    assert.ok(NEVER_REQUEST.includes(bad));
    assert.ok(!fb.includes(bad) && !ig.includes(bad), `${bad} must never be requested`);
  }
  assert.ok(fb.includes('blue_reels_play_count') && fb.includes('post_impressions_unique'));
  assert.deepEqual(metricsFor('instagram', ['reach', 'saved']), IG_METRICS.filter((m) => m !== 'reach' && m !== 'saved'));
  assert.deepEqual(metricsFor('tiktok'), []);
  assert.equal(MAIN_METRIC.facebook, 'blue_reels_play_count');
  assert.equal(MAIN_METRIC.instagram, 'views');
});

test('S4-2: request URLs use the pinned Graph version, one edge per platform', () => {
  const fb = insightsUrl('facebook', '123', ['a', 'b'], 'TOK');
  assert.equal(fb, `${GRAPH_BASE}/123/video_insights?metric=a%2Cb&access_token=TOK`);
  const ig = insightsUrl('instagram', '987', ['views'], 'T');
  assert.equal(ig, `${GRAPH_BASE}/987/insights?metric=views&access_token=T`);
  assert.equal(mediaFieldsUrl('987', 'T'), `${GRAPH_BASE}/987?fields=like_count%2Ccomments_count&access_token=T`);
});

test('S4-7: the insights scope per platform is read from the saved scopes', () => {
  assert.equal(INSIGHTS_SCOPE.facebook, 'read_insights');
  assert.equal(INSIGHTS_SCOPE.instagram, 'instagram_manage_insights');
  assert.equal(hasInsightsScope('facebook', ['pages_show_list', 'read_insights']), true);
  assert.equal(hasInsightsScope('facebook', ['pages_show_list']), false);
  assert.equal(hasInsightsScope('instagram', '{instagram_basic,instagram_manage_insights}'), true);
  assert.equal(hasInsightsScope('instagram', null), false);
});

test('S4-4: an empty answer is missing, never 0; lifetime values and object values are kept', () => {
  const body = {
    data: [
      { name: 'blue_reels_play_count', period: 'lifetime', values: [{ value: 1240 }] },
      { name: 'post_video_likes_by_reaction_type', period: 'lifetime', values: [{ value: { REACTION_LIKE: 50, REACTION_LOVE: 6 } }] },
      { name: 'post_video_followers', period: 'lifetime', values: [] },
      { name: 'fb_reels_replay_count', period: 'lifetime' },
      { name: 'views', total_value: { value: 0 } },
    ],
  };
  const m = parseInsights(body);
  assert.equal(m.blue_reels_play_count, 1240);
  assert.deepEqual(m.post_video_likes_by_reaction_type, { REACTION_LIKE: 50, REACTION_LOVE: 6 });
  assert.equal('post_video_followers' in m, false);
  assert.equal('fb_reels_replay_count' in m, false);
  assert.equal(m.views, 0, 'a real 0 from Meta stays 0');
  assert.deepEqual(parseInsights({ data: [] }), {});
  assert.deepEqual(parseInsights(null), {});
  assert.deepEqual(parseMediaFields({ id: '1', like_count: 7 }), { like_count: 7 });
  assert.deepEqual(parseMediaFields({ id: '1' }), {});
});

test('S4-3/S4-6/S4-7/S4-10: Meta errors map to unknown_metric, gone, permission, token_invalid, throttle, retry', () => {
  const c = (code, message = '', httpStatus = 400, sub) => classifyGraphError({ httpStatus, body: { error: { code, message, error_subcode: sub } } }).kind;
  assert.equal(c(100, '(#100) The value must be a valid insights metric'), 'unknown_metric');
  assert.equal(c(100, 'metric[3] must be one of the following values: views, reach'), 'unknown_metric');
  assert.equal(c(100, "Unsupported get request. Object with ID '1' does not exist, cannot be loaded due to missing permissions", 400, 33), 'gone');
  assert.equal(c(803, 'Some of the aliases you requested do not exist'), 'gone');
  assert.equal(c(10, 'Application does not have permission'), 'permission');
  assert.equal(c(200, 'Permissions error'), 'permission');
  assert.equal(c(299, ''), 'permission');
  assert.equal(c(190, 'Error validating access token'), 'token_invalid');
  for (const code of [4, 17, 32, 613, 80001, 80002]) assert.equal(c(code), 'throttle', `code ${code}`);
  assert.equal(classifyGraphError({ httpStatus: 429, body: null }).kind, 'throttle');
  assert.equal(classifyGraphError({ httpStatus: 503, body: null }).kind, 'retry');
  assert.equal(classifyGraphError({ networkError: new Error('ECONNRESET') }).kind, 'retry');
  assert.equal(c(1, 'An unknown error occurred'), 'error');
});

test('S4-10: the usage header stops an account above 75% of call_count or total_time', () => {
  const h = (o) => new Headers({ 'x-business-use-case-usage': JSON.stringify(o) });
  assert.equal(usageOver(h({ 1: [{ type: 'pages', call_count: 76, total_cputime: 1, total_time: 2 }] })), true);
  assert.equal(usageOver(h({ 1: [{ type: 'pages', call_count: 10, total_cputime: 99, total_time: 80 }] })), true);
  assert.equal(usageOver(h({ 1: [{ type: 'pages', call_count: 75, total_cputime: 90, total_time: 75 }] })), false);
  assert.equal(usageOver(new Headers()), false);
  assert.equal(usageOver(new Headers({ 'x-business-use-case-usage': 'not json' })), false);
  assert.equal(usageOver({ 'x-business-use-case-usage': JSON.stringify({ 2: [{ call_count: 90 }] }) }), true, 'plain header objects work too');
});

test('S4-1: age in UTC days, daily to day 28, Mondays to day 90, never after', () => {
  assert.equal(ageDays('2026-12-20T23:30:00Z', '2026-12-21'), 1);
  assert.equal(ageDays('2026-12-21T00:10:00Z', '2026-12-21'), 0);
  assert.equal(ageDays(new Date('2026-11-01T12:00:00Z'), '2026-12-21'), 50);
  assert.equal(ageDays(null, '2026-12-21'), null);
  // 2026-12-21 is a Monday, 2026-12-22 a Tuesday
  assert.equal(isDue(0, '2026-12-22'), true);
  assert.equal(isDue(28, '2026-12-22'), true);
  assert.equal(isDue(29, '2026-12-22'), false);
  assert.equal(isDue(29, '2026-12-21'), true);
  assert.equal(isDue(90, '2026-12-21'), true);
  assert.equal(isDue(91, '2026-12-21'), false);
  assert.equal(isDue(-1, '2026-12-21'), false);
  assert.equal(isDue(null, '2026-12-21'), false);
});

test('D8: summaries add Facebook reactions, split social actions, and keep unknowns null', () => {
  const fb = summarize('facebook', {
    blue_reels_play_count: 1240, fb_reels_replay_count: 80, post_video_avg_time_watched: 6400,
    post_video_likes_by_reaction_type: { REACTION_LIKE: 50, REACTION_LOVE: 6 }, post_video_social_actions: { COMMENT: 3, SHARE: 2 },
  });
  assert.deepEqual(
    { main: fb.main, likes: fb.likes, comments: fb.comments, shares: fb.shares, replays: fb.replays, avgWatchMs: fb.avgWatchMs, reach: fb.reach, followers: fb.followers },
    { main: 1240, likes: 56, comments: 3, shares: 2, replays: 80, avgWatchMs: 6400, reach: null, followers: null },
  );
  const fbEmpty = summarize('facebook', {});
  assert.equal(fbEmpty.main, null);
  assert.equal(fbEmpty.likes, null);
  assert.equal(fbEmpty.comments, null);
  const ig = summarize('instagram', { views: 800, likes: 40, comments: 2, shares: 1, saved: 4, reach: 600, ig_reels_avg_watch_time: 3000 });
  assert.deepEqual([ig.main, ig.likes, ig.comments, ig.shares, ig.saves, ig.reach, ig.avgWatchMs], [800, 40, 2, 1, 4, 600, 3000]);
  const igBefore = summarize('instagram', { like_count: 9, comments_count: 1 });
  assert.deepEqual([igBefore.main, igBefore.likes, igBefore.comments, igBefore.shares], [null, 9, 1, null]);
});

test('S4-4: display never turns unknown into 0', () => {
  assert.equal(fmtCount(null), '—');
  assert.equal(fmtCount(undefined), '—');
  assert.equal(fmtCount(0), '0');
  assert.equal(fmtCount(1240), '1,240');
  assert.equal(fmtCompact(null), '—');
  assert.equal(fmtCompact(800), '800');
  assert.equal(fmtCompact(1240), '1.2k');
  assert.equal(fmtCompact(25000), '25k');
  assert.equal(fmtCompact(1_500_000), '1.5M');
  assert.equal(median([]), null);
  assert.equal(median([5, 1, 3]), 3);
  assert.equal(median([1, 2, 3, 4]), 2.5);
});

const row = (id, slug, platform, capturedOn, age, main) => ({
  publication_id: id, channel_slug: slug, platform, captured_on: capturedOn, age_days: age,
  metrics: main == null ? {} : { [MAIN_METRIC[platform]]: main },
});

test('S4-15: gained in window = latest minus the window-start reading; Reels posted inside the window count from 0', () => {
  const windowStart = '2026-12-01';
  const latest = [
    row('a', 'reliq', 'facebook', '2026-12-28', 40, 500), // posted 18 Nov, before the window
    row('b', 'reliq', 'facebook', '2026-12-28', 10, 300), // posted 18 Dec, inside the window
    row('c', 'reliq', 'instagram', '2026-12-28', 5, 90),
    row('d', 'other', 'facebook', '2026-12-28', 3, null), // nothing known yet
  ];
  const baseline = [row('a', 'reliq', 'facebook', '2026-11-30', 12, 420)];
  const earliest = [row('a', 'reliq', 'facebook', '2026-11-20', 2, 100), ...latest.slice(1)];
  const g = windowGains({ latest, baseline, earliest, windowStart });
  assert.equal(g.byChannel.reliq.facebook.gained, 80 + 300);
  assert.equal(g.byChannel.reliq.facebook.reels, 2);
  assert.equal(g.byChannel.reliq.instagram.gained, 90);
  assert.equal(g.byChannel.other.facebook.gained, null, 'no number known → unknown, not 0');
  assert.equal(g.trackingBegan, '2026-11-20');
  assert.equal(g.covered, true);
});

test('S4-15: readings that start after the window began say so (since tracking began), and never go negative', () => {
  const latest = [row('a', 'reliq', 'facebook', '2026-12-28', 40, 400)];
  const earliest = [row('a', 'reliq', 'facebook', '2026-12-26', 38, 450)]; // Meta restated lower
  const g = windowGains({ latest, baseline: [], earliest, windowStart: '2026-12-01' });
  assert.equal(g.byChannel.reliq.facebook.gained, 0);
  assert.equal(g.trackingBegan, '2026-12-26');
  assert.equal(g.covered, false);
  const none = windowGains({ latest: [], baseline: [], earliest: [], windowStart: '2026-12-01' });
  assert.equal(none.trackingBegan, null);
  assert.equal(none.covered, false);
});

test('S4-16: reach check — near zero needs 3+ Reels with a day-2 median under 25; otherwise OK or not enough', () => {
  const today = '2026-12-28';
  const r = (day2, published) => ({ day2, publishedAt: published });
  const low = reachCheck([r(6, '2026-12-20'), r(3, '2026-12-21'), r(10, '2026-12-22'), r(8, '2026-12-23')], today);
  assert.deepEqual(low, { state: 'near_zero', median: 7, n: 4 });
  const ok = reachCheck([r(140, '2026-12-20'), r(90, '2026-12-21'), r(300, '2026-12-22')], today);
  assert.deepEqual(ok, { state: 'ok', median: 140, n: 3 });
  // too few, too old (outside 14 days), too young (< 2 days), or no day-2 reading
  const thin = reachCheck([r(1, '2026-12-20'), r(2, '2026-12-10'), r(3, '2026-12-27'), r(null, '2026-12-21')], today);
  assert.deepEqual(thin, { state: 'not_enough', median: null, n: 1 });
  assert.match(reachLine('Reliq North', 'facebook', low), /^Reach check — Reliq North: Reels sit near zero \(median 7 plays at 2 days, 4 Reels\)\. They're posted public\. Consider switching on the Facebook edit \(fb-variant\) for this Page; open one in a private window to double-check it plays\.$/);
  assert.equal(reachLine('Reliq North', 'facebook', ok), 'Reach check — Reliq North: OK (median 140 plays at 2 days, 3 Reels)');
  assert.equal(reachLine('Reliq North', 'facebook', thin), 'Reach check — Reliq North: not enough Reels yet');
  const igLow = reachLine('@reliq', 'instagram', low);
  assert.match(igLow, /near zero \(median 7 views at 2 days, 4 Reels\)/);
  assert.doesNotMatch(igLow, /fb-variant/, 'the Facebook edit is Facebook-only');
});
