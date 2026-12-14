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

// Columns safe to return to Studio / logs (no token material exists on this table).
export const PUBLICATION_COLS = `id, dedupe_key, channel_slug, platform, social_account_id, account_ref, source_kind,
  source_video_id, job_id, source_asset, content_hash, caption, title, options, status, scheduled_for,
  external_handle, external_post_id, permalink, attempts, next_attempt_at, last_error_class, last_error,
  created_at, updated_at`;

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
      } = p;
      if (!isStr(channelSlug)) return { ok: false, error: 'channel_slug_required' };
      if (!PLATFORMS.includes(platform)) return { ok: false, error: 'invalid_platform' };
      if (!isStr(accountRef)) return { ok: false, error: 'account_ref_required' };
      if (!SOURCE_KINDS.includes(sourceKind)) return { ok: false, error: 'invalid_source_kind' };
      if (!isStr(sourceVideoId)) return { ok: false, error: 'source_video_id_required' };
      const id = randomUUID();
      const key = publicationDedupeKey({ platform, accountRef, sourceVideoId, variant });
      const inserted = await dbClient(
        `INSERT INTO publications (id, dedupe_key, channel_slug, platform, social_account_id, account_ref, source_kind,
           source_video_id, job_id, source_asset, content_hash, caption, title, options, status, scheduled_for)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         ON CONFLICT (dedupe_key) DO NOTHING
         RETURNING id`,
        [id, key, channelSlug, platform, socialAccountId, accountRef, sourceKind, sourceVideoId, jobId,
          sourceAsset && typeof sourceAsset === 'object' ? sourceAsset : null, contentHash, // jsonb: pass objects (postgres.js serializes; a string would be double-encoded)
          caption ? String(caption).slice(0, 2200) : null, title ? String(title).slice(0, 255) : null,
          options && typeof options === 'object' ? options : {}, 'queued', scheduledFor],
      );
      const rows = await dbClient(`SELECT ${PUBLICATION_COLS} FROM publications WHERE dedupe_key = $1`, [key]);
      if (inserted.length > 0) return { ok: true, created: true, publication: rows[0] ?? { id, dedupe_key: key, status: 'queued' } };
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
   */
  async function claimDue({ limit = 10, leadMs = 0 } = {}) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      const at = now();
      const horizon = new Date(at.getTime() + Math.max(0, leadMs));
      const n = Math.max(1, Math.min(100, Number(limit) || 10));
      const rows = await dbClient(
        `UPDATE publications SET status = 'processing', attempts = attempts + 1, updated_at = $1
         WHERE id IN (
           SELECT id FROM publications
           WHERE status = 'queued'
             AND (next_attempt_at IS NULL OR next_attempt_at <= $1)
             AND (scheduled_for IS NULL OR scheduled_for <= $2)
           ORDER BY created_at
           LIMIT $3
           FOR UPDATE SKIP LOCKED
         )
         RETURNING ${PUBLICATION_COLS}`,
        [at, horizon, n],
      );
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

  async function finishPublication(id, { status, lastErrorClass = null, lastError = null, externalHandle = null, externalPostId = null, permalink = null, nextAttemptAt = null } = {}) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      if (!isStr(id)) return { ok: false, error: 'id_required' };
      if (!PUBLICATION_STATUSES.includes(status)) return { ok: false, error: 'invalid_status' };
      const rows = await dbClient(
        `UPDATE publications SET status = $2, last_error_class = $3, last_error = $4,
           external_handle = COALESCE($5, external_handle), external_post_id = COALESCE($6, external_post_id),
           permalink = COALESCE($7, permalink), next_attempt_at = $8, updated_at = $9
         WHERE id = $1
         RETURNING id, status`,
        [id, status, lastErrorClass, lastError ? redactSecrets(lastError) : null, externalHandle, externalPostId, permalink, nextAttemptAt, now()],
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

  return { ensureSchema, seedDestination, listDestinations, enqueuePublication, claimDue, recordAttempt, finishPublication, listForChannel };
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
