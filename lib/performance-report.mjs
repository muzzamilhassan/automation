// Weekly performance report (owner 2026-12-19: "build the weekly performance report").
// Pure: data in → { markdown, summary } out. Reads only what the nightly job stored (video_performance), video
// titles from the Data API census, and the saved script records (title type, review score, research). Everything
// is an observation with its sample size; nothing is estimated (impressions/CTR are refused by the API).
import { observations } from './performance.mjs';
import { fmtCount, fmtCompact, reachLine } from './social/metrics.mjs';

const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');
const pct = (x) => `${Math.round((Number(x) || 0) * 100)}%`;
const SOURCE_NAMES = {
  SHORTS: 'Shorts feed', YT_SEARCH: 'YouTube search', RELATED_VIDEO: 'Suggested videos', BROWSE: 'Home / browse',
  SUBSCRIBER: 'Subscriptions', YT_CHANNEL: 'Channel page', PLAYLIST: 'Playlists', EXT_URL: 'Outside YouTube',
  NOTIFICATION: 'Notifications', YT_OTHER_PAGE: 'Other YouTube pages', NO_LINK_OTHER: 'Direct / unknown', END_SCREEN: 'End screens',
};

/** Watch ratio nearest each point (0..1) of a [[elapsedRatio, watchRatio], …] curve; null without a curve. */
export function retentionAt(curve, points) {
  if (!Array.isArray(curve) || !curve.length) return points.map(() => null);
  return points.map((p) => curve.reduce((best, c) => (Math.abs(c[0] - p) < Math.abs(best[0] - p) ? c : best))[1]);
}

/** Share of views by traffic source across videos that have a breakdown, biggest first. */
export function trafficMix(videos) {
  const tot = {};
  for (const v of videos || []) for (const [k, n] of Object.entries(v?.traffic || {})) tot[k] = (tot[k] || 0) + (Number(n) || 0);
  const all = Object.values(tot).reduce((a, b) => a + b, 0);
  if (!all) return [];
  return Object.entries(tot).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
    .map(([k, n]) => ({ source: k, label: SOURCE_NAMES[k] || k, views: n, share: +(n / all).toFixed(4) }));
}

// a table cell never breaks on "|"; a video with no known title is a link the owner can click
const cell = (s) => String(s).replace(/\|/g, '\\|');
const name = (v) => (v.title ? cell(v.title) : `[youtu.be/${v.id}](https://youtu.be/${v.id})`);
const isNewSystem = (s) => Boolean(s && (s.titleType || s.score != null || s.research));

function channelSection(ch) {
  const vids = ch.videos || [];
  const out = [`## ${ch.label || ch.slug}`, ''];
  if (!vids.length) return { lines: [...out, 'No per-video data yet.', ''], summary: `${ch.label || ch.slug}: no data yet` };

  const sum = (k) => vids.reduce((a, v) => a + (Number(v.metrics?.[k]) || 0), 0);
  const views = sum('views');
  out.push(`**${fmt(views)} views** across ${vids.length} videos (last 90 days) · ${fmt(sum('subscribersGained'))} subscribers gained · ${fmt(sum('likes'))} likes · ${fmt(sum('shares'))} shares`, '');

  const withPrev = vids.filter((v) => v.prevViews != null);
  let gain = null;
  if (!withPrev.length) out.push('_This is the first week of tracking — next week\'s report shows the change._', '');
  else {
    const rises = withPrev.map((v) => ({ v, d: Math.max(0, (Number(v.metrics?.views) || 0) - Number(v.prevViews)) }));
    gain = rises.reduce((a, r) => a + r.d, 0);
    const top = rises.filter((r) => r.d > 0).sort((a, b) => b.d - a.d).slice(0, 3);
    out.push(`**+${fmt(gain)} views this week**${top.length ? ` · biggest risers: ${top.map((r) => `${name(r.v)} (+${fmt(r.d)})`).join(', ')}` : ''}`, '');
  }

  const best = [...vids].sort((a, b) => (b.metrics?.views || 0) - (a.metrics?.views || 0)).slice(0, 5);
  out.push('**Top videos**', '', '| Video | Views | Avg viewed | Age |', '|---|---|---|---|');
  for (const v of best) out.push(`| ${name(v)} | ${fmt(v.metrics?.views)} | ${pct((v.metrics?.averageViewPercentage || 0) / 100)} | ${v.age_days ?? '?'} d |`);
  out.push('');

  const mix = trafficMix(vids);
  if (mix.length) {
    out.push('**Where the views came from** (videos with a traffic breakdown)', '', '| Source | Share |', '|---|---|');
    for (const m of mix.slice(0, 6)) out.push(`| ${m.label} | ${pct(m.share)} |`);
    out.push('');
  }

  const curves = vids.filter((v) => Array.isArray(v.retention) && v.retention.length);
  if (curves.length) {
    const pts = [0.25, 0.5, 0.75].map((p, i) => curves.reduce((a, v) => a + (retentionAt(v.retention, [p])[0] || 0), 0) / curves.length);
    out.push(`**Still watching** at 25% · 50% · 75% of the video: ${pts.map(pct).join(' · ')} (average of ${curves.length} videos; Shorts can pass 100% because of replays)`, '');
  }

  const sys = vids.filter((v) => isNewSystem(v.script));
  if (sys.length) {
    out.push('**Made with the new script system**', '', '| Video | Title type | Original title | Review | Research | Views |', '|---|---|---|---|---|---|');
    for (const v of sys) {
      const s = v.script;
      const orig = s.originalTitle && s.originalTitle !== v.title ? cell(s.originalTitle) : '—';
      const review = s.score != null ? `${s.score}${s.decision ? ` (${s.decision})` : ''}` : '—';
      out.push(`| ${name(v)} | ${s.titleType || '—'} | ${orig} | ${review} | ${s.research ? 'yes' : 'no'} | ${fmt(v.metrics?.views)} |`);
    }
    out.push('');
    const obs = observations(vids, { groupBy: (v) => (isNewSystem(v.script) ? 'new system' : 'before'), ageDays: 7, minN: 5 });
    out.push('**New system vs before, compared at the same age (day 7 ± 1)**', '');
    if (!obs.groups.length) out.push('No videos at day 7 yet to compare.', '');
    else {
      out.push('| Group | Videos | Median views at day 7 |', '|---|---|---|');
      for (const g of obs.groups) out.push(`| ${g.group} | ${g.n} | ${g.kind === 'observed' ? fmt(g.median_views) : 'not enough data'} |`);
      out.push('');
    }
  }

  const topTitle = best[0] ? (best[0].title || `youtu.be/${best[0].id}`) : null;
  const summary = `${ch.label || ch.slug}: ${fmt(views)} views (90 d)${gain != null ? `, +${fmt(gain)} this week` : ''}${topTitle ? `; top: "${String(topTitle).slice(0, 40)}"` : ''}`;
  return { lines: out, summary };
}

