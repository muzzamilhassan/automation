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

// M3 (spec 2026-12-23-m3-story-plan-shadow.md SP26): the shadow story plans stored with the documentary scripts —
// hook ideas designed and checked in code, not used in any video yet. plans: [{ slug, title, day, status, chosen,
// technique, judgeStatus, ranking, concepts: [{ id, pass, reasons }] }] (scripts/performance-report.mjs toStoryPlans).
const WEEK_BACK_DAYS = 6;
const dayMinus = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
const gateOf = (r) => String(r).split(':')[0];

/** Totals: plans all time / this week, concepts and how many passed every gate, plans with a choice, skipped. */
export function storyPlanStats(plans, today) {
  const list = Array.isArray(plans) ? plans : [];
  const from = dayMinus(today, WEEK_BACK_DAYS);
  const ran = list.filter((p) => p.status !== 'skipped');
  return {
    total: list.length,
    week: list.filter((p) => p.day && p.day >= from && p.day <= today).length,
    concepts: ran.reduce((n, p) => n + p.concepts.length, 0),
    passing: ran.reduce((n, p) => n + p.concepts.filter((c) => c.pass).length, 0),
    withChoice: list.filter((p) => p.chosen).length,
    skipped: list.length - ran.length,
    ran: ran.length,
  };
}

function judgeRank(p) {
  if (p.status === 'skipped') return '—';
  if (p.judgeStatus === 'ok' && p.chosen && Array.isArray(p.ranking) && p.ranking.includes(p.chosen)) return `${p.ranking.indexOf(p.chosen) + 1} of ${p.ranking.length}`;
  if (p.judgeStatus === 'not_run') return 'judge not run';
  return 'judge skipped';
}

/** The report section (lines). */
export function storyPlanSection(plans, { today, labelOf = (s) => s } = {}) {
  const list = Array.isArray(plans) ? plans : [];
  const out = ['## Story plans (shadow)', ''];
  if (!list.length) return [...out, 'No story plans stored yet (the hook-concepts switch is off for every channel).', ''];
  const s = storyPlanStats(list, today);
  out.push('Hook ideas designed and checked for each documentary script, stored with the script — not used in any video yet.', '');
  out.push(`**${s.total} plans stored** (all time) · ${s.week} this week · gate pass rate ${s.passing} of ${s.concepts} concepts (${s.concepts ? Math.round((100 * s.passing) / s.concepts) : 0}%) · ${s.withChoice} with a chosen hook · ${s.skipped} skipped`, '');
  const from = dayMinus(today, WEEK_BACK_DAYS);
  const week = list.filter((p) => p.day && p.day >= from && p.day <= today);
  if (week.length) {
    out.push('| Channel | Episode | Day | Chosen technique | Concepts passing | Gate failures | Judge rank of the choice |', '|---|---|---|---|---|---|---|');
    for (const p of week) {
      const counts = new Map();
      for (const c of p.concepts) for (const g of new Set((c.reasons || []).map(gateOf))) counts.set(g, (counts.get(g) || 0) + 1);
      const fails = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([g, n]) => `${g} ×${n}`).join(', ') || '—';
      const skipped = p.status === 'skipped';
      out.push(`| ${cell(labelOf(p.slug) || p.slug)} | ${cell(p.title || '—')} | ${p.day || '?'} | ${skipped ? 'skipped' : p.chosen ? (p.technique || '?') : 'none'} | ${skipped ? '—' : `${p.concepts.filter((c) => c.pass).length} / ${p.concepts.length}`} | ${skipped ? '—' : cell(fails)} | ${judgeRank(p)} |`);
    }
    out.push('');
  } else out.push('No new plans this week.', '');
  out.push(`M3 exit (≥ 10 episodes with stored plans): ${s.ran} of 10 so far. Rate 15–20 concept sets with \`node scripts/story-plan-rate.mjs\`.`, '');
  return out;
}

/** @returns {{ markdown: string, summary: string[] }} */
export function buildWeeklyReport({ today, channels, social = null, storyPlans = null, labelOf = (s) => s }) {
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
    ...(storyPlans ? storyPlanSection(storyPlans, { today, labelOf }) : []),
    '## Notes',
    '',
    '- Impressions and click-through rate are not available from the YouTube API for these channels, so they are not shown.',
    '- These are observations, not rules: one week and a handful of videos cannot prove what works. Comparisons need at least 5 videos per group at the same age.',
    '',
  ].join('\n');
  const summary = sections.map((s) => s.summary);
  if (storyPlans && storyPlans.length) {
    const st = storyPlanStats(storyPlans, today);
    summary.push(`Story plans: ${st.week} this week; gate pass rate ${st.passing} of ${st.concepts} concepts (all time)`);
  }
  return { markdown, summary };
}
