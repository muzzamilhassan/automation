// #132 Phase 4 — views and likes for Facebook and Instagram Reels: the pure
// logic (spec D1, D2, D6, D7, D9, D10; EARS S4-1..S4-4, S4-10, S4-15, S4-16).
//
// No I/O. The nightly runner (scripts/social-metrics-nightly.mjs), the Studio
// routes (metrics-view.mjs) and the Sunday report (lib/performance-report.mjs)
// all use these rules, so each one is proven once in tests/social-metrics.test.mjs.
//
// Canonical inside studio/ so Studio routes can import it (imports reaching
// outside the Next.js root fail `next build`); root code uses the shim
// lib/social/metrics.mjs — the graph-version / social-store pattern.
import { GRAPH_BASE } from '../graph-version.mjs';

// ---------------------------------------------------------------------------
// D1 — what we read (Meta's names, kept as they are)
// ---------------------------------------------------------------------------
export const FB_METRICS = Object.freeze([
  'blue_reels_play_count', 'fb_reels_total_plays', 'fb_reels_replay_count', 'post_video_avg_time_watched',
  'post_video_view_time', 'post_video_likes_by_reaction_type', 'post_video_social_actions', 'post_video_followers',
]);
// Removed by the v25.0 changelog (effective since v26.0) but still listed in the reference: optional.
export const FB_OPTIONAL_METRICS = Object.freeze(['post_impressions_unique']);
export const IG_METRICS = Object.freeze([
  'views', 'reach', 'likes', 'comments', 'shares', 'saved', 'total_interactions',
  'ig_reels_avg_watch_time', 'ig_reels_video_view_total_time',
]);
// Deprecated (2025-04-21), erroring for non-crossposted Reels, or too big to store nightly.
export const NEVER_REQUEST = Object.freeze([
  'plays', 'clips_replays_count', 'ig_reels_aggregated_all_plays_count', 'impressions',
  'crossposted_views', 'post_video_retention_graph',
]);
// D6: Instagram likes/comments that today's permissions already allow (no insights scope needed).
export const IG_MEDIA_FIELDS = Object.freeze(['like_count', 'comments_count']);
export const INSIGHTS_SCOPE = Object.freeze({ facebook: 'read_insights', instagram: 'instagram_manage_insights' });
// Owner decision 1: Facebook "plays" (first plays, no replays), Instagram "views".
export const MAIN_METRIC = Object.freeze({ facebook: 'blue_reels_play_count', instagram: 'views' });
export const MAIN_LABEL = Object.freeze({ facebook: 'plays', instagram: 'views' });

// D2 / owner decision 2
export const DAILY_UNTIL_DAY = 28;
export const WEEKLY_UNTIL_DAY = 90;
export const KEEP_AGES = Object.freeze([2, 7, 28, 90]);
export const SETTLED_AGE = 2; // Instagram can lag 48 h; day 2 is the earliest settled reading
// Owner decision 3
export const REACH_RULE = Object.freeze({ lookbackDays: 14, minReels: 3, medianUnder: 25 });
// D7
export const THROTTLE_CODES = Object.freeze([4, 17, 32, 613, 80001, 80002]);
export const USAGE_STOP_PCT = 75;

const DAY_MS = 86_400_000;
const PLATFORM_METRICS = { facebook: [...FB_METRICS, ...FB_OPTIONAL_METRICS], instagram: [...IG_METRICS] };

/** D1: the metrics to request for a platform, minus the ones Meta refused earlier in this run. */
export function metricsFor(platform, skip = []) {
  const s = new Set(skip || []);
  return (PLATFORM_METRICS[platform] || []).filter((m) => !s.has(m));
}

/** One insights call per Reel: Facebook video_insights, Instagram media insights. */
export function insightsUrl(platform, externalPostId, metrics, token) {
  const edge = platform === 'facebook' ? 'video_insights' : 'insights';
  return `${GRAPH_BASE}/${encodeURIComponent(externalPostId)}/${edge}?metric=${encodeURIComponent(metrics.join(','))}&access_token=${encodeURIComponent(token)}`;
}

