// #132 public service S7 (spec D6, D8, D10, D12; EARS SVC-19, SVC-24,
// SVC-26, SVC-29, SVC-31, SVC-32, SVC-39) — what the publisher does for a
// CREATOR row (publications.origin = 'svc') before and after S6's TikTok
// adapter. social-publisher.mjs calls these only for svc rows; the owner's
// pipeline rows (origin 'pipeline', every Facebook/Instagram row) never
// reach this module (SVC-35).
//
//   svcConfig(env)        the switches and keys, read once per run (never logged)
//   svcGate(pub, ctx)     SVC_PUBLISH / keys / in-flight checks, then svcPreflight
//   svcPreflight(pub, …)  creator active, account connected and theirs,
//                         consent, 24 h lateness, daily limit per account
//   svcOutcome(o)         TikTok-only outcome classes → the publisher's states
//   makeSvcPublishDb(…)   the few svc statements the publisher needs
//                         (creator status, release paused, free the blob)
//   makeTikTokLoadMedia   S4's loader with TikTok's media rule; returns the
//                         probed duration for the adapter's length re-check
//
// Logs are PUBLIC (public repo): a creator row is named only by the first 8
// characters of its publication id (svcLogLine). Nothing here logs a value.
import { makeLoadMedia, deleteSvcBlob } from './media.mjs';

export const SVC_LATE_MS = 24 * 3_600_000;
export const SVC_DAILY_LIMIT_DEFAULT = 5;
export const SVC_WAIT_MS = 5 * 60_000;
export const SVC_CONFIG_WAIT_MS = 3_600_000;
export const SVC_STALE_HANDLE_MS = 3 * 86_400_000;
export const SVC_PLATFORMS = Object.freeze(['tiktok']);
export const PAUSED_TEXT = 'creator posting is paused (SVC_PUBLISH is off or TikTok is not set up) — it goes back in the queue when posting is on again';
export const TOO_LATE_TEXT = 'not posted within 24 h of the chosen time';
const MEDIA_FREE = ['draft', 'published', 'failed', 'cancelled'];
const DAY_MS = 86_400_000;

const on = (v) => String(v ?? '').trim().toLowerCase() === 'on';

/** The svc switches for one run. `live` = new creator posts may go out. */
export function svcConfig(env = process.env) {
  const clientKey = String(env.SVC_TIKTOK_CLIENT_KEY ?? '').trim();
  const clientSecret = String(env.SVC_TIKTOK_CLIENT_SECRET ?? '').trim();
  const publish = on(env.SVC_PUBLISH);
  const keys = Boolean(clientKey && clientSecret);
  const blob = /^vercel_blob_rw_[A-Za-z0-9]+_\S+$/.test(String(env.SVC_BLOB_READ_WRITE_TOKEN ?? '').trim());
  const n = Number(env.SVC_DAILY_LIMIT_TIKTOK);
  const dailyLimit = Number.isInteger(n) && n >= 1 && n <= 50 ? n : SVC_DAILY_LIMIT_DEFAULT;
  return { publish, keys, blob, clientKey, clientSecret, audited: on(env.SVC_TIKTOK_AUDITED), dailyLimit, live: publish && keys && blob };
}

export const isSvcRow = (pub) => Boolean(pub && pub.origin === 'svc');
export const svcId = (pub) => String((pub && pub.id) || '').replace(/[^0-9a-f]/gi, '').slice(0, 8);
/** SVC-32: the ONLY public log line for a creator row. */
export const svcLogLine = (pub, status) => `[social-publisher] svc ${svcId(pub)} → ${status}`;

const utcDayEnd = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + DAY_MS);
const wait = (detail) => ({ phase: 'prepare', status: 'queued', errorClass: 'retryable', detail, retryInMs: SVC_WAIT_MS, attemptsDelta: -1 });
const paused = () => ({ phase: 'prepare', status: 'held', errorClass: 'paused', detail: PAUSED_TEXT, attemptsDelta: -1 });

