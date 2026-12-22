// #132 Phase 1 — social distribution store (spec D1, D5, D6; EARS S1-1, S1-2,
// S1-6, S1-8). One module, four tables:
//
//   social_accounts       who we can post as (tokens via social-vault, Phase 2 fills)
//   channel_destinations  which channel posts where (+ per-platform config)
//   publications          one row per (video × destination) — the queue
//   publication_attempts  one row per processing attempt (audit trail)
//
// House pattern (lib/upload-intents.mjs, lib/job-store.mjs): ensure-schema on
// first use, injected dbClient (`(sqlText, params) -> Promise<rows>`, $1..$n
// placeholders), every method returns { ok, ... } and NEVER throws, one warn
// per error class. A dead database degrades to { ok:false } — callers carry
// on (S1-3 lives in lib/social/enqueue.mjs on top of this).
//
// Idempotency (S1-2): publications.dedupe_key is UNIQUE and the insert is
// `ON CONFLICT (dedupe_key) DO NOTHING` — the INSERT is the mutex; a second
// enqueue of the same video reports the existing row.
//
// Secrets (S1-8): attempt details and errors pass through redactSecrets()
// before they are stored or logged — access tokens, Bearer/OAuth headers and
// upload/session URLs never land in a row or a warning.
//
// Canonical inside studio/ (the Studio read route imports it); root scripts
// use the shim lib/social/social-store.mjs.
import { randomUUID } from 'node:crypto';

export const PLATFORMS = ['facebook', 'instagram', 'tiktok'];
export const SOURCE_KINDS = ['short', 'doc', 'clip'];
export const PUBLICATION_STATUSES = ['queued', 'awaiting_confirm', 'uploading', 'processing', 'scheduled', 'published', 'held', 'failed', 'cancelled'];
export const TERMINAL_STATUSES = ['published', 'held', 'failed', 'cancelled', 'scheduled'];
export const ATTEMPT_PHASES = ['dryrun', 'prepare', 'upload', 'poll', 'finalize'];
export const DEFAULT_VARIANT = 'default';
// Phase 2: a row may be born held (a documentary for Facebook, spec D4).
export const ENQUEUE_STATUSES = ['queued', 'held'];
// Phase 2 (spec D8): an uploading/processing row untouched this long belongs to a dead run.
export const STUCK_MS = 30 * 60_000;
// Review #5: an unconfirmed platform upload blocks its Page's daily slot for at most this long.
export const INFLIGHT_MS = 24 * 3_600_000;
const ACCOUNT_STATUSES = ['connected', 'needs_relogin', 'revoked', 'disabled'];
const ACCOUNT_PUBLIC_COLS = `id, platform, external_id, parent_account_id, handle, display_name, account_type, scopes,
  status, connected_by, connected_at, last_checked_at, last_error`;

// Columns safe to return to Studio / logs (no token material exists on this table).
export const PUBLICATION_COLS = `id, dedupe_key, channel_slug, platform, social_account_id, account_ref, source_kind,
  source_video_id, job_id, source_asset, content_hash, caption, title, options, status, scheduled_for,
  external_handle, external_post_id, permalink, attempts, next_attempt_at, last_error_class, last_error,
  created_at, updated_at, published_at`;