/** D6: Instagram media fields (likes/comments) — readable before the insights reconnect. */
export function mediaFieldsUrl(externalPostId, token) {
  return `${GRAPH_BASE}/${encodeURIComponent(externalPostId)}?fields=${encodeURIComponent(IG_MEDIA_FIELDS.join(','))}&access_token=${encodeURIComponent(token)}`;
}

/** S4-7: does an account's saved scope list (array or Postgres '{a,b}' text) include the insights permission? */
export function hasInsightsScope(platform, scopes) {
  const want = INSIGHTS_SCOPE[platform];
  if (!want) return false;
  const list = Array.isArray(scopes) ? scopes : typeof scopes === 'string' ? scopes.replace(/^\{|\}$/g, '').split(',') : [];
  return list.map((s) => String(s).trim().replace(/^"|"$/g, '')).includes(want);
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);

/**
 * S4-4: Meta's insights answer → { metricName: value }. An empty `values`,
 * a missing value or an absent metric is simply not in the result ("missing",
 * never 0). Lifetime metrics carry one value; the last one is kept.
 */
export function parseInsights(body) {
  const out = {};
  for (const d of (body && Array.isArray(body.data) ? body.data : [])) {
    if (!d || typeof d.name !== 'string') continue;
    let v;
    if (Array.isArray(d.values) && d.values.length) v = d.values[d.values.length - 1]?.value;
    else if (d.total_value && 'value' in d.total_value) v = d.total_value.value;
    if (isNum(v) || isObj(v)) out[d.name] = v;
  }
  return out;
}

/** D6: like_count / comments_count from the media fields; absent (e.g. hidden like counts) stays absent. */
export function parseMediaFields(body) {
  const out = {};
  for (const f of IG_MEDIA_FIELDS) if (body && isNum(body[f])) out[f] = body[f];
  return out;
}

/**
 * D1, D2, D6, D7: a Meta failure → what the runner does next.
 *   unknown_metric → retry one metric at a time;  gone → the Reel was removed;
 *   permission / token_invalid → the account needs a reconnect for stats;
 *   throttle → stop this account tonight;  retry → 5xx / network, retry once;  error → skip.
 * Returns a short, fixed `code` (never the raw Meta message).
 */
export function classifyGraphError({ httpStatus = 0, body = null, networkError = null } = {}) {
  if (networkError) return { kind: 'retry', code: 'network' };
  const e = (body && body.error) || {};
  const code = Number(e.code);
  const sub = Number(e.error_subcode);
  const msg = String(e.message || '');
  const tag = Number.isFinite(code) ? (Number.isFinite(sub) && sub ? `${code}/${sub}` : String(code)) : `http_${httpStatus || 'unknown'}`;
  if (THROTTLE_CODES.includes(code) || httpStatus === 429) return { kind: 'throttle', code: tag };
  if (code === 190) return { kind: 'token_invalid', code: tag };
  if (code === 10 || (code >= 200 && code < 300)) return { kind: 'permission', code: tag };
  if (code === 803 || (code === 100 && /does not exist/i.test(msg))) return { kind: 'gone', code: tag };
  if (code === 100 && /metric/i.test(msg)) return { kind: 'unknown_metric', code: tag };
  if (httpStatus >= 500 || (!Number.isFinite(code) && !httpStatus)) return { kind: 'retry', code: tag };
  return { kind: 'error', code: tag };
}

/** D7 / S4-10: true when X-Business-Use-Case-Usage shows call_count or total_time above 75%. */
export function usageOver(headers, limit = USAGE_STOP_PCT) {
  const get = (k) => (headers && typeof headers.get === 'function' ? headers.get(k) : headers ? headers[k] ?? headers[k.toLowerCase()] : null);
  const raw = get('x-business-use-case-usage');
  if (!raw) return false;
  let over = false;
  try {
    const walk = (v) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (isObj(v)) {
        if (Number(v.call_count) > limit || Number(v.total_time) > limit) over = true;
        Object.values(v).forEach(walk);
      }
    };
    walk(JSON.parse(raw));
  } catch {
    return false; // malformed header: carry on (throttle codes still stop us)
  }
  return over;
}

