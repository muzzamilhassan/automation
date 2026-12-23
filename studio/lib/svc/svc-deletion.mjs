// #132 public service, slice S8 — account deletion, daily cleanup, the Meta
// data-deletion callback and the operator console's data (spec N2, D6, D10,
// D11, D12, D14; EARS SVC-36, SVC-37, SVC-39). QA: docs/qa/svc-s8-qa.md.
//
//   makeSvcOps({ dbClient })         the few statements S8 owns (creator-wide
//                                    post hold/cancel, status changes with a
//                                    from-state check, the console list,
//                                    session cleanup). Never creates tables.
//   makeDeletionFlow(deps)           D11 "Delete my account", re-runnable
//   runSvcCleanup(deps)              the daily job (dry run unless apply)
//   handleMetaDataDeletion(deps)     POST /api/svc/meta/data-deletion
//   handleAccountDelete(deps)        DELETE /api/svc/account
//   handleAdminList / handleAdminPatch   /api/svc-admin/creators
//
// Everything external is injected (database, TikTok revoke, Blob delete,
// token decryption), so the module imports nothing but node:crypto and the
// svc legal constants, and plain `node --test` covers it.
//
// Rules this file keeps:
// - Blobs are deleted only by their stored pathname, only when it has the
//   one shape a creator's media may have (svc/<creatorId>/<mediaId>.mp4),
//   only with the svc store's token (SVC_BLOB_READ_WRITE_TOKEN, passed in by
//   the caller as blobToken), and never with list() (Hobby: 2k advanced
//   operations a month, account-wide).
// - The owner's pipeline rows (origin='pipeline', creator_id NULL) are never
//   touched: every statement here filters by a creator id (or, for the
//   console, reads only).
// - Logs (the cleanup job's are public — the repo is public): counts and
//   8-character id prefixes only. Never email, name, open_id or blob paths.
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { SVC_SITE_URL } from './svc-legal.mjs';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);
const CODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const CODE_KEY_DOMAIN = 'quarry-svc-deletion-code-v1|';
export const CODE_RE = /^[A-Z0-9]{16}$/;
const BLOB_BATCH = 100;

/** An id as logs may show it (D12): its first 8 characters. */
export const idPrefix = (id) => String(id || '').slice(0, 8);

/** SVC-18: the only blob path a creator's media may have (mirror of svc-store-media). */
export function isCreatorBlobPath(creatorId, mediaId, pathname) {
  return isUuid(creatorId) && isUuid(mediaId) && pathname === `svc/${creatorId}/${mediaId}.mp4`;
}

/**
 * D11: a 16-character [A-Z0-9] confirmation code (svc_deletion_requests and
 * the /data-deletion/status/<code> page). Keyed from MASTER_KEY so the same
 * request (same creator, same Meta user) always gets the same code — the
 * cleanup job can mark a deletion it finishes as done, and a repeated Meta
 * callback gets the code it got before. Not reversible; no personal data.
 * Without MASTER_KEY → a random code.
 */
export function deletionCode(source, subject, env = process.env) {
  const master = env?.MASTER_KEY;
  if (!master) {
    let s = '';
    for (let i = 0; i < 16; i += 1) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    return s;
  }
  const mac = createHmac('sha256', CODE_KEY_DOMAIN + master).update(`${source}:${subject}`).digest();
  let s = '';
  for (let i = 0; i < 16; i += 1) s += CODE_ALPHABET[mac[i] % CODE_ALPHABET.length];
  return s;
}

export const deletionStatusUrl = (code) => `${SVC_SITE_URL}/data-deletion/status/${code}`;

function errorClass(e) {
  const msg = String(e && e.message ? e.message : e);
  if (/does not exist|undefined_table|relation .* does not exist/i.test(msg)) return 'missing_table';
  if (/duplicate key|unique constraint|foreign key|violates|conflict/i.test(msg)) return 'constraint';
  if (/econn(refused|reset|aborted)|etimedout|enotfound|eai_again|connection|timeout|timed out|terminated|too many (clients|connections)/i.test(msg)) return 'connection';
  return 'other';
}

