#!/usr/bin/env node
// Weekly performance report (owner 2026-12-19). READ-ONLY on Neon; writes one markdown file and, with --send, pushes
// a short summary to the phone with the full report attached.
//   node scripts/performance-report.mjs [--out reports/weekly-performance-<date>.md] [--send]
// Runs in reporting-daily.yml on Sundays (PKT); the file joins that run's reports-<run_id> artifact (30 days), which
// Analytics › Reports downloads. Never committed: analytics data must not go public with the repo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { buildWeeklyReport } from '../lib/performance-report.mjs';
import { makeSocialMetricsStore } from '../lib/social/social-metrics-store.mjs';
import { windowGains, reachCheck, mainOf, isoDay, addDays, REACH_RULE, WEEKLY_UNTIL_DAY } from '../lib/social/metrics.mjs';

const WEEK_DAYS = 6; // "this week" = today and the 6 days before it (the same week as the YouTube gain above)

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : d; };

export async function loadReportData(sql, today) {
  const weekAgo = new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 864e5).toISOString().slice(0, 10);
  return sql.begin('READ ONLY', async (tx) => {
    const latest = await tx`SELECT DISTINCT ON (video_id) video_id, channel_id, as_of::text AS as_of, age_days, metrics, traffic, retention FROM video_performance ORDER BY video_id, as_of DESC`;
    const prev = await tx`SELECT DISTINCT ON (video_id) video_id, (metrics->>'views')::int AS views FROM video_performance WHERE as_of <= ${weekAgo} ORDER BY video_id, as_of DESC`;
    const census = await tx`SELECT DISTINCT ON (channel_id) channel_id, per_video FROM analytics_snapshots WHERE source = 'data_api' AND per_video IS NOT NULL ORDER BY channel_id, date DESC`;
    const scripts = await tx`SELECT video_id, kind, title, full_render_input->'quality'->>'decision' AS decision, full_render_input->'quality'->'final'->>'overall' AS score,
      full_render_input->'packaging'->'chosen'->>'type' AS title_type, full_render_input->'packaging'->>'original_title' AS original_title,
      (full_render_input ? 'research') AS research FROM scripts WHERE video_id IS NOT NULL`;
    const social = await loadSocialData(tx, today);
    const storyPlans = await loadStoryPlans(tx);
    return { latest, prev, census, scripts, social, storyPlans };
  });
}

/**
 * M3 (spec 2026-12-23-m3-story-plan-shadow.md SP26): the shadow story plans stored with the scripts — a compact
 * projection, read-only, inside a savepoint so a failed read only leaves the section out. null = unavailable.
 */
async function loadStoryPlans(tx) {
  try {
    return await tx.savepoint(async (sp) => sp`SELECT channel_id, title, created_at::text AS created_at,
        full_render_input->'story_plan'->>'status' AS status, full_render_input->'story_plan'->>'chosen' AS chosen,
        full_render_input->'story_plan'->>'chosen_technique' AS technique,
        full_render_input->'story_plan'->'judge'->>'status' AS judge_status, full_render_input->'story_plan'->'judge'->'ranking' AS ranking,
        CASE WHEN jsonb_typeof(full_render_input->'story_plan'->'concepts') = 'array'
          THEN (SELECT jsonb_agg(jsonb_build_object('id', c->'id', 'pass', c->'pass', 'reasons', c->'reasons')) FROM jsonb_array_elements(full_render_input->'story_plan'->'concepts') c)
          ELSE NULL END AS concepts
      FROM scripts WHERE full_render_input ? 'story_plan' ORDER BY created_at DESC LIMIT 1000`);
  } catch {
    console.log('[weekly] story plans unavailable — section left out');
    return null;
  }
}

const jsonOf = (v, d) => { if (typeof v !== 'string') return v ?? d; try { return JSON.parse(v); } catch { return d; } };
/** Rows → the builder's story plans (pure; tested). Rubbish rows are dropped. */
export function toStoryPlans(rows) {
  return (Array.isArray(rows) ? rows : []).filter((r) => r && r.channel_id).map((r) => {
    const concepts = jsonOf(r.concepts, []);
    const ranking = jsonOf(r.ranking, null);
    return {
      slug: r.channel_id, title: r.title || null, day: String(r.created_at || '').slice(0, 10) || null,
      status: r.status || null, chosen: r.chosen || null, technique: r.technique || null, judgeStatus: r.judge_status || null,
      ranking: Array.isArray(ranking) ? ranking.map(String) : null,
      concepts: (Array.isArray(concepts) ? concepts : []).filter((c) => c && typeof c === 'object').map((c) => ({ id: String(c.id || ''), pass: c.pass === true, reasons: Array.isArray(c.reasons) ? c.reasons.map(String) : [] })),
    };
  }).filter((p) => Array.isArray(p.concepts));
}

