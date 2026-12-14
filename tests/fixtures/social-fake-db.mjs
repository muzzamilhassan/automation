// #132 — in-memory stand-in for Neon, driven by the exact SQL shapes
// studio/lib/social/social-store.mjs emits (house pattern: the upload-intents
// test db). Unknown statements throw, so a passing test cannot be trivially green.
export function makeSocialFakeDb({ fail = false, hang = false } = {}) {
  const tables = { publications: [], publication_attempts: [], channel_destinations: [] };
  const calls = [];
  let attemptId = 0;
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const client = async (sqlText, params = []) => {
    const sql = norm(sqlText);
    calls.push({ sql, params });
    if (hang) return new Promise(() => {}); // never answers
    if (fail) throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
    if (sql.startsWith('CREATE ')) return [];

    if (sql.startsWith('INSERT INTO channel_destinations')) {
      const [channel_slug, platform, account_ref, config] = params;
      if (tables.channel_destinations.some((r) => r.channel_slug === channel_slug && r.platform === platform)) return [];
      tables.channel_destinations.push({ channel_slug, platform, account_ref, enabled: false, mode: 'auto', config: typeof config === 'string' ? JSON.parse(config) : config, social_account_id: null, updated_at: new Date() });
      return [{ channel_slug }];
    }
    if (sql.startsWith('SELECT channel_slug, platform') && sql.includes('FROM channel_destinations WHERE channel_slug = $1')) {
      return tables.channel_destinations.filter((r) => r.channel_slug === params[0]).map((r) => ({ ...r }));
    }

    if (sql.startsWith('INSERT INTO publications')) {
      const cols = sql.match(/INSERT INTO publications \(([^)]*)\)/)[1].split(',').map((c) => c.trim());
      const row = {};
      cols.forEach((c, i) => { row[c] = params[i]; });
      if (tables.publications.some((r) => r.dedupe_key === row.dedupe_key)) return [];
      Object.assign(row, { attempts: 0, next_attempt_at: null, last_error_class: null, last_error: null, external_handle: null, external_post_id: null, permalink: null, created_at: new Date(Date.now() + tables.publications.length), updated_at: new Date() });
      if (typeof row.source_asset === 'string' || typeof row.options === 'string') throw new Error('jsonb params must be objects, not JSON strings (postgres.js double-encodes strings)');
      row.source_asset = row.source_asset ?? null;
      row.options = row.options ?? {};
      tables.publications.push(row);
      return [{ id: row.id }];
    }
    if (sql.startsWith('SELECT') && sql.includes('FROM publications WHERE dedupe_key = $1')) {
      return tables.publications.filter((r) => r.dedupe_key === params[0]).map((r) => ({ ...r }));
    }
    if (sql.startsWith("UPDATE publications SET status = 'processing'")) {
      if (!/FOR UPDATE SKIP LOCKED/.test(sql)) throw new Error('claim must lock rows');
      const [at, horizon, limit] = params;
      const due = tables.publications
        .filter((r) => r.status === 'queued' && (!r.next_attempt_at || r.next_attempt_at <= at) && (!r.scheduled_for || new Date(r.scheduled_for) <= horizon))
        .sort((a, b) => a.created_at - b.created_at)
        .slice(0, limit);
      for (const r of due) { r.status = 'processing'; r.attempts += 1; r.updated_at = at; }
      return due.map((r) => ({ ...r }));
    }
    if (sql.startsWith('INSERT INTO publication_attempts')) {
      const [publication_id, attempt_no, phase, finished_at, http_status, error_code, error_class, detail] = params;
      tables.publication_attempts.push({ id: ++attemptId, publication_id, attempt_no, phase, finished_at, http_status, error_code, error_class, detail });
      return [];
    }
    if (sql.startsWith('UPDATE publications SET status = $2')) {
      const [id, status, last_error_class, last_error, external_handle, external_post_id, permalink, next_attempt_at, updated_at] = params;
      const r = tables.publications.find((x) => x.id === id);
      if (!r) return [];
      Object.assign(r, { status, last_error_class, last_error, next_attempt_at, updated_at });
      if (external_handle) r.external_handle = external_handle;
      if (external_post_id) r.external_post_id = external_post_id;
      if (permalink) r.permalink = permalink;
      return [{ id: r.id, status: r.status }];
    }
    if (sql.startsWith('SELECT') && sql.includes('FROM publications WHERE channel_slug = $1')) {
      return tables.publications.filter((r) => r.channel_slug === params[0]).sort((a, b) => b.created_at - a.created_at).slice(0, params[1]).map((r) => ({ ...r }));
    }
    throw new Error('fake db: unexpected SQL: ' + sql.slice(0, 120));
  };
  return { client, tables, calls };
}