// ===========================================================================
// The statements S8 owns
// ===========================================================================
const PENDING_POST_STATUSES = `('draft', 'queued', 'awaiting_confirm', 'held')`;
// D14: what the operator may change, and from where. 'deleting' is never a
// source or a target here (only the creator's own deletion sets it).
export const ADMIN_TRANSITIONS = Object.freeze({
  active: ['waitlisted', 'suspended'], // Approve (from the waitlist) / Reactivate
  suspended: ['active', 'waitlisted'], // Suspend
});

export function makeSvcOps(deps) {
  const dbClient = deps?.dbClient;
  if (typeof dbClient !== 'function') throw new TypeError('makeSvcOps: deps.dbClient must be a function (sqlText, params) -> Promise<rows>');
  const now = typeof deps.now === 'function' ? deps.now : () => new Date();
  const warn = typeof deps.warn === 'function' ? deps.warn : console.warn;
  const warned = new Set();
  const degrade = (e) => {
    const cls = errorClass(e);
    if (!warned.has(cls)) {
      warned.add(cls);
      warn(`[svc-ops] degraded (${cls})`); // the class only — a message can quote a value (D12)
    }
    return { ok: false, error: cls };
  };
  const run = async (fn) => {
    try {
      return await fn();
    } catch (e) {
      return degrade(e);
    }
  };
  const scoped = (creatorId, fn) => (isUuid(creatorId) ? run(fn) : Promise.resolve({ ok: false, error: 'creator_id_required' }));

  /** Which svc tables exist (they are created lazily by S1/S3 on first use; S8 never creates them). */
  function tablesPresent() {
    return run(async () => {
      const rows = await dbClient(
        `SELECT to_regclass('svc_creators') IS NOT NULL AS creators, to_regclass('svc_sessions') IS NOT NULL AS sessions,
                to_regclass('svc_media') IS NOT NULL AS media, to_regclass('social_accounts') IS NOT NULL AS accounts`,
        [],
      );
      const r = rows[0] || {};
      return { ok: true, creators: r.creators === true, sessions: r.sessions === true, media: r.media === true, accounts: r.accounts === true };
    });
  }

  /** D11 step 1: the creator is 'deleting' from now on (re-runnable). A suspended creator can't start it here. */
  function beginDeletion(creatorId) {
    return scoped(creatorId, async () => {
      const rows = await dbClient(
        `UPDATE svc_creators SET status = 'deleting' WHERE id = $1 AND status IN ('active', 'waitlisted', 'deleting') RETURNING id`,
        [creatorId],
      );
      return { ok: true, started: rows.length > 0 };
    });
  }

  /** D11 step 2: every svc post of this creator that has not reached TikTok is cancelled (svc rows only). */
  function cancelCreatorPosts(creatorId) {
    return scoped(creatorId, async () => {
      const rows = await dbClient(
        `UPDATE publications SET status = 'cancelled', last_error_class = 'account_deleted', next_attempt_at = NULL, updated_at = $2
         WHERE creator_id = $1 AND origin = 'svc' AND external_handle IS NULL AND status IN ${PENDING_POST_STATUSES}
         RETURNING id`,
        [creatorId, now()],
      );
      return { ok: true, cancelled: rows.length };
    });
  }

  /** SVC-39: a suspended creator's queued svc posts are held (not sent; released on Reactivate). */
  function holdCreatorPosts(creatorId) {
    return scoped(creatorId, async () => {
      const rows = await dbClient(
        `UPDATE publications SET status = 'held', last_error_class = 'creator_suspended', next_attempt_at = NULL, updated_at = $2
         WHERE creator_id = $1 AND origin = 'svc' AND status = 'queued' AND external_handle IS NULL
         RETURNING id`,
        [creatorId, now()],
      );
      return { ok: true, held: rows.length };
    });
  }

  /** Reactivate: only the posts Suspend held go back to the queue. */
  function releaseCreatorPosts(creatorId) {
    return scoped(creatorId, async () => {
      const rows = await dbClient(
        `UPDATE publications SET status = 'queued', last_error_class = NULL, last_error = NULL, next_attempt_at = NULL, updated_at = $2
         WHERE creator_id = $1 AND origin = 'svc' AND status = 'held' AND last_error_class = 'creator_suspended'
         RETURNING id`,
        [creatorId, now()],
      );
      return { ok: true, released: rows.length };
    });
  }

  /**
   * D14: Approve / Suspend / Reactivate in one conditional statement, so a
   * creator who is being deleted (or the operator's own row, for Suspend) is
   * never overwritten by a stale console click.
   * → { ok, changed, from?, error? } error: not_found | not_allowed | operator
   */
  function changeCreatorStatus(creatorId, to) {
    return scoped(creatorId, async () => {
      const from = ADMIN_TRANSITIONS[to];
      if (!from) return { ok: false, error: 'invalid_status' };
      const rows = await dbClient(
        `UPDATE svc_creators SET status = $2
         WHERE id = $1 AND status = ANY(string_to_array($3::text, ',')) AND NOT ($2 = 'suspended' AND is_operator)
         RETURNING id, status`,
        [creatorId, to, from.join(',')],
      );
      if (rows.length) return { ok: true, changed: true };
      const cur = await dbClient(`SELECT status, is_operator FROM svc_creators WHERE id = $1`, [creatorId]);
      if (!cur.length) return { ok: false, error: 'not_found' };
      if (cur[0].status === to) return { ok: true, changed: false };
      if (to === 'suspended' && cur[0].is_operator === true) return { ok: false, error: 'operator' };
      return { ok: false, error: 'not_allowed', status: cur[0].status };
    });
  }

  /**
   * D14 console list: id, email, status, created, last seen, counts. Never
   * tokens, Google ids or videos. svc tables not created yet → empty list.
   */
  function listCreatorsForOperator({ limit = 500 } = {}) {
    return run(async () => {
      const t = await tablesPresent();
      if (!t.ok) return t;
      if (!t.creators) return { ok: true, ready: false, creators: [] };
      const n = Math.max(1, Math.min(1000, Number(limit) || 500));
      const accounts = t.accounts ? `(SELECT count(*) FROM social_accounts a WHERE a.creator_id = c.id)::int` : `0`;
      const media = t.media ? `(SELECT count(*) FROM svc_media m WHERE m.creator_id = c.id AND m.status <> 'deleted')::int` : `0`;
      const rows = await dbClient(
        `SELECT c.id, c.email, c.status, c.is_operator, c.created_at, c.last_seen_at, ${accounts} AS accounts, ${media} AS media
         FROM svc_creators c ORDER BY c.created_at DESC LIMIT $1`,
        [n],
      );
      return {
        ok: true,
        ready: true,
        creators: rows.map((r) => ({
          id: r.id,
          email: r.email,
          status: r.status,
          isOperator: r.is_operator === true,
          createdAt: r.created_at || null,
          lastSeenAt: r.last_seen_at || null,
          accounts: Number(r.accounts || 0),
          media: Number(r.media || 0),
        })),
      };
    });
  }

  /** Cleanup: creator sessions that can never be used again (expired, or revoked and unused for a day). */
  function cleanupSessions({ dry = true } = {}) {
    return run(async () => {
      const cutoff = new Date(now().getTime() - 86_400_000);
      const where = `WHERE expires_at < $1 OR (revoked = true AND last_used < $2)`; // last_used is NOT NULL
      if (dry) {
        const rows = await dbClient(`SELECT count(*)::int AS n FROM svc_sessions ${where}`, [now(), cutoff]);
        return { ok: true, sessions: Number(rows[0]?.n || 0) };
      }
      const rows = await dbClient(`DELETE FROM svc_sessions ${where} RETURNING id`, [now(), cutoff]);
      return { ok: true, sessions: rows.length };
    });
  }

  return {
    tablesPresent, beginDeletion, cancelCreatorPosts, holdCreatorPosts, releaseCreatorPosts,
    changeCreatorStatus, listCreatorsForOperator, cleanupSessions,
  };
}