/**
 * #132 Phase 4 (spec D10): Reel stats for the Facebook & Instagram section — read-only, inside a savepoint so a
 * missing table or a failed read never breaks the YouTube report (it just leaves the section out). null = no data.
 */
async function loadSocialData(tx, today) {
  try {
    return await tx.savepoint(async (sp) => {
      const [t] = await sp`SELECT to_regclass('public.social_metrics') IS NOT NULL AND to_regclass('public.publications') IS NOT NULL AS ready`;
      if (!t || !t.ready) return null;
      const store = makeSocialMetricsStore({ dbClient: (text, params) => sp.unsafe(text, params), ensure: false, warn: () => {} });
      const window = await store.windowData({ windowStart: addDays(today, -WEEK_DAYS) });
      const reels = await store.reelsSince({ since: new Date(`${addDays(today, -(WEEKLY_UNTIL_DAY + 1))}T00:00:00Z`) });
      const dayTwo = await store.dayTwoReadings({ since: addDays(today, -REACH_RULE.lookbackDays) });
      if (!window.ok || !reels.ok || !dayTwo.ok) throw new Error('social stats unreadable');
      return { window, reels: reels.reels, dayTwo: dayTwo.readings };
    });
  } catch {
    console.log('[weekly] Facebook & Instagram numbers unavailable — section left out');
    return null;
  }
}

/** Rows → the builder's `social` input (pure; tested through buildWeeklyReport). */
export function toSocial({ today, window, reels = [], dayTwo = [] }, labelOf = (s) => s) {
  const weekStart = addDays(today, -WEEK_DAYS);
  const g = windowGains({ latest: window.latest, baseline: window.baseline, earliest: window.earliest, windowStart: weekStart });
  const pubs = new Map(reels.map((r) => [String(r.id), r]));
  const day2 = new Map(dayTwo.map((r) => [String(r.publication_id), mainOf(r.platform, r.metrics)]));
  const slugs = [...new Set([...reels.map((r) => r.channel_slug), ...Object.keys(g.byChannel)])].filter(Boolean).sort();
  const channels = slugs.map((slug) => {
    const label = labelOf(slug);
    const mine = reels.filter((r) => r.channel_slug === slug);
    const posted = { facebook: 0, instagram: 0 };
    for (const r of mine) if (isoDay(r.published_at) >= weekStart && r.platform in posted) posted[r.platform]++;
    const bestGain = g.reels.filter((r) => r.channel_slug === slug && r.gained > 0).sort((a, b) => b.gained - a.gained)[0];
    const bp = bestGain ? pubs.get(bestGain.publication_id) : null;
    const best = bestGain ? { platform: bestGain.platform, gained: bestGain.gained, title: bp?.title || null, permalink: bp && /^https:\/\//.test(String(bp.permalink || '')) ? bp.permalink : null } : null;
    const reach = ['facebook', 'instagram'].filter((p) => mine.some((r) => r.platform === p)).map((platform) => ({
      platform,
      label: platform === 'facebook' ? label : `${label} on Instagram`,
      result: reachCheck(mine.filter((r) => r.platform === platform).map((r) => ({ day2: day2.has(String(r.id)) ? day2.get(String(r.id)) : null, publishedAt: r.published_at })), today),
    }));
    return {
      slug, label, posted, best, reach,
      gained: { facebook: g.byChannel[slug]?.facebook?.gained ?? null, instagram: g.byChannel[slug]?.instagram?.gained ?? null },
    };
  });
  return { channels };
}

/** Rows from the database → the builder's channel list. Pure (tested through buildWeeklyReport). */
export function toChannels({ latest, prev, census, scripts }, labelOf = (s) => s, historyTitles = new Map()) {
  const prevBy = new Map(prev.map((r) => [r.video_id, r.views]));
  const titles = new Map();
  for (const c of census) {
    let pv = c.per_video;
    if (typeof pv === 'string') { try { pv = JSON.parse(pv); } catch { pv = {}; } }
    for (const [id, v] of Object.entries(pv || {})) titles.set(id, v || {});
  }
  const scriptTitle = new Map(scripts.filter((s) => s.title).map((s) => [s.video_id, s.title]));
  const scriptBy = new Map(scripts.map((s) => [s.video_id, {
    kind: s.kind, decision: s.decision || null, score: s.score != null && s.score !== '' ? Number(s.score) : null,
    titleType: s.title_type || null, originalTitle: s.original_title || null, research: Boolean(s.research),
  }]));
  const by = new Map();
  for (const r of latest) {
    if (!by.has(r.channel_id)) by.set(r.channel_id, []);
    const t = titles.get(r.video_id) || {};
    by.get(r.channel_id).push({
      id: r.video_id, title: t.title || scriptTitle.get(r.video_id) || historyTitles.get(r.video_id) || null, publishedAt: t.publishedAt || null, age_days: r.age_days,
      metrics: r.metrics || {}, traffic: r.traffic || null, retention: r.retention || null,
      prevViews: prevBy.has(r.video_id) ? prevBy.get(r.video_id) : null, script: scriptBy.get(r.video_id) || null,
    });
  }
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([slug, videos]) => ({ slug, label: labelOf(slug), videos }));
}

