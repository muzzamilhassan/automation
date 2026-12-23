// #132 public service S9 (spec D9, D12; EARS SVC-33, SVC-34) — the owner's
// TikTok for the pipeline channels.
//
//   handleTikTokPickerGet / handleTikTokPickerPost — the Distribution card's
//     TikTok account picker (owner only): the TikTok accounts the owner
//     connected at /app (the operator's svc creator), and linking one to a
//     channel: channel_destinations (slug, 'tiktok').social_account_id, its
//     account_ref = the account's open_id (copied inside the database, never
//     through the browser), switched on. Clearing unlinks and switches off.
//   cancelUnconfirmedTikTok — SVC-34: the owner's pipeline TikTok rows still
//     waiting after 7 days → cancelled (not_confirmed). Run by the daily svc
//     cleanup (scripts/svc-cleanup.mjs).
//
// House pattern: pure handlers with injected deps; the db helpers never throw
// ({ ok:false } instead) and never return an open_id or a token. Facebook and
// Instagram rows and destinations are never touched here.

const SLUG_RE = /^[a-z0-9-]{1,60}$/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);
export const NOT_CONFIRMED_DAYS = 7;
export const NOT_CONFIRMED_TEXT = 'not confirmed within 7 days — cancelled';
export const NO_OPERATOR_NOTE = 'Sign in at https://quarry-studio.vercel.app/app with the owner\'s Google account and connect TikTok there first.';
const DAY_MS = 86_400_000;

// The rows SVC-34 may cancel: ONLY the owner's pipeline TikTok rows that wait
// for the composer, not yet at TikTok, untouched for 7 days.
const UNCONFIRMED_WHERE = `platform = 'tiktok' AND origin = 'pipeline' AND status = 'awaiting_confirm'
           AND external_handle IS NULL AND updated_at < $1`;

/**
 * SVC-34. apply=false only counts. → { ok, apply, count, ids? }
 * deps: { dbClient, now = new Date(), apply = false, days = 7 }
 */
export async function cancelUnconfirmedTikTok({ dbClient, now = new Date(), apply = false, days = NOT_CONFIRMED_DAYS } = {}) {
  try {
    const cutoff = new Date(new Date(now).getTime() - Math.max(1, Number(days) || NOT_CONFIRMED_DAYS) * DAY_MS);
    if (!apply) {
      const rows = await dbClient(`SELECT count(*)::int AS n FROM publications WHERE ${UNCONFIRMED_WHERE}`, [cutoff]);
      return { ok: true, apply: false, count: Number(rows[0] && rows[0].n) || 0 };
    }
    const rows = await dbClient(
      `UPDATE publications SET status = 'cancelled', last_error_class = 'not_confirmed', last_error = $2,
         next_attempt_at = NULL, updated_at = $3
       WHERE ${UNCONFIRMED_WHERE}
       RETURNING id`,
      [cutoff, NOT_CONFIRMED_TEXT, new Date(now)],
    );
    return { ok: true, apply: true, count: rows.length, ids: rows.map((r) => String(r.id)) };
  } catch {
    return { ok: false, apply, count: 0 };
  }
}

/** The picker's few statements. deps: { dbClient, now }. */
export function makeTikTokDestinationDb({ dbClient, now = () => new Date() } = {}) {
  if (typeof dbClient !== 'function') throw new TypeError('makeTikTokDestinationDb: dbClient must be a function');
  const safe = async (fn) => { try { return await fn(); } catch (e) { return { ok: false, error: e && e.code === '42P01' ? 'no_table' : 'db' }; } };
  return {
    /** The operator's svc creator id, or null (not signed in at /app yet, or the svc tables don't exist). */
    operatorId: async () => {
      const r = await safe(async () => {
        const rows = await dbClient(`SELECT id FROM svc_creators WHERE is_operator AND status = 'active' LIMIT 1`, []);
        return { ok: true, id: rows.length ? String(rows[0].id) : null };
      });
      return !r.ok && r.error === 'no_table' ? { ok: true, id: null } : r;
    },
    /** The operator's TikTok accounts — id, name, status only (never the open_id or a token). */
    listOperatorTikTok: (operatorId) => safe(async () => {
      if (!isUuid(operatorId)) return { ok: true, accounts: [] };
      const rows = await dbClient(
        `SELECT id, display_name, status FROM social_accounts WHERE platform = 'tiktok' AND creator_id = $1 ORDER BY display_name, id`,
        [operatorId],
      );
      return { ok: true, accounts: rows.map((r) => ({ id: String(r.id), name: r.display_name || 'TikTok account', status: r.status })) };
    }),
    /** The channel's TikTok destination (no account_ref: it is the open_id). */
    tiktokDestination: (slug) => safe(async () => {
      const rows = await dbClient(`SELECT social_account_id, enabled FROM channel_destinations WHERE channel_slug = $1 AND platform = 'tiktok'`, [slug]);
      return { ok: true, destination: rows.length ? { socialAccountId: rows[0].social_account_id ? String(rows[0].social_account_id) : null, enabled: rows[0].enabled === true } : null };
    }),
    /**
     * Link: one statement, only an operator-owned TikTok account (anything
     * else → zero rows → linked:false). account_ref is copied from the
     * account row inside the database.
     */
    linkTikTok: ({ slug, accountId, operatorId, by = 'owner' }) => safe(async () => {
      const rows = await dbClient(
        `INSERT INTO channel_destinations (channel_slug, platform, account_ref, social_account_id, enabled, config, updated_by, updated_at)
         SELECT $1, 'tiktok', a.external_id, a.id, true, '{}'::jsonb, $4, $5
         FROM social_accounts a WHERE a.id = $2 AND a.platform = 'tiktok' AND a.creator_id = $3
         ON CONFLICT (channel_slug, platform) DO UPDATE SET account_ref = EXCLUDED.account_ref, social_account_id = EXCLUDED.social_account_id,
           enabled = true, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at
         RETURNING channel_slug`,
        [slug, accountId, operatorId, String(by).slice(0, 200), now()],
      );
      return { ok: true, linked: rows.length > 0 };
    }),
    /** Clear: unlink and switch off (rows already queued are then held switched_off by the publisher). */
    clearTikTok: ({ slug, by = 'owner' }) => safe(async () => {
      const rows = await dbClient(
        `UPDATE channel_destinations SET social_account_id = NULL, account_ref = NULL, enabled = false, updated_by = $2, updated_at = $3
         WHERE channel_slug = $1 AND platform = 'tiktok'
         RETURNING channel_slug`,
        [slug, String(by).slice(0, 200), now()],
      );
      return { ok: true, cleared: rows.length > 0 };
    }),
  };
}

