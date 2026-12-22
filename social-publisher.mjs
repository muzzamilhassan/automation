// #132 — the social publisher worker.
//
// Claims due `publications` rows (atomic: FOR UPDATE SKIP LOCKED), hands each
// to an adapter, records one `publication_attempts` row and the outcome.
//
// Phase 1 (spec D6): shadow rows go to the dry-run adapter and end held/shadow.
// Phase 2 (spec D3, D5, D7, D8, D11; EARS S2-9, S2-13..S2-15):
//   - a row is real only when options.shadow === false; anything else is
//     shadow and NEVER reaches a platform adapter (S2-9);
//   - before a NEW post (no platform handle yet): the Page's switch must be on
//     (D3), the row must not be 3 days stale (D7) and the Page must not have
//     reached its daily limit (D7, UTC day) — waiting is not an attempt;
//   - outcome classes → statuses: retryable retries after 5 min, 30 min and
//     2 h, then fails (MAX_LIVE_TRIES); rate_limited defers without using an
//     attempt; terminal_media fails at once; auth marks the account
//     needs_relogin, holds its queued rows and raises ONE alert per account
//     (S2-15); a Disconnected account just holds (no alert);
//   - SOCIAL_V2 must be 'live' for a NEW real post: otherwise the row is held
//     'paused' (posts already at Meta still finish) and released again by the
//     first live run — one switch stops both enqueue and posting (review #2).
//
// Phase 3 (spec D1, D5, D7, D8, D10; EARS S3-5, S3-7, S3-9, S3-11):
//   - Instagram rows go to the Instagram adapter (live map), same switch,
//     stale and daily-limit rules (1 per account per UTC day);
//   - class quota (Instagram's own publishing limit) waits until 00:00 UTC
//     without using an attempt;
//   - Facebook rows are processed before Instagram rows in each run, so an
//     Instagram post never delays or blocks a Facebook one;
//   - `--probe-instagram` (rollout step B) only creates unpublished
//     containers to learn which key works — it never publishes.
//
// Run: node social-publisher.mjs [--limit N] | --probe-instagram
// CI:  .github/workflows/social-publish.yml
import { pathToFileURL } from 'node:url';
import dryrun from './lib/social/adapters/dryrun.mjs';
import { redactSecrets } from './lib/social/social-store.mjs';
import { LIVE_KINDS, socialMode } from './lib/social/enqueue.mjs';

// Default map: nothing real. main() wires the live Facebook adapter.
export const ADAPTERS = Object.freeze({ facebook: dryrun, instagram: dryrun, tiktok: dryrun });
// Phase 1 bound for dry-run (shadow) rows whose adapter crashes.
export const MAX_ATTEMPTS = 3;
// Phase 2 (spec D11): a real post is tried once, then retried after 5 min, 30 min and 2 h.
export const BACKOFF_MS = Object.freeze([5 * 60_000, 30 * 60_000, 2 * 3_600_000]);
export const MAX_LIVE_TRIES = BACKOFF_MS.length + 1;
export const STALE_MS = 3 * 86_400_000;
export const DAILY_LIMIT = Object.freeze({ facebook: 1, instagram: 1 });
const PLATFORM_NAME = { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok' };
const DAY_MS = 86_400_000;

const isShadow = (pub) => !(pub && pub.options && pub.options.shadow === false);
const utcDay = (d) => { const s = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); return [s, new Date(s.getTime() + DAY_MS)]; };

/**
 * Checks before a NEW real post. Returns null to go ahead, or an outcome
 * { phase, status, errorClass, detail, retryInMs?, attemptsDelta? }.
 */