// #132 Phase 4 (spec D10, EARS S4-16): Facebook & Instagram — Reels posted, plays/views gained this week, the
// best Reel (linked) and the reach check (Phase 2 D9 made automatic). Unknown numbers read "—", never 0.
// social: { channels: [{ slug, label, posted:{facebook,instagram}, gained:{facebook,instagram}, best, reach:[{platform,label,result}] }] }
function socialSection(social) {
  const list = (social && social.channels) || [];
  const out = ['## Facebook & Instagram', ''];
  if (!list.length) return [...out, 'No Reels posted to Facebook or Instagram yet.', ''];
  out.push('Reels posted and numbers gained in the last 7 days. Facebook counts first plays (no replays); Instagram numbers can take up to 2 days to settle.', '');
  out.push('| Channel | Reels posted (FB / IG) | Facebook plays gained | Instagram views gained | Best Reel |', '|---|---|---|---|---|');
  for (const c of list) {
    const title = cell(c.best?.title || 'Reel');
    const best = c.best
      ? `${c.best.permalink ? `[${title}](${c.best.permalink})` : title} (${c.best.platform === 'facebook' ? 'Facebook' : 'Instagram'}, +${fmtCount(c.best.gained)})`
      : '—';
    out.push(`| ${cell(c.label || c.slug)} | ${c.posted.facebook} / ${c.posted.instagram} | ${fmtCount(c.gained.facebook)} | ${fmtCount(c.gained.instagram)} | ${best} |`);
  }
  out.push('');
  const reach = list.flatMap((c) => c.reach || []);
  if (reach.length) {
    out.push('**Reach check** (median plays/views at 2 days old, Reels from the last 14 days)', '');
    for (const r of reach) out.push(`- ${reachLine(r.label, r.platform, r.result)}`);
    out.push('');
  }
  return out;
}

/** Phone line: "FB 1.2k plays, IG 800 views" (known numbers only). */
function socialSummary(c) {
  const parts = [];
  if (c.gained.facebook != null) parts.push(`FB ${fmtCompact(c.gained.facebook)} plays`);
  if (c.gained.instagram != null) parts.push(`IG ${fmtCompact(c.gained.instagram)} views`);
  return parts.join(', ');
}

/** @returns {{ markdown: string, summary: string[] }} */
export function buildWeeklyReport({ today, channels, social = null }) {
  const sections = (channels || []).map(channelSection);
  if (social) {
    (channels || []).forEach((ch, i) => {
      const c = (social.channels || []).find((x) => x.slug === ch.slug);
      const line = c ? socialSummary(c) : '';
      if (line) sections[i].summary += `; ${line}`;
    });
    for (const c of social.channels || []) {
      const line = socialSummary(c);
      if (line && !(channels || []).some((ch) => ch.slug === c.slug)) sections.push({ lines: [], summary: `${c.label || c.slug}: ${line}` });
    }
  }
  const markdown = [
    `# Weekly performance — ${today}`,
    '',
    'From the nightly YouTube Analytics data (per video, last 90 days). Numbers are what YouTube reported; nothing is estimated.',
    '',
    ...sections.flatMap((s) => s.lines),
    ...(social ? socialSection(social) : []),
    '## Notes',
    '',
    '- Impressions and click-through rate are not available from the YouTube API for these channels, so they are not shown.',
    '- These are observations, not rules: one week and a handful of videos cannot prove what works. Comparisons need at least 5 videos per group at the same age.',
    '',
  ].join('\n');
  return { markdown, summary: sections.map((s) => s.summary) };
}
