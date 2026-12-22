// #132 Phase 4 — Reel stats in Studio: pure shaping + access rules (spec D6, D8, D9;
// EARS S4-4, S4-6, S4-13..S4-15). No I/O: the routes inject the user, the access
// check, the stores and the clock, so node --test proves every rule
// (tests/social-metrics-view.test.mjs).
//
//   GET /api/social/metrics?slug=    → per-Reel numbers for the Distribution card
//   GET /api/analytics/social?days=  → per-channel gained numbers for Analytics
//
// Both read Neon only (no live Meta call). Unknown numbers read "—", never 0.
// "Stats need a reconnect" is worded for the owner only; staff and clients get "—".
import {
  summarize, mainOf, fmtCount, hasInsightsScope, windowGains, addDays, isoDay, MAIN_LABEL, SETTLED_AGE,
} from './metrics.mjs';

const SLUG_RE = /^[a-z0-9-]{1,60}$/i;
const WINDOWS = [7, 28, 90];
const PLATFORM_LABEL = { facebook: 'Facebook', instagram: 'Instagram' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const READINGS_DAYS = 95; // D2: a Reel is read until day 90
export const WAITING_LINE = "Numbers arrive after tonight's update";
export const RECONNECT_MESSAGE = 'Stats need a reconnect';

/** '2026-12-23' → '23 Dec' */
export function dayLabel(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : '';
}

const fmtSeconds = (ms) => (typeof ms === 'number' && Number.isFinite(ms) ? `${(Math.round(ms / 100) / 10).toString()} s` : '—');

/**
 * S4-14 / D6: one destination's stats state. Needs a reconnect when the latest
 * probe says so, or — before the job has ever probed it — when the account's
 * saved scopes lack the insights permission.
 */
export function statsState(s = {}) {
  const linked = Boolean(s.social_account_id);
  let needsReconnect = false;
  if (linked) {
    if (s.outcome) needsReconnect = s.outcome === 'needs_permission' || s.outcome === 'token_invalid';
    else needsReconnect = s.account_status === 'revoked' || !hasInsightsScope(s.platform, s.scopes);
  }
  return { platform: s.platform, linked, needsReconnect, state: !linked ? 'not_linked' : needsReconnect ? 'needs_reconnect' : s.outcome || 'not_checked_yet' };
}

/**
 * D8 / S4-13: one Reel's readings (oldest first) → the card's line, detail and per-day series.
 * opts: { needsReconnect, canReconnect }
 */
export function shapeReel(rows = [], { needsReconnect = false, canReconnect = false } = {}) {
  const list = [...rows].sort((a, b) => String(a.captured_on).localeCompare(String(b.captured_on)));
  const last = list[list.length - 1];
  const platform = last?.platform;
  const gone = last?.outcome === 'gone';
  const withNumbers = [...list].reverse().find((r) => r.outcome !== 'gone') || null;
  const s = summarize(platform, withNumbers?.metrics || {});
  const asOf = isoDay(last?.captured_on);
  const line = gone
    ? `Removed from ${PLATFORM_LABEL[platform] || 'the platform'}`
    : `${fmtCount(s.main)} ${MAIN_LABEL[platform] || 'plays'} · ${fmtCount(s.likes)} likes · ${fmtCount(s.comments)} comments · ${fmtCount(s.shares)} shares · as of ${dayLabel(asOf)}`;
  const detail = platform === 'facebook'
    ? [
        { label: 'Replays', value: fmtCount(s.replays) },
        { label: 'Average watch time', value: fmtSeconds(s.avgWatchMs) },
        { label: 'People reached', value: fmtCount(s.reach) },
        { label: 'New followers', value: fmtCount(s.followers) },
      ]
    : [
        { label: 'Average watch time', value: fmtSeconds(s.avgWatchMs) },
        { label: 'People reached', value: fmtCount(s.reach) },
        { label: 'Saves', value: fmtCount(s.saves) },
      ];
  const series = [];
  let prev = null;
  for (const r of list) {
    const v = mainOf(platform, r.metrics);
    if (v == null) continue;
    series.push({ day: isoDay(r.captured_on), total: v, gained: Math.max(0, v - (prev ?? 0)) });
    prev = v;
  }
  const note = needsReconnect && canReconnect && !gone ? (platform === 'instagram' ? 'views need a reconnect' : 'stats need a reconnect') : null;
  return {
    platform, asOf, asOfLabel: dayLabel(asOf), gone, early: !gone && Number(last?.age_days) < SETTLED_AGE,
    line, note, detail, series,
  };
}

/**
 * GET /api/social/metrics?slug= → { status, body }.
 * deps: { user, slug, canAccess(user, slug), getStore() -> metrics store|null, now }
 */
export async function handleSocialMetricsGet({ user, slug, canAccess, getStore, now = () => new Date() }) {
  if (!user) return { status: 401, body: { error: 'not signed in' } };
  const s = String(slug || '');
  if (!SLUG_RE.test(s)) return { status: 400, body: { error: 'invalid slug' } };
  if (!(await canAccess(user, s))) return { status: 403, body: { error: 'this channel is not linked to your account' } };
  const permissions = { canReconnect: user.role === 'owner' };
  const empty = { ok: true, slug: s, available: false, byPublication: {}, stats: [], waitingLine: WAITING_LINE, permissions };
  const store = await getStore();
  if (!store) return { status: 200, body: empty };
  const since = addDays(isoDay(now()), -READINGS_DAYS);
  const [rd, st] = await Promise.all([store.readingsForChannel(s, { since }), store.insightsStates({ channelSlug: s })]);
  if (!rd.ok || !st.ok) return { status: 200, body: { ...empty, ok: false, error: "Can't read the Reel numbers right now" } };
  const states = (st.states || []).map(statsState);
  const needs = Object.fromEntries(states.map((x) => [x.platform, x.needsReconnect]));
  const byPub = new Map();
  for (const r of rd.readings || []) {
    const id = String(r.publication_id);
    if (!byPub.has(id)) byPub.set(id, []);
    byPub.get(id).push(r);
  }
  const byPublication = {};
  for (const [id, rows] of byPub) {
    const p = rows[0]?.platform;
    byPublication[id] = shapeReel(rows, { needsReconnect: Boolean(needs[p]), canReconnect: permissions.canReconnect });
  }
  const stats = states.map((x) => ({
    platform: x.platform, platformLabel: PLATFORM_LABEL[x.platform] || x.platform, linked: x.linked, needsReconnect: x.needsReconnect,
    message: x.needsReconnect && permissions.canReconnect ? RECONNECT_MESSAGE : null,
  }));
  return { status: 200, body: { ok: true, slug: s, available: true, byPublication, stats, waitingLine: WAITING_LINE, permissions } };
}

/**
 * GET /api/analytics/social?days= → { status, body }.
 * deps: { user, days, slugsForUser(user) -> slugs|null (null = all), getStore(),
 *         getYouTube(days) -> { ok, dataThrough, rows:[{channelId, views}] }, now }
 */
export async function handleSocialAnalyticsGet({ user, days, slugsForUser, getStore, getYouTube = async () => ({ ok: false, rows: [] }), now = () => new Date() }) {
  if (!user) return { status: 401, body: { error: 'not signed in' } };
  const n = WINDOWS.includes(Number(days)) ? Number(days) : 28;
  const owned = await Promise.resolve(slugsForUser(user)).catch(() => []);
  const isOwner = user.role === 'owner';
  const today = isoDay(now());
  const windowStart = addDays(today, -n);
  const base = { ok: true, viewerRole: user.role || null, days: n, windowStart, rows: [], trackingBegan: null, covered: false, sinceLabel: null, youtubeThrough: null, stats: { needsReconnect: false, message: null, reconnectSlug: null } };
  const store = await getStore();
  const yt = await Promise.resolve(getYouTube(n)).catch(() => ({ ok: false, rows: [] }));
  const ytBy = new Map(yt && yt.ok !== false ? (yt.rows || []).map((r) => [r.channelId, Number(r.views) || 0]) : []);
  if (!store) return { status: 200, body: { ...base, available: false } };
  const [w, rs, st] = await Promise.all([
    store.windowData({ windowStart }),
    store.reelsSince({ since: new Date(`${windowStart}T00:00:00Z`) }),
    store.insightsStates({}),
  ]);
  if (!w.ok || !st.ok) return { status: 200, body: { ...base, available: false, error: "Can't read the Reel numbers right now" } };
  const g = windowGains({ latest: w.latest, baseline: w.baseline, earliest: w.earliest, windowStart });
  const states = new Map();
  for (const s of st.states || []) states.set(`${s.channel_slug}:${s.platform}`, statsState(s));
  const posted = new Map();
  for (const r of (rs.ok ? rs.reels : []) || []) posted.set(r.channel_slug, (posted.get(r.channel_slug) || 0) + 1);
  const slugs = new Set([...(st.states || []).map((s) => s.channel_slug), ...Object.keys(g.byChannel), ...ytBy.keys()]);
  const visible = [...slugs].filter((x) => x && (!owned || owned.includes(x))).sort();
  let reconnectSlug = null;
  const rows = visible.map((slug) => {
    const cell = (platform) => {
      const state = states.get(`${slug}:${platform}`) || { linked: false, needsReconnect: false };
      if (state.needsReconnect && !reconnectSlug) reconnectSlug = slug;
      return { linked: state.linked, needsReconnect: state.needsReconnect, gained: state.linked ? g.byChannel[slug]?.[platform]?.gained ?? null : null };
    };
    return { slug, youtube: ytBy.has(slug) ? ytBy.get(slug) : null, facebook: cell('facebook'), instagram: cell('instagram'), reelsPosted: rs.ok ? posted.get(slug) || 0 : null };
  });
  return {
    status: 200,
    body: {
      ...base,
      available: true,
      rows,
      trackingBegan: g.trackingBegan,
      covered: g.covered,
      sinceLabel: g.covered ? null : g.trackingBegan ? `since tracking began on ${dayLabel(g.trackingBegan)}` : 'no readings yet',
      youtubeThrough: yt && yt.dataThrough ? yt.dataThrough : null,
      stats: { needsReconnect: Boolean(reconnectSlug), message: reconnectSlug && isOwner ? RECONNECT_MESSAGE : null, reconnectSlug: isOwner ? reconnectSlug : null },
    },
  };
}