/**
 * Checks before a NEW creator post (no TikTok handle yet). The creator_info
 * re-check (D7) runs inside S6's adapter, right before init.
 * → null (go ahead) or an outcome with an explicit status.
 */
export async function svcPreflight(pub, { store, svc, now }) {
  if (!SVC_PLATFORMS.includes(pub.platform)) return { phase: 'prepare', status: 'failed', errorClass: 'platform_not_supported', detail: 'creators post to TikTok only' };
  const c = await svc.db.creatorStatus(pub.creator_id);
  if (!c.ok) return wait('could not check the creator account');
  if (c.status === 'suspended') return { phase: 'prepare', status: 'held', errorClass: 'creator_suspended', detail: 'the creator account is suspended — held until it is reactivated' };
  if (c.status === 'waitlisted') return { phase: 'prepare', status: 'held', errorClass: 'creator_not_active', detail: 'the creator account is not active' };
  if (c.status !== 'active') return { phase: 'prepare', status: 'cancelled', errorClass: 'creator_not_active', detail: 'the creator account is gone or being deleted' };
  if (!pub.social_account_id) return { phase: 'prepare', status: 'cancelled', errorClass: 'account_disconnected', detail: 'no TikTok account is linked to this post' };
  const a = await store.getAccount(pub.social_account_id);
  if (!a.ok) {
    return a.error === 'not_found'
      ? { phase: 'prepare', status: 'cancelled', errorClass: 'account_disconnected', detail: 'the TikTok account was disconnected' }
      : wait('could not read the TikTok account');
  }
  const acc = a.account;
  // D4: the publisher refuses a row whose creator differs from its account's
  if (!acc.creator_id || acc.creator_id !== pub.creator_id || acc.platform !== pub.platform) {
    return { phase: 'prepare', status: 'failed', errorClass: 'tenant_mismatch', detail: 'this post does not belong to the account it names — not posted' };
  }
  if (acc.status === 'revoked' || acc.status === 'disabled') return { phase: 'prepare', status: 'held', errorClass: 'account_disconnected', detail: 'TikTok was disconnected' };
  if (acc.status !== 'connected') return { phase: 'prepare', status: 'held', errorClass: 'auth', detail: 'TikTok needs reconnecting' };
  if (!pub.consented_at) return { phase: 'prepare', status: 'awaiting_confirm', errorClass: 'consent_required', detail: 'nothing was sent: open the post and confirm it', attemptsDelta: -1 };
  const base = new Date(pub.scheduled_for || pub.consented_at || pub.created_at || now);
  if (now.getTime() - base.getTime() > SVC_LATE_MS) return { phase: 'prepare', status: 'failed', errorClass: 'too_late', detail: TOO_LATE_TEXT };
  const dayEnd = utcDayEnd(now);
  const cnt = await store.countPostedOnDay({ platform: pub.platform, accountRef: pub.account_ref, dayStart: new Date(dayEnd.getTime() - DAY_MS), dayEnd, excludeId: pub.id });
  if (!cnt.ok) return wait('could not check today\'s posts');
  if (cnt.count >= svc.dailyLimit) {
    return { phase: 'prepare', status: 'queued', errorClass: 'daily_limit', detail: `this TikTok account already has ${cnt.count} post(s) today — next try ${dayEnd.toISOString()}`, nextAttemptAt: dayEnd, attemptsDelta: -1 };
  }
  return null;
}

/**
 * Everything the publisher checks for a creator row before the adapter.
 * ctx: { store, svc (null = no svc wiring), adapter, dryrun, now, brokenAccounts }
 */