// ===========================================================================
// D11 — Delete my account
// ===========================================================================
/**
 * deps:
 *   ops          makeSvcOps(...)
 *   svcStore     svc-store.mjs  (revokeCreatorSessions)
 *   mediaStore   svc-store-media.mjs (listCreatorBlobs, deleteCreatorData, recordDeletion)
 *   socialStore  social-store.mjs (listCreatorAccounts, getCreatorAccountToken, deleteCreatorAccount)
 *   revoke       async ({ accessToken, clientKey, clientSecret }) → { ok } | { ok:false, reason }
 *                (S6's revokeTikTokAccess; missing → every revoke is 'revoke_unavailable')
 *   decrypt      (tokenEnc, { aad, requireV2 }) → token object | null (social-vault decryptToken)
 *   tokenAad     (accountId) → aad string (social-vault tokenAad)
 *   blobDel      async (pathnames[], { token }) → void (@vercel/blob del)
 *   blobToken    SVC_BLOB_READ_WRITE_TOKEN (never the panel's BLOB_READ_WRITE_TOKEN)
 *   env, log
 */
export function makeDeletionFlow(deps) {
  const { ops, svcStore, mediaStore, socialStore } = deps;
  const env = deps.env || process.env;
  const log = deps.log || console.log;
  const revoke = typeof deps.revoke === 'function' ? deps.revoke : null;
  const decrypt = typeof deps.decrypt === 'function' ? deps.decrypt : () => null;
  const tokenAad = typeof deps.tokenAad === 'function' ? deps.tokenAad : (id) => 'social_accounts:' + id;
  const blobDel = typeof deps.blobDel === 'function' ? deps.blobDel : null;
  const blobToken = deps.blobToken || '';

  async function revokeAccount(creatorId, account) {
    if (account.platform !== 'tiktok') return { ok: true, skipped: true }; // nothing to revoke elsewhere in the beta
    if (!revoke) return { ok: false, reason: 'revoke_unavailable' };
    const t = await socialStore.getCreatorAccountToken(creatorId, account.id);
    if (!t.ok) return { ok: false, reason: t.error === 'not_found' ? 'gone' : 'database' };
    const tok = decrypt(t.account.token_enc, { aad: tokenAad(account.id), requireV2: true });
    const accessToken = tok && (tok.access_token || tok.accessToken);
    // no readable token = nothing anyone can use; TikTok can't be asked, the row just goes
    if (!accessToken) return { ok: true, noToken: true };
    try {
      const r = await revoke({ accessToken, clientKey: env.SVC_TIKTOK_CLIENT_KEY, clientSecret: env.SVC_TIKTOK_CLIENT_SECRET });
      return r && r.ok ? { ok: true } : { ok: false, reason: String(r?.reason || 'revoke_failed').slice(0, 60) };
    } catch {
      return { ok: false, reason: 'revoke_failed' };
    }
  }

  /**
   * → { ok, code, finished, pending[], counts } or { ok:false, error }.
   * final (the cleanup job's pass): a TikTok account whose revoke still fails
   * is deleted anyway, so a deletion completes within one cleanup run
   * (SVC-36: ≤ 24 h). The creator can also remove the app in TikTok's settings.
   */
  async function deleteCreator(creatorId, { final = false } = {}) {
    if (!isUuid(creatorId)) return { ok: false, error: 'not_found' };
    const code = deletionCode('creator', creatorId, env);
    const pending = [];
    const counts = { sessions: 0, cancelled: 0, revoked: 0, revokeFailed: 0, accounts: 0, blobs: 0, blobsSkipped: 0 };

    const began = await ops.beginDeletion(creatorId);
    if (!began.ok) return { ok: false, error: 'unavailable' };
    if (!began.started) return { ok: false, error: 'not_allowed' };

    const s = await svcStore.revokeCreatorSessions(creatorId);
    if (s.ok) counts.sessions = s.revoked; else pending.push('sessions'); // 'deleting' already signs them out
    const rec = await mediaStore.recordDeletion(code, 'creator', 'received');
    if (!rec.ok) pending.push('record');
    const c = await ops.cancelCreatorPosts(creatorId);
    if (c.ok) counts.cancelled = c.cancelled; else pending.push('posts');

    let keepAccounts = false;
    const accs = await socialStore.listCreatorAccounts(creatorId);
    if (!accs.ok) {
      pending.push('accounts');
      keepAccounts = true;
    } else {
      for (const a of accs.accounts) {
        const r = await revokeAccount(creatorId, a);
        if (r.ok) {
          if (!r.skipped && !r.noToken) counts.revoked += 1;
        } else {
          counts.revokeFailed += 1;
          if (!final) {
            keepAccounts = true; // the token stays so cleanup can try again
            if (!pending.includes('revoke')) pending.push('revoke');
            continue;
          }
        }
        const d = await socialStore.deleteCreatorAccount(creatorId, a.id);
        if (d.ok) counts.accounts += 1;
        else if (d.error !== 'not_found') {
          keepAccounts = true;
          if (!pending.includes('accounts')) pending.push('accounts');
        }
      }
    }

    // Blobs before rows: a row is the only record of where its blob is.
    let blobsDone = false;
    const b = await mediaStore.listCreatorBlobs(creatorId);
    if (!b.ok) pending.push('blobs');
    else {
      const paths = b.blobs.filter((x) => isCreatorBlobPath(creatorId, x.id, x.blob_pathname)).map((x) => x.blob_pathname);
      counts.blobsSkipped = b.blobs.length - paths.length; // any other shape is never deleted, only counted
      if (!paths.length) blobsDone = true;
      else if (!blobDel || !blobToken) pending.push('blobs');
      else {
        try {
          for (let i = 0; i < paths.length; i += BLOB_BATCH) await blobDel(paths.slice(i, i + BLOB_BATCH), { token: blobToken });
          counts.blobs = paths.length;
          blobsDone = true;
        } catch {
          pending.push('blobs');
        }
      }
    }

    let finished = false;
    if (blobsDone && !keepAccounts) {
      const d = await mediaStore.deleteCreatorData(creatorId);
      if (d.ok || d.error === 'not_deleting') {
        finished = true;
        const done = await mediaStore.recordDeletion(code, 'creator', 'done');
        if (!done.ok && !pending.includes('record')) pending.push('record');
      } else pending.push('data');
    }
    log(`[svc-delete] svc:${idPrefix(creatorId)} ${finished ? 'finished' : `pending(${pending.join(',')})`} sessions=${counts.sessions} cancelled=${counts.cancelled} revoked=${counts.revoked} revoke_failed=${counts.revokeFailed} accounts=${counts.accounts} blobs=${counts.blobs} blobs_skipped=${counts.blobsSkipped}`);
    return { ok: true, code, finished, pending: finished ? pending.filter((p) => p === 'record') : pending, counts };
  }

  return { deleteCreator };
}

