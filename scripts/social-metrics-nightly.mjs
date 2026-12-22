#!/usr/bin/env node
// #132 Phase 4 — nightly Reel stats for Facebook and Instagram (spec D1, D2, D4–D7;
// EARS S4-1..S4-3, S4-6..S4-11).
//
//   node scripts/social-metrics-nightly.mjs        (runs only while SOCIAL_METRICS=on)
//
// Runs as its own job in analytics-nightly.yml (05:17 UTC), separate from the
// YouTube snapshots job (S4-12). It must run on GitHub: only GitHub's
// MASTER_KEY decrypts the saved Page keys; a laptop run records
// token_unreadable and changes nothing else (S4-9).
//
// STRICTLY READ-ONLY towards posting (S4-8): it reads social_accounts through
// listAccounts/getAccountToken only, never changes an account's status, never
// holds/releases/edits a publication, never sends an alert. It writes only its
// own tables (social_metrics, social_insights_probe).
//
// The repo and its workflow logs are public (S4-11): the log shows totals only —
// never a key, a raw Meta answer, or any Reel's numbers.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  metricsFor, insightsUrl, mediaFieldsUrl, parseInsights, parseMediaFields, classifyGraphError, usageOver,
  ageDays, isDue, isoDay, hasInsightsScope, WEEKLY_UNTIL_DAY,
} from '../lib/social/metrics.mjs';
import { redactSecrets } from '../lib/social/social-store.mjs';

const PACE_MS = 1000; // D7: one call at a time, about 1 per second
const STOP_PROBE = { permission: 'needs_permission', token_invalid: 'token_invalid', throttle: 'rate_limited' };
const DETAIL = {
  needs_permission: 'Meta refused the stats permission — reconnect Facebook',
  token_invalid: 'the saved key is no longer valid — reconnect Facebook',
  rate_limited: 'Meta asked us to slow down — tomorrow carries on',
  token_unreadable: "this computer can't read the saved keys",
  error: 'Meta did not answer — tomorrow carries on',
};

/**
 * deps: { env, metricsStore, socialStore, decrypt(enc) -> {access_token}|null,
 *         fetch, sleep(ms), log(line), now() -> Date, paceMs }
 * → { ok, skipped?, read, skippedReels, errors, accounts: {outcome: n} }
 */
