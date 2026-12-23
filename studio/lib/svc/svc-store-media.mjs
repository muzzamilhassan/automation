// #132 public service, slice S3 — svc store: media, posts and deletion
// (spec D6, D11, data model, store contract; EARS SVC-4, SVC-15, SVC-18,
// SVC-19, SVC-24, SVC-36).
//
// Kept apart from svc-store.mjs (slice S1: creators + sessions) so the two
// slices could be built in parallel; the lead may merge them. svc_creators is
// S1's table: this module only reads it (status) and deletes a creator row in
// deleteCreatorData, and refuses to create its own tables until it exists.
//
// House pattern (social-store.mjs): ensure-schema on first use, injected
// dbClient `(sqlText, params) -> Promise<rows>`, every method returns
// { ok, ... } and NEVER throws, one warn per error class.
//
// Tenancy (D1 rule 5, D4): every creator function takes creatorId FIRST — the
// session's creator, never a request value — and every statement filters by
// it. Another creator's object answers not_found (the route's 404), so ids of
// other tenants are never confirmed. Global functions (cleanup, budget) are
// named for the job that may call them and never take request input.
import { randomInt } from 'node:crypto';
import { makeSocialStore, PUBLICATION_COLS, redactSecrets } from '../social/social-store.mjs';

// N6 — the upload route (S4) enforces these; the store refuses impossible sizes.
// N2 (owner, 23 Dec): Vercel Hobby, so the "Hobby guards" apply — 100 MB files
// (was 250), a 0.3 GB store (was 20; Hobby's 1 GB Blob limit is per account
// and the panel's own stores already use ~385 MB), 8 GB of Blob reads a month,
// and never-scheduled uploads kept 3 days (was 14). The budgets' env vars
// (SVC_STORE_BUDGET_GB, SVC_TRANSFER_BUDGET_GB) are read by the routes; these
// are their defaults. The svc store's token is SVC_BLOB_READ_WRITE_TOKEN (the
// panel's BLOB_READ_WRITE_TOKEN is another store) — read by S4, not here.
export const MEDIA_MAX_BYTES = 104_857_600;
export const STORE_BUDGET_GB_DEFAULT = 0.3;
export const TRANSFER_BUDGET_GB_DEFAULT = 8;
export const UNSCHEDULED_KEEP_DAYS = 3;
export const MEDIA_MAX_WAITING = 10;
export const MEDIA_MAX_PER_30_DAYS = 30;
export const CAPTION_MAX = 2200; // UTF-16 units (JS string length), TikTok's limit
export const SVC_PLATFORMS = ['tiktok']; // launch scope (N1): creators post to TikTok only
export const DELETION_SOURCES = ['creator', 'tiktok', 'meta'];
const DELETION_STATUSES = ['received', 'done'];
const POSTS_MAX = 50;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE_RE = /^[A-Z0-9]{16}$/;
const CODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);

/** SVC-18: the only blob path a creator's media may have. */
export function mediaPathname(creatorId, mediaId) {
  return `svc/${creatorId}/${mediaId}.mp4`;
}

/** The Hobby transfer guard counts Blob reads per calendar month, UTC ('YYYY-MM'). */
export function blobReadMonth(d) {
  return new Date(d).toISOString().slice(0, 7);
}

/** D11: a 16-character [A-Z0-9] confirmation code (no PII). */
export function newDeletionCode() {
  let s = '';
  for (let i = 0; i < 16; i += 1) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return s;
}