/** Production entry: lazy DB import; null when Neon is not configured. */
export async function getTikTokDestinationDb() {
  try {
    const { db, dbReady } = await import('../db.mjs');
    if (!dbReady || !db) return null;
    const { adaptPostgres } = await import('../provider-routing.js');
    return makeTikTokDestinationDb({ dbClient: adaptPostgres(db) });
  } catch {
    return null;
  }
}

const out = (status, body) => ({ status, body });
const gate = (user) => {
  if (!user) return out(401, { error: 'not signed in' });
  if (user.role !== 'owner') return out(403, { error: 'only the owner can choose where videos are posted' });
  return null;
};

/**
 * GET /api/social/destinations?slug= — the TikTok picker (owner only).
 * → { ok, slug, operator, accounts:[{id,name,status}], selectedId, enabled, note? }
 */
export async function handleTikTokPickerGet({ user, slug, getDb }) {
  const g = gate(user);
  if (g) return g;
  const s = String(slug || '');
  if (!SLUG_RE.test(s)) return out(400, { error: 'invalid slug' });
  const db = await getDb();
  if (!db) return out(503, { error: 'database unavailable' });
  const op = await db.operatorId();
  if (!op.ok) return out(503, { error: "can't read the TikTok accounts right now" });
  const d = await db.tiktokDestination(s);
  if (!d.ok) return out(503, { error: "can't read the TikTok accounts right now" });
  const dest = d.destination;
  const base = { ok: true, slug: s, selectedId: dest ? dest.socialAccountId : null, enabled: Boolean(dest && dest.enabled && dest.socialAccountId) };
  if (!op.id) return out(200, { ...base, operator: false, accounts: [], note: NO_OPERATOR_NOTE });
  const a = await db.listOperatorTikTok(op.id);
  if (!a.ok) return out(503, { error: "can't read the TikTok accounts right now" });
  return out(200, { ...base, operator: true, accounts: a.accounts, ...(a.accounts.length ? {} : { note: 'No TikTok account is connected at /app yet. Connect one at https://quarry-studio.vercel.app/app/accounts.' }) });
}

/**
 * POST /api/social/destinations { slug, platform:'tiktok', accountId: uuid | null } — owner only, audited.
 * deps: { user, body, getDb, getStore (optional: release rows held while it was off), audit }
 */
export async function handleTikTokPickerPost({ user, body = {}, getDb, getStore = null, audit = async () => {} }) {
  const g = gate(user);
  if (g) return g;
  const slug = String((body && body.slug) || '');
  const accountId = body ? body.accountId : undefined;
  if (!SLUG_RE.test(slug) || !(accountId === null || isUuid(accountId))) return out(400, { error: 'expected { slug, platform: "tiktok", accountId: <TikTok account id> | null }' });
  const db = await getDb();
  if (!db) return out(503, { error: 'database unavailable' });
  const by = user.email || 'owner';
  if (accountId === null) {
    const c = await db.clearTikTok({ slug, by });
    if (!c.ok) return out(503, { error: 'could not save the change' });
    await audit(by, 'social.tiktok', `${slug} tiktok cleared`);
    return out(200, { ok: true, slug, platform: 'tiktok', accountId: null, enabled: false });
  }
  const op = await db.operatorId();
  if (!op.ok) return out(503, { error: "can't read the TikTok accounts right now" });
  if (!op.id) return out(409, { error: NO_OPERATOR_NOTE });
  const a = await db.listOperatorTikTok(op.id);
  if (!a.ok) return out(503, { error: "can't read the TikTok accounts right now" });
  const acc = a.accounts.find((x) => x.id === accountId);
  if (!acc) return out(404, { error: 'no such TikTok account' });
  if (acc.status !== 'connected') return out(409, { error: 'This TikTok account needs reconnecting — connect it again at https://quarry-studio.vercel.app/app/accounts first' });
  const l = await db.linkTikTok({ slug, accountId, operatorId: op.id, by });
  if (!l.ok) return out(503, { error: 'could not save the change' });
  if (!l.linked) return out(404, { error: 'no such TikTok account' });
  let released = 0;
  if (typeof getStore === 'function') {
    const store = await getStore();
    if (store && typeof store.releaseHeld === 'function') {
      const rel = await store.releaseHeld({ classes: ['switched_off'], channelSlug: slug, platform: 'tiktok' });
      released = rel.ok ? rel.released : 0;
    }
  }
  await audit(by, 'social.tiktok', `${slug} tiktok linked ${accountId.slice(0, 8)}${released ? ` (${released} held post(s) re-queued)` : ''}`);
  return out(200, { ok: true, slug, platform: 'tiktok', accountId, enabled: true, released });
}
