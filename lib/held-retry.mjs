// Held video: automatic same-day retry (docs/superpowers/specs/2026-12-24-held-video-retry.md HR1–HR10).
// The deck fallback guard holds a documentary whose plan is mostly title cards (an AI provider outage). This module:
//   - maps that hold to its own exit code (HR1) so channel-pipeline can tell it from a crash without reading logs;
//   - keeps the channel-state marker docHeld = { date, count, at, jobId } (HR2/HR3);
//   - decides, on each scheduler tick, whether to press Redispatch for it (HR5–HR7, HR9, HR10).
// Pure functions + injected I/O only; scripts/held-retry.mjs wires the real store, ledger and GitHub.
import { DECK_FALLBACK_CODE } from './fallback-guard.mjs';
import { DEFAULT_BUSY_FAILS } from './story-plan-shadow.mjs';

export const DECK_HELD_EXIT_CODE = 75; // sysexits EX_TEMPFAIL: "temporary failure, try again later"
export const HELD_RETRY_MAX_HOLDS = 3; // the original attempt + at most 2 retries a day
export const HELD_RETRY_SPACING_MIN = 90;
export const REFUSE_WINDOW_MIN = 30;
export const READ_TIMEOUT_MS = 3000;

const MIN = 60_000;
const dayOf = (d) => new Date(d).toISOString().slice(0, 10);

/** HR1: exit 75 when the error is the deck fallback guard's hold; anything else returns (the caller rethrows). */
export function exitIfHeld(e, exit = (c) => process.exit(c)) {
  if (e && e.code === DECK_FALLBACK_CODE) exit(DECK_HELD_EXIT_CODE);
}

/**
 * HR2/HR3: the channel state after one doc-lane attempt. ep = runChild's { ok, status }; jobId = the stored approved
 * script's job id (PIPELINE_RESUME_JOB_ID) or ''. Returns { state, changed, event, count, gaveUp, nextAt }:
 *   held           exit 75 with a stored script — the marker is set / counted (a new day starts again at 1);
 *   held_no_script exit 75 without one (same-run doc) — nothing to re-render without new AI calls, no marker;
 *   cleared        any other outcome while a marker existed — removed (only a hold is ever retried);
 *   unchanged      any other outcome, no marker — the state object's content is untouched.
 */
export function heldOutcome(st, { today, now = new Date(), ep, jobId = '' } = {}) {
  const prev = st && typeof st === 'object' ? st : {};
  const isHeld = !!ep && !ep.ok && ep.status === DECK_HELD_EXIT_CODE;
  const job = String(jobId || '').trim();
  if (isHeld && job) {
    const p = prev.docHeld;
    const count = p && p.date === today ? (Number(p.count) || 1) + 1 : 1;
    const atIso = new Date(now).toISOString();
    const gaveUp = count >= HELD_RETRY_MAX_HOLDS;
    return {
      state: { ...prev, docHeld: { date: today, count, at: atIso, jobId: job } },
      changed: true, event: 'held', count, gaveUp,
      nextAt: gaveUp ? null : new Date(new Date(now).getTime() + HELD_RETRY_SPACING_MIN * MIN).toISOString(),
    };
  }
  if (prev.docHeld !== undefined) {
    const out = { ...prev };
    delete out.docHeld;
    return { state: out, changed: true, event: 'cleared', count: 0, gaveUp: false, nextAt: null };
  }
  return { state: prev, changed: false, event: isHeld ? 'held_no_script' : 'unchanged', count: 0, gaveUp: false, nextAt: null };
}

/** HR5 (pure part): is a retry due for this channel state at `now`? { due, reason, jobId, count, at, nextAt }. */
export function heldRetryDue(st, now = new Date()) {
  const m = st && st.docHeld;
  if (!m || typeof m !== 'object') return { due: false, reason: 'no_marker' };
  if (m.date !== dayOf(now)) return { due: false, reason: 'not_today' };
  const atMs = Date.parse(m.at);
  const jobId = String(m.jobId || '').trim();
  if (!Number.isFinite(atMs) || !jobId) return { due: false, reason: 'bad_marker' };
  const count = Number(m.count) || 1;
  const nextAt = new Date(atMs + HELD_RETRY_SPACING_MIN * MIN).toISOString();
  const base = { jobId, count, at: new Date(atMs).toISOString(), nextAt };
  if (count >= HELD_RETRY_MAX_HOLDS) return { due: false, reason: 'cap_reached', ...base, nextAt: null };
  if (new Date(now).getTime() < atMs + HELD_RETRY_SPACING_MIN * MIN) return { due: false, reason: 'too_soon', ...base };
  return { due: true, reason: 'due', ...base };
}

/** HR7: the providers are plainly still refusing (the M3 busy rule, or nothing but refusals in the last 30 min). */
export function providersRefusing(h) {
  if (!h || !h.readable) return false;
  return (Number(h.recent_fails) || 0) >= DEFAULT_BUSY_FAILS
    || ((Number(h.refused_window) || 0) >= DEFAULT_BUSY_FAILS && (Number(h.ok_window) || 0) === 0);
}