// ---------------------------------------------------------------------------
// D2 — age and schedule (UTC days)
// ---------------------------------------------------------------------------
const dayOf = (v) => {
  if (v == null || v === '') return null;
  const t = v instanceof Date ? v.getTime() : Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? `${v}T00:00:00Z` : String(v));
  return Number.isFinite(t) ? Math.floor(t / DAY_MS) : null;
};

/** Whole UTC days between the publish day and the reading day. */
export function ageDays(publishedAt, capturedOn) {
  const p = dayOf(publishedAt);
  const c = dayOf(capturedOn);
  return p == null || c == null ? null : c - p;
}

/** Owner decision 2: every night to day 28, Mondays (UTC) to day 90, then never. */
export function isDue(age, capturedOn) {
  if (!Number.isInteger(age) || age < 0) return false;
  if (age <= DAILY_UNTIL_DAY) return true;
  if (age > WEEKLY_UNTIL_DAY) return false;
  const c = dayOf(capturedOn);
  return c != null && new Date(c * DAY_MS).getUTCDay() === 1;
}

export const isoDay = (v) => {
  const d = dayOf(v);
  return d == null ? null : new Date(d * DAY_MS).toISOString().slice(0, 10);
};
export const addDays = (iso, n) => new Date((dayOf(iso) + n) * DAY_MS).toISOString().slice(0, 10);

// ---------------------------------------------------------------------------
// D8 — one Reel's numbers
// ---------------------------------------------------------------------------
const num = (m, k) => (m && isNum(m[k]) ? m[k] : null);
const sumObj = (o) => (isObj(o) ? Object.values(o).reduce((a, v) => a + (isNum(v) ? v : 0), 0) : null);
// Meta lists only the action types that happened, so a key missing from an answered object is 0.
const pick = (o, re) => (isObj(o) ? Object.entries(o).reduce((a, [k, v]) => a + (re.test(k) && isNum(v) ? v : 0), 0) : null);

/** Stored metrics → the numbers Studio and the report show. Unknown is null, never 0. */
export function summarize(platform, metrics = {}) {
  const m = metrics || {};
  if (platform === 'facebook') {
    const social = m.post_video_social_actions;
    return {
      main: num(m, 'blue_reels_play_count'),
      likes: sumObj(m.post_video_likes_by_reaction_type),
      comments: pick(social, /comment/i),
      shares: pick(social, /share/i),
      replays: num(m, 'fb_reels_replay_count'),
      totalPlays: num(m, 'fb_reels_total_plays'),
      avgWatchMs: num(m, 'post_video_avg_time_watched'),
      reach: num(m, 'post_impressions_unique'),
      followers: num(m, 'post_video_followers'),
      saves: null,
    };
  }
  return {
    main: num(m, 'views'),
    likes: num(m, 'likes') ?? num(m, 'like_count'),
    comments: num(m, 'comments') ?? num(m, 'comments_count'),
    shares: num(m, 'shares'),
    replays: null,
    totalPlays: null,
    avgWatchMs: num(m, 'ig_reels_avg_watch_time'),
    reach: num(m, 'reach'),
    followers: null,
    saves: num(m, 'saved'),
  };
}

export const mainOf = (platform, metrics) => num(metrics, MAIN_METRIC[platform]);

/** S4-4: unknown reads "—"; a real 0 reads "0". */
export function fmtCount(n) {
  return isNum(n) ? Math.round(n).toLocaleString('en-US') : '—';
}

export function fmtCompact(n) {
  if (!isNum(n)) return '—';
  const a = Math.abs(n);
  const short = (v, s) => `${(Math.round(v * 10) / 10).toString().replace(/\.0$/, '')}${s}`;
  if (a >= 1e6) return short(n / 1e6, 'M');
  if (a >= 1e3) return short(n / 1e3, 'k');
  return String(Math.round(n));
}

