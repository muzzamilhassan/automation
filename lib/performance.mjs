// Performance loop — per-video results stored nightly and compared honestly.
// Spec: docs/superpowers/specs/2026-12-16-script-intelligence-design.md §11.4, §13, §14 (A1–A4).
//
// Only metrics the Phase 0 probe saw the YouTube Analytics API return are requested. Reach metrics
// (impressions, click-through rate) were refused ("query not supported", 5 query shapes, 2026-12-17)
// and are recorded as unavailable — never estimated (A2).
// observations() compares groups (title type, hook style, template…) at the SAME age, with n and the
// spread, and says "not enough data" below minN (A3). One video is never a rule.

export const PER_VIDEO_METRICS = 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,shares,subscribersGained';
export const UNAVAILABLE = Object.freeze([
  { metric: 'videoThumbnailImpressions', reason: 'refused by the Analytics API in the Phase 0 probe (HTTP 400, 2026-12-17)' },
  { metric: 'videoThumbnailImpressionsClickRate', reason: 'refused by the Analytics API in the Phase 0 probe (HTTP 400, 2026-12-17)' },
]);

export function rowsFromReport(j) {
  const cols = (j?.columnHeaders || []).map((c) => c.name);
  return (j?.rows || []).map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])));
}

const dayDiff = (a, b) => Math.round((new Date(`${a}T00:00:00Z`) - new Date(`${b}T00:00:00Z`)) / 864e5);

/**
 * @param {{slug:string, report:(params:object)=>Promise<object>, save:(rows:object[])=>Promise<number>,
 *          today:string, published?:Record<string,string>, days?:number, maxVideos?:number, retentionTop?:number}} a
 * report(params) is one Analytics v2 reports call (ids=channel==MINE and the date window added by the caller).
 */
export async function collectPerVideo({ slug, report, save, today, published = {}, maxVideos = 50, trafficTop = 10, retentionTop = 5 }) {
  const rows = rowsFromReport(await report({ dimensions: 'video', metrics: PER_VIDEO_METRICS, sort: '-views', maxResults: String(maxVideos) }));
  // published: a {videoId: date} map, or an async (ids) → map lookup (one Data API videos.list call)
  const pub = typeof published === 'function' ? (await published(rows.map((r) => r.video)).catch(() => ({}))) : published;
  const out = [];
  for (const [i, r] of rows.entries()) {
    const id = r.video;
    const rec = {
      video_id: id, channel_id: slug, as_of: today,
      age_days: pub?.[id] ? dayDiff(today, String(pub[id]).slice(0, 10)) : null,
      metrics: Object.fromEntries(PER_VIDEO_METRICS.split(',').map((m) => [m, Number(r[m]) || 0])),
      traffic: null, retention: null,
      unavailable: UNAVAILABLE.map((u) => u.metric),
    };
    if (i < trafficTop) {
      try {
        rec.traffic = Object.fromEntries(rowsFromReport(await report({ dimensions: 'insightTrafficSourceType', metrics: 'views', filters: `video==${id}`, sort: '-views' })).map((t) => [t.insightTrafficSourceType, Number(t.views) || 0]));
      } catch { rec.unavailable.push('traffic'); }
    }
    if (i < retentionTop) {
      try {
        rec.retention = rowsFromReport(await report({ dimensions: 'elapsedVideoTimeRatio', metrics: 'audienceWatchRatio', filters: `video==${id}` })).map((p) => [Number(p.elapsedVideoTimeRatio), Number(p.audienceWatchRatio)]);
      } catch { rec.unavailable.push('retention'); }
    }
    out.push(rec);
  }
  const saved = out.length ? await save(out) : 0;
  return { slug, videos: out.length, saved };
}

const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * q)))];

/** A3: same-age comparison per group with n and spread. groupBy(row) → group name or null. */
export function observations(rows, { groupBy, ageDays = 7, tolerance = 1, minN = 5 } = {}) {
  const at = rows.filter((r) => r.age_days !== null && Math.abs(r.age_days - ageDays) <= tolerance);
  const by = new Map();
  for (const r of at) { const g = groupBy(r); if (g) { if (!by.has(g)) by.set(g, []); by.get(g).push(r); } }
  const groups = [...by.entries()].map(([group, list]) => {
    const views = list.map((r) => Number(r.metrics?.views) || 0).sort((a, b) => a - b);
    const pct = list.map((r) => Number(r.metrics?.averageViewPercentage) || 0).sort((a, b) => a - b);
    const base = { group, n: list.length, age_days: ageDays };
    if (list.length < minN) return { ...base, kind: 'not enough data' };
    return { ...base, kind: 'observed', median_views: quantile(views, 0.5), views_p25_p75: [quantile(views, 0.25), quantile(views, 0.75)], median_view_pct: quantile(pct, 0.5) };
  }).sort((a, b) => (b.median_views ?? -1) - (a.median_views ?? -1));
  return { groups, compared_at_age: ageDays, note: `Observed at day ${ageDays} only. A pattern here is a hypothesis to test, not a rule.` };
}

/** A4: a title-type order from observations, only when EVERY compared group is observed (n ≥ minN). */
export function observedTypeOrder(obs) {
  if (!obs?.groups?.length || obs.groups.some((g) => g.kind !== 'observed')) return [];
  return obs.groups.map((g) => g.group);
}

/** Postgres store (CREATE TABLE IF NOT EXISTS, additive — spec §13). */
export async function savePerformance(sql, rows) {
  await sql`CREATE TABLE IF NOT EXISTS video_performance (
    video_id text NOT NULL, channel_id text, as_of date NOT NULL, age_days int,
    metrics jsonb, traffic jsonb, retention jsonb, unavailable text[],
    PRIMARY KEY (video_id, as_of))`;
  for (const r of rows) {
    await sql`INSERT INTO video_performance (video_id, channel_id, as_of, age_days, metrics, traffic, retention, unavailable)
      VALUES (${r.video_id}, ${r.channel_id}, ${r.as_of}, ${r.age_days}, ${sql.json(r.metrics)}, ${r.traffic ? sql.json(r.traffic) : null}, ${r.retention ? sql.json(r.retention) : null}, ${r.unavailable})
      ON CONFLICT (video_id, as_of) DO UPDATE SET metrics = EXCLUDED.metrics, traffic = EXCLUDED.traffic, retention = EXCLUDED.retention, unavailable = EXCLUDED.unavailable, age_days = EXCLUDED.age_days`;
  }
  return rows.length;
}
