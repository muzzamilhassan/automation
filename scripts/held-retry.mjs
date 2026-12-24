#!/usr/bin/env node
// Every scheduler tick: press Redispatch for a documentary the deck fallback guard held today
// (docs/superpowers/specs/2026-12-24-held-video-retry.md). The rules live in lib/held-retry.mjs runHeldRetries:
// same UTC day, at most 2 retries, 90 min apart, one per hold, script still approved, providers not plainly refusing.
// The dispatch is the Review page's own (studio/lib/review-actions.mjs dispatchResumeRun → resume=<job id>), so the
// stored approved script renders with zero script-generation calls. No marker for today = no database or GitHub call.
// HELD_RETRY=off turns it off; DRY_RUN=1 only prints.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/** GitHub: the channel-autopilot runs created since `sinceIso` ({ ok, runs }), read-only. Never throws. */
export async function listRunsSince({ sinceIso, token, repo, fetchImpl = fetch }) {
  if (!token) return { ok: false, error: 'no GITHUB_TOKEN' };
  try {
    const created = encodeURIComponent(`>=${new Date(sinceIso).toISOString().replace(/\.\d{3}Z$/, 'Z')}`);
    const res = await fetchImpl(`https://api.github.com/repos/${repo}/actions/workflows/channel-autopilot.yml/runs?created=${created}&per_page=100`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'quarry-studio', 'X-GitHub-Api-Version': '2022-11-28' },
    });
    if (!res.ok) return { ok: false, error: `github ${res.status}` };
    const j = await res.json();
    return { ok: true, runs: (j.workflow_runs || []).map((r) => ({ display_title: r.display_title, created_at: r.created_at, status: r.status })) };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e).slice(0, 140) };
  }
}

async function main() {
  const { loadEnv } = await import('../lib/env.mjs');
  loadEnv();
  const { runHeldRetries, heldRetryDue, readProviderHealth } = await import('../lib/held-retry.mjs');
  const channels = JSON.parse(fs.readFileSync(path.join(ROOT, 'yt-mcp', 'studio-channels.json'), 'utf8')).channels || [];
  const slugs = channels.map((c) => c && c.slug).filter((s) => typeof s === 'string' && s);
  const stateOf = (slug) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'yt-mcp', 'state', `${slug}.json`), 'utf8')); } catch { return {}; } };
  const now = new Date();
  // HR9: nothing held today → stop before any import or connection
  const today = slugs.filter((s) => { const r = heldRetryDue(stateOf(s), now).reason; return r !== 'no_marker' && r !== 'not_today'; });
  if (!today.length) { console.log('[held-retry] no held video today — nothing to retry'); return 0; }
  const token = process.env.GH_DISPATCH_TOKEN || process.env.GITHUB_TOKEN || '';
  const repo = process.env.GITHUB_REPOSITORY || 'muzzamilhassan/automation';
  const { dispatchResumeRun } = await import('../studio/lib/review-actions.mjs');
  const { getScriptStore } = await import('../lib/script-store.mjs');
  let store = null;
  try { store = await getScriptStore(); } catch { store = null; }
  const query = async (text, params) => {
    const { db, dbReady } = await import('../studio/lib/db.mjs');
    if (!dbReady || !db) throw new Error('no database');
    return db.unsafe(text, params);
  };
  const out = await runHeldRetries({
    slugs: today,
    stateOf,
    now,
    env: process.env,
    dry: process.env.DRY_RUN === '1',
    log: console.log,
    health: () => readProviderHealth({ query }),
    runsSince: (sinceIso) => listRunsSince({ sinceIso, token, repo }),
    scriptFor: async (jobId) => (store && typeof store.latestApprovedForJob === 'function' ? store.latestApprovedForJob(jobId) : { ok: false, error: 'script store unavailable' }),
    dispatch: ({ slug, jobId }) => dispatchResumeRun({ slug, jobId, token, repo }),
  });
  console.log(`[held-retry] ${out.map((o) => `${o.slug}: ${o.action} (${o.reason})`).join('; ') || 'nothing due'}`);
  try { const { closeDb } = await import('../studio/lib/db.mjs'); await closeDb(); } catch { }
  return 0;
}

if (Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await main().catch((e) => { console.error(`[held-retry] ${String((e && e.message) || e).slice(0, 200)}`); return 1; }));
}