const SVC_MEDIA_DDL = [
  `CREATE TABLE IF NOT EXISTS svc_media (
    id uuid PRIMARY KEY,
    creator_id uuid NOT NULL REFERENCES svc_creators (id) ON DELETE CASCADE,
    blob_pathname text NOT NULL,
    bytes bigint,
    sha256 text,
    duration_s numeric,
    width integer,
    height integer,
    status text NOT NULL CHECK (status IN ('uploading', 'ready', 'rejected', 'deleted')),
    reject_reason text,
    created_at timestamptz NOT NULL DEFAULT now(),
    delete_after timestamptz
  )`,
  `CREATE INDEX IF NOT EXISTS svc_media_creator_idx ON svc_media (creator_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS svc_media_cleanup_idx ON svc_media (status, delete_after)`,
  `CREATE TABLE IF NOT EXISTS svc_deletion_requests (
    code text PRIMARY KEY CHECK (code ~ '^[A-Z0-9]{16}$'),
    source text NOT NULL CHECK (source IN ('creator', 'tiktok', 'meta')),
    status text NOT NULL CHECK (status IN ('received', 'done')),
    created_at timestamptz NOT NULL DEFAULT now(),
    done_at timestamptz
  )`,
  // N2 Hobby guard (SVC-17): Blob bytes read per UTC month — publisher
  // downloads + previews. One small row a month; no PII.
  `CREATE TABLE IF NOT EXISTS svc_blob_reads (
    month text PRIMARY KEY CHECK (month ~ '^[0-9]{4}-[0-9]{2}$'),
    bytes bigint NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  // Data model: social_accounts.creator_id REFERENCES svc_creators ON DELETE
  // CASCADE. The column comes from social-store (it must exist before
  // svc_creators does); the FK is added here, once, when both exist. Every
  // live row has creator_id NULL, so validation is instant; the lock wait is
  // capped like the social migration.
  `DO $svcfk$
  BEGIN
    PERFORM set_config('lock_timeout', '10s', true);
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'social_accounts'::regclass AND conname = 'social_accounts_creator_fk') THEN
      BEGIN
        ALTER TABLE social_accounts ADD CONSTRAINT social_accounts_creator_fk FOREIGN KEY (creator_id) REFERENCES svc_creators (id) ON DELETE CASCADE;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END;
    END IF;
  END
  $svcfk$`,
];

// Publication columns qualified with p. (getPost joins svc_media).
const P_COLS = PUBLICATION_COLS.split(',').map((c) => 'p.' + c.trim()).join(', ');
// Post statuses that no longer (or not yet) need the video's blob; any other status keeps it.
const MEDIA_FREE_STATUSES = `('draft', 'published', 'failed', 'cancelled')`;

function errorClass(e) {
  const msg = String(e && e.message ? e.message : e);
  if (/duplicate key|unique constraint|foreign key|violates|conflict/i.test(msg)) return 'constraint';
  if (/econn(refused|reset|aborted)|etimedout|enotfound|eai_again|connection|timeout|timed out|terminated|too many (clients|connections)/i.test(msg)) return 'connection';
  return 'other';
}

const num = (v) => (v === null || v === undefined ? null : Number(v));
const mediaOut = (m) => ({ ...m, bytes: num(m.bytes), duration_s: num(m.duration_s) });

export function makeSvcMediaStore(deps) {
  const dbClient = deps?.dbClient;
  if (typeof dbClient !== 'function') {
    throw new TypeError('makeSvcMediaStore: deps.dbClient must be a function (sqlText, params) -> Promise<rows>');
  }
  const warn = typeof deps.warn === 'function' ? deps.warn : console.warn;
  const now = typeof deps.now === 'function' ? deps.now : () => new Date();
  const social = makeSocialStore({ dbClient, warn, now });

  let schemaReady = false;
  const warned = new Set();
  const degrade = (e) => {
    const cls = errorClass(e);
    if (!warned.has(cls)) {
      warned.add(cls);
      warn(`[svc-store-media] degraded (${cls}) (${redactSecrets(e, 200)})`);
    }
    return { ok: false, error: redactSecrets(e, 200) };
  };

  async function ensureSchema() {
    if (schemaReady) return { ok: true };
    try {
      const s = await social.ensureSchema(); // tenancy columns first (publications/social_accounts)
      if (!s.ok) return s;
      const t = await dbClient(`SELECT to_regclass('svc_creators') IS NOT NULL AS present`, []);
      if (!t[0]?.present) return { ok: false, error: 'svc_creators_missing' };
      for (const ddl of SVC_MEDIA_DDL) await dbClient(ddl, []);
      schemaReady = true;
      return { ok: true };
    } catch (e) {
      return degrade(e);
    }
  }

  const guarded = async (fn) => {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      return await fn();
    } catch (e) {
      return degrade(e);
    }
  };
  /** Creator-scoped: refuses before any query unless creatorId is a uuid. */
  const scoped = (creatorId, fn) => (isUuid(creatorId) ? guarded(fn) : Promise.resolve({ ok: false, error: 'creator_id_required' }));

  // -------------------------------------------------------------------------
  // media (D6)
  // -------------------------------------------------------------------------
  /** SVC-18: a new upload row ('uploading'); the path must be svc/<creatorId>/<id>.mp4. */
  function createMedia(creatorId, { id, pathname } = {}) {
    return scoped(creatorId, async () => {
      if (!isUuid(id)) return { ok: false, error: 'id_required' };
      if (pathname !== mediaPathname(creatorId, id)) return { ok: false, error: 'bad_pathname' };
      const rows = await dbClient(
        `INSERT INTO svc_media (id, creator_id, blob_pathname, status, created_at)
         VALUES ($1, $2, $3, 'uploading', $4)
         ON CONFLICT (id) DO NOTHING
         RETURNING id, status`,
        [id, creatorId, pathname, now()],
      );
      return rows.length ? { ok: true, media: rows[0] } : { ok: false, error: 'duplicate' };
    });
  }

  /** The upload finished (Blob callback; may repeat). */
  function markMediaReady(creatorId, id, { bytes, sha256 = null, durationS = null, width = null, height = null } = {}) {
    return scoped(creatorId, async () => {
      if (!isUuid(id)) return { ok: false, error: 'not_found' };
      if (!Number.isInteger(bytes) || bytes < 1 || bytes > MEDIA_MAX_BYTES) return { ok: false, error: 'bad_bytes' };
      const rows = await dbClient(
        `UPDATE svc_media SET status = 'ready', bytes = $3, sha256 = COALESCE($4, sha256), duration_s = COALESCE($5, duration_s),
           width = COALESCE($6, width), height = COALESCE($7, height)
         WHERE id = $1 AND creator_id = $2 AND status IN ('uploading', 'ready')
         RETURNING id, status`,
        [id, creatorId, bytes, sha256, durationS, width, height],
      );
      return rows.length ? { ok: true, media: rows[0] } : { ok: false, error: 'not_found' };
    });
  }

  /** A video that can't be posted (publisher's terminal_media, or a failed check). */
  function markMediaRejected(creatorId, id, reason = null) {
    return scoped(creatorId, async () => {
      if (!isUuid(id)) return { ok: false, error: 'not_found' };
      const rows = await dbClient(
        `UPDATE svc_media SET status = 'rejected', reject_reason = $3
         WHERE id = $1 AND creator_id = $2 AND status IN ('uploading', 'ready')
         RETURNING id, status`,
        [id, creatorId, reason ? redactSecrets(reason, 200) : null],
      );
      return rows.length ? { ok: true, media: rows[0] } : { ok: false, error: 'not_found' };
    });
  }

  function listMedia(creatorId, { limit = 50 } = {}) {
    return scoped(creatorId, async () => {
      const n = Math.max(1, Math.min(100, Number(limit) || 50));
      const rows = await dbClient(
        `SELECT id, status, bytes, duration_s, width, height, reject_reason, created_at FROM svc_media
         WHERE creator_id = $1 AND status <> 'deleted'
         ORDER BY created_at DESC LIMIT $2`,
        [creatorId, n],
      );
      return { ok: true, media: rows.map(mediaOut) };
    });
  }

  /** One media row of this creator, with its blob path (preview, SVC-18). */
  function getMedia(creatorId, id) {
    return scoped(creatorId, async () => {
      if (!isUuid(id)) return { ok: false, error: 'not_found' };
      const rows = await dbClient(
        `SELECT id, status, blob_pathname, bytes, duration_s, width, height, created_at FROM svc_media
         WHERE id = $1 AND creator_id = $2 AND status <> 'deleted'`,
        [id, creatorId],
      );
      return rows.length ? { ok: true, media: mediaOut(rows[0]) } : { ok: false, error: 'not_found' };
    });
  }

  /**
   * DELETE /api/svc/media: refused (in_use → 409) while a post that isn't a
   * draft or finished uses it. Otherwise one statement marks it deleted (the
   * blob goes now via the route, or via cleanup) and cancels its drafts.
   */
  function deleteMedia(creatorId, id) {
    return scoped(creatorId, async () => {
      if (!isUuid(id)) return { ok: false, error: 'not_found' };
      const rows = await dbClient(
        `WITH m AS (
           SELECT id FROM svc_media WHERE id = $2 AND creator_id = $1 AND status <> 'deleted'
         ), busy AS (
           SELECT 1 FROM publications WHERE media_id IN (SELECT id FROM m) AND creator_id = $1
             AND status NOT IN ${MEDIA_FREE_STATUSES} LIMIT 1
         ), drafts AS (
           UPDATE publications SET status = 'cancelled', last_error_class = 'media_deleted', next_attempt_at = NULL, updated_at = $3
           WHERE media_id IN (SELECT id FROM m) AND creator_id = $1 AND status = 'draft' AND NOT EXISTS (SELECT 1 FROM busy)
           RETURNING id
         ), gone AS (
           UPDATE svc_media SET status = 'deleted', delete_after = $3
           WHERE id IN (SELECT id FROM m) AND NOT EXISTS (SELECT 1 FROM busy)
           RETURNING blob_pathname
         )
         SELECT (SELECT count(*) FROM m)::int AS found, (SELECT count(*) FROM busy)::int AS busy,
                (SELECT blob_pathname FROM gone) AS blob_pathname, (SELECT count(*) FROM drafts)::int AS cancelled`,
        [creatorId, id, now()],
      );
      const r = rows[0] || {};
      if (!Number(r.found)) return { ok: false, error: 'not_found' };
      if (Number(r.busy)) return { ok: false, error: 'in_use' };
      return { ok: true, blobPathname: r.blob_pathname, cancelledDrafts: Number(r.cancelled || 0) };
    });
  }

  /** N6 inputs: waiting (uploading/ready) media and uploads in the last 30 days. */
  function mediaQuota(creatorId) {
    return scoped(creatorId, async () => {
      const rows = await dbClient(
        `SELECT count(*) FILTER (WHERE status IN ('uploading', 'ready'))::int AS waiting,
                count(*) FILTER (WHERE created_at >= $2)::int AS uploads30d
         FROM svc_media WHERE creator_id = $1`,
        [creatorId, new Date(now().getTime() - 30 * 86_400_000)],
      );
      return { ok: true, waiting: Number(rows[0]?.waiting || 0), uploads30d: Number(rows[0]?.uploads30d || 0) };
    });
  }

  /** D6 store budget (global): bytes of every media whose blob still exists. */
  function storeBytesTotal() {
    return guarded(async () => {
      const rows = await dbClient(
        `SELECT COALESCE(sum(bytes), 0)::text AS total FROM svc_media WHERE status <> 'deleted' OR delete_after IS NOT NULL`,
        [],
      );
      return { ok: true, bytes: Number(rows[0]?.total || 0) };
    });
  }

  /**
   * SVC-19 (cleanup job only, global): media whose blob is due for deletion —
   * deleted by the creator, or no pending post and either 24 h after the last
   * confirmed post changed (the publisher deletes right away; this catches
   * leftovers), or UNSCHEDULED_KEEP_DAYS after upload if never confirmed.
   */
  function mediaDueForCleanup({ limit = 100 } = {}) {
    return guarded(async () => {
      const n = Math.max(1, Math.min(500, Number(limit) || 100));
      const rows = await dbClient(
        `SELECT m.id, m.creator_id, m.blob_pathname FROM svc_media m
         WHERE (m.status = 'deleted' AND m.delete_after IS NOT NULL AND m.delete_after <= $1)
            OR (m.status IN ('uploading', 'ready', 'rejected')
                AND NOT EXISTS (SELECT 1 FROM publications p WHERE p.media_id = m.id AND p.creator_id = m.creator_id
                                  AND p.status NOT IN ${MEDIA_FREE_STATUSES})
                AND COALESCE(
                      (SELECT max(p.updated_at) + interval '24 hours' FROM publications p
                       WHERE p.media_id = m.id AND p.creator_id = m.creator_id AND p.consented_at IS NOT NULL),
                      m.created_at + make_interval(days => $3)) <= $1)
         ORDER BY m.created_at LIMIT $2`,
        [now(), n, UNSCHEDULED_KEEP_DAYS],
      );
      return { ok: true, media: rows };
    });
  }

  /** Cleanup job: the blob is gone — keep the row (30-day upload count), cancel its drafts. */
  function markBlobDeleted(id) {
    return guarded(async () => {
      if (!isUuid(id)) return { ok: false, error: 'not_found' };
      const rows = await dbClient(
        `WITH m AS (
           UPDATE svc_media SET status = 'deleted', delete_after = NULL WHERE id = $1 RETURNING id, creator_id
         ), drafts AS (
           UPDATE publications SET status = 'cancelled', last_error_class = 'media_deleted', next_attempt_at = NULL, updated_at = $2
           WHERE media_id IN (SELECT id FROM m) AND creator_id IN (SELECT creator_id FROM m) AND status = 'draft'
           RETURNING id
         )
         SELECT (SELECT count(*) FROM m)::int AS found, (SELECT count(*) FROM drafts)::int AS cancelled`,
        [id, now()],
      );
      return Number(rows[0]?.found) ? { ok: true, cancelledDrafts: Number(rows[0].cancelled || 0) } : { ok: false, error: 'not_found' };
    });
  }

  /**
   * N2 Hobby guard (SVC-17), global: add bytes read from Blob (a publisher
   * download or a preview) to this UTC month's total. Returns the new total.
   */
  function recordBlobRead(bytes) {
    return guarded(async () => {
      if (!Number.isInteger(bytes) || bytes < 1) return { ok: false, error: 'bad_bytes' };
      const at = now();
      const rows = await dbClient(
        `INSERT INTO svc_blob_reads (month, bytes, updated_at) VALUES ($1, $2, $3)
         ON CONFLICT (month) DO UPDATE SET bytes = svc_blob_reads.bytes + EXCLUDED.bytes, updated_at = EXCLUDED.updated_at
         RETURNING bytes::text AS bytes`,
        [blobReadMonth(at), bytes, at],
      );
      return { ok: true, bytes: Number(rows[0]?.bytes || 0) };
    });
  }

  /** N2 Hobby guard, global: Blob bytes read so far this UTC month (0 when none). */
  function blobReadsThisMonth() {
    return guarded(async () => {
      const rows = await dbClient(`SELECT bytes::text AS bytes FROM svc_blob_reads WHERE month = $1`, [blobReadMonth(now())]);
      return { ok: true, bytes: Number(rows[0]?.bytes || 0) };
    });
  }

  /** D11 step 3: every blob this creator may still have (deleted rows whose blob is pending included). */
  function listCreatorBlobs(creatorId) {
    return scoped(creatorId, async () => {
      const rows = await dbClient(
        `SELECT id, blob_pathname FROM svc_media WHERE creator_id = $1 AND (status <> 'deleted' OR delete_after IS NOT NULL)`,
        [creatorId],
      );
      return { ok: true, blobs: rows };
    });
  }

  // -------------------------------------------------------------------------
  // posts (D7, D9, store contract)
  // -------------------------------------------------------------------------
  /**
   * POST /api/svc/posts: a draft for the creator's own ready video on their
   * own connected account (one post per video per account: the dedupe key).
   * A cancelled draft of the same pair comes back as a draft.
   */
  function createDraft(creatorId, { mediaId, accountId } = {}) {
    return scoped(creatorId, async () => {
      if (!isUuid(mediaId) || !isUuid(accountId)) return { ok: false, error: 'not_found' };
      const at = now();
      const rows = await dbClient(
        `INSERT INTO publications (id, dedupe_key, channel_slug, platform, social_account_id, account_ref, source_kind, source_video_id,
           source_asset, options, status, origin, creator_id, media_id, created_at, updated_at)
         SELECT gen_random_uuid(), a.platform || ':' || a.external_id || ':' || m.id::text || ':default', NULL, a.platform, a.id, a.external_id,
           'upload', m.id::text, jsonb_build_object('kind', 'blob', 'pathname', m.blob_pathname), '{}'::jsonb, 'draft', 'svc', m.creator_id, m.id, $4::timestamptz, $4::timestamptz
         FROM svc_media m
         JOIN social_accounts a ON a.id = $3 AND a.creator_id = m.creator_id AND a.status = 'connected' AND a.platform = ANY(string_to_array($5::text, ','))
         WHERE m.id = $2 AND m.creator_id = $1 AND m.status = 'ready'
         ON CONFLICT (dedupe_key) DO UPDATE SET status = 'draft', social_account_id = EXCLUDED.social_account_id, source_asset = EXCLUDED.source_asset, caption = NULL, options = '{}'::jsonb, scheduled_for = NULL,
           consented_at = NULL, attempts = 0, next_attempt_at = NULL, last_error_class = NULL, last_error = NULL, updated_at = EXCLUDED.updated_at
         WHERE publications.status = 'cancelled' AND publications.external_handle IS NULL AND publications.creator_id = EXCLUDED.creator_id
         RETURNING id, status`,
        [creatorId, mediaId, accountId, at, SVC_PLATFORMS.join(',')],
      );
      if (rows.length) return { ok: true, id: rows[0].id, status: rows[0].status };
      const dup = await dbClient(
        `SELECT p.id FROM publications p JOIN social_accounts a ON a.id = $3 AND a.creator_id = $1
         WHERE p.dedupe_key = a.platform || ':' || a.external_id || ':' || $2::text || ':default' AND p.creator_id = $1`,
        [creatorId, mediaId, accountId],
      );
      return dup.length ? { ok: false, error: 'duplicate', id: dup[0].id } : { ok: false, error: 'not_found' };
    });
  }

  async function notFoundOrNotAllowed(creatorId, id) {
    const rows = await dbClient(`SELECT status FROM publications WHERE id = $1 AND creator_id = $2`, [id, creatorId]);
    return rows.length ? { ok: false, error: 'not_allowed', status: rows[0].status } : { ok: false, error: 'not_found' };
  }

  /**
   * SVC-24: Post now / Schedule. Stores the caption and the composer's TikTok
   * choices (validated by svc-compose before this), sets consented_at to this
   * moment and queues the row. Works for a draft and for the operator's
   * pipeline awaiting_confirm row (D9; its pipeline options are kept).
   * scheduledFor null = now.
   */
  function confirmPost(creatorId, id, { caption = '', tiktok, scheduledFor = null } = {}) {
    return scoped(creatorId, async () => {
      if (!isUuid(id)) return { ok: false, error: 'not_found' };
      const text = caption == null ? '' : String(caption);
      if (text.length > CAPTION_MAX) return { ok: false, error: 'caption_too_long' };
      if (!tiktok || typeof tiktok !== 'object' || Array.isArray(tiktok)) return { ok: false, error: 'tiktok_options_required' };
      const at = now();
      const when = scheduledFor ? new Date(scheduledFor) : at;
      if (Number.isNaN(when.getTime())) return { ok: false, error: 'bad_time' };
      const rows = await dbClient(
        `UPDATE publications SET caption = $3, options = COALESCE(options, '{}'::jsonb) || jsonb_build_object('tiktok', $4::jsonb),
           scheduled_for = $5, consented_at = $6, status = 'queued', next_attempt_at = NULL, last_error_class = NULL, last_error = NULL, updated_at = $6
         WHERE id = $1 AND creator_id = $2 AND status IN ('draft', 'awaiting_confirm') AND external_handle IS NULL
         RETURNING id, status, scheduled_for, consented_at`,
        [id, creatorId, text, tiktok, when, at],
      );
      return rows.length ? { ok: true, publication: rows[0] } : notFoundOrNotAllowed(creatorId, id);
    });
  }

  /** DELETE /api/svc/posts/[id]: draft/queued/awaiting_confirm, only before TikTok has it. */
  function cancelPost(creatorId, id) {
    return scoped(creatorId, async () => {
      if (!isUuid(id)) return { ok: false, error: 'not_found' };
      const rows = await dbClient(
        `UPDATE publications SET status = 'cancelled', last_error_class = 'cancelled_by_user', next_attempt_at = NULL, updated_at = $3
         WHERE id = $1 AND creator_id = $2 AND status IN ('draft', 'queued', 'awaiting_confirm') AND external_handle IS NULL
         RETURNING id, status`,
        [id, creatorId, now()],
      );
      return rows.length ? { ok: true, publication: rows[0] } : notFoundOrNotAllowed(creatorId, id);
    });
  }

  /** "My posts": the creator's rows, newest first, with the account name (never another tenant's). */
  function listPosts(creatorId, limit = POSTS_MAX) {
    return scoped(creatorId, async () => {
      const n = Math.max(1, Math.min(POSTS_MAX, Number(limit) || POSTS_MAX));
      const rows = await dbClient(
        `SELECT p.id, p.platform, p.status, p.origin, p.media_id, p.caption, p.scheduled_for, p.permalink, p.last_error_class, p.last_error,
                p.created_at, p.updated_at, p.published_at, p.consented_at, a.display_name AS account_name
         FROM publications p LEFT JOIN social_accounts a ON a.id = p.social_account_id AND a.creator_id = p.creator_id
         WHERE p.creator_id = $1 ORDER BY p.created_at DESC LIMIT $2`,
        [creatorId, n],
      );
      return { ok: true, posts: rows };
    });
  }

  /** The composer's row, with its video's duration (D7 length check). */
  function getPost(creatorId, id) {
    return scoped(creatorId, async () => {
      if (!isUuid(id)) return { ok: false, error: 'not_found' };
      const rows = await dbClient(
        `SELECT ${P_COLS}, m.duration_s AS media_duration_s, m.bytes AS media_bytes, m.status AS media_status
         FROM publications p LEFT JOIN svc_media m ON m.id = p.media_id AND m.creator_id = p.creator_id
         WHERE p.id = $1 AND p.creator_id = $2`,
        [id, creatorId],
      );
      if (!rows.length) return { ok: false, error: 'not_found' };
      const r = rows[0];
      return { ok: true, post: { ...r, media_duration_s: num(r.media_duration_s), media_bytes: num(r.media_bytes) } };
    });
  }

  // -------------------------------------------------------------------------
  // deletion (D11, SVC-36)
  // -------------------------------------------------------------------------
  /**
   * D11 steps 3–5 in the database, one statement, only while the creator is
   * 'deleting' (S8 sets it, revokes sessions, revokes at TikTok and deletes
   * the blobs first). Deletes svc posts + attempts, media rows, the
   * creator's accounts and the creator row; the operator's pipeline rows are
   * detached (creator_id NULL) and cancelled if not yet sent. A repeat finds
   * nothing (not_deleting) — cleanup can call it safely.
   */
  function deleteCreatorData(creatorId) {
    return scoped(creatorId, async () => {
      const rows = await dbClient(
        `WITH c AS (
           SELECT id FROM svc_creators WHERE id = $1 AND status = 'deleting'
         ), svcp AS (
           SELECT id FROM publications WHERE creator_id IN (SELECT id FROM c) AND origin = 'svc'
         ), att AS (
           DELETE FROM publication_attempts WHERE publication_id IN (SELECT id FROM svcp) RETURNING 1
         ), posts AS (
           DELETE FROM publications WHERE id IN (SELECT id FROM svcp) RETURNING 1
         ), pipe AS (
           UPDATE publications SET creator_id = NULL, updated_at = $2,
             status = CASE WHEN external_handle IS NULL AND status IN ('queued', 'awaiting_confirm', 'held') THEN 'cancelled' ELSE status END,
             last_error_class = CASE WHEN external_handle IS NULL AND status IN ('queued', 'awaiting_confirm', 'held') THEN 'account_deleted' ELSE last_error_class END
           WHERE creator_id IN (SELECT id FROM c) AND origin = 'pipeline'
           RETURNING 1
         ), unlinked AS (
           UPDATE channel_destinations SET social_account_id = NULL, updated_at = $2
           WHERE social_account_id IN (SELECT id FROM social_accounts WHERE creator_id IN (SELECT id FROM c))
           RETURNING 1
         ), accs AS (
           DELETE FROM social_accounts WHERE creator_id IN (SELECT id FROM c) RETURNING 1
         ), media AS (
           DELETE FROM svc_media WHERE creator_id IN (SELECT id FROM c) RETURNING 1
         ), gone AS (
           DELETE FROM svc_creators WHERE id IN (SELECT id FROM c) RETURNING 1
         )
         SELECT (SELECT count(*) FROM c)::int AS found, (SELECT count(*) FROM posts)::int AS posts, (SELECT count(*) FROM att)::int AS attempts,
                (SELECT count(*) FROM pipe)::int AS pipeline, (SELECT count(*) FROM unlinked)::int AS unlinked,
                (SELECT count(*) FROM accs)::int AS accounts, (SELECT count(*) FROM media)::int AS media, (SELECT count(*) FROM gone)::int AS creators`,
        [creatorId, now()],
      );
      const r = rows[0] || {};
      if (!Number(r.found)) return { ok: false, error: 'not_deleting' };
      return {
        ok: true, posts: Number(r.posts || 0), attempts: Number(r.attempts || 0), pipelineDetached: Number(r.pipeline || 0),
        unlinkedDestinations: Number(r.unlinked || 0), accounts: Number(r.accounts || 0), media: Number(r.media || 0),
      };
    });
  }

  /** Cleanup job: creators a failed deletion left in 'deleting' (finished within 24 h). */
  function listDeletingCreators({ limit = 50 } = {}) {
    return guarded(async () => {
      const n = Math.max(1, Math.min(200, Number(limit) || 50));
      const rows = await dbClient(`SELECT id FROM svc_creators WHERE status = 'deleting' ORDER BY id LIMIT $1`, [n]);
      return { ok: true, ids: rows.map((r) => r.id) };
    });
  }

  /** D11: a deletion request by code (no PII). 'done' never goes back to 'received'. */
  function recordDeletion(code, source, status) {
    return guarded(async () => {
      if (typeof code !== 'string' || !CODE_RE.test(code)) return { ok: false, error: 'bad_code' };
      if (!DELETION_SOURCES.includes(source)) return { ok: false, error: 'bad_source' };
      if (!DELETION_STATUSES.includes(status)) return { ok: false, error: 'bad_status' };
      const at = now();
      const rows = await dbClient(
        `INSERT INTO svc_deletion_requests (code, source, status, created_at, done_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (code) DO UPDATE SET
           status = CASE WHEN svc_deletion_requests.status = 'done' THEN 'done' ELSE EXCLUDED.status END,
           done_at = COALESCE(svc_deletion_requests.done_at, EXCLUDED.done_at)
         RETURNING code, status`,
        [code, source, status, at, status === 'done' ? at : null],
      );
      return { ok: true, deletion: rows[0] };
    });
  }

  /** The public status page (/data-deletion/status/<code>). */
  function getDeletion(code) {
    return guarded(async () => {
      if (typeof code !== 'string' || !CODE_RE.test(code)) return { ok: false, error: 'not_found' };
      const rows = await dbClient(`SELECT code, source, status, created_at, done_at FROM svc_deletion_requests WHERE code = $1`, [code]);
      return rows.length ? { ok: true, deletion: rows[0] } : { ok: false, error: 'not_found' };
    });
  }

  return {
    ensureSchema,
    createMedia, markMediaReady, markMediaRejected, listMedia, getMedia, deleteMedia, mediaQuota, storeBytesTotal,
    mediaDueForCleanup, markBlobDeleted, listCreatorBlobs, recordBlobRead, blobReadsThisMonth,
    createDraft, confirmPost, cancelPost, listPosts, getPost,
    deleteCreatorData, listDeletingCreators, recordDeletion, getDeletion,
  };
}

/** Production entry: lazy DB import; null when Neon is not configured. */
export async function getSvcMediaStore({ warn } = {}) {
  try {
    const { db, dbReady } = await import('../db.mjs');
    if (!dbReady || !db) return null;
    const { adaptPostgres } = await import('../provider-routing.js');
    return makeSvcMediaStore({ dbClient: adaptPostgres(db), warn });
  } catch {
    return null;
  }
}
