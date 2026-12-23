// #132 public service S8 — the statements of makeSvcOps (studio/lib/svc/
// svc-deletion.mjs), mirrored for the in-memory social fake db. Each handler
// first checks the SQL really carries its filters (creator_id = $1, origin
// 'svc', the from-state list), so a passing test proves the statement is
// scoped, not merely that the fake is. Unknown statements fall through to the
// social/svc-media fake, which throws on anything it doesn't know.
import { makeSocialFakeDb } from './social-fake-db.mjs';

const PENDING = ['draft', 'queued', 'awaiting_confirm', 'held'];

export function makeSvcOpsFakeDb({ svcCreators = true, svcMedia = true, svcSessions = true, fail = false } = {}) {
  const base = makeSocialFakeDb({ svcCreators });
  const { tables } = base;
  tables.svc_sessions = [];
  const present = { svc_creators: svcCreators, svc_media: svcMedia, svc_sessions: svcSessions };
  const calls = [];
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const client = async (sqlText, params = []) => {
    const sql = norm(sqlText);
    calls.push({ sql, params });
    if (fail) throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
    const must = (re, what) => {
      if (!re.test(sql)) throw new Error(`fake db: ops statement not shaped as expected (${what}): ${sql.slice(0, 160)}`);
    };
    if (sql.startsWith("SELECT to_regclass('svc_creators') IS NOT NULL AS creators")) {
      return [{ creators: present.svc_creators, sessions: present.svc_sessions, media: present.svc_media, accounts: true }];
    }
    if (sql.startsWith("UPDATE svc_creators SET status = 'deleting'")) {
      must(/WHERE id = \$1 AND status IN \('active', 'waitlisted', 'deleting'\)/, 'beginDeletion');
      const c = tables.svc_creators.find((x) => x.id === params[0] && ['active', 'waitlisted', 'deleting'].includes(x.status));
      if (!c) return [];
      c.status = 'deleting';
      return [{ id: c.id }];
    }
    if (sql.startsWith("UPDATE publications SET status = 'cancelled', last_error_class = 'account_deleted'")) {
      must(/WHERE creator_id = \$1 AND origin = 'svc' AND external_handle IS NULL AND status IN \('draft', 'queued', 'awaiting_confirm', 'held'\)/, 'cancelCreatorPosts');
      const rows = tables.publications.filter((p) => p.creator_id === params[0] && p.origin === 'svc' && !p.external_handle && PENDING.includes(p.status));
      for (const p of rows) Object.assign(p, { status: 'cancelled', last_error_class: 'account_deleted', next_attempt_at: null, updated_at: params[1] });
      return rows.map((p) => ({ id: p.id }));
    }
    if (sql.startsWith("UPDATE publications SET status = 'held', last_error_class = 'creator_suspended'")) {
      must(/WHERE creator_id = \$1 AND origin = 'svc' AND status = 'queued' AND external_handle IS NULL/, 'holdCreatorPosts');
      const rows = tables.publications.filter((p) => p.creator_id === params[0] && p.origin === 'svc' && p.status === 'queued' && !p.external_handle);
      for (const p of rows) Object.assign(p, { status: 'held', last_error_class: 'creator_suspended', next_attempt_at: null, updated_at: params[1] });
      return rows.map((p) => ({ id: p.id }));
    }
    if (sql.startsWith("UPDATE publications SET status = 'queued', last_error_class = NULL, last_error = NULL, next_attempt_at = NULL, updated_at = $2 WHERE creator_id = $1")) {
      must(/origin = 'svc' AND status = 'held' AND last_error_class = 'creator_suspended'/, 'releaseCreatorPosts');
      const rows = tables.publications.filter((p) => p.creator_id === params[0] && p.origin === 'svc' && p.status === 'held' && p.last_error_class === 'creator_suspended');
      for (const p of rows) Object.assign(p, { status: 'queued', last_error_class: null, last_error: null, next_attempt_at: null, updated_at: params[1] });
      return rows.map((p) => ({ id: p.id }));
    }
    if (sql.startsWith('UPDATE svc_creators SET status = $2')) {
      must(/status = ANY\(string_to_array\(\$3::text, ','\)\) AND NOT \(\$2 = 'suspended' AND is_operator\)/, 'changeCreatorStatus');
      const [id, to, fromCsv] = params;
      const c = tables.svc_creators.find((x) => x.id === id && fromCsv.split(',').includes(x.status) && !(to === 'suspended' && x.is_operator));
      if (!c) return [];
      c.status = to;
      return [{ id, status: to }];
    }
    if (sql.startsWith('SELECT status, is_operator FROM svc_creators WHERE id = $1')) {
      return tables.svc_creators.filter((x) => x.id === params[0]).map((x) => ({ status: x.status, is_operator: x.is_operator === true }));
    }
    if (sql.startsWith('SELECT c.id, c.email, c.status, c.is_operator, c.created_at, c.last_seen_at')) {
      const withAcc = sql.includes('FROM social_accounts a WHERE a.creator_id = c.id');
      const withMedia = sql.includes("FROM svc_media m WHERE m.creator_id = c.id AND m.status <> 'deleted'");
      return [...tables.svc_creators].sort((a, b) => +new Date(b.created_at || 0) - +new Date(a.created_at || 0)).slice(0, params[0]).map((c) => ({
        id: c.id, email: c.email, status: c.status, is_operator: c.is_operator === true, created_at: c.created_at, last_seen_at: c.last_seen_at ?? null,
        accounts: withAcc ? tables.social_accounts.filter((a) => a.creator_id === c.id).length : 0,
        media: withMedia ? tables.svc_media.filter((m) => m.creator_id === c.id && m.status !== 'deleted').length : 0,
        // anything else in the row would show here and fail the "no secrets" test
        ...(sql.includes('google_sub') ? { google_sub: c.google_sub } : {}),
      }));
    }
    if (sql.startsWith('SELECT count(*)::int AS n FROM svc_sessions') || sql.startsWith('DELETE FROM svc_sessions')) {
      must(/WHERE expires_at < \$1 OR \(revoked = true AND last_used < \$2\)/, 'cleanupSessions');
      const [at, cutoff] = params;
      const doomed = tables.svc_sessions.filter((s) => s.expires_at < at || (s.revoked && s.last_used < cutoff));
      if (sql.startsWith('SELECT')) return [{ n: doomed.length }];
      tables.svc_sessions = tables.svc_sessions.filter((s) => !doomed.includes(s));
      return doomed.map((s) => ({ id: s.id }));
    }
    return base.client(sqlText, params);
  };
  return { ...base, client, calls, tables, present };
}

// The svc-store.mjs (S1) function the flow needs, over the same tables.
export function fakeSvcStore(tables, { fail = false } = {}) {
  return {
    async revokeCreatorSessions(creatorId) {
      if (fail) return { ok: false, error: 'connection' };
      const rows = tables.svc_sessions.filter((s) => s.creator_id === creatorId && !s.revoked);
      for (const s of rows) s.revoked = true;
      return { ok: true, revoked: rows.length };
    },
  };
}