function withTimeout(p, ms) {
  let t;
  return Promise.race([Promise.resolve(p), new Promise((_, rej) => { t = setTimeout(() => rej(new Error('read timed out')), ms); })]).finally(() => clearTimeout(t));
}

/** HR7: one read-only usage_events query (no AI call). Unreadable = { readable: false } (never blocks a retry). */
export async function readProviderHealth({ query, timeoutMs = READ_TIMEOUT_MS } = {}) {
  try {
    if (typeof query !== 'function') throw new Error('no database');
    const rows = await withTimeout(query(
      `SELECT count(*) FILTER (WHERE NOT ok AND error_class IN ('http_error', 'timeout') AND created_at > now() - interval '2 minutes') AS recent_fails,
              count(*) FILTER (WHERE NOT ok AND error_class IN ('http_error', 'timeout')) AS refused_window,
              count(*) FILTER (WHERE ok) AS ok_window
         FROM usage_events WHERE capability = 'script-gen' AND created_at > now() - interval '${REFUSE_WINDOW_MIN} minutes'`, []), timeoutMs);
    const r = (rows && rows[0]) || {};
    return { readable: true, recent_fails: Number(r.recent_fails) || 0, refused_window: Number(r.refused_window) || 0, ok_window: Number(r.ok_window) || 0 };
  } catch (e) {
    return { readable: false, error: String((e && e.message) || e).slice(0, 160) };
  }
}

/**
 * HR5–HR10: one scheduler tick. Injected: slugs, stateOf(slug), health(), runsSince(iso) → { ok, runs[] },
 * scriptFor(jobId) → { ok, script }, dispatch({ slug, jobId }) → { ok, error? }. Returns one entry per channel with a
 * marker dated today: { slug, action: dispatched|skipped|failed|dry_run, reason, jobId? }. No marker today = no entry and
 * no call of any kind (HR9).
 */
export async function runHeldRetries({ slugs = [], stateOf, now = new Date(), health, runsSince, scriptFor, dispatch, env = {}, dry = false, log = () => {} } = {}) {
  if (String((env && env.HELD_RETRY) || '').trim().toLowerCase() === 'off') {
    log('[held-retry] off (HELD_RETRY=off) — nothing retried');
    return [{ slug: '*', action: 'off', reason: 'HELD_RETRY=off' }];
  }
  const out = [];
  let pressure = null; // read once per tick, only when a retry is otherwise due
  for (const slug of slugs) {
    let st = null;
    try { st = stateOf(slug); } catch { st = null; }
    const d = heldRetryDue(st, now);
    if (d.reason === 'no_marker' || d.reason === 'not_today') continue;
    const skip = (reason) => { out.push({ slug, action: 'skipped', reason, ...(d.jobId ? { jobId: d.jobId } : {}) }); log(`[held-retry] ${slug}: no retry — ${reason}`); };
    if (!d.due) { skip(d.reason === 'too_soon' ? `too_soon` : d.reason); continue; }
    // one retry per hold: any single-channel run created since the hold (our retry, a Redispatch) is that hold's retry
    const runs = await runsSince(d.at).catch((e) => ({ ok: false, error: String(e && e.message || e) }));
    if (!runs || !runs.ok) { skip('runs_unreadable'); continue; }
    if ((runs.runs || []).some((r) => String(r.display_title || '').startsWith(`${slug} ·`) && Date.parse(r.created_at) >= Date.parse(d.at))) { skip('retry_already_started'); continue; }
    const sc = await scriptFor(d.jobId).catch(() => null);
    const s = sc && sc.ok ? sc.script : null;
    if (!s || s.status !== 'approved' || s.video_id) { skip('script_not_approved'); continue; }
    if (pressure === null) pressure = await health().catch(() => ({ readable: false }));
    if (providersRefusing(pressure)) { skip('providers_refusing'); continue; }
    const label = `retry ${d.count} of ${HELD_RETRY_MAX_HOLDS - 1}`;
    if (dry) { out.push({ slug, action: 'dry_run', reason: `would dispatch ${label}`, jobId: d.jobId }); log(`[held-retry] ${slug}: DRY RUN — would dispatch ${label} (resume ${d.jobId})`); continue; }
    const r = await dispatch({ slug, jobId: d.jobId }).catch((e) => ({ ok: false, error: String(e && e.message || e) }));
    if (r && r.ok) { out.push({ slug, action: 'dispatched', reason: label, jobId: d.jobId }); log(`[held-retry] ${slug}: ${label} dispatched — the approved script renders again (resume ${d.jobId}, zero script calls)`); }
    else { out.push({ slug, action: 'failed', reason: (r && r.error) || 'dispatch failed', jobId: d.jobId }); log(`[held-retry] ${slug}: dispatch FAILED (${(r && r.error) || 'unknown'}) — the next tick tries again`); }
  }
  return out;
}
