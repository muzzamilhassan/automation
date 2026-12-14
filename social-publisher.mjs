// #132 Phase 1 (spec D6; EARS S1-5, S1-6, S1-8) — the social publisher worker.
//
// Claims due `publications` rows (atomic: FOR UPDATE SKIP LOCKED), hands each
// to the adapter for its platform, records one `publication_attempts` row and
// the outcome. In Phase 1 EVERY platform maps to the dry-run adapter: nothing
// is posted anywhere; shadow rows end as held/shadow.
//
// Run: node social-publisher.mjs [--limit N]
// CI:  .github/workflows/social-publish.yml (workflow_dispatch only in Phase 1)
import { pathToFileURL } from 'node:url';
import dryrun from './lib/social/adapters/dryrun.mjs';
import { redactSecrets } from './lib/social/social-store.mjs';

// Phase 1: the adapter map is dry-run only (S1-5). Phase 2 adds 'facebook'.
export const ADAPTERS = Object.freeze({ facebook: dryrun, instagram: dryrun, tiktok: dryrun });
export const MAX_ATTEMPTS = 3;

export async function runPublisher({ store, adapters = ADAPTERS, limit = 20, log = console.log } = {}) {
  const summary = { claimed: 0, processed: 0, failed: 0, byStatus: {} };
  if (!store) { log('[social-publisher] no database configured — nothing to do'); return { ok: false, error: 'db_unavailable', ...summary }; }
  const claim = await store.claimDue({ limit });
  if (!claim.ok) { log(`[social-publisher] claim failed (${claim.error}) — will retry next run`); return { ok: false, error: claim.error, ...summary }; }
  summary.claimed = claim.claimed.length;
  for (const pub of claim.claimed) {
    const adapter = adapters[pub.platform] || dryrun;
    let outcome;
    try {
      outcome = await adapter.process(pub);
    } catch (e) {
      // An adapter bug must not lose the row: back to the queue with a delay,
      // until MAX_ATTEMPTS — then it fails visibly instead of looping forever.
      const exhausted = (pub.attempts || 1) >= MAX_ATTEMPTS;
      outcome = exhausted
        ? { phase: 'dryrun', status: 'failed', errorClass: 'adapter_error', detail: `gave up after ${MAX_ATTEMPTS} attempts: ${redactSecrets(e)}` }
        : { phase: 'dryrun', status: 'queued', errorClass: 'adapter_error', detail: redactSecrets(e), retryInMs: 30 * 60_000 };
    }
    await store.recordAttempt({ publicationId: pub.id, attemptNo: pub.attempts || 1, phase: outcome.phase || 'dryrun', errorClass: outcome.errorClass || null, detail: outcome.detail || null });
    const fin = await store.finishPublication(pub.id, {
      status: outcome.status,
      lastErrorClass: outcome.errorClass || null,
      lastError: outcome.status === 'published' ? null : (outcome.detail || null),
      externalHandle: outcome.externalHandle || null,
      externalPostId: outcome.externalPostId || null,
      permalink: outcome.permalink || null,
      nextAttemptAt: outcome.retryInMs ? new Date(Date.now() + outcome.retryInMs) : null,
    });
    if (fin.ok) summary.processed++; else summary.failed++;
    summary.byStatus[outcome.status] = (summary.byStatus[outcome.status] || 0) + 1;
    log(`[social-publisher] ${pub.platform} ${pub.source_video_id} → ${outcome.status}${outcome.errorClass ? ` (${outcome.errorClass})` : ''}`);
  }
  log(`[social-publisher] done: claimed ${summary.claimed}, processed ${summary.processed}${summary.failed ? `, ${summary.failed} not recorded` : ''}`);
  return { ok: true, ...summary };
}

async function main() {
  const { loadEnv } = await import('./lib/env.mjs');
  loadEnv();
  const i = process.argv.indexOf('--limit');
  const limit = i > -1 ? Number(process.argv[i + 1]) || 20 : 20;
  const { getSocialStore } = await import('./lib/social/social-store.mjs');
  const store = await getSocialStore();
  const r = await runPublisher({ store, limit });
  try { const { closeDb } = await import('./studio/lib/db.mjs'); await closeDb(); } catch { }
  process.exit(r.ok || r.error === 'db_unavailable' ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