// ===========================================================================
// Daily cleanup (N2 Hobby guards, D6 retention, SVC-36 leftovers)
// ===========================================================================
/**
 * deps: { ops, mediaStore, flow, blobDel, blobToken, apply, limit, log }
 * Order: finish pending account deletions → delete due blobs → expired sessions.
 * Dry run (apply false) reads and counts only.
 * → { ok, skipped?, deletions, deletionsFinished, blobs, blobsDeleted, blobsSkipped, sessions, errors }
 */
export async function runSvcCleanup(deps) {
  const { ops, mediaStore, flow } = deps;
  const apply = deps.apply === true;
  const log = deps.log || console.log;
  const limit = Math.max(1, Math.min(500, Number(deps.limit) || 200));
  const out = { ok: true, apply, deletions: 0, deletionsFinished: 0, blobs: 0, blobsDeleted: 0, blobsSkipped: 0, sessions: 0, errors: 0 };
  const mode = apply ? 'APPLY' : 'DRY RUN';

  const t = await ops.tablesPresent();
  if (!t.ok) {
    log('[svc-cleanup] database unavailable');
    return { ...out, ok: false, errors: 1 };
  }
  if (!t.creators || !t.media || !t.sessions) {
    log('[svc-cleanup] svc tables not created yet — nothing to clean');
    return { ...out, skipped: 'no_tables' };
  }
  log(`[svc-cleanup] ${mode}`);

  // 1) deletions a failed request left in 'deleting' (final pass)
  const del = await mediaStore.listDeletingCreators({ limit: 50 });
  if (!del.ok) out.errors += 1;
  else {
    out.deletions = del.ids.length;
    for (const id of del.ids) {
      if (!apply) {
        log(`[svc-cleanup] would finish deletion svc:${idPrefix(id)}`);
        continue;
      }
      const r = await flow.deleteCreator(id, { final: true });
      if (r.ok && r.finished) out.deletionsFinished += 1;
      else out.errors += 1;
    }
  }

  // 2) blobs due (creator-deleted; 24 h after the posts finished; never scheduled after 3 days)
  const due = await mediaStore.mediaDueForCleanup({ limit });
  if (!due.ok) out.errors += 1;
  else {
    const valid = due.media.filter((m) => isCreatorBlobPath(m.creator_id, m.id, m.blob_pathname));
    out.blobs = valid.length;
    out.blobsSkipped = due.media.length - valid.length; // never delete a path of any other shape
    if (!apply) {
      for (const m of valid) log(`[svc-cleanup] would delete blob of media ${idPrefix(m.id)}`);
    } else if (valid.length) {
      if (!deps.blobDel || !deps.blobToken) {
        log('[svc-cleanup] no SVC_BLOB_READ_WRITE_TOKEN — blobs left for the next run');
        out.errors += 1;
      } else {
        for (let i = 0; i < valid.length; i += BLOB_BATCH) {
          const batch = valid.slice(i, i + BLOB_BATCH);
          try {
            await deps.blobDel(batch.map((m) => m.blob_pathname), { token: deps.blobToken });
          } catch {
            out.errors += 1;
            log(`[svc-cleanup] blob delete failed for ${batch.length} media — kept for the next run`);
            continue;
          }
          for (const m of batch) {
            const r = await mediaStore.markBlobDeleted(m.id);
            if (r.ok) out.blobsDeleted += 1;
            else out.errors += 1;
          }
        }
      }
    }
  }

  // 3) creator sessions that can never be used again
  const s = await ops.cleanupSessions({ dry: !apply });
  if (s.ok) out.sessions = s.sessions;
  else out.errors += 1;

  log(`[svc-cleanup] ${mode} done: deletions=${out.deletions} finished=${out.deletionsFinished} blobs_due=${out.blobs} blobs_deleted=${out.blobsDeleted} blobs_skipped=${out.blobsSkipped} sessions=${out.sessions} errors=${out.errors}`);
  return { ...out, ok: out.errors === 0 };
}