export async function runSocialMetrics({ env = {}, metricsStore, socialStore, decrypt, fetch: fetchFn = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), log = console.log, now = () => new Date(), paceMs = PACE_MS } = {}) {
  if (String(env.SOCIAL_METRICS || '').trim() !== 'on') {
    log('[social-metrics] SOCIAL_METRICS is not "on" — nothing read');
    return { ok: true, skipped: 'off' };
  }
  if (!metricsStore || !socialStore) {
    log('[social-metrics] database unavailable — nothing read');
    return { ok: false, error: 'db_unavailable' };
  }
  const at = now();
  const today = isoDay(at);
  const summary = { ok: true, read: 0, skipped: 0, errors: 0, accounts: {} };
  const countAccount = (o) => { summary.accounts[o] = (summary.accounts[o] || 0) + 1; };

  const acc = await socialStore.listAccounts();
  if (!acc.ok) {
    log('[social-metrics] could not read the connected accounts — nothing read');
    return { ok: false, error: 'accounts_unavailable' };
  }
  const accounts = acc.accounts || [];
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const userKeyRow = accounts
    .filter((a) => a.platform === 'facebook' && a.account_type === 'user' && a.status !== 'revoked')
    .sort((a, b) => new Date(b.connected_at || 0) - new Date(a.connected_at || 0))[0] || null;

  const due = await metricsStore.dueReels({ since: new Date(at.getTime() - (WEEKLY_UNTIL_DAY + 1) * 86_400_000) });
  if (!due.ok) {
    log('[social-metrics] could not read the posted Reels — nothing read');
    return { ok: false, error: 'reels_unavailable' };
  }
  const reelsByAccount = new Map();
  for (const r of due.reels || []) {
    const age = ageDays(r.published_at, today);
    if (!isDue(age, today)) continue;
    if (!r.social_account_id || !byId.has(r.social_account_id)) { summary.skipped++; continue; }
    if (!reelsByAccount.has(r.social_account_id)) reelsByAccount.set(r.social_account_id, []);
    reelsByAccount.get(r.social_account_id).push({ ...r, age });
  }

  let calls = 0;
  const get = async (url) => {
    if (calls++ > 0) await sleep(paceMs);
    let res;
    try {
      res = await fetchFn(url, { method: 'GET' });
    } catch (networkError) {
      return { ok: false, ...classifyGraphError({ networkError }) };
    }
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    const over = usageOver(res.headers);
    if (res.ok && !(body && body.error)) return { ok: true, body, over };
    return { ok: false, over, ...classifyGraphError({ httpStatus: res.status, body }) };
  };
  const getWithRetry = async (url) => {
    const r = await get(url);
    return !r.ok && r.kind === 'retry' ? get(url) : r;
  };

  const skip = { facebook: new Set(), instagram: new Set() }; // S4-3: rejected metrics, for the rest of the run
  const probe = (a, outcome, detail = DETAIL[outcome] || null) => metricsStore.recordProbe({ socialAccountId: a.id, platform: a.platform, outcome, detail });

  /** S4-3: the full call was refused for an unknown metric → one metric at a time. */
  async function readOneByOne(platform, id, token) {
    const metrics = {};
    const unavailable = [];
    for (const m of metricsFor(platform, [...skip[platform]])) {
      const r = await getWithRetry(insightsUrl(platform, id, [m], token));
      if (r.ok) Object.assign(metrics, parseInsights(r.body));
      else if (r.kind === 'unknown_metric') { skip[platform].add(m); unavailable.push(m); }
      else if (r.kind === 'throttle' || r.kind === 'permission' || r.kind === 'token_invalid') return { ok: false, kind: r.kind };
      if (r.over) return { ok: true, metrics, unavailable, over: true };
    }
    return { ok: true, metrics, unavailable };
  }

  async function readReel(a, reel, token, insights) {
    if (!insights) {
      const r = await getWithRetry(mediaFieldsUrl(reel.external_post_id, token));
      return r.ok ? { ok: true, metrics: parseMediaFields(r.body), unavailable: [], over: r.over, mediaOnly: true } : r;
    }
    const platform = a.platform;
    const r = await getWithRetry(insightsUrl(platform, reel.external_post_id, metricsFor(platform, [...skip[platform]]), token));
    if (r.ok) return { ok: true, metrics: parseInsights(r.body), unavailable: [], over: r.over };
    if (r.kind === 'unknown_metric') return readOneByOne(platform, reel.external_post_id, token);
    return r;
  }

  /** D5: the keys to try, in order. Facebook: the Page key. Instagram: the parent Page key, then the user key. */
  async function keysFor(a) {
    const ids = a.platform === 'facebook' ? [a.id] : [a.parent_account_id, userKeyRow && userKeyRow.id].filter(Boolean);
    const keys = [];
    let stored = 0;
    for (const id of ids) {
      const t = await socialStore.getAccountToken(id);
      if (!t.ok || !t.account || !t.account.token_enc || t.account.status === 'revoked') continue;
      stored++;
      const k = decrypt(t.account.token_enc);
      if (k && k.access_token) keys.push({ name: id === a.id || id === a.parent_account_id ? 'page' : 'user', token: k.access_token });
    }
    return { keys, stored };
  }

  const targets = accounts.filter((a) => (a.platform === 'facebook' && a.account_type === 'page') || a.platform === 'instagram');
  for (const a of targets) {
    const reels = reelsByAccount.get(a.id) || [];
    const insights = hasInsightsScope(a.platform, a.scopes);
    // S4-7 / D6: no insights scope → no insights call. Instagram still reads likes/comments from the media fields.
    if (!insights) {
      await probe(a, 'needs_permission', `the ${a.platform === 'facebook' ? 'read_insights' : 'instagram_manage_insights'} permission is not granted yet — reconnect Facebook`);
      countAccount('needs_permission');
      if (a.platform !== 'instagram' || !reels.length) { summary.skipped += reels.length; continue; }
    }
    if (!reels.length) continue;
    if (a.status === 'revoked') { await probe(a, 'token_invalid', 'Facebook was disconnected in Studio'); countAccount('token_invalid'); summary.skipped += reels.length; continue; }

    const { keys, stored } = await keysFor(a);
    if (!keys.length) {
      const outcome = stored ? 'token_unreadable' : 'token_invalid';
      await probe(a, outcome, stored ? DETAIL.token_unreadable : 'no saved key for this account — reconnect Facebook');
      countAccount(outcome);
      summary.skipped += reels.length;
      continue; // S4-9: the next account carries on
    }

    let keyIx = 0;
    let locked = false;
    let stop = null;
    let readHere = 0;
    let errorsHere = 0;
    const pendingGone = [];
    for (let i = 0; i < reels.length; i++) {
      const reel = reels[i];
      let r;
      for (keyIx = locked ? keyIx : 0; ; keyIx++) {
        r = await readReel(a, reel, keys[keyIx].token, insights);
        const tryNext = !r.ok && ['permission', 'token_invalid', 'gone'].includes(r.kind) && !locked && keyIx + 1 < keys.length;
        if (!tryNext) break;
      }
      if (r.ok) {
        locked = true;
        readHere++;
        const metrics = r.metrics || {};
        const empty = !Object.keys(metrics).length;
        const unavailable = [...new Set([...r.unavailable, ...(insights ? [...skip[a.platform]] : [])])];
        const outcome = empty ? 'empty' : unavailable.length || r.mediaOnly ? 'partial' : 'ok';
        const w = await metricsStore.upsertReading({ publicationId: reel.id, capturedOn: today, platform: a.platform, channelSlug: reel.channel_slug, ageDays: reel.age, metrics, unavailable, outcome });
        if (w.ok) summary.read++; else summary.errors++;
        if (r.over) { stop = 'usage'; summary.skipped += reels.length - i - 1; break; }
        continue;
      }
      if (r.kind === 'gone') { pendingGone.push(reel); continue; }
      if (STOP_PROBE[r.kind]) { stop = STOP_PROBE[r.kind]; summary.skipped += reels.length - i; break; }
      errorsHere++;
      summary.errors++;
    }
    // D2 / S4-6: "does not exist" counts as removed only once this key has read another Reel tonight
    // (Meta's 100/33 also means "missing permissions"); otherwise the Reel waits for tomorrow.
    for (const reel of pendingGone) {
      if (!locked) { summary.skipped++; continue; }
      const w = await metricsStore.upsertReading({ publicationId: reel.id, capturedOn: today, platform: a.platform, channelSlug: reel.channel_slug, ageDays: reel.age, metrics: {}, unavailable: [], outcome: 'gone' });
      if (w.ok) summary.read++; else summary.errors++;
    }
    if (!insights) continue; // its probe (needs_permission) is already written
    if (stop && stop !== 'usage') { await probe(a, stop); countAccount(stop); } else if (readHere) { await probe(a, 'ok', `key=${keys[keyIx].name}`); countAccount('ok'); } else if (errorsHere) { await probe(a, 'error'); countAccount('error'); }
  }

  const pr = await metricsStore.prune({ today });
  const accountLine = Object.entries(summary.accounts).map(([k, n]) => `${n} ${k}`).join(', ') || 'none checked';
  log(`[social-metrics] ${today}: ${summary.read} Reels read, ${summary.skipped} skipped, ${summary.errors} errors · accounts: ${accountLine}${pr && pr.ok && pr.pruned ? ` · ${pr.pruned} old readings pruned` : ''}`);
  return summary;
}

async function main() {
  const { loadEnv } = await import('../lib/env.mjs');
  loadEnv();
  if (String(process.env.SOCIAL_METRICS || '').trim() !== 'on') {
    console.log('[social-metrics] SOCIAL_METRICS is not "on" — nothing read');
    return 0;
  }
  if (!process.env.DATABASE_URL) { console.error('[social-metrics] DATABASE_URL not set'); return 1; }
  const { getSocialMetricsStore } = await import('../lib/social/social-metrics-store.mjs');
  const { getSocialStore } = await import('../lib/social/social-store.mjs');
  const { decryptToken } = await import('../lib/social/social-vault.mjs');
  const metricsStore = await getSocialMetricsStore();
  const socialStore = await getSocialStore();
  const r = await runSocialMetrics({ env: process.env, metricsStore, socialStore, decrypt: decryptToken });
  try { const { closeDb } = await import('../studio/lib/db.mjs'); await closeDb(); } catch { /* already closed */ }
  return r.ok ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().then((c) => process.exit(c), (e) => { console.error(`[social-metrics] failed: ${redactSecrets(e, 120)}`); process.exit(1); });
}
