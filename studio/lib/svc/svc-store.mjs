// Public service (spec 2026-12-23, "Data model" + "Interface contracts") —
// the creator-zone store. One factory, makeSvcStore({ dbClient }), split by
// slice:
//   S1 (this section)  svc_creators, svc_sessions
//   S3 (section below) svc_media, svc_deletion_requests, posts, deletion
//
// House pattern (lib/social/social-store.mjs): ensure-schema on first use,
// injected dbClient `(sqlText, params) -> Promise<rows>` with $1..$n, every
// method returns { ok, ... } and NEVER throws, one warn per error class.
// DDL is additive only (CREATE … IF NOT EXISTS).
//
// Tenancy (D1.5, SVC-4): every function that reads or writes a creator's
// data takes creatorId FIRST, and callers pass the id from the session
// (svc-auth.mjs), never from the request.
// Logs name creators only as svc:<id>, never by email (D12).
import { randomUUID } from 'node:crypto';

export const CREATOR_STATUSES = ['active', 'waitlisted', 'suspended', 'deleting'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v) => typeof v === 'string' && UUID.test(v);
const isStr = (v) => typeof v === 'string' && v.length > 0;

function errorClass(e) {
  const msg = String(e && e.message ? e.message : e);
  if (/duplicate key|unique constraint|foreign key|violates|conflict/i.test(msg)) return 'constraint';
  if (/econn(refused|reset|aborted)|etimedout|enotfound|eai_again|connection|timeout|timed out|terminated|too many (clients|connections)/i.test(msg)) return 'connection';
  return 'other';
}

export function makeSvcStore(deps) {
  const dbClient = deps?.dbClient;
  if (typeof dbClient !== 'function') {
    throw new TypeError('makeSvcStore: deps.dbClient must be a function (sqlText, params) -> Promise<rows>');
  }
  const warn = typeof deps.warn === 'function' ? deps.warn : console.warn;

  let schemaReady = false;
  const warned = new Set();
  const degrade = (e) => {
    const cls = errorClass(e);
    if (!warned.has(cls)) {
      warned.add(cls);
      // the class only — a constraint message can quote an email (D12)
      warn(`[svc-store] degraded (${cls})`);
    }
    return { ok: false, error: cls };
  };

  async function ensureSchema() {
    if (schemaReady) return { ok: true };
    try {
      for (const ddl of [...S1_DDL, ...S3_DDL]) await dbClient(ddl, []);
      schemaReady = true;
      return { ok: true };
    } catch (e) {
      return degrade(e);
    }
  }

  const ctx = { dbClient, ensureSchema, degrade };
  return { ensureSchema, ...s1Functions(ctx), ...s3Functions(ctx) };
}

// ===========================================================================
// S1 — creators and sessions
// ===========================================================================
const S1_DDL = [
  `CREATE TABLE IF NOT EXISTS svc_creators (
    id uuid PRIMARY KEY,
    email text NOT NULL UNIQUE,
    google_sub text NOT NULL UNIQUE,
    name text,
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','waitlisted','suspended','deleting')),
    is_operator boolean NOT NULL DEFAULT false,
    tos_version text,
    tos_accepted_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS svc_creators_one_operator ON svc_creators (is_operator) WHERE is_operator`,
  `CREATE TABLE IF NOT EXISTS svc_sessions (
    id bigserial PRIMARY KEY,
    token_hash text NOT NULL UNIQUE,
    creator_id uuid NOT NULL REFERENCES svc_creators (id) ON DELETE CASCADE,
    ip_hash text,
    user_agent text,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_used timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    revoked boolean NOT NULL DEFAULT false
  )`,
  `CREATE INDEX IF NOT EXISTS svc_sessions_creator_idx ON svc_sessions (creator_id)`,
];

const CREATOR_COLS = 'id, email, name, status, is_operator, tos_version, tos_accepted_at, created_at, last_seen_at';

