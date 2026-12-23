// #132 public service S3 — the svc media / posts / deletion statements of
// studio/lib/svc/svc-store-media.mjs, mirrored for the in-memory social fake
// db. Each handler first checks that the SQL really carries its tenant filter
// (creator_id bound to the session's parameter), so a passing test proves the
// statement is scoped — not merely that the fake is. Returns undefined when
// the statement isn't an svc one (the caller goes on matching).
//
// postgres.js returns bigint and numeric as strings: so does this fake, so a
// test only passes if the store converts them.
import { randomUUID } from 'node:crypto';

// Post statuses that do not keep a video (blob) in use.
const MEDIA_FREE = ['draft', 'published', 'failed', 'cancelled'];
const PIPELINE_CANCELLABLE = ['queued', 'awaiting_confirm', 'held'];
const DAY = 86_400_000;

export function svcMediaSql(sql, params, tables) {
  const must = (re, what) => {
    if (!re.test(sql)) throw new Error(`fake db: svc statement not shaped as expected (${what}): ${sql.slice(0, 160)}`);
  };
  const busy = (m) => tables.publications.some((p) => p.media_id === m.id && p.creator_id === m.creator_id && !MEDIA_FREE.includes(p.status));
  const str = (v) => (v === null || v === undefined ? null : String(v));

  if (sql.startsWith("SELECT to_regclass('svc_creators') IS NOT NULL AS present")) {
    return [{ present: Array.isArray(tables.svc_creators) }];
  }

  // ------------------------------------------------------------------ media
  if (sql.startsWith('INSERT INTO svc_media')) {
    must(/ON CONFLICT \(id\) DO NOTHING/, 'createMedia');
    const [id, creator_id, blob_pathname, created_at] = params;
    if (tables.svc_media.some((m) => m.id === id)) return [];
    tables.svc_media.push({ id, creator_id, blob_pathname, bytes: null, sha256: null, duration_s: null, width: null, height: null, status: 'uploading', reject_reason: null, created_at, delete_after: null });
    return [{ id, status: 'uploading' }];
  }
  if (sql.startsWith("UPDATE svc_media SET status = 'ready'")) {
    must(/WHERE id = \$1 AND creator_id = \$2 AND status IN \('uploading', 'ready'\)/, 'markMediaReady');
    const [id, creatorId, bytes, sha256, durationS, width, height] = params;
    const m = tables.svc_media.find((x) => x.id === id && x.creator_id === creatorId && ['uploading', 'ready'].includes(x.status));
    if (!m) return [];
    Object.assign(m, { status: 'ready', bytes: str(bytes), sha256: sha256 ?? m.sha256, duration_s: durationS == null ? m.duration_s : str(durationS), width: width ?? m.width, height: height ?? m.height });
    return [{ id, status: 'ready' }];
  }
  if (sql.startsWith("UPDATE svc_media SET status = 'rejected'")) {
    must(/WHERE id = \$1 AND creator_id = \$2 AND status IN \('uploading', 'ready'\)/, 'markMediaRejected');
    const [id, creatorId, reason] = params;
    const m = tables.svc_media.find((x) => x.id === id && x.creator_id === creatorId && ['uploading', 'ready'].includes(x.status));
    if (!m) return [];
    Object.assign(m, { status: 'rejected', reject_reason: reason });
    return [{ id, status: 'rejected' }];
  }
  if (sql.startsWith('SELECT id, status, bytes, duration_s, width, height, reject_reason, created_at FROM svc_media')) {
    must(/WHERE creator_id = \$1 AND status <> 'deleted' ORDER BY created_at DESC LIMIT \$2/, 'listMedia');
    return tables.svc_media.filter((m) => m.creator_id === params[0] && m.status !== 'deleted')
      .sort((a, b) => b.created_at - a.created_at).slice(0, params[1])
      .map(({ id, status, bytes, duration_s, width, height, reject_reason, created_at }) => ({ id, status, bytes: str(bytes), duration_s: str(duration_s), width, height, reject_reason, created_at }));
  }
  if (sql.startsWith('SELECT id, status, blob_pathname, bytes, duration_s, width, height, created_at FROM svc_media')) {
    must(/WHERE id = \$1 AND creator_id = \$2 AND status <> 'deleted'/, 'getMedia');
    return tables.svc_media.filter((m) => m.id === params[0] && m.creator_id === params[1] && m.status !== 'deleted')
      .map(({ id, status, blob_pathname, bytes, duration_s, width, height, created_at }) => ({ id, status, blob_pathname, bytes: str(bytes), duration_s: str(duration_s), width, height, created_at }));
  }
  if (sql.startsWith('WITH m AS ( SELECT id FROM svc_media WHERE id = $2 AND creator_id = $1')) {
    // deleteMedia (one statement): busy → nothing changes; else cancel drafts + mark deleted
    must(/publications WHERE media_id IN \(SELECT id FROM m\) AND creator_id = \$1/, 'deleteMedia publications');
    const [creatorId, id, at] = params;
    const m = tables.svc_media.find((x) => x.id === id && x.creator_id === creatorId && x.status !== 'deleted');
    if (!m) return [{ found: 0, busy: 0, blob_pathname: null, cancelled: 0 }];
    if (busy(m)) return [{ found: 1, busy: 1, blob_pathname: null, cancelled: 0 }];
    const drafts = tables.publications.filter((p) => p.media_id === m.id && p.creator_id === creatorId && p.status === 'draft');
    for (const p of drafts) Object.assign(p, { status: 'cancelled', last_error_class: 'media_deleted', next_attempt_at: null, updated_at: at });
    Object.assign(m, { status: 'deleted', delete_after: at });
    return [{ found: 1, busy: 0, blob_pathname: m.blob_pathname, cancelled: drafts.length }];
  }
  if (sql.startsWith('SELECT count(*) FILTER') && sql.includes('FROM svc_media')) {
    must(/FROM svc_media WHERE creator_id = \$1$/, 'mediaQuota');
    const mine = tables.svc_media.filter((m) => m.creator_id === params[0]);
    return [{ waiting: mine.filter((m) => ['uploading', 'ready'].includes(m.status)).length, uploads30d: mine.filter((m) => m.created_at >= params[1]).length }];
  }
  if (sql.startsWith('SELECT COALESCE(sum(bytes), 0)::text AS total FROM svc_media')) {
    must(/WHERE status <> 'deleted' OR delete_after IS NOT NULL/, 'storeBytesTotal');
    const total = tables.svc_media.filter((m) => m.status !== 'deleted' || m.delete_after != null).reduce((s, m) => s + Number(m.bytes || 0), 0);
    return [{ total: String(total) }];
  }
  if (sql.startsWith('SELECT m.id, m.creator_id, m.blob_pathname FROM svc_media m')) {
    // mediaDueForCleanup (SVC-19): $3 = days an unscheduled upload is kept
    must(/p\.media_id = m\.id AND p\.creator_id = m\.creator_id/, 'mediaDueForCleanup');
    must(/m\.created_at \+ make_interval\(days => \$3\)/, 'mediaDueForCleanup expiry');
    const [at, limit, unscheduledDays] = params;
    const due = tables.svc_media.filter((m) => {
      if (m.status === 'deleted') return m.delete_after != null && m.delete_after <= at;
      if (!['uploading', 'ready', 'rejected'].includes(m.status) || busy(m)) return false;
      const confirmed = tables.publications.filter((p) => p.media_id === m.id && p.creator_id === m.creator_id && p.consented_at != null);
      const when = confirmed.length ? new Date(Math.max(...confirmed.map((p) => +new Date(p.updated_at))) + DAY) : new Date(+m.created_at + unscheduledDays * DAY);
      return when <= at;
    });
    return due.sort((a, b) => a.created_at - b.created_at).slice(0, limit).map(({ id, creator_id, blob_pathname }) => ({ id, creator_id, blob_pathname }));
  }
  if (sql.startsWith("WITH m AS ( UPDATE svc_media SET status = 'deleted', delete_after = NULL WHERE id = $1")) {
    must(/creator_id IN \(SELECT creator_id FROM m\) AND status = 'draft'/, 'markBlobDeleted');
    const [id, at] = params;
    const m = tables.svc_media.find((x) => x.id === id);
    if (!m) return [{ found: 0, cancelled: 0 }];
    Object.assign(m, { status: 'deleted', delete_after: null });
    const drafts = tables.publications.filter((p) => p.media_id === m.id && p.creator_id === m.creator_id && p.status === 'draft');
    for (const p of drafts) Object.assign(p, { status: 'cancelled', last_error_class: 'media_deleted', next_attempt_at: null, updated_at: at });
    return [{ found: 1, cancelled: drafts.length }];
  }
  if (sql.startsWith('SELECT id, blob_pathname FROM svc_media')) {
    must(/WHERE creator_id = \$1 AND \(status <> 'deleted' OR delete_after IS NOT NULL\)/, 'listCreatorBlobs');
    return tables.svc_media.filter((m) => m.creator_id === params[0] && (m.status !== 'deleted' || m.delete_after != null)).map(({ id, blob_pathname }) => ({ id, blob_pathname }));
  }
  if (sql.startsWith('INSERT INTO svc_blob_reads')) {
    must(/ON CONFLICT \(month\) DO UPDATE SET bytes = svc_blob_reads\.bytes \+ EXCLUDED\.bytes/, 'recordBlobRead');
    const [month, bytes, at] = params;
    const ex = tables.svc_blob_reads.find((r) => r.month === month);
    if (ex) Object.assign(ex, { bytes: String(Number(ex.bytes) + Number(bytes)), updated_at: at });
    else tables.svc_blob_reads.push({ month, bytes: String(bytes), updated_at: at });
    return [{ bytes: tables.svc_blob_reads.find((r) => r.month === month).bytes }];
  }
  if (sql.startsWith('SELECT bytes::text AS bytes FROM svc_blob_reads WHERE month = $1')) {
    return tables.svc_blob_reads.filter((r) => r.month === params[0]).map((r) => ({ bytes: String(r.bytes) }));
  }

  // ------------------------------------------------------------------ posts
  if (sql.startsWith('INSERT INTO publications') && sql.includes('FROM svc_media m JOIN social_accounts a')) {
    must(/JOIN social_accounts a ON a\.id = \$3 AND a\.creator_id = m\.creator_id AND a\.status = 'connected'/, 'createDraft account');
    must(/WHERE m\.id = \$2 AND m\.creator_id = \$1 AND m\.status = 'ready'/, 'createDraft media');
    must(/WHERE publications\.status = 'cancelled' AND publications\.external_handle IS NULL AND publications\.creator_id = EXCLUDED\.creator_id/, 'createDraft revive');
    const [creatorId, mediaId, accountId, at, platformsCsv] = params;
    const m = tables.svc_media.find((x) => x.id === mediaId && x.creator_id === creatorId && x.status === 'ready');
    const a = m && tables.social_accounts.find((x) => x.id === accountId && x.creator_id === m.creator_id && x.status === 'connected' && String(platformsCsv).split(',').includes(x.platform));
    if (!m || !a) return [];
    const dedupe_key = `${a.platform}:${a.external_id}:${m.id}:default`;
    const ex = tables.publications.find((p) => p.dedupe_key === dedupe_key);
    if (ex) {
      if (ex.status !== 'cancelled' || ex.external_handle || ex.creator_id !== m.creator_id) return [];
      Object.assign(ex, { status: 'draft', caption: null, options: {}, scheduled_for: null, consented_at: null, attempts: 0, next_attempt_at: null, last_error_class: null, last_error: null,
        social_account_id: a.id, source_asset: { kind: 'blob', pathname: m.blob_pathname }, updated_at: at });
      return [{ id: ex.id, status: 'draft' }];
    }
    const row = { id: randomUUID(), dedupe_key, channel_slug: null, platform: a.platform, social_account_id: a.id, account_ref: a.external_id, source_kind: 'upload', source_video_id: m.id,
      job_id: null, source_asset: { kind: 'blob', pathname: m.blob_pathname }, content_hash: null, caption: null, title: null, options: {}, status: 'draft', scheduled_for: null,
      external_handle: null, external_post_id: null, permalink: null, attempts: 0, next_attempt_at: null, last_error_class: null, last_error: null,
      created_at: new Date(+at + tables.publications.length), updated_at: at, published_at: null, creator_id: m.creator_id, origin: 'svc', media_id: m.id, consented_at: null };
    tables.publications.push(row);
    return [{ id: row.id, status: 'draft' }];
  }
  if (sql.startsWith('SELECT p.id FROM publications p JOIN social_accounts a ON a.id = $3 AND a.creator_id = $1')) {
    must(/AND p\.creator_id = \$1$/, 'createDraft duplicate');
    const [creatorId, mediaId, accountId] = params;
    const a = tables.social_accounts.find((x) => x.id === accountId && x.creator_id === creatorId);
    if (!a) return [];
    return tables.publications.filter((p) => p.dedupe_key === `${a.platform}:${a.external_id}:${mediaId}:default` && p.creator_id === creatorId).map((p) => ({ id: p.id }));
  }
  if (sql.startsWith('SELECT status FROM publications WHERE id = $1 AND creator_id = $2')) {
    return tables.publications.filter((p) => p.id === params[0] && p.creator_id === params[1]).map((p) => ({ status: p.status }));
  }
  if (sql.startsWith('UPDATE publications SET caption = $3')) {
    must(/WHERE id = \$1 AND creator_id = \$2 AND status IN \('draft', 'awaiting_confirm'\) AND external_handle IS NULL/, 'confirmPost');
    const [id, creatorId, caption, tiktok, when, at] = params;
    if (typeof tiktok === 'string') throw new Error('jsonb params must be objects, not JSON strings (postgres.js double-encodes strings)');
    const p = tables.publications.find((x) => x.id === id && x.creator_id === creatorId && ['draft', 'awaiting_confirm'].includes(x.status) && !x.external_handle);
    if (!p) return [];
    Object.assign(p, { caption, options: { ...(p.options || {}), tiktok }, scheduled_for: when, consented_at: at, status: 'queued', next_attempt_at: null, last_error_class: null, last_error: null, updated_at: at });
    return [{ id, status: 'queued', scheduled_for: when, consented_at: at }];
  }
  if (sql.startsWith("UPDATE publications SET status = 'cancelled'") && sql.includes('creator_id = $2')) {
    must(/WHERE id = \$1 AND creator_id = \$2 AND status IN \('draft', 'queued', 'awaiting_confirm'\) AND external_handle IS NULL/, 'cancelPost');
    const [id, creatorId, at] = params;
    const p = tables.publications.find((x) => x.id === id && x.creator_id === creatorId && ['draft', 'queued', 'awaiting_confirm'].includes(x.status) && !x.external_handle);
    if (!p) return [];
    Object.assign(p, { status: 'cancelled', last_error_class: 'cancelled_by_user', next_attempt_at: null, updated_at: at });
    return [{ id, status: 'cancelled' }];
  }
  if (sql.startsWith('SELECT p.id, p.platform, p.status, p.origin')) {
    must(/LEFT JOIN social_accounts a ON a\.id = p\.social_account_id AND a\.creator_id = p\.creator_id WHERE p\.creator_id = \$1 ORDER BY p\.created_at DESC LIMIT \$2/, 'listPosts');
    return tables.publications.filter((p) => p.creator_id === params[0]).sort((a, b) => b.created_at - a.created_at).slice(0, params[1]).map((p) => {
      const a = tables.social_accounts.find((x) => x.id === p.social_account_id && x.creator_id === p.creator_id);
      return { ...p, account_name: a ? a.display_name : null };
    });
  }
  if (sql.includes('m.duration_s AS media_duration_s')) {
    must(/LEFT JOIN svc_media m ON m\.id = p\.media_id AND m\.creator_id = p\.creator_id WHERE p\.id = \$1 AND p\.creator_id = \$2/, 'getPost');
    return tables.publications.filter((p) => p.id === params[0] && p.creator_id === params[1]).map((p) => {
      const m = tables.svc_media.find((x) => x.id === p.media_id && x.creator_id === p.creator_id);
      return { ...p, media_duration_s: m ? str(m.duration_s) : null, media_bytes: m ? str(m.bytes) : null, media_status: m ? m.status : null };
    });
  }

  // --------------------------------------------------------------- deletion
  if (sql.startsWith("WITH c AS ( SELECT id FROM svc_creators WHERE id = $1 AND status = 'deleting' )")) {
    // deleteCreatorData (one statement, D11 steps 3–5)
    must(/WHERE creator_id IN \(SELECT id FROM c\) AND origin = 'svc'/, 'deleteCreatorData svc posts');
    must(/WHERE creator_id IN \(SELECT id FROM c\) AND origin = 'pipeline'/, 'deleteCreatorData pipeline');
    const [creatorId, at] = params;
    const c = tables.svc_creators.find((x) => x.id === creatorId && x.status === 'deleting');
    if (!c) return [{ found: 0, posts: 0, attempts: 0, pipeline: 0, unlinked: 0, accounts: 0, media: 0, creators: 0 }];
    const svcIds = new Set(tables.publications.filter((p) => p.creator_id === creatorId && p.origin === 'svc').map((p) => p.id));
    const att = tables.publication_attempts.filter((x) => svcIds.has(x.publication_id));
    tables.publication_attempts = tables.publication_attempts.filter((x) => !svcIds.has(x.publication_id));
    tables.publications = tables.publications.filter((p) => !svcIds.has(p.id));
    const pipe = tables.publications.filter((p) => p.creator_id === creatorId && p.origin === 'pipeline');
    for (const p of pipe) {
      const cancel = !p.external_handle && PIPELINE_CANCELLABLE.includes(p.status);
      Object.assign(p, { creator_id: null, updated_at: at, status: cancel ? 'cancelled' : p.status, last_error_class: cancel ? 'account_deleted' : p.last_error_class });
    }
    const accIds = new Set(tables.social_accounts.filter((a) => a.creator_id === creatorId).map((a) => a.id));
    const unlinked = tables.channel_destinations.filter((d) => accIds.has(d.social_account_id));
    for (const d of unlinked) Object.assign(d, { social_account_id: null, updated_at: at });
    tables.social_accounts = tables.social_accounts.filter((a) => !accIds.has(a.id));
    const media = tables.svc_media.filter((m) => m.creator_id === creatorId);
    tables.svc_media = tables.svc_media.filter((m) => m.creator_id !== creatorId);
    tables.svc_creators = tables.svc_creators.filter((x) => x.id !== creatorId);
    return [{ found: 1, posts: svcIds.size, attempts: att.length, pipeline: pipe.length, unlinked: unlinked.length, accounts: accIds.size, media: media.length, creators: 1 }];
  }
  if (sql.startsWith("SELECT id FROM svc_creators WHERE status = 'deleting'")) {
    return tables.svc_creators.filter((c) => c.status === 'deleting').sort((a, b) => a.id.localeCompare(b.id)).slice(0, params[0]).map((c) => ({ id: c.id }));
  }
  if (sql.startsWith('INSERT INTO svc_deletion_requests')) {
    must(/ON CONFLICT \(code\) DO UPDATE SET status = CASE WHEN svc_deletion_requests\.status = 'done' THEN 'done' ELSE EXCLUDED\.status END/, 'recordDeletion');
    const [code, source, status, created_at, done_at] = params;
    const ex = tables.svc_deletion_requests.find((r) => r.code === code);
    if (ex) {
      ex.status = ex.status === 'done' ? 'done' : status;
      ex.done_at = ex.done_at ?? done_at;
      return [{ code, status: ex.status }];
    }
    tables.svc_deletion_requests.push({ code, source, status, created_at, done_at });
    return [{ code, status }];
  }
  if (sql.startsWith('SELECT code, source, status, created_at, done_at FROM svc_deletion_requests WHERE code = $1')) {
    return tables.svc_deletion_requests.filter((r) => r.code === params[0]).map((r) => ({ ...r }));
  }
  return undefined;
}