async function preflight(pub, { store, now }) {
  if (!LIVE_KINDS.includes(pub.source_kind)) return { phase: 'prepare', status: 'held', errorClass: 'kind_not_published', detail: 'documentaries stay on YouTube' };
  const d = await store.destinationsWithAccounts(pub.channel_slug);
  if (!d.ok) return { phase: 'prepare', status: 'queued', errorClass: 'retryable', detail: 'could not read the Page switch', retryInMs: BACKOFF_MS[0], attemptsDelta: -1 };
  const dest = (d.destinations || []).find((x) => x.platform === pub.platform);
  if (!dest || dest.enabled !== true) return { phase: 'prepare', status: 'held', errorClass: 'switched_off', detail: `posting to ${pub.platform} is switched off for this channel` };
  const base = new Date(pub.scheduled_for || pub.created_at || now);
  if (now.getTime() - base.getTime() > STALE_MS) return { phase: 'prepare', status: 'cancelled', errorClass: 'stale_backlog', detail: 'not posted within 3 days of its time — skipped so a backlog never floods the Page' };
  const limit = DAILY_LIMIT[pub.platform];
  if (limit) {
    const [dayStart, dayEnd] = utcDay(now);
    const c = await store.countPostedOnDay({ platform: pub.platform, accountRef: pub.account_ref, dayStart, dayEnd, excludeId: pub.id });
    if (!c.ok) return { phase: 'prepare', status: 'queued', errorClass: 'retryable', detail: 'could not check today\'s posts', retryInMs: BACKOFF_MS[0], attemptsDelta: -1 };
    if (c.count >= limit) {
      // review #4: wait for the start of the next UTC day, so the backlog
      // (oldest first) takes the next slot instead of being overtaken daily.
      const who = pub.platform === 'facebook' ? 'this Page' : `this ${PLATFORM_NAME[pub.platform] || pub.platform} account`;
      return { phase: 'prepare', status: 'queued', errorClass: 'daily_limit', detail: `${who} already has ${c.count} Reel(s) today — next try ${dayEnd.toISOString()}`, nextAttemptAt: dayEnd, attemptsDelta: -1 };
    }
  }
  return null;
}

/** Adapter outcome (status or errorClass) → the row's next state. */
function resolve(outcome, pub, now, shadow) {
  if (outcome.status) {
    const nextAttemptAt = outcome.nextAttemptAt || (outcome.retryInMs ? new Date(now.getTime() + outcome.retryInMs) : null);
    return { ...outcome, nextAttemptAt };
  }
  const attempts = pub.attempts || 1;
  const maxTries = shadow ? MAX_ATTEMPTS : MAX_LIVE_TRIES;
  switch (outcome.errorClass) {
    case 'retryable':
    case 'adapter_error':
      if (attempts >= maxTries) return { ...outcome, status: 'failed', detail: `gave up after ${maxTries} attempts: ${outcome.detail || ''}` };
      return { ...outcome, status: 'queued', nextAttemptAt: new Date(now.getTime() + BACKOFF_MS[Math.min(attempts, BACKOFF_MS.length) - 1]) };
    case 'account_disconnected':
      return { ...outcome, status: 'held' };
    case 'rate_limited':
      return { ...outcome, status: 'queued', nextAttemptAt: new Date(now.getTime() + (outcome.retryInMs || 3_600_000)), attemptsDelta: -1 };
    case 'quota':
      // Phase 3 (S3-7): the platform's own daily publishing limit — next UTC day, no attempt used
      return { ...outcome, status: 'queued', nextAttemptAt: utcDay(now)[1], attemptsDelta: -1 };
    case 'auth':
      return { ...outcome, status: 'held' };
    case 'terminal_media':
    default:
      return { ...outcome, status: 'failed' };
  }
}