export function creatorFromRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    email: r.email,
    name: r.name || '',
    status: r.status,
    isOperator: r.is_operator === true,
    tosVersion: r.tos_version || null,
    tosAcceptedAt: r.tos_accepted_at || null,
    createdAt: r.created_at || null,
    lastSeenAt: r.last_seen_at || null,
  };
}

function s1Functions({ dbClient, ensureSchema, degrade }) {
  async function creatorByGoogleSub(googleSub) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      if (!isStr(googleSub)) return { ok: false, error: 'google_sub_required' };
      const rows = await dbClient(`SELECT ${CREATOR_COLS} FROM svc_creators WHERE google_sub = $1 LIMIT 1`, [googleSub]);
      return { ok: true, creator: creatorFromRow(rows[0]) };
    } catch (e) {
      return degrade(e);
    }
  }

  /**
   * D3 / SVC-7 / SVC-8: first sign-in creates the row, a later one reuses it
   * (ON CONFLICT (google_sub)). The status is decided inside the INSERT:
   * the operator is always active; otherwise sign-up closed (open=false) or
   * active creators >= maxCreators → 'waitlisted'. An existing row keeps its
   * status; a newly accepted legal version is recorded with its time.
   */
  async function createOrGetCreator({ email, googleSub, name = '', isOperatorEmail = false, maxCreators = 50, open = false, tosVersion = null } = {}) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      if (!isStr(email)) return { ok: false, error: 'email_required' };
      if (!isStr(googleSub)) return { ok: false, error: 'google_sub_required' };
      const max = Number.isInteger(Number(maxCreators)) && Number(maxCreators) >= 0 ? Number(maxCreators) : 50;
      const rows = await dbClient(
        `INSERT INTO svc_creators (id, email, google_sub, name, status, is_operator, tos_version, tos_accepted_at, last_seen_at)
         SELECT $1::uuid, $2::text, $3::text, $4::text,
           CASE WHEN $5::boolean THEN 'active'
                WHEN NOT $6::boolean THEN 'waitlisted'
                WHEN (SELECT count(*) FROM svc_creators WHERE status = 'active') >= $7::int THEN 'waitlisted'
                ELSE 'active' END,
           $5::boolean, $8::text, CASE WHEN $8::text IS NULL THEN NULL ELSE now() END, now()
         ON CONFLICT (google_sub) DO UPDATE SET
           last_seen_at = now(),
           name = COALESCE(NULLIF(EXCLUDED.name, ''), svc_creators.name),
           tos_accepted_at = CASE WHEN EXCLUDED.tos_version IS NOT NULL
             AND EXCLUDED.tos_version IS DISTINCT FROM svc_creators.tos_version THEN now()
             ELSE svc_creators.tos_accepted_at END,
           tos_version = COALESCE(EXCLUDED.tos_version, svc_creators.tos_version)
         RETURNING ${CREATOR_COLS}, (xmax = 0) AS created`,
        [randomUUID(), String(email).toLowerCase(), googleSub, String(name || '').slice(0, 200), isOperatorEmail === true,
          open === true, max, isStr(tosVersion) ? tosVersion : null],
      );
      if (!rows[0]) return { ok: false, error: 'not_saved' };
      return { ok: true, creator: creatorFromRow(rows[0]), created: rows[0].created === true };
    } catch (e) {
      return degrade(e);
    }
  }

  async function getCreator(id) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      if (!isUuid(id)) return { ok: true, creator: null };
      const rows = await dbClient(`SELECT ${CREATOR_COLS} FROM svc_creators WHERE id = $1 LIMIT 1`, [id]);
      return { ok: true, creator: creatorFromRow(rows[0]) };
    } catch (e) {
      return degrade(e);
    }
  }

  // Operator console (S8) and deletion: active / waitlisted / suspended / deleting.
  // `by` is recorded by the caller's audit line; the row keeps no actor column.
  async function setCreatorStatus(id, status, by = null) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      if (!isUuid(id)) return { ok: true, changed: false };
      if (!CREATOR_STATUSES.includes(status)) return { ok: false, error: 'invalid_status' };
      const rows = await dbClient(
        `UPDATE svc_creators SET status = $2 WHERE id = $1 AND status IS DISTINCT FROM $2 RETURNING id`, [id, status]);
      return { ok: true, changed: rows.length > 0, by };
    } catch (e) {
      return degrade(e);
    }
  }

  async function createSession({ creatorId, tokenHash, ipHash = null, userAgent = '', expiresAt } = {}) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      if (!isUuid(creatorId)) return { ok: false, error: 'creator_id_required' };
      if (!/^[0-9a-f]{64}$/.test(String(tokenHash))) return { ok: false, error: 'token_hash_required' };
      const exp = new Date(expiresAt);
      if (Number.isNaN(exp.getTime())) return { ok: false, error: 'expires_at_required' };
      const rows = await dbClient(
        `INSERT INTO svc_sessions (token_hash, creator_id, ip_hash, user_agent, expires_at)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [tokenHash, creatorId, ipHash, String(userAgent || '').slice(0, 200), exp],
      );
      return { ok: true, id: rows[0]?.id ?? null };
    } catch (e) {
      return degrade(e);
    }
  }

  // The session row joined with its creator (one round trip per request).
  async function sessionByTokenHash(tokenHash) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      if (!/^[0-9a-f]{64}$/.test(String(tokenHash))) return { ok: true, session: null };
      const rows = await dbClient(
        `SELECT s.id AS session_id, s.creator_id, s.expires_at, s.revoked,
                c.id, c.email, c.name, c.status, c.is_operator, c.tos_version, c.tos_accepted_at, c.created_at, c.last_seen_at
         FROM svc_sessions s JOIN svc_creators c ON c.id = s.creator_id
         WHERE s.token_hash = $1 LIMIT 1`,
        [tokenHash],
      );
      const r = rows[0];
      if (!r) return { ok: true, session: null };
      return {
        ok: true,
        session: { id: r.session_id, creatorId: r.creator_id, expiresAt: r.expires_at, revoked: r.revoked === true, creator: creatorFromRow(r) },
      };
    } catch (e) {
      return degrade(e);
    }
  }

  // last_used at most once a minute (no write per request), like the panel.
  async function touchSession(id) {
    try {
      await dbClient(`UPDATE svc_sessions SET last_used = now() WHERE id = $1 AND last_used < now() - interval '60 seconds'`, [id]);
      return { ok: true };
    } catch (e) {
      return degrade(e);
    }
  }

  async function revokeSession(tokenHash) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      if (!/^[0-9a-f]{64}$/.test(String(tokenHash))) return { ok: true, revoked: 0 };
      const rows = await dbClient(`UPDATE svc_sessions SET revoked = true WHERE token_hash = $1 AND revoked = false RETURNING id`, [tokenHash]);
      return { ok: true, revoked: rows.length };
    } catch (e) {
      return degrade(e);
    }
  }

  // SVC-10: every device of this creator is out on its next request.
  async function revokeCreatorSessions(creatorId) {
    try {
      const s = await ensureSchema();
      if (!s.ok) return s;
      if (!isUuid(creatorId)) return { ok: true, revoked: 0 };
      const rows = await dbClient(
        `UPDATE svc_sessions SET revoked = true WHERE creator_id = $1 AND revoked = false RETURNING id`, [creatorId]);
      return { ok: true, revoked: rows.length };
    } catch (e) {
      return degrade(e);
    }
  }

  return {
    creatorByGoogleSub, createOrGetCreator, getCreator, setCreatorStatus,
    createSession, sessionByTokenHash, touchSession, revokeSession, revokeCreatorSessions,
  };
}

// ===========================================================================
// S3 section below — media, posts, deletion (owned by slice S3).
// Replace the two placeholders: put the svc_media / svc_deletion_requests DDL
// in S3_DDL (ensureSchema runs S1_DDL then S3_DDL) and return the S3 store
// functions from s3Functions({ dbClient, ensureSchema, degrade }).
// ===========================================================================
const S3_DDL = [];

function s3Functions() {
  return {};
}
