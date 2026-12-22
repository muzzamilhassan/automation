// #132 — in-memory stand-in for Neon, driven by the exact SQL shapes
// studio/lib/social/social-store.mjs emits (house pattern: the upload-intents
// test db). Unknown statements throw, so a passing test cannot be trivially green.
export function makeSocialFakeDb({ fail = false, hang = false } = {}) {
  const tables = { publications: [], publication_attempts: [], channel_destinations: [], social_accounts: [] };
  const calls = [];
  let attemptId = 0;
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const pubById = (id) => tables.publications.find((x) => x.id === id);
  const client = async (sqlText, params = []) => {
    const sql = norm(sqlText);
    calls.push({ sql, params });
    if (hang) return new Promise(() => {}); // never answers
    if (fail) throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
    if (sql.startsWith('CREATE ') || sql.startsWith('ALTER ')) return [];

    // ---------------------------------------------------------------- accounts
    if (sql.startsWith('INSERT INTO social_accounts')) {
      if (!/ON CONFLICT \(platform, external_id\) DO UPDATE/.test(sql)) throw new Error('account insert must upsert');
      const [id, platform, external_id, parent_account_id, handle, display_name, account_type, token_enc, scopeCsv, connected_by, connected_at, meta] = params;
      const scopes = scopeCsv ? String(scopeCsv).split(',') : [];
      const ex = tables.social_accounts.find((a) => a.platform === platform && a.external_id === external_id);
      if (ex) {
        Object.assign(ex, { parent_account_id, handle, display_name, account_type, token_enc, token_rev: ex.token_rev + 1, scopes, status: 'connected', connected_by, connected_at, last_error: null, meta });
        return [{ id: ex.id, platform, external_id }];
      }
      tables.social_accounts.push({ id, platform, external_id, parent_account_id, handle, display_name, account_type, token_enc, token_rev: 0, scopes, status: 'connected', connected_by, connected_at, last_checked_at: null, last_error: null, meta });
      return [{ id, platform, external_id }];
    }
    if (sql.startsWith('SELECT id, platform, external_id, parent_account_id') && sql.includes('FROM social_accounts ORDER BY')) {
      return tables.social_accounts.map(({ token_enc, token_rev, meta, ...pub }) => ({ ...pub }));
    }
    if (sql.startsWith('SELECT id, platform, external_id, status, token_enc FROM social_accounts WHERE id = $1')) {
      return tables.social_accounts.filter((a) => a.id === params[0]).map((a) => ({ id: a.id, platform: a.platform, external_id: a.external_id, status: a.status, token_enc: a.token_enc }));
    }
    if (sql.startsWith('SELECT id, platform, external_id, parent_account_id, account_type, handle, status FROM social_accounts WHERE id = $1')) {
      return tables.social_accounts.filter((a) => a.id === params[0]).map(({ id, platform, external_id, parent_account_id, account_type, handle, status }) => ({ id, platform, external_id, parent_account_id, account_type, handle, status }));
    }
    if (sql.startsWith('UPDATE social_accounts SET status = $2')) {
      const a = tables.social_accounts.find((x) => x.id === params[0]);
      if (!a) return [];
      Object.assign(a, { status: params[1], last_error: params[2], last_checked_at: params[3] });
      return [{ id: a.id }];
    }
    if (sql.startsWith("UPDATE social_accounts SET status = 'revoked'")) {
      const hit = tables.social_accounts.filter((a) => ['facebook', 'instagram'].includes(a.platform) && a.status !== 'revoked');
      for (const a of hit) Object.assign(a, { status: 'revoked', token_enc: null, last_error: params[0], last_checked_at: params[1] });
      return hit.map((a) => ({ id: a.id }));
    }

    if (sql.startsWith("DELETE FROM social_accounts WHERE platform = 'instagram' AND parent_account_id IN")) {
      const keep = String(params[0]).split(',');
      const dropPages = new Set(tables.social_accounts.filter((a) => a.platform === 'facebook' && a.account_type === 'page' && !keep.includes(a.external_id)).map((a) => a.id));
      const hit = tables.social_accounts.filter((a) => a.platform === 'instagram' && dropPages.has(a.parent_account_id));
      tables.social_accounts = tables.social_accounts.filter((a) => !hit.includes(a));
      return hit.map((a) => ({ id: a.id }));
    }
    if (sql.startsWith("DELETE FROM social_accounts WHERE platform = 'facebook' AND account_type = 'page'")) {
      const keep = String(params[0]).split(',');
      const hit = tables.social_accounts.filter((a) => a.platform === 'facebook' && a.account_type === 'page' && !keep.includes(a.external_id));
      tables.social_accounts = tables.social_accounts.filter((a) => !hit.includes(a));
      return hit.map((a) => ({ id: a.id }));
    }
    if (sql.startsWith('UPDATE channel_destinations SET social_account_id = NULL')) {
      const ids = new Set(tables.social_accounts.map((a) => a.id));
      for (const d of tables.channel_destinations) if (d.social_account_id && !ids.has(d.social_account_id)) Object.assign(d, { social_account_id: null, updated_at: params[0] });
      return [];
    }

    // ------------------------------------------------------------ destinations
    if (sql.startsWith('SELECT DISTINCT account_ref FROM channel_destinations WHERE platform = $1')) {
      return [...new Set(tables.channel_destinations.filter((d) => d.platform === params[0] && d.account_ref != null).map((d) => d.account_ref))].map((account_ref) => ({ account_ref }));
    }
    if (sql.startsWith('INSERT INTO channel_destinations (channel_slug, platform, account_ref, social_account_id, enabled, config, updated_at) SELECT DISTINCT ON (d.channel_slug)')) {
      // Phase 3 (S3-1): mirror of seedInstagramDestinations — Page-linked IG rows → disabled instagram destinations
      if (!/ON CONFLICT \(channel_slug, platform\) DO UPDATE/.test(sql)) throw new Error('instagram seed must upsert');
      const [at] = params;
      const out = [];
      const fbDests = tables.channel_destinations.filter((d) => d.platform === 'facebook').sort((a, b) => a.channel_slug.localeCompare(b.channel_slug));
      for (const d of fbDests) {
        const page = tables.social_accounts.find((a) => a.id === d.social_account_id && a.platform === 'facebook' && a.account_type === 'page');
        if (!page) continue;
        const ig = tables.social_accounts.filter((a) => a.platform === 'instagram' && a.parent_account_id === page.id)
          .sort((a, b) => new Date(b.connected_at) - new Date(a.connected_at))[0];
        if (!ig) continue;
        const ex = tables.channel_destinations.find((r) => r.channel_slug === d.channel_slug && r.platform === 'instagram');
        if (ex) {
          Object.assign(ex, { enabled: ex.enabled && ex.account_ref === ig.external_id, account_ref: ig.external_id, social_account_id: ig.id, updated_at: at });
          out.push({ channel_slug: d.channel_slug, created: false });
        } else {
          tables.channel_destinations.push({ channel_slug: d.channel_slug, platform: 'instagram', account_ref: ig.external_id, enabled: false, mode: 'auto', config: {}, social_account_id: ig.id, updated_by: null, updated_at: at });
          out.push({ channel_slug: d.channel_slug, created: true });
        }
      }
      return out;
    }
    if (sql.startsWith('INSERT INTO channel_destinations')) {
      const [channel_slug, platform, account_ref, config] = params;
      if (tables.channel_destinations.some((r) => r.channel_slug === channel_slug && r.platform === platform)) return [];
      tables.channel_destinations.push({ channel_slug, platform, account_ref, enabled: false, mode: 'auto', config: typeof config === 'string' ? JSON.parse(config) : config, social_account_id: null, updated_by: null, updated_at: new Date() });
      return [{ channel_slug }];
    }
    if (sql.startsWith('SELECT channel_slug, platform') && sql.includes('FROM channel_destinations WHERE channel_slug = $1')) {
      return tables.channel_destinations.filter((r) => r.channel_slug === params[0]).map((r) => ({ ...r }));
    }
    if (sql.startsWith('SELECT d.channel_slug') && sql.includes('LEFT JOIN social_accounts a ON a.id = d.social_account_id')) {
      return tables.channel_destinations.filter((r) => r.channel_slug === params[0]).map((r) => {
        const a = tables.social_accounts.find((x) => x.id === r.social_account_id);
        return { ...r, account_status: a ? a.status : null, account_name: a ? a.display_name : null };
      });
    }
    if (sql.startsWith('UPDATE channel_destinations SET social_account_id = $3')) {
      const [platform, account_ref, id, at] = params;
      const hit = tables.channel_destinations.filter((r) => r.platform === platform && r.account_ref === account_ref);
      for (const r of hit) Object.assign(r, { social_account_id: id, updated_at: at });
      return hit.map((r) => ({ channel_slug: r.channel_slug }));
    }
    if (sql.startsWith('UPDATE channel_destinations SET enabled = $3')) {
      const [channel_slug, platform, enabled, updated_by, at] = params;
      const r = tables.channel_destinations.find((x) => x.channel_slug === channel_slug && x.platform === platform);
      if (!r) return [];
      Object.assign(r, { enabled, updated_by, updated_at: at });
      return [{ channel_slug, platform, enabled }];
    }

    // ------------------------------------------------------------ publications
    if (sql.startsWith('INSERT INTO publications')) {
      const cols = sql.match(/INSERT INTO publications \(([^)]*)\)/)[1].split(',').map((c) => c.trim());
      const row = {};
      cols.forEach((c, i) => { row[c] = params[i]; });
      if (tables.publications.some((r) => r.dedupe_key === row.dedupe_key)) return [];
      const defaults = { attempts: 0, next_attempt_at: null, last_error_class: null, last_error: null, external_handle: null, external_post_id: null, permalink: null, published_at: null };
      for (const [k, v] of Object.entries(defaults)) if (row[k] === undefined || (k === 'last_error_class' && row[k] == null)) row[k] = v;
      Object.assign(row, { created_at: new Date(Date.now() + tables.publications.length), updated_at: new Date() });
      if (typeof row.source_asset === 'string' || typeof row.options === 'string') throw new Error('jsonb params must be objects, not JSON strings (postgres.js double-encodes strings)');
      row.source_asset = row.source_asset ?? null;
      row.options = row.options ?? {};
      tables.publications.push(row);
      return [{ id: row.id }];
    }
    if (sql.startsWith('SELECT') && sql.includes('FROM publications WHERE dedupe_key = $1')) {
      return tables.publications.filter((r) => r.dedupe_key === params[0]).map((r) => ({ ...r }));
    }
    if (sql.startsWith('SELECT') && sql.includes('FROM publications WHERE id = $1')) {
      return tables.publications.filter((r) => r.id === params[0]).map((r) => ({ ...r }));
    }
    if (sql.startsWith("UPDATE publications SET status = 'processing'")) {
      if (!/FOR UPDATE SKIP LOCKED/.test(sql)) throw new Error('claim must lock rows');
      const [at, horizon, limit, stuckBefore] = params;
      const due = tables.publications
        .filter((r) => (r.status === 'queued' && (!r.next_attempt_at || r.next_attempt_at <= at) && (!r.scheduled_for || new Date(r.scheduled_for) <= horizon))
          || (['processing', 'uploading'].includes(r.status) && ((r.next_attempt_at && r.next_attempt_at <= at) || (stuckBefore && r.updated_at < stuckBefore))))
        .sort((a, b) => a.created_at - b.created_at)
        .slice(0, limit);
      for (const r of due) { if (r.status === 'queued') r.attempts += 1; r.status = 'processing'; r.next_attempt_at = null; r.updated_at = at; }
      // Postgres returns UPDATE … RETURNING rows in no guaranteed order: hand them back reversed
      // so a test only passes if the store sorts them itself (review #3).
      return due.map((r) => ({ ...r })).reverse();
    }
    if (sql.startsWith('INSERT INTO publication_attempts')) {
      const [publication_id, attempt_no, phase, finished_at, http_status, error_code, error_class, detail] = params;
      tables.publication_attempts.push({ id: ++attemptId, publication_id, attempt_no, phase, finished_at, http_status, error_code, error_class, detail });
      return [];
    }
    if (sql.startsWith('UPDATE publications SET status = $2')) {
      const [id, status, last_error_class, last_error, external_handle, external_post_id, permalink, next_attempt_at, updated_at, attemptsDelta = 0] = params;
      const r = pubById(id);
      if (!r) return [];
      Object.assign(r, { status, last_error_class, last_error, next_attempt_at, updated_at });
      r.attempts = Math.max(0, r.attempts + (attemptsDelta || 0));
      if (status === 'published' && !r.published_at) r.published_at = updated_at;
      if (external_handle) r.external_handle = external_handle;
      if (external_post_id) r.external_post_id = external_post_id;
      if (permalink) r.permalink = permalink;
      return [{ id: r.id, status: r.status }];
    }
    if (sql.startsWith("UPDATE publications SET status = 'uploading', external_handle = $2")) {
      const r = pubById(params[0]);
      if (!r || r.external_handle) return [];
      Object.assign(r, { status: 'uploading', external_handle: params[1], updated_at: params[2] });
      if (params[3]) r.content_hash = params[3];
      return [{ id: r.id }];
    }
    if (sql.startsWith('UPDATE publications SET external_handle = $3, status = \'uploading\'')) {
      // Phase 3 (S3-4): mirror of replaceHandle — only from the expected handle
      const [id, oldHandle, newHandle, at, hash] = params;
      const r = pubById(id);
      if (!r || r.external_handle !== oldHandle) return [];
      const opts = { ...(r.options || {}) };
      opts.replaced_handles = [...(Array.isArray(opts.replaced_handles) ? opts.replaced_handles : []), oldHandle];
      Object.assign(r, { external_handle: newHandle, status: 'uploading', options: opts, updated_at: at });
      if (hash) r.content_hash = hash;
      return [{ id: r.id }];
    }
    if (sql.startsWith('SELECT count(*)::int AS n FROM publications')) {
      const [platform, account_ref, dayStart, dayEnd, excludeId, since] = params;
      const n = tables.publications.filter((r) => r.platform === platform && r.account_ref === account_ref && r.id !== excludeId
        && ((r.published_at && r.published_at >= dayStart && r.published_at < dayEnd)
          || (r.external_handle && !r.published_at && ['queued', 'uploading', 'processing', 'failed', 'cancelled'].includes(r.status) && r.updated_at >= since))).length;
      return [{ n }];
    }
    if (sql.startsWith("UPDATE publications SET status = 'held', last_error_class = $2")) {
      const hit = tables.publications.filter((r) => r.social_account_id === params[0] && r.status === 'queued');
      for (const r of hit) Object.assign(r, { status: 'held', last_error_class: params[1], updated_at: params[2] });
      return hit.map((r) => ({ id: r.id }));
    }
    if (sql.startsWith("UPDATE publications SET status = 'queued', last_error_class = NULL, last_error = NULL, next_attempt_at = NULL, updated_at = $2")) {
      const hit = tables.publications.filter((r) => r.social_account_id === params[0] && r.status === 'held' && ['auth', 'account_disconnected'].includes(r.last_error_class));
      for (const r of hit) Object.assign(r, { status: 'queued', last_error_class: null, last_error: null, next_attempt_at: null, updated_at: params[1] });
      return hit.map((r) => ({ id: r.id }));
    }
    if (sql.startsWith("UPDATE publications SET status = 'queued', last_error_class = NULL, last_error = NULL, next_attempt_at = NULL, updated_at = $1")) {
      const [at, csv, slug, platform] = params;
      const classes = String(csv).split(',');
      const hit = tables.publications.filter((r) => r.status === 'held' && classes.includes(r.last_error_class)
        && (slug == null || r.channel_slug === slug) && (platform == null || r.platform === platform) && r.options && r.options.shadow === false);
      for (const r of hit) Object.assign(r, { status: 'queued', last_error_class: null, last_error: null, next_attempt_at: null, updated_at: at });
      return hit.map((r) => ({ id: r.id }));
    }
    if (sql.startsWith("UPDATE publications SET status = 'cancelled'")) {
      const r = pubById(params[0]);
      if (!r || r.status !== 'queued' || r.external_handle) return [];
      Object.assign(r, { status: 'cancelled', last_error_class: 'cancelled_by_user', next_attempt_at: null, updated_at: params[1] });
      return [{ id: r.id, status: r.status }];
    }
    if (sql.startsWith("UPDATE publications SET status = 'queued', attempts = 0")) {
      const r = pubById(params[0]);
      if (!r || r.status !== 'failed') return [];
      Object.assign(r, { status: 'queued', attempts: 0, next_attempt_at: null, last_error_class: null, last_error: null, scheduled_for: params[1], updated_at: params[1] });
      return [{ id: r.id, status: r.status }];
    }
    if (sql.startsWith('SELECT') && sql.includes('FROM publications WHERE channel_slug = $1')) {
      return tables.publications.filter((r) => r.channel_slug === params[0]).sort((a, b) => b.created_at - a.created_at).slice(0, params[1]).map((r) => ({ ...r }));
    }
    throw new Error('fake db: unexpected SQL: ' + sql.slice(0, 120));
  };
  return { client, tables, calls };
}