// ===========================================================================
// SVC-37 — Meta data-deletion callback
// ===========================================================================
const b64url = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

/** Meta's signed_request "<sig>.<payload>" → the payload object, or null for anything not signed with our secret. */
export function parseSignedRequest(signedRequest, secret) {
  try {
    if (typeof signedRequest !== 'string' || !secret) return null;
    const parts = signedRequest.split('.');
    if (parts.length !== 2 || !/^[A-Za-z0-9_-]+={0,2}$/.test(parts[0]) || !/^[A-Za-z0-9_-]+={0,2}$/.test(parts[1])) return null;
    const sig = b64url(parts[0]);
    const expected = createHmac('sha256', secret).update(parts[1]).digest();
    if (sig.length !== expected.length || !timingSafeEqual(sig, expected)) return null;
    const payload = JSON.parse(b64url(parts[1]).toString('utf8'));
    if (!payload || typeof payload !== 'object') return null;
    if (String(payload.algorithm || '').toUpperCase() !== 'HMAC-SHA256') return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * POST /api/svc/meta/data-deletion. No session (Meta calls it).
 * deps: { signedRequest, env, socialStore, mediaStore, log }
 * Deletes only CREATOR-owned Facebook/Instagram rows with that user id
 * (none exist in the beta: creators connect TikTok only). Panel rows
 * (creator_id NULL — the owner's live Pages) are never touched.
 * → { status, body }
 */
export async function handleMetaDataDeletion({ signedRequest, env = process.env, socialStore, mediaStore, log = console.log }) {
  if (!env.META_APP_SECRET) return { status: 503, body: { error: 'Data deletion is not configured on this server.' } };
  const payload = parseSignedRequest(signedRequest, env.META_APP_SECRET);
  const userId = payload && (typeof payload.user_id === 'string' || typeof payload.user_id === 'number') ? String(payload.user_id) : '';
  if (!userId || !/^[0-9A-Za-z_-]{1,64}$/.test(userId)) return { status: 400, body: { error: 'bad signed_request' } };

  const code = deletionCode('meta', userId, env);
  let deleted = 0;
  let failed = false;
  if (socialStore) {
    for (const platform of ['facebook', 'instagram']) {
      const f = await socialStore.findAccountByExternalId(platform, userId);
      if (!f.ok) {
        if (f.error !== 'not_found') failed = true;
        continue;
      }
      if (!f.account.creator_id) continue; // panel-owned: never touched here
      const d = await socialStore.deleteCreatorAccount(f.account.creator_id, f.account.id);
      if (d.ok) deleted += 1;
      else if (d.error !== 'not_found') failed = true;
    }
  } else failed = true;
  if (failed) return { status: 503, body: { error: 'Quarry Studio cannot reach its database right now. Try again later.' } };

  // svc tables not created yet → nothing can be stored about anyone; the code still stands
  if (mediaStore) await mediaStore.recordDeletion(code, 'meta', 'done');
  log(`[svc-meta-deletion] code ${code.slice(0, 4)}… deleted=${deleted}`);
  return { status: 200, body: { url: deletionStatusUrl(code), confirmation_code: code } };
}

// ===========================================================================
// DELETE /api/svc/account (route handler logic)
// ===========================================================================
/**
 * deps: { creator (from requireCreator, allowWaitlisted), body, flow }
 * → { status, body }
 */
export async function handleAccountDelete({ creator, body, flow }) {
  if (!creator || !isUuid(creator.id)) return { status: 401, body: { error: 'sign in at /app/sign-in' } };
  if (!body || body.confirm !== 'DELETE') return { status: 422, body: { error: 'Type DELETE to confirm.' } };
  const r = await flow.deleteCreator(creator.id);
  if (!r.ok) {
    if (r.error === 'not_allowed') return { status: 403, body: { error: 'This account can not be deleted from here. Email support.' } };
    return { status: 503, body: { error: 'Quarry Studio cannot reach its database right now. Try again in a minute.' } };
  }
  return { status: 200, body: { ok: true, code: r.code, finished: r.finished } };
}

// ===========================================================================
// /api/svc-admin/creators (route handler logic; owner checked by the route)
// ===========================================================================
export async function handleAdminList({ ops }) {
  const r = await ops.listCreatorsForOperator();
  if (!r.ok) return { status: 503, body: { error: 'The database is unavailable right now.' } };
  return { status: 200, body: { ready: r.ready, creators: r.creators } };
}

/**
 * PATCH {id, status:'active'|'suspended'}. Suspend: status, then every
 * session revoked, then queued posts held. Reactivate: status, then the held
 * posts released. Approve: waitlisted → active. Audited as svc:<id>.
 * deps: { body, actor, ops, svcStore, audit }
 */
export async function handleAdminPatch({ body, actor, ops, svcStore, audit }) {
  const id = body && body.id;
  const to = body && body.status;
  if (!isUuid(id)) return { status: 404, body: { error: 'creator not found' } };
  if (!Object.hasOwn(ADMIN_TRANSITIONS, to)) return { status: 422, body: { error: "status must be 'active' or 'suspended'" } };
  const r = await ops.changeCreatorStatus(id, to);
  if (!r.ok) {
    if (r.error === 'not_found') return { status: 404, body: { error: 'creator not found' } };
    if (r.error === 'operator') return { status: 409, body: { error: 'The operator account can not be suspended.' } };
    if (r.error === 'not_allowed') return { status: 409, body: { error: `A ${r.status} account can not be changed here.` } };
    return { status: 503, body: { error: 'The database is unavailable right now.' } };
  }
  const extra = {};
  if (to === 'suspended') {
    const s = await svcStore.revokeCreatorSessions(id);
    const h = await ops.holdCreatorPosts(id);
    extra.sessionsRevoked = s.ok ? s.revoked : 0;
    extra.postsHeld = h.ok ? h.held : 0;
    if (!s.ok || !h.ok) extra.warning = 'Suspended, but some sessions or posts could not be updated. Try Suspend again.';
  } else {
    const rl = await ops.releaseCreatorPosts(id);
    extra.postsReleased = rl.ok ? rl.released : 0;
    if (!rl.ok) extra.warning = 'Active again, but held posts could not be released yet.';
  }
  if (r.changed && typeof audit === 'function') {
    await audit(actor || 'owner', to === 'suspended' ? 'svc.creator.suspend' : 'svc.creator.activate', `svc:${id}`);
  }
  return { status: 200, body: { ok: true, changed: r.changed, ...extra } };
}