export async function svcGate(pub, { store, svc, adapter, dryrun, now, brokenAccounts }) {
  const hasAdapter = Boolean(adapter) && adapter !== dryrun;
  if (pub.external_handle) {
    // already at TikTok: keep checking it (posts in flight finish even while paused)
    if (!svc || !svc.keys || !hasAdapter) return { phase: 'poll', status: 'processing', errorClass: 'not_configured', detail: 'TikTok is not set up for the publisher — checking again later', retryInMs: SVC_CONFIG_WAIT_MS, externalHandle: pub.external_handle };
    if (now.getTime() - new Date(pub.scheduled_for || pub.created_at || now).getTime() > SVC_STALE_HANDLE_MS) {
      return { phase: 'poll', errorClass: 'terminal_media', detail: 'TikTok never confirmed this post within 3 days — check the TikTok profile before posting again', externalHandle: pub.external_handle };
    }
    return null;
  }
  if (!svc || !svc.live || !svc.db || !hasAdapter) return paused();
  if (pub.social_account_id && brokenAccounts && brokenAccounts.has(pub.social_account_id)) return { phase: 'prepare', status: 'held', errorClass: 'auth', detail: 'TikTok needs reconnecting (found earlier in this run)' };
  return svcPreflight(pub, { store, svc, now });
}

/**
 * S9 (D4, D9; SVC-34): the extra checks for the OWNER's pipeline TikTok row
 * (origin 'pipeline', platform 'tiktok'), run inside the pipeline preflight
 * after the channel switch and the 3-day rule. Only the owner's tap in the
 * composer gives consent; and the linked account must still belong to the
 * creator the row was written for (the operator). Facebook/Instagram rows
 * never reach this. → null (go ahead) or an outcome with an explicit status.
 */
export async function pipelineTikTokCheck(pub, { store }) {
  if (!pub.consented_at) return { phase: 'prepare', status: 'awaiting_confirm', errorClass: 'consent_required', detail: 'nothing was sent: open the post in Quarry Studio and confirm it', attemptsDelta: -1 };
  if (!pub.social_account_id) return { phase: 'prepare', status: 'held', errorClass: 'account_disconnected', detail: 'no TikTok account is linked to this post' };
  const a = await store.getAccount(pub.social_account_id);
  if (!a.ok) {
    return a.error === 'not_found'
      ? { phase: 'prepare', status: 'cancelled', errorClass: 'account_disconnected', detail: 'the TikTok account was disconnected' }
      : wait('could not read the TikTok account');
  }
  const acc = a.account;
  if (!acc.creator_id || acc.creator_id !== pub.creator_id || acc.platform !== 'tiktok') {
    return { phase: 'prepare', status: 'failed', errorClass: 'tenant_mismatch', detail: 'this post does not belong to the account it names — not posted' };
  }
  return null;
}

/** TikTok-only outcome classes (S6) → the publisher's states. Other classes pass through. */
export function svcOutcome(o) {
  if (!o || o.skip) return o;
  if (o.status === 'awaiting_confirm') return { ...o, attemptsDelta: -1 };
  if (o.status) return o;
  switch (o.errorClass) {
    case 'settings_changed':
      return { ...o, status: 'awaiting_confirm', attemptsDelta: -1 };
    case 'config':
      // our own app keys are missing or refused: not the creator's fault — wait, no attempt used
      return { ...o, status: o.externalHandle ? 'processing' : 'queued', retryInMs: SVC_CONFIG_WAIT_MS, attemptsDelta: o.externalHandle ? 0 : -1 };
    case 'account_blocked':
    case 'terminal_content':
    case 'terminal_config':
    case 'tenant_mismatch':
      return { ...o, status: 'failed' };
    default:
      return o;
  }
}

/**
 * The publisher's own svc statements. deps: { dbClient, mediaStore
 * (svc-store-media: markBlobDeleted, markMediaRejected), deleteBlob }.
 * Never throws; never logs.
 */