async function main() {
  loadEnv();
  const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10); // the owner's (PKT) day
  if (!process.env.DATABASE_URL) { console.error('[weekly] DATABASE_URL not set'); return 1; }
  const { default: postgres } = await import('postgres');
  const sql = postgres(process.env.DATABASE_URL, { ssl: 'require', max: 1 });
  let data;
  try { data = await loadReportData(sql, today); } finally { await sql.end(); }
  const { resolveBrand } = await import('../lib/brand-resolve.mjs');
  const labelOf = (slug) => { try { return resolveBrand(slug)?.label || slug; } catch { return slug; } };
  // titles for videos older than the 50-upload census: each channel's upload history (state titleHistory keeps the id)
  const historyTitles = new Map();
  try {
    for (const f of fs.readdirSync(path.join(ROOT, 'yt-mcp', 'state')).filter((x) => x.endsWith('.json'))) {
      const st = JSON.parse(fs.readFileSync(path.join(ROOT, 'yt-mcp', 'state', f), 'utf8'));
      for (const h of [...(st.titleHistory || []), ...(st.lastVideos || [])]) if (h?.v && h.t) historyTitles.set(h.v, h.t); else if (h?.videoId && h.title) historyTitles.set(h.videoId, h.title);
    }
  } catch { /* titles are a nicety: unknown ones become links */ }
  let channels = toChannels(data, labelOf, historyTitles);
  // still untitled (older than census + history): one read-only Data API videos.list per 50 ids (1 quota unit each)
  const missing = channels.flatMap((c) => c.videos.filter((v) => !v.title).map((v) => v.id));
  if (missing.length && process.env.YOUTUBE_REFRESH_TOKEN && process.env.YOUTUBE_CLIENT_ID) {
    try {
      const tok = (await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: process.env.YOUTUBE_CLIENT_ID, client_secret: process.env.YOUTUBE_CLIENT_SECRET || '', refresh_token: process.env.YOUTUBE_REFRESH_TOKEN, grant_type: 'refresh_token' }) })).json()).access_token;
      for (let i = 0; tok && i < missing.length; i += 50) {
        const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?${new URLSearchParams({ part: 'snippet', id: missing.slice(i, i + 50).join(',') })}`, { headers: { Authorization: `Bearer ${tok}` } });
        for (const v of (await r.json()).items || []) historyTitles.set(v.id, v.snippet?.title);
      }
      channels = toChannels(data, labelOf, historyTitles);
    } catch (e) { console.log(`[weekly] title lookup skipped (${String(e.message).slice(0, 60)}) — unknown titles stay links`); }
  }
  const social = data.social ? toSocial({ today, ...data.social }, labelOf) : null;
  const { markdown, summary } = buildWeeklyReport({ today, channels, social, storyPlans: data.storyPlans ? toStoryPlans(data.storyPlans) : null, labelOf });
  const out = argv('out', path.join(ROOT, 'reports', `weekly-performance-${today}.md`));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, markdown);
  console.log(`[weekly] wrote ${out} (${markdown.length} chars)\n${summary.join('\n')}`);
  if (process.argv.includes('--send')) {
    const { sendAlert } = await import('../lib/ntfy-alert.mjs');
    await sendAlert({ kind: 'info', title: `Weekly performance report — ${today}`, message: summary.join(' · '), attach: { filename: path.basename(out), body: markdown } });
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().then((c) => process.exit(c), (e) => { console.error(`[weekly] failed: ${e.message}`); process.exit(1); });
}
