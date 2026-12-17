#!/usr/bin/env node
// Phase 0 baseline — READ-ONLY. Scores today's scripts with the new lint + critic, changes nothing.
// Spec: docs/superpowers/specs/2026-12-16-script-intelligence-design.md §19.3 (Phase 0).
//
//   node --env-file=<path to .env> scripts/script-quality-baseline.mjs [--docs 20] [--shorts 20]
//        [--repeat 3 --repeat-n 5] [--no-critic] [--delay-ms 4000] [--out file.json]
//
// Sources:
//   docs   — Neon `scripts` (kind='doc', approved/consumed), newest first, inside a READ ONLY transaction.
//   shorts — public YouTube metadata of the 4 live brand channels (the Shorts lane writes the script
//            into the description: "Hook." / "1. TITLE — line" / closing). Shorts are not saved in `scripts`.
//   usage  — `usage_events` script-gen calls per job over 14 days (read-only).
// Critic calls go through routeAndCall with an injected no-op usage writer (nothing is written to
// usage_events), baseline routing gemini → cerebras → mistral (groq is left to production, which
// writes most scripts with it, so the critic is a different model from the writer — spec D3).
import fs from 'node:fs';
import postgres from 'postgres';
import { routeAndCall } from '../lib/ai-adapter.mjs';
import { lintScript, sectionsFromDoc, sectionsFromShort } from '../lib/script-lint.mjs';
import { critiqueScript, decide, DIMENSIONS } from '../lib/script-critic.mjs';

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return dflt;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const N_DOCS = Number(arg('docs', 20));
const N_SHORTS = Number(arg('shorts', 20));
const REPEAT = Number(arg('repeat', 1));
const REPEAT_N = Number(arg('repeat-n', 5));
const CRITIC = !process.argv.includes('--no-critic');
const DELAY = Number(arg('delay-ms', 4000));
const OUT = arg('out', `script-quality-baseline-${new Date().toISOString().slice(0, 10)}.json`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const brands = JSON.parse(fs.readFileSync(new URL('../lib/brands.json', import.meta.url), 'utf8'));

const NOOP_WRITER = { ensureUsageSchema: async () => ({ ok: true }), writeUsageEvent: async () => ({ ok: true, id: null }) };
const ROUTES = String(arg('routes', 'gemini,groq')).split(',').map((providerId, i) => ({ providerId, priority: i + 1, source: 'baseline' }));
const usageLog = [];
let lastProvider = null;
async function llm(prompt) {
  const r = await routeAndCall('script-gen', {
    prompt, jobId: 'baseline:script-quality', temperature: 0.2, timeoutMs: 120000,
    injected: { writer: NOOP_WRITER, routing: { resolveCapability: async () => ROUTES }, keys: () => {} },
  });
  if (!r.ok) throw new Error(r.error || 'all providers failed');
  lastProvider = r.usage.provider;
  usageLog.push({ provider: r.usage.provider, model: r.usage.model, tokens: r.usage.tokens, source: r.usage.usage_source });
  await sleep(DELAY);
  return r.content;
}

async function readDocsAndUsage() {
  const sql = postgres(process.env.DATABASE_URL, { ssl: 'require', max: 1 });
  try {
    return await sql.begin('READ ONLY', async (tx) => {
      const docs = await tx`SELECT id, channel_id, template_id, template_version, title, status, full_render_input, created_at
        FROM scripts WHERE kind = 'doc' AND status IN ('approved','consumed') ORDER BY created_at DESC LIMIT ${N_DOCS}`;
      const usage = await tx`SELECT job_id, count(*)::int calls, sum(tokens)::int tokens, bool_or(ok) any_ok,
          count(*) FILTER (WHERE NOT ok)::int failed
        FROM usage_events WHERE capability = 'script-gen' AND created_at > now() - interval '14 days' GROUP BY job_id`;
      return { docs, usage };
    });
  } finally { await sql.end(); }
}

async function youtubeToken() {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.YOUTUBE_CLIENT_ID, client_secret: process.env.YOUTUBE_CLIENT_SECRET, refresh_token: process.env.YOUTUBE_REFRESH_TOKEN, grant_type: 'refresh_token' }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(`token refresh failed: HTTP ${r.status}`);
  return j.access_token;
}
async function yt(token, path, params) {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path} HTTP ${r.status}: ${j.error?.message || ''}`.slice(0, 160));
  return j;
}
const isoSeconds = (d) => { const m = String(d).match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };

/** Description written by youtube-engine.mjs buildScriptMeta → {hook, points[{title,line}], closing}, or null. */
export function parseShortDescription(desc) {
  const lines = String(desc || '').split('\n').map((l) => l.trim());
  const pts = [];
  let closing = '';
  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].match(/^\d+\.\s+(.+?)\s+—\s+(.+)$/);
    if (m) pts.push({ title: m[1], line: m[2] });
    else if (pts.length && lines[i] && !closing && !/^(follow|#|🎵)/i.test(lines[i])) closing = lines[i];
  }
  if (pts.length < 3 || !lines[0]) return null;
  return { hook: lines[0], points: pts, closing };
}

async function readShorts() {
  const token = await youtubeToken();
  const out = [];
  for (const [slug, b] of Object.entries(brands).filter(([, v]) => v.active && v.handle)) {
    try {
      const ch = await yt(token, 'channels', { part: 'contentDetails', forHandle: b.handle.replace(/^@/, '') });
      const uploads = ch.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
      if (!uploads) continue;
      const pl = await yt(token, 'playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: '50' });
      const ids = (pl.items || []).map((i) => i.contentDetails.videoId);
      if (!ids.length) continue;
      const v = await yt(token, 'videos', { part: 'snippet,contentDetails', id: ids.join(',') });
      for (const it of v.items || []) {
        if (isoSeconds(it.contentDetails.duration) > 180) continue;
        const s = parseShortDescription(it.snippet.description);
        if (s) out.push({ slug, videoId: it.id, title: it.snippet.title, publishedAt: it.snippet.publishedAt, script: s });
      }
    } catch (e) { console.log(`[shorts] ${slug}: ${e.message}`); }
  }
  return out.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, N_SHORTS);
}

async function score(item, lane, sections, channel) {
  // saved scripts carry no [F#] markers (stripped before save) — see lintScript factMarkers
  const lint = lintScript(sections, { channelName: channel, factMarkers: false });
  const row = { ...item, lane, lint, critic: null, repeats: [] };
  if (CRITIC) {
    row.critic = await critiqueScript({ script: sections, lane, channel, lintIssues: lint.issues.filter((i) => i.severity === 'note'), call: llm });
    row.critic_provider = row.critic.ok ? lastProvider : null;
    row.decision_shadow = decide({ critic: row.critic, lintIssues: lint.issues, mode: 'shadow' });
  }
  return row;
}

const main = async () => {
  const result = { generated_at: new Date().toISOString(), lint_version: null, critic: CRITIC, routes: ROUTES.map((r) => r.providerId), docs: [], shorts: [], usage: null, llm_calls: usageLog };
  const { docs, usage } = await readDocsAndUsage();
  const perJob = usage.map((u) => u.calls).sort((a, b) => a - b);
  const docJobs = usage.filter((u) => /doc|deep|long/i.test(u.job_id || ''));
  result.usage = {
    jobs: usage.length, calls: perJob.reduce((a, b) => a + b, 0), tokens: usage.reduce((a, b) => a + (b.tokens || 0), 0),
    median_calls_per_job: perJob[Math.floor(perJob.length / 2)] || 0, max_calls_per_job: perJob.at(-1) || 0,
    jobs_with_failures: usage.filter((u) => u.failed > 0).length, doc_like_jobs: docJobs.length,
  };
  console.log(`[usage] ${JSON.stringify(result.usage)}`);

  for (const d of docs) {
    const sections = sectionsFromDoc(d.full_render_input || {});
    const label = brands[d.channel_id]?.label || d.channel_id;
    const row = await score({ id: d.id, slug: d.channel_id, template: `${d.template_id}@${d.template_version}`, title: d.title, created_at: d.created_at, status: d.status, sections }, 'doc', sections, label);
    console.log(`[doc] ${d.channel_id} "${String(d.title).slice(0, 50)}" blocks=${row.lint.issues.filter((i) => i.severity === 'block').length} overall=${row.critic?.overall ?? '-'}`);
    result.docs.push(row);
    fs.writeFileSync(OUT, JSON.stringify(result, null, 1)); // incremental: a stopped run keeps what it scored
  }
  if (CRITIC && REPEAT > 1) {
    for (const row of result.docs.slice(0, REPEAT_N)) {
      for (let k = 1; k < REPEAT; k += 1) {
        const c = await critiqueScript({ script: row.sections, lane: 'doc', lintIssues: row.lint.issues.filter((i) => i.severity === 'note'), call: llm });
        row.repeats.push(c.ok ? { overall: c.overall, scores: c.review.scores } : { error: c.error });
      }
    }
  }
  if (N_SHORTS > 0) {
    for (const s of await readShorts()) {
      const sections = sectionsFromShort(s.script);
      const row = await score({ id: s.videoId, slug: s.slug, title: s.title, created_at: s.publishedAt, sections }, 'short', sections, brands[s.slug]?.label);
      console.log(`[short] ${s.slug} "${s.title.slice(0, 50)}" blocks=${row.lint.issues.filter((i) => i.severity === 'block').length} overall=${row.critic?.overall ?? '-'}`);
      result.shorts.push(row);
    }
  }
  result.lint_version = result.docs[0]?.lint.version || result.shorts[0]?.lint.version || null;
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
  console.log(`\n[done] ${result.docs.length} docs, ${result.shorts.length} shorts, ${usageLog.length} critic calls, ${usageLog.reduce((a, b) => a + (b.tokens || 0), 0)} tokens → ${OUT}`);
  console.log(`[dims] ${DIMENSIONS.join(',')}`);
};

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/').replace(/^\//, '')}` || process.argv[1].endsWith('script-quality-baseline.mjs')) {
  main().catch((e) => { console.error(`[baseline] failed: ${e.message}`); process.exit(1); });
}