const SCHEMA_DDL = [
  `CREATE TABLE IF NOT EXISTS social_accounts (
    id uuid PRIMARY KEY,
    platform text NOT NULL CHECK (platform IN ('facebook','instagram','tiktok')),
    external_id text NOT NULL,
    parent_account_id uuid,
    handle text,
    display_name text,
    account_type text,
    token_enc text,
    token_key_version integer NOT NULL DEFAULT 1,
    token_rev integer NOT NULL DEFAULT 0,
    scopes text[] NOT NULL DEFAULT '{}',
    access_expires_at timestamptz,
    refresh_expires_at timestamptz,
    status text NOT NULL DEFAULT 'connected' CHECK (status IN ('connected','needs_relogin','revoked','disabled')),
    connected_by text,
    connected_at timestamptz NOT NULL DEFAULT now(),
    last_checked_at timestamptz,
    last_error text,
    meta jsonb,
    UNIQUE (platform, external_id)
  )`,
  `CREATE TABLE IF NOT EXISTS channel_destinations (
    channel_slug text NOT NULL,
    platform text NOT NULL,
    social_account_id uuid,
    account_ref text,
    enabled boolean NOT NULL DEFAULT false,
    mode text NOT NULL DEFAULT 'auto',
    config jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_by text,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (channel_slug, platform)
  )`,
  `CREATE TABLE IF NOT EXISTS publications (
    id uuid PRIMARY KEY,
    dedupe_key text NOT NULL UNIQUE,
    channel_slug text NOT NULL,
    platform text NOT NULL,
    social_account_id uuid,
    account_ref text,
    source_kind text NOT NULL,
    source_video_id text,
    job_id text,
    source_asset jsonb,
    content_hash text,
    caption text,
    title text,
    options jsonb,
    status text NOT NULL DEFAULT 'queued' CHECK (status IN
      ('queued','awaiting_confirm','uploading','processing','scheduled','published','held','failed','cancelled')),
    scheduled_for timestamptz,
    external_handle text,
    external_post_id text,
    permalink text,
    attempts integer NOT NULL DEFAULT 0,
    next_attempt_at timestamptz,
    last_error_class text,
    last_error text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  // #132 Phase 2 (spec D7): when a row was published — the daily-limit count.
  `ALTER TABLE publications ADD COLUMN IF NOT EXISTS published_at timestamptz`,
  `CREATE INDEX IF NOT EXISTS publications_due_idx ON publications (status, next_attempt_at, scheduled_for)`,
  `CREATE INDEX IF NOT EXISTS publications_channel_idx ON publications (channel_slug, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS publication_attempts (
    id bigserial PRIMARY KEY,
    publication_id uuid NOT NULL,
    attempt_no integer NOT NULL,
    phase text NOT NULL,
    started_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    http_status integer,
    error_code text,
    error_class text,
    detail text
  )`,
];

// ---------------------------------------------------------------------------
// Redaction (S1-8)
// ---------------------------------------------------------------------------
const REDACTIONS = [
  [/access_token=[^&\s"'<>]+/gi, 'access_token=[REDACTED]'],
  [/\b(Bearer|OAuth)\s+[A-Za-z0-9._~+/=-]+/g, '$1 [REDACTED]'],
  [/\bEAA[A-Za-z0-9]{20,}/g, '[REDACTED_TOKEN]'],
  [/\b(act|clt|rft)\.[A-Za-z0-9._-]{16,}/g, '[REDACTED_TOKEN]'], // TikTok token shapes
  [/https?:\/\/[^\s"'<>]*(rupload|upload_url|upload\.|\/upload\/)[^\s"'<>]*/gi, '[REDACTED_URL]'],
  [/"(access_token|refresh_token|token|upload_url|client_secret)"\s*:\s*"[^"]*"/gi, '"$1":"[REDACTED]"'],
];

export function redactSecrets(value, max = 300) {
  let s = String(value && value.message ? value.message : value ?? '');
  for (const [re, rep] of REDACTIONS) s = s.replace(re, rep);
  return s.slice(0, max);
}

function errorClass(e) {
  const msg = String(e && e.message ? e.message : e);
  if (/duplicate key|unique constraint|foreign key|violates|conflict/i.test(msg)) return 'constraint';
  if (/econn(refused|reset|aborted)|etimedout|enotfound|eai_again|connection|timeout|timed out|terminated|too many (clients|connections)/i.test(msg)) return 'connection';
  return 'other';
}

const isStr = (v) => typeof v === 'string' && v.length > 0;

export function publicationDedupeKey({ platform, accountRef, sourceVideoId, variant = DEFAULT_VARIANT }) {
  return `${platform}:${accountRef}:${sourceVideoId}:${variant}`;
}

export function makeSocialStore(deps) {
  const dbClient = deps?.dbClient;
  if (typeof dbClient !== 'function') {
    throw new TypeError('makeSocialStore: deps.dbClient must be a function (sqlText, params) -> Promise<rows>');
  }
  const warn = typeof deps.warn === 'function' ? deps.warn : console.warn;
  const now = typeof deps.now === 'function' ? deps.now : () => new Date();

  let schemaReady = false;
  const warned = new Set();
  const degrade = (e) => {
    const cls = errorClass(e);
    if (!warned.has(cls)) {
      warned.add(cls);
      warn(`[social-store] degraded (${cls}) — distribution records skipped, pipeline continues (${redactSecrets(e, 200)})`);
    }
    return { ok: false, error: redactSecrets(e, 200) };
  };

  async function ensureSchema() {
    if (schemaReady) return { ok: true };
    try {
      for (const ddl of SCHEMA_DDL) await dbClient(ddl, []);
      schemaReady = true;
      return { ok: true };
    } catch (e) {
      return degrade(e);
    }
  }

  // -------------------------------------------------------------------------
  // channel_destinations (D5: Phase 1 seeds read-only, disabled, no account)
  // -------------------------------------------------------------------------
  async function seedDestination({ channelSlug, platform, accountRef = null, config = {} } = {}) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      if (!isStr(channelSlug)) return { ok: false, error: 'channel_slug_required' };
      if (!PLATFORMS.includes(platform)) return { ok: false, error: 'invalid_platform' };
      const rows = await dbClient(
        `INSERT INTO channel_destinations (channel_slug, platform, account_ref, enabled, config)
         VALUES ($1, $2, $3, false, $4)
         ON CONFLICT (channel_slug, platform) DO NOTHING
         RETURNING channel_slug`,
        [channelSlug, platform, accountRef, config && typeof config === 'object' ? config : {}], // jsonb: postgres.js serializes objects itself
      );
      return { ok: true, created: rows.length > 0 };
    } catch (e) {
      return degrade(e);
    }
  }

  async function listDestinations(channelSlug) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      const rows = await dbClient(
        `SELECT channel_slug, platform, social_account_id, account_ref, enabled, mode, config, updated_at
         FROM channel_destinations WHERE channel_slug = $1 ORDER BY platform`,
        [channelSlug],
      );
      return { ok: true, destinations: rows };
    } catch (e) {
      return degrade(e);
    }
  }

  // -------------------------------------------------------------------------
  // publications
  // -------------------------------------------------------------------------
  /**
   * INSERT-as-mutex (S1-1, S1-2). Returns { ok, created:true, publication } or
   * { ok, created:false, existing } — a duplicate is a normal outcome, not an error.
   */
  async function enqueuePublication(p = {}) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      const {
        channelSlug, platform, accountRef, sourceKind, sourceVideoId,
        jobId = null, sourceAsset = null, contentHash = null, caption = null, title = null,
        options = {}, scheduledFor = null, socialAccountId = null, variant = DEFAULT_VARIANT,
        status = 'queued', lastErrorClass = null,
      } = p;
      if (!ENQUEUE_STATUSES.includes(status)) return { ok: false, error: 'invalid_initial_status' };
      if (!isStr(channelSlug)) return { ok: false, error: 'channel_slug_required' };
      if (!PLATFORMS.includes(platform)) return { ok: false, error: 'invalid_platform' };
      if (!isStr(accountRef)) return { ok: false, error: 'account_ref_required' };
      if (!SOURCE_KINDS.includes(sourceKind)) return { ok: false, error: 'invalid_source_kind' };
      if (!isStr(sourceVideoId)) return { ok: false, error: 'source_video_id_required' };
      const id = randomUUID();
      const key = publicationDedupeKey({ platform, accountRef, sourceVideoId, variant });
      const inserted = await dbClient(
        `INSERT INTO publications (id, dedupe_key, channel_slug, platform, social_account_id, account_ref, source_kind,
           source_video_id, job_id, source_asset, content_hash, caption, title, options, status, scheduled_for, last_error_class)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
         ON CONFLICT (dedupe_key) DO NOTHING
         RETURNING id`,
        [id, key, channelSlug, platform, socialAccountId, accountRef, sourceKind, sourceVideoId, jobId,
          sourceAsset && typeof sourceAsset === 'object' ? sourceAsset : null, contentHash, // jsonb: pass objects (postgres.js serializes; a string would be double-encoded)
          caption ? String(caption).slice(0, 2200) : null, title ? String(title).slice(0, 255) : null,
          options && typeof options === 'object' ? options : {}, status, scheduledFor, lastErrorClass],
      );
      const rows = await dbClient(`SELECT ${PUBLICATION_COLS} FROM publications WHERE dedupe_key = $1`, [key]);
      if (inserted.length > 0) return { ok: true, created: true, publication: rows[0] ?? { id, dedupe_key: key, status } };
      if (!rows.length) return { ok: false, error: 'publication_conflict_unresolved' };
      return { ok: true, created: false, existing: rows[0] };
    } catch (e) {
      return degrade(e);
    }
  }

  /**
   * Atomic claim (S1-6): one statement selects due queued rows with
   * FOR UPDATE SKIP LOCKED and flips them to 'processing' — a concurrent run
   * skips locked rows and can never take the same publication.
   * Phase 2 (spec D8, S2-11) also re-takes rows a run left mid-way: a status
   * check that is due (next_attempt_at), or an uploading/processing row
   * untouched for STUCK_MS (the run died). Only a queued row counts as a new
   * attempt; next_attempt_at is cleared so no other run re-claims it.
   */
  async function claimDue({ limit = 10, leadMs = 0, stuckMs = STUCK_MS } = {}) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      const at = now();
      const horizon = new Date(at.getTime() + Math.max(0, leadMs));
      const n = Math.max(1, Math.min(100, Number(limit) || 10));
      const stuckBefore = new Date(at.getTime() - Math.max(0, stuckMs));
      const rows = await dbClient(
        `UPDATE publications SET status = 'processing',
           attempts = attempts + CASE WHEN status = 'queued' THEN 1 ELSE 0 END,
           next_attempt_at = NULL, updated_at = $1
         WHERE id IN (
           SELECT id FROM publications
           WHERE (status = 'queued'
                  AND (next_attempt_at IS NULL OR next_attempt_at <= $1)
                  AND (scheduled_for IS NULL OR scheduled_for <= $2))
              OR (status IN ('processing', 'uploading')
                  AND ((next_attempt_at IS NOT NULL AND next_attempt_at <= $1) OR updated_at < $4))
           ORDER BY created_at
           LIMIT $3
           FOR UPDATE SKIP LOCKED
         )
         RETURNING ${PUBLICATION_COLS}`,
        [at, horizon, n, stuckBefore],
      );
      // Postgres does not keep the subquery's ORDER BY in UPDATE … RETURNING:
      // sort here so the oldest post really goes first (spec D7, review #3).
      const t = (r) => new Date(r.scheduled_for || r.created_at || 0).getTime();
      rows.sort((a, b) => t(a) - t(b) || new Date(a.created_at || 0) - new Date(b.created_at || 0));
      return { ok: true, claimed: rows };
    } catch (e) {
      return degrade(e);
    }
  }

  async function recordAttempt({ publicationId, attemptNo = 1, phase, httpStatus = null, errorCode = null, errorClass: cls = null, detail = null } = {}) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      if (!isStr(publicationId)) return { ok: false, error: 'publication_id_required' };
      if (!ATTEMPT_PHASES.includes(phase)) return { ok: false, error: 'invalid_phase' };
      await dbClient(
        `INSERT INTO publication_attempts (publication_id, attempt_no, phase, finished_at, http_status, error_code, error_class, detail)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [publicationId, attemptNo, phase, now(), httpStatus, errorCode ? redactSecrets(errorCode, 80) : null,
          cls, detail ? redactSecrets(detail) : null],
      );
      return { ok: true };
    } catch (e) {
      return degrade(e);
    }
  }

  async function finishPublication(id, { status, lastErrorClass = null, lastError = null, externalHandle = null, externalPostId = null, permalink = null, nextAttemptAt = null, attemptsDelta = 0 } = {}) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      if (!isStr(id)) return { ok: false, error: 'id_required' };
      if (!PUBLICATION_STATUSES.includes(status)) return { ok: false, error: 'invalid_status' };
      const rows = await dbClient(
        `UPDATE publications SET status = $2, last_error_class = $3, last_error = $4,
           external_handle = COALESCE($5, external_handle), external_post_id = COALESCE($6, external_post_id),
           permalink = COALESCE($7, permalink), next_attempt_at = $8, updated_at = $9,
           attempts = GREATEST(0, attempts + $10),
           published_at = CASE WHEN $2 = 'published' THEN COALESCE(published_at, $9) ELSE published_at END
         WHERE id = $1
         RETURNING id, status`,
        [id, status, lastErrorClass, lastError ? redactSecrets(lastError) : null, externalHandle, externalPostId, permalink, nextAttemptAt, now(),
          Math.trunc(Number(attemptsDelta) || 0)],
      );
      return rows.length ? { ok: true, publication: rows[0] } : { ok: false, error: 'not_found' };
    } catch (e) {
      return degrade(e);
    }
  }

  async function listForChannel(channelSlug, { limit = 20 } = {}) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      const n = Math.max(1, Math.min(100, Number(limit) || 20));
      const rows = await dbClient(
        `SELECT ${PUBLICATION_COLS} FROM publications WHERE channel_slug = $1 ORDER BY created_at DESC LIMIT $2`,
        [channelSlug, n],
      );
      return { ok: true, publications: rows };
    } catch (e) {
      return degrade(e);
    }
  }

  // -------------------------------------------------------------------------
  // #132 Phase 2 — accounts, destination switch, upload handle, daily limit,
  // holds, cancel/retry. Same contract as above: never throw, { ok, ... }.
  // -------------------------------------------------------------------------
  const guarded = async (fn) => {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      return await fn();
    } catch (e) {
      return degrade(e);
    }
  };

  /** S2-3: one row per (platform, external_id); a reconnect updates it (new token, status connected). */
  function upsertAccount({ platform, externalId, parentAccountId = null, handle = null, displayName = null, accountType = null, tokenEnc = null, scopes = [], connectedBy = null, meta = null } = {}) {
    return guarded(async () => {
      if (!PLATFORMS.includes(platform)) return { ok: false, error: 'invalid_platform' };
      if (!isStr(externalId)) return { ok: false, error: 'external_id_required' };
      const scopeList = (Array.isArray(scopes) ? scopes : []).map(String).filter((x) => /^[a-z0-9_.]+$/i.test(x)).join(',');
      const rows = await dbClient(
        `INSERT INTO social_accounts (id, platform, external_id, parent_account_id, handle, display_name, account_type,
           token_enc, scopes, status, connected_by, connected_at, last_error, meta)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, string_to_array($9::text, ','), 'connected', $10, $11, NULL, $12)
         ON CONFLICT (platform, external_id) DO UPDATE SET
           parent_account_id = EXCLUDED.parent_account_id, handle = EXCLUDED.handle, display_name = EXCLUDED.display_name,
           account_type = EXCLUDED.account_type, token_enc = EXCLUDED.token_enc, token_rev = social_accounts.token_rev + 1,
           scopes = EXCLUDED.scopes, status = 'connected', connected_by = EXCLUDED.connected_by,
           connected_at = EXCLUDED.connected_at, last_error = NULL, meta = EXCLUDED.meta
         RETURNING id, platform, external_id`,
        [randomUUID(), platform, externalId, parentAccountId, handle, displayName, accountType, tokenEnc, scopeList,
          connectedBy, now(), meta && typeof meta === 'object' ? meta : null],
      );
      return rows.length ? { ok: true, account: rows[0] } : { ok: false, error: 'account_upsert_failed' };
    });
  }

  /** Accounts for display: never the token. */
  function listAccounts() {
    return guarded(async () => {
      const rows = await dbClient(`SELECT ${ACCOUNT_PUBLIC_COLS} FROM social_accounts ORDER BY platform, display_name`, []);
      return { ok: true, accounts: rows };
    });
  }

  /** Publisher only: the encrypted token of one account. */
  function getAccountToken(id) {
    return guarded(async () => {
      if (!isStr(id)) return { ok: false, error: 'id_required' };
      const rows = await dbClient(`SELECT id, platform, external_id, status, token_enc FROM social_accounts WHERE id = $1`, [id]);
      return rows.length ? { ok: true, account: rows[0] } : { ok: false, error: 'not_found' };
    });
  }

  function setAccountStatus(id, { status, lastError = null } = {}) {
    return guarded(async () => {
      if (!isStr(id)) return { ok: false, error: 'id_required' };
      if (!ACCOUNT_STATUSES.includes(status)) return { ok: false, error: 'invalid_status' };
      const rows = await dbClient(
        `UPDATE social_accounts SET status = $2, last_error = $3, last_checked_at = $4 WHERE id = $1 RETURNING id`,
        [id, status, lastError ? redactSecrets(lastError, 200) : null, now()],
      );
      return rows.length ? { ok: true } : { ok: false, error: 'not_found' };
    });
  }

  /** S2-4: Disconnect wipes every Meta (Facebook + Instagram) token. */
  function revokeMetaAccounts({ reason = 'disconnected' } = {}) {
    return guarded(async () => {
      const rows = await dbClient(
        `UPDATE social_accounts SET status = 'revoked', token_enc = NULL, last_error = $1, last_checked_at = $2
         WHERE platform IN ('facebook', 'instagram') AND status <> 'revoked'
         RETURNING id`,
        [String(reason).slice(0, 200), now()],
      );
      return { ok: true, revoked: rows.map((r) => r.id) };
    });
  }

  /** Connect fix (2026-12-19): the Page IDs channels actually use — only these get a saved key. */
  function destinationRefs(platform) {
    return guarded(async () => {
      if (!PLATFORMS.includes(platform)) return { ok: false, error: 'invalid_platform' };
      const rows = await dbClient(
        `SELECT DISTINCT account_ref FROM channel_destinations WHERE platform = $1 AND account_ref IS NOT NULL`,
        [platform],
      );
      return { ok: true, refs: rows.map((r) => String(r.account_ref)) };
    });
  }

  /**
   * Connect fix: delete saved Facebook Page keys for Pages no channel uses
   * (and their Instagram rows), then unlink any destination left pointing at
   * a deleted row. keepExternalIds must be non-empty (an empty Meta answer
   * must never wipe every Page).
   */
  function pruneUnmappedPages(keepExternalIds = []) {
    return guarded(async () => {
      const keep = (Array.isArray(keepExternalIds) ? keepExternalIds : []).map(String).filter((x) => /^[0-9]{1,30}$/.test(x));
      if (!keep.length) return { ok: false, error: 'keep_list_required' };
      const csv = keep.join(',');
      const ig = await dbClient(
        `DELETE FROM social_accounts WHERE platform = 'instagram' AND parent_account_id IN (
           SELECT id FROM social_accounts WHERE platform = 'facebook' AND account_type = 'page'
             AND NOT (external_id = ANY(string_to_array($1::text, ','))))
         RETURNING id`,
        [csv],
      );
      const pages = await dbClient(
        `DELETE FROM social_accounts WHERE platform = 'facebook' AND account_type = 'page'
           AND NOT (external_id = ANY(string_to_array($1::text, ',')))
         RETURNING id`,
        [csv],
      );
      await dbClient(
        `UPDATE channel_destinations SET social_account_id = NULL, updated_at = $1
         WHERE social_account_id IS NOT NULL AND social_account_id NOT IN (SELECT id FROM social_accounts)`,
        [now()],
      );
      return { ok: true, deletedPages: pages.length, deletedInstagram: ig.length };
    });
  }

  /** D2: link a connected Page to every channel destination that names it. */
  function linkDestinations({ platform, accountRef, accountId } = {}) {
    return guarded(async () => {
      if (!PLATFORMS.includes(platform) || !isStr(accountRef) || !isStr(accountId)) return { ok: false, error: 'invalid_link' };
      const rows = await dbClient(
        `UPDATE channel_destinations SET social_account_id = $3, updated_at = $4
         WHERE platform = $1 AND account_ref = $2
         RETURNING channel_slug`,
        [platform, accountRef, accountId, now()],
      );
      return { ok: true, linked: rows.map((r) => r.channel_slug) };
    });
  }

  /** D4 / D12: a channel's destinations with their linked account's status and name. */
  function destinationsWithAccounts(channelSlug) {
    return guarded(async () => {
      const rows = await dbClient(
        `SELECT d.channel_slug, d.platform, d.social_account_id, d.account_ref, d.enabled, d.mode, d.config,
                d.updated_by, d.updated_at, a.status AS account_status, a.display_name AS account_name
         FROM channel_destinations d LEFT JOIN social_accounts a ON a.id = d.social_account_id
         WHERE d.channel_slug = $1 ORDER BY d.platform`,
        [channelSlug],
      );
      return { ok: true, destinations: rows };
    });
  }

  /** D3: the per-Page "Post to …" switch. */
  function setDestinationEnabled({ channelSlug, platform, enabled, updatedBy = null } = {}) {
    return guarded(async () => {
      if (!isStr(channelSlug) || !PLATFORMS.includes(platform) || typeof enabled !== 'boolean') return { ok: false, error: 'invalid_destination' };
      const rows = await dbClient(
        `UPDATE channel_destinations SET enabled = $3, updated_by = $4, updated_at = $5
         WHERE channel_slug = $1 AND platform = $2
         RETURNING channel_slug, platform, enabled`,
        [channelSlug, platform, enabled, updatedBy, now()],
      );
      return rows.length ? { ok: true, destination: rows[0] } : { ok: false, error: 'not_found' };
    });
  }

  /**
   * S2-10: persist the platform's video handle BEFORE any bytes are sent.
   * Only a row without a handle can take one — one row, at most one video.
   */
  function markUploading(id, externalHandle, contentHash = null) {
    return guarded(async () => {
      if (!isStr(id) || !isStr(externalHandle)) return { ok: false, error: 'id_and_handle_required' };
      const rows = await dbClient(
        `UPDATE publications SET status = 'uploading', external_handle = $2, content_hash = COALESCE($4, content_hash), updated_at = $3
         WHERE id = $1 AND external_handle IS NULL
         RETURNING id`,
        [id, externalHandle, now(), contentHash],
      );
      return rows.length ? { ok: true } : { ok: false, error: 'handle_already_set' };
    });
  }

  /**
   * D7 / S2-13: posts on this account in [dayStart, dayEnd) plus posts that
   * reached the platform but are not confirmed published (handle set — in
   * flight, waiting to retry, or failed/cancelled after Meta had the video)
   * and were touched in the last INFLIGHT_MS — never the row itself. The
   * window keeps one stuck video from blocking its Page for good (review #5).
   */
  function countPostedOnDay({ platform, accountRef, dayStart, dayEnd, excludeId } = {}) {
    return guarded(async () => {
      const since = new Date(now().getTime() - INFLIGHT_MS);
      const rows = await dbClient(
        `SELECT count(*)::int AS n FROM publications
         WHERE platform = $1 AND account_ref = $2 AND id <> $5
           AND ((published_at >= $3 AND published_at < $4)
                OR (external_handle IS NOT NULL AND published_at IS NULL
                    AND status IN ('queued', 'uploading', 'processing', 'failed', 'cancelled')
                    AND updated_at >= $6))`,
        [platform, accountRef, dayStart, dayEnd, excludeId || '00000000-0000-0000-0000-000000000000', since],
      );
      return { ok: true, count: Number(rows[0]?.n || 0) };
    });
  }

  /** S2-15 / S2-4: hold an account's queued rows (auth broken / disconnected). */
  function holdAccountRows(accountId, reasonClass = 'auth') {
    return guarded(async () => {
      if (!isStr(accountId)) return { ok: false, error: 'account_id_required' };
      const rows = await dbClient(
        `UPDATE publications SET status = 'held', last_error_class = $2, updated_at = $3
         WHERE social_account_id = $1 AND status = 'queued'
         RETURNING id`,
        [accountId, reasonClass, now()],
      );
      return { ok: true, held: rows.length };
    });
  }

  /** After a reconnect: rows held for auth go back to the queue. */
  function releaseAuthHolds(accountId) {
    return guarded(async () => {
      if (!isStr(accountId)) return { ok: false, error: 'account_id_required' };
      const rows = await dbClient(
        `UPDATE publications SET status = 'queued', last_error_class = NULL, last_error = NULL, next_attempt_at = NULL, updated_at = $2
         WHERE social_account_id = $1 AND status = 'held' AND last_error_class IN ('auth', 'account_disconnected')
         RETURNING id`,
        [accountId, now()],
      );
      return { ok: true, released: rows.length };
    });
  }

  /**
   * Review #2 / #12: put real rows held for a lifted reason back in the
   * queue (posting un-paused, a Page switched back on). Shadow rows never.
   * The stale and daily-limit checks still apply, so a backlog cannot flood.
   */
  function releaseHeld({ classes = [], channelSlug = null, platform = null } = {}) {
    return guarded(async () => {
      const list = (Array.isArray(classes) ? classes : []).filter((c) => /^[a-z_]+$/.test(c));
      if (!list.length) return { ok: false, error: 'classes_required' };
      const rows = await dbClient(
        `UPDATE publications SET status = 'queued', last_error_class = NULL, last_error = NULL, next_attempt_at = NULL, updated_at = $1
         WHERE status = 'held' AND last_error_class = ANY(string_to_array($2::text, ','))
           AND ($3::text IS NULL OR channel_slug = $3) AND ($4::text IS NULL OR platform = $4)
           AND options->>'shadow' = 'false'
         RETURNING id`,
        [now(), list.join(','), channelSlug, platform],
      );
      return { ok: true, released: rows.length };
    });
  }

  /** S2-18: Cancel — queued rows only, and only before the platform has the video (review #13). */
  function cancelPublication(id) {
    return guarded(async () => {
      if (!isStr(id)) return { ok: false, error: 'id_required' };
      const rows = await dbClient(
        `UPDATE publications SET status = 'cancelled', last_error_class = 'cancelled_by_user', next_attempt_at = NULL, updated_at = $2
         WHERE id = $1 AND status = 'queued' AND external_handle IS NULL
         RETURNING id, status`,
        [id, now()],
      );
      return rows.length ? { ok: true, publication: rows[0] } : { ok: false, error: 'not_allowed' };
    });
  }

  /** S2-18: Retry — failed rows only; a fresh set of attempts and a fresh 3-day clock (review #9). */
  function retryPublication(id) {
    return guarded(async () => {
      if (!isStr(id)) return { ok: false, error: 'id_required' };
      const rows = await dbClient(
        `UPDATE publications SET status = 'queued', attempts = 0, next_attempt_at = NULL, last_error_class = NULL, last_error = NULL, scheduled_for = $2, updated_at = $2
         WHERE id = $1 AND status = 'failed'
         RETURNING id, status`,
        [id, now()],
      );
      return rows.length ? { ok: true, publication: rows[0] } : { ok: false, error: 'not_allowed' };
    });
  }

  // -------------------------------------------------------------------------
  // #132 Phase 3 — Instagram (spec D1, D2, D7; EARS S3-1, S3-4).
  // -------------------------------------------------------------------------
  /**
   * S3-1 / D2: one `instagram` destination per channel whose linked Facebook
   * Page has an Instagram row (account_ref = IG user ID, linked to that row).
   * Born disabled; a re-run never duplicates (PK) and keeps the owner's switch
   * — unless the Page's Instagram account changed, then it follows the new
   * account and is switched off (a switch is never carried to another account).
   */
  function seedInstagramDestinations() {
    return guarded(async () => {
      const rows = await dbClient(
        `INSERT INTO channel_destinations (channel_slug, platform, account_ref, social_account_id, enabled, config, updated_at)
         SELECT DISTINCT ON (d.channel_slug) d.channel_slug, 'instagram', ig.external_id, ig.id, false, '{}'::jsonb, $1::timestamptz
         FROM channel_destinations d
         JOIN social_accounts p ON p.id = d.social_account_id AND p.platform = 'facebook' AND p.account_type = 'page'
         JOIN social_accounts ig ON ig.parent_account_id = p.id AND ig.platform = 'instagram'
         WHERE d.platform = 'facebook'
         ORDER BY d.channel_slug, ig.connected_at DESC
         ON CONFLICT (channel_slug, platform) DO UPDATE SET
           enabled = channel_destinations.enabled AND channel_destinations.account_ref IS NOT DISTINCT FROM EXCLUDED.account_ref,
           account_ref = EXCLUDED.account_ref, social_account_id = EXCLUDED.social_account_id, updated_at = EXCLUDED.updated_at
         RETURNING channel_slug, (xmax = 0) AS created`,
        [now()],
      );
      return { ok: true, created: rows.filter((r) => r.created === true).length, channels: rows.map((r) => r.channel_slug) };
    });
  }

  /** One account with its parent link and status — never token material. */
  function getAccount(id) {
    return guarded(async () => {
      if (!isStr(id)) return { ok: false, error: 'id_required' };
      const rows = await dbClient(
        `SELECT id, platform, external_id, parent_account_id, account_type, handle, status FROM social_accounts WHERE id = $1`,
        [id],
      );
      return rows.length ? { ok: true, account: rows[0] } : { ok: false, error: 'not_found' };
    });
  }

  /**
   * S3-4 / D7: an Instagram container that EXPIRED or ERRORed before it was
   * published may be replaced by ONE fresh container. Only from the handle the
   * caller saw (a stale run never overwrites); the old one is kept in
   * options.replaced_handles so the adapter allows the swap at most once.
   */
  function replaceHandle(id, oldHandle, newHandle, contentHash = null) {
    return guarded(async () => {
      if (!isStr(id) || !isStr(oldHandle) || !isStr(newHandle)) return { ok: false, error: 'id_and_handles_required' };
      const rows = await dbClient(
        `UPDATE publications SET external_handle = $3, status = 'uploading', content_hash = COALESCE($5, content_hash),
           options = COALESCE(options, '{}'::jsonb) || jsonb_build_object('replaced_handles', COALESCE(options->'replaced_handles', '[]'::jsonb) || to_jsonb($2::text)),
           updated_at = $4
         WHERE id = $1 AND external_handle = $2
         RETURNING id`,
        [id, oldHandle, newHandle, now(), contentHash],
      );
      return rows.length ? { ok: true } : { ok: false, error: 'handle_changed' };
    });
  }

  function getPublication(id) {
    return guarded(async () => {
      if (!isStr(id)) return { ok: false, error: 'id_required' };
      const rows = await dbClient(`SELECT ${PUBLICATION_COLS} FROM publications WHERE id = $1`, [id]);
      return rows.length ? { ok: true, publication: rows[0] } : { ok: false, error: 'not_found' };
    });
  }

  return {
    ensureSchema, seedDestination, listDestinations, enqueuePublication, claimDue, recordAttempt, finishPublication, listForChannel,
    upsertAccount, listAccounts, getAccountToken, setAccountStatus, revokeMetaAccounts, linkDestinations, destinationsWithAccounts, destinationRefs, pruneUnmappedPages,
    setDestinationEnabled, markUploading, countPostedOnDay, holdAccountRows, releaseAuthHolds, releaseHeld, cancelPublication, retryPublication, getPublication,
    seedInstagramDestinations, getAccount, replaceHandle,
  };
}

/** Production entry: lazy DB import; null when Neon is not configured. */
export async function getSocialStore({ warn } = {}) {
  try {
    const { db, dbReady } = await import('../db.mjs');
    if (!dbReady || !db) return null;
    const { adaptPostgres } = await import('../provider-routing.js');
    return makeSocialStore({ dbClient: adaptPostgres(db), warn });
  } catch {
    return null;
  }
}