export function median(list) {
  const v = (list || []).filter(isNum).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

// ---------------------------------------------------------------------------
// D9 — gained in a window
// ---------------------------------------------------------------------------
/**
 * rows: latest / baseline (last reading on or before windowStart) / earliest
 * reading per Reel — each { publication_id, channel_slug, platform,
 * captured_on, age_days, metrics }.
 * A Reel posted inside the window counts from 0. One posted before it counts
 * from its window-start reading, or — when tracking began later — from its
 * first reading (the window is then "since tracking began").
 * → { byChannel: { slug: { facebook|instagram: { gained|null, reels } } }, reels: [{ publication_id,
 *     channel_slug, platform, gained }], trackingBegan, covered }
 */
export function windowGains({ latest = [], baseline = [], earliest = [], windowStart }) {
  const by = (rows) => new Map((rows || []).map((r) => [String(r.publication_id), r]));
  const base = by(baseline);
  const first = by(earliest);
  const startDay = dayOf(windowStart);
  const byChannel = {};
  const reels = [];
  let began = null;
  for (const r of earliest || []) {
    const d = isoDay(r.captured_on);
    if (d && (!began || d < began)) began = d;
  }
  for (const r of latest || []) {
    const slug = r.channel_slug;
    const p = r.platform;
    if (!slug || !MAIN_METRIC[p]) continue;
    const slot = ((byChannel[slug] ||= {})[p] ||= { gained: null, reels: 0 });
    slot.reels += 1;
    const v = mainOf(p, r.metrics);
    if (v == null) continue;
    const published = dayOf(r.captured_on) - Number(r.age_days || 0);
    let from = 0;
    if (published < startDay) {
      const b = base.get(String(r.publication_id));
      const e = first.get(String(r.publication_id));
      from = mainOf(p, b?.metrics) ?? mainOf(p, e?.metrics) ?? v;
    }
    const gained = Math.max(0, v - from);
    slot.gained = (slot.gained ?? 0) + gained;
    reels.push({ publication_id: String(r.publication_id), channel_slug: slug, platform: p, gained });
  }
  return { byChannel, reels, trackingBegan: began, covered: Boolean(began && began <= isoDay(windowStart)) };
}

// ---------------------------------------------------------------------------
// D10 — the reach check (Phase 2 D9 made automatic)
// ---------------------------------------------------------------------------
/**
 * reels: [{ day2: number|null, publishedAt }] for ONE Page/account. Eligible =
 * posted in the last 14 days, at least 2 days old, with a day-2 reading.
 * → { state: 'near_zero' | 'ok' | 'not_enough', median, n }
 */
export function reachCheck(reels, today, rule = REACH_RULE) {
  const t = dayOf(today);
  const ok = (reels || []).filter((r) => {
    const age = t - dayOf(r.publishedAt);
    return isNum(r.day2) && age >= SETTLED_AGE && age <= rule.lookbackDays;
  });
  if (ok.length < rule.minReels) return { state: 'not_enough', median: null, n: ok.length };
  const m = median(ok.map((r) => r.day2));
  return { state: m < rule.medianUnder ? 'near_zero' : 'ok', median: m, n: ok.length };
}

export function reachLine(label, platform, r) {
  const unit = MAIN_LABEL[platform] || 'plays';
  const head = `Reach check — ${label}:`;
  if (!r || r.state === 'not_enough') return `${head} not enough Reels yet`;
  const stats = `median ${fmtCount(r.median)} ${unit} at 2 days, ${r.n} Reels`;
  if (r.state === 'ok') return `${head} OK (${stats})`;
  const tip = platform === 'facebook'
    ? " They're posted public. Consider switching on the Facebook edit (fb-variant) for this Page; open one in a private window to double-check it plays."
    : " They're posted public. Open one in a private window to double-check it plays.";
  return `${head} Reels sit near zero (${stats}).${tip}`;
}