export async function runPublisher({ store, adapters = ADAPTERS, limit = 20, log = console.log, now = () => new Date(), alert = null, mode = 'off' } = {}) {
  const summary = { claimed: 0, processed: 0, failed: 0, byStatus: {} };
  if (!store) { log('[social-publisher] no database configured — nothing to do'); return { ok: false, error: 'db_unavailable', ...summary }; }
  const live = mode === 'live';
  if (live && typeof store.releaseHeld === 'function') {
    const rel = await store.releaseHeld({ classes: ['paused'] });
    if (rel.ok && rel.released) log(`[social-publisher] posting is live again: ${rel.released} paused post(s) back in the queue`);
  }
  const claim = await store.claimDue({ limit });
  if (!claim.ok) { log(`[social-publisher] claim failed (${claim.error}) — will retry next run`); return { ok: false, error: claim.error, ...summary }; }
  summary.claimed = claim.claimed.length;
  const brokenAccounts = new Set();
  // Phase 3 (S3-11): Facebook first, so an Instagram post never delays a Facebook one.
  const batch = [...claim.claimed.filter((p) => p.platform === 'facebook'), ...claim.claimed.filter((p) => p.platform !== 'facebook')];
  for (const pub of batch) {
    const at = now();
    const shadow = isShadow(pub);
    const adapter = shadow ? (adapters.dryrun || dryrun) : adapters[pub.platform];
    let outcome = null;
    if (!shadow && (!adapter || adapter === dryrun)) {
      outcome = { phase: 'prepare', status: 'held', errorClass: 'no_adapter', detail: `posting to ${pub.platform} is not built yet` };
    } else if (!shadow && pub.social_account_id && brokenAccounts.has(pub.social_account_id)) {
      outcome = { phase: 'prepare', errorClass: 'auth', detail: 'account needs reconnecting (found earlier in this run)' };
    } else if (!shadow && !pub.external_handle && !live) {
      outcome = { phase: 'prepare', status: 'held', errorClass: 'paused', detail: 'posting is paused (SOCIAL_V2 is not live) — it goes back in the queue when posting is live again' };
    } else if (!shadow && !pub.external_handle) {
      outcome = await preflight(pub, { store, now: at });
    } else if (!shadow && pub.external_handle && at.getTime() - new Date(pub.scheduled_for || pub.created_at || at).getTime() > STALE_MS) {
      // review #5: never re-check a stuck upload forever
      outcome = pub.platform === 'facebook'
        ? { phase: 'poll', errorClass: 'terminal_media', detail: 'Facebook never confirmed this Reel within 3 days — check the Page before retrying', externalHandle: pub.external_handle }
        : { phase: 'poll', errorClass: 'terminal_media', detail: `${PLATFORM_NAME[pub.platform] || pub.platform} never confirmed this Reel within 3 days — check the account before retrying`, externalHandle: pub.external_handle };
    }
    if (!outcome) {
      try {
        outcome = await adapter.process(pub);
      } catch (e) {
        // An adapter bug must not lose the row: back to the queue with a delay,
        // until MAX_ATTEMPTS — then it fails visibly instead of looping forever.
        outcome = { phase: shadow ? 'dryrun' : 'prepare', errorClass: 'adapter_error', detail: redactSecrets(e) };
      }
    }
    if (outcome && outcome.skip) {
      // review #10: another run owns this row (its upload handle is already saved) — leave it alone
      log(`[social-publisher] ${pub.platform} ${pub.source_video_id} → skipped (${outcome.detail || 'owned by another run'})`);
      continue;
    }
    const fin = resolve(outcome, pub, at, shadow);

    if (fin.errorClass === 'auth' && !shadow && pub.social_account_id) {
      if (!brokenAccounts.has(pub.social_account_id)) {
        brokenAccounts.add(pub.social_account_id);
        await store.setAccountStatus(pub.social_account_id, { status: 'needs_relogin', lastError: fin.detail || 'auth' });
        await store.holdAccountRows(pub.social_account_id, 'auth');
        if (typeof alert === 'function') {
          try {
            const ig = pub.platform === 'instagram';
            await alert({
              channel_id: pub.channel_slug,
              code: 'social_auth',
              severity: 'action_required',
              title: `${pub.platform === 'facebook' ? 'Facebook' : ig ? 'Instagram' : pub.platform} needs reconnecting`,
              explanation: ig
                ? 'Posting to this channel\'s Instagram account stopped: Meta no longer accepts the saved key. Queued posts are on hold — nothing is lost.'
                : `Posting to this channel's ${pub.platform} Page stopped: Meta no longer accepts the saved key. Queued posts are on hold — nothing is lost.`,
              recommended_action: 'Open the channel in Studio and click Reconnect Facebook on the Distribution card.',
              evidence: redactSecrets(fin.detail || '', 200),
            });
          } catch { /* an alert failure never stops the run */ }
        }
      }
    }

    await store.recordAttempt({
      publicationId: pub.id, attemptNo: pub.attempts || 1, phase: fin.phase || (shadow ? 'dryrun' : 'prepare'),
      httpStatus: fin.httpStatus || null, errorCode: fin.errorCode || null, errorClass: fin.errorClass || null, detail: fin.detail || null,
    });
    const done = await store.finishPublication(pub.id, {
      status: fin.status,
      lastErrorClass: fin.status === 'published' ? null : (fin.errorClass || null),
      lastError: fin.status === 'published' ? null : (fin.detail || null),
      externalHandle: fin.externalHandle || null,
      externalPostId: fin.externalPostId || null,
      permalink: fin.permalink || null,
      nextAttemptAt: fin.nextAttemptAt || null,
      attemptsDelta: fin.attemptsDelta || 0,
    });
    if (done.ok) summary.processed++; else summary.failed++;
    summary.byStatus[fin.status] = (summary.byStatus[fin.status] || 0) + 1;
    log(`[social-publisher] ${pub.platform} ${pub.source_video_id} → ${fin.status}${fin.errorClass ? ` (${fin.errorClass})` : ''}`);
  }
  log(`[social-publisher] done: claimed ${summary.claimed}, processed ${summary.processed}${summary.failed ? `, ${summary.failed} not recorded` : ''}`);
  return { ok: true, ...summary };
}