export function makeSvcPublishDb({ dbClient, mediaStore = null, deleteBlob = deleteSvcBlob, now = () => new Date() } = {}) {
  const safe = async (fn, fallback) => { try { return await fn(); } catch { return fallback; } };
  return {
    /** → { ok, status } (status null when the creator row is gone). */
    creatorStatus: (creatorId) => safe(async () => {
      const rows = await dbClient(`SELECT status FROM svc_creators WHERE id = $1`, [creatorId]);
      return { ok: true, status: rows.length ? String(rows[0].status) : null };
    }, { ok: false }),

    /** SVC-31: SVC_PUBLISH is on again — creator rows held 'paused' go back to the queue. Never a pipeline row. */
    releasePaused: () => safe(async () => {
      const rows = await dbClient(
        `UPDATE publications SET status = 'queued', next_attempt_at = NULL, last_error_class = NULL, last_error = NULL, updated_at = $1
         WHERE origin = 'svc' AND status = 'held' AND last_error_class = 'paused'
         RETURNING id`,
        [now()],
      );
      return { ok: true, released: rows.length };
    }, { ok: false, released: 0 }),

    /**
     * SVC-19 (Hobby guard): after a creator post ends, delete its video's blob
     * when no other post still needs it — by the STORED pathname, with the svc
     * token — then mark the media deleted. A failed delete leaves the row for
     * S8's daily cleanup. → { ok, deleted, reason? }
     */
    freeMedia: (pub) => safe(async () => {
      if (!pub.media_id || !pub.creator_id) return { ok: true, deleted: false, reason: 'no_media' };
      const rows = await dbClient(
        `SELECT m.blob_pathname FROM svc_media m
         WHERE m.id = $1 AND m.creator_id = $2 AND m.status <> 'deleted'
           AND NOT EXISTS (SELECT 1 FROM publications p WHERE p.media_id = m.id AND p.creator_id = m.creator_id
                           AND p.status NOT IN ('draft', 'published', 'failed', 'cancelled'))`,
        [pub.media_id, pub.creator_id],
      );
      if (!rows.length) return { ok: true, deleted: false, reason: 'in_use_or_gone' };
      const pathname = String(rows[0].blob_pathname || '');
      const asset = pub.source_asset || {};
      if (asset.kind !== 'blob' || asset.pathname !== pathname) return { ok: true, deleted: false, reason: 'path_mismatch' };
      const d = await deleteBlob(pathname);
      if (!d || !d.ok) return { ok: false, deleted: false, reason: 'blob_delete_failed' };
      if (!mediaStore) return { ok: false, deleted: true, reason: 'no_media_store' };
      const m = await mediaStore.markBlobDeleted(pub.media_id);
      return { ok: Boolean(m && m.ok), deleted: true };
    }, { ok: false, deleted: false, reason: 'error' }),

    /** S4: a video ffprobe (or TikTok's local rule) refuses can never post — mark it rejected. */
    rejectMedia: (pub, reason) => safe(async () => {
      if (!mediaStore || !pub.media_id || !pub.creator_id) return { ok: false };
      return mediaStore.markMediaRejected(pub.creator_id, pub.media_id, reason);
    }, { ok: false }),
  };
}

export const MEDIA_FREE_STATUSES = MEDIA_FREE;

/** MOV files are ISO base media with the 'qt  ' brand. */
const contentTypeOf = (bytes) => (bytes && bytes.length >= 12 && bytes.toString('latin1', 8, 12) === 'qt  ' ? 'video/quicktime' : 'video/mp4');

/**
 * loadMedia for the TikTok adapter: S4's loader (blob or archive) with
 * TikTok's media rule, plus the probed duration (the adapter's length
 * re-check) and the content type. recordRead missing → blob loads are
 * refused as retryable (S4's Hobby guard, on purpose).
 */
export function makeTikTokLoadMedia({ check, recordRead = null, probe, loader = makeLoadMedia } = {}) {
  return async (pub) => {
    let meta = null;
    const lm = loader({ check: (m) => { meta = m; return check(m); }, svcBlob: recordRead ? { recordRead } : null, ...(probe ? { probe } : {}) });
    const r = await lm(pub);
    if (!r || !r.ok) return r;
    return { ...r, duration: meta ? Number(meta.duration) : null, contentType: contentTypeOf(r.bytes) };
  };
}