/** Owner decision 3: the "Made with AI" label follows the channel's YouTube setting. */
export function makeAiLabel({ resolveBrand, containsSyntheticMediaFor }) {
  const cache = new Map();
  return (pub) => {
    const slug = pub && pub.channel_slug;
    if (!cache.has(slug)) {
      let v = false;
      try { v = containsSyntheticMediaFor({ kit: resolveBrand(slug) || null }) === true; } catch { v = false; }
      cache.set(slug, v);
    }
    return cache.get(slug);
  };
}

/** The live adapter map for production runs (Phase 2: Facebook; Phase 3: Instagram). */
export async function liveAdapters(store) {
  const { makeFacebookAdapter } = await import('./lib/social/adapters/facebook.mjs');
  const { makeLoadMedia } = await import('./lib/social/media.mjs');
  const { decryptToken } = await import('./lib/social/social-vault.mjs');
  const getPageToken = async (pub) => {
    if (!pub.social_account_id) return { ok: false, errorClass: 'auth', detail: 'no Facebook account is linked to this Page' };
    const a = await store.getAccountToken(pub.social_account_id);
    if (!a.ok) return a.error === 'not_found' ? { ok: false, errorClass: 'auth', detail: 'the linked account was removed' } : { ok: false, errorClass: 'retryable', detail: 'could not read the account' };
    // review #8: a deliberate Disconnect is not a broken key — hold, no alert
    if (a.account.status === 'revoked') return { ok: false, errorClass: 'account_disconnected', detail: 'Facebook was disconnected in Studio' };
    if (a.account.status !== 'connected') return { ok: false, errorClass: 'auth', detail: `the account is ${a.account.status}` };
    const t = decryptToken(a.account.token_enc);
    if (!t || !t.access_token) return { ok: false, errorClass: 'auth', detail: 'the saved key could not be decrypted' };
    return { ok: true, token: t.access_token };
  };
  const { makeInstagramAdapter, checkInstagramReelSpec } = await import('./lib/social/adapters/instagram.mjs');
  const { makeInstagramKeyResolver } = await import('./lib/social/instagram-keys.mjs');
  const { resolveBrand } = await import('./lib/brand-resolve.mjs');
  const { containsSyntheticMediaFor } = await import('./lib/synthetic-media.mjs');
  return {
    ...ADAPTERS,
    facebook: makeFacebookAdapter({ getPageToken, loadMedia: makeLoadMedia({}), markUploading: (id, h) => store.markUploading(id, h) }),
    instagram: makeInstagramAdapter({
      getToken: makeInstagramKeyResolver({ store, decrypt: decryptToken }),
      loadMedia: makeLoadMedia({ check: checkInstagramReelSpec }),
      markUploading: (id, h, hash) => store.markUploading(id, h, hash),
      replaceHandle: (id, o, n, hash) => store.replaceHandle(id, o, n, hash),
      aiLabel: makeAiLabel({ resolveBrand, containsSyntheticMediaFor }),
    }),
  };
}

async function main() {
  const { loadEnv } = await import('./lib/env.mjs');
  loadEnv();
  const i = process.argv.indexOf('--limit');
  const limit = i > -1 ? Number(process.argv[i + 1]) || 20 : 20;
  const { getSocialStore } = await import('./lib/social/social-store.mjs');
  const store = await getSocialStore();
  if (process.argv.includes('--probe-instagram')) {
    // rollout step B: creates unpublished containers only — never posts
    if (!store) { console.log('[probe-instagram] no database configured'); process.exit(1); }
    const { decryptToken } = await import('./lib/social/social-vault.mjs');
    const { probeInstagram } = await import('./lib/social/instagram-keys.mjs');
    const p = await probeInstagram({ store, decrypt: decryptToken });
    try { const { closeDb } = await import('./studio/lib/db.mjs'); await closeDb(); } catch { }
    process.exit(p.ok ? 0 : 1);
  }
  const adapters = store ? await liveAdapters(store) : ADAPTERS;
  const alert = async (fields) => {
    const { emitWarning, getDefaultWarningsStore } = await import('./lib/warnings-store.mjs');
    const ws = await getDefaultWarningsStore();
    await emitWarning(ws || { openWarning: async () => ({ ok: false, error: 'warnings store unavailable' }) }, fields);
  };
  const r = await runPublisher({ store, adapters, limit, alert, mode: socialMode(process.env) });
  try { const { closeDb } = await import('./studio/lib/db.mjs'); await closeDb(); } catch { }
  process.exit(r.ok || r.error === 'db_unavailable' ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
