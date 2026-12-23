// #132 public service, slice S4 — video uploads (spec N2 Hobby, D1, D6, D10,
// D12; EARS SVC-17, SVC-18, SVC-19). QA: docs/qa/svc-s4-qa.md.
//
// The flow (browser → private Blob, the server never handles the bytes):
//   1. POST /api/svc/media/upload-token {size, type, durationS}
//      → every check below, then an `uploading` row and a client token that
//        allows ONE file at svc/<creatorId>/<mediaId>.mp4, at most the
//        declared size (≤ 100 MB), video types only, for 30 minutes.
//   2. the browser uploads with one `put` (no multipart: every file ≤ 100 MB).
//   3. POST /api/svc/media/complete {id} → `head` checks the real file → ready.
// Vercel's onUploadCompleted callback is NOT used: it arrives without the
// creator cookie, and the proxy answers 401 to any /api/svc/* call without one.
//
// Hobby limits are per ACCOUNT, shared with the panel's own Blob store: 1 GB
// stored, 10 GB transfer, 10k simple / 2k advanced operations a month, and
// going over locks Blob for 30 days (panel included). So, counted in Neon and
// FAIL CLOSED when a counter can't be read:
//   - stored bytes + uploads in flight (each held at the 100 MB cap) + this
//     file ≤ SVC_STORE_BUDGET_GB;
//   - this month's Blob reads < SVC_TRANSFER_BUDGET_GB (uploads AND previews);
//   - uploads this calendar month ≤ SVC_UPLOAD_OPS_BUDGET (one advanced
//     operation each);
//   - one put per video, no list(), delete by the stored pathname, every
//     preview counted with recordBlobRead before it is sent.
//
// Token rule (D6): every @vercel/blob call gets `token` =
// SVC_BLOB_READ_WRITE_TOKEN, through blobCall() only. The SDK falls back to
// OIDC / BLOB_READ_WRITE_TOKEN (the PANEL's store) when no token is passed, so
// a missing svc token refuses the action instead of calling Blob at all.
//
// The creator always comes from the session (requireCreator); nothing here
// reads a creator id from the request. Logs say svc:<id> only (D12).
import { randomUUID as nodeRandomUUID } from 'node:crypto';
import { db, dbReady } from '../db.mjs';
import { adaptPostgres } from '../provider-routing.js';
import { allow } from '../rate-limit.mjs';
import { requireCreator } from './svc-auth.mjs';
import { makeSvcMediaStore, mediaPathname, MEDIA_MAX_BYTES, MEDIA_MAX_WAITING, MEDIA_MAX_PER_30_DAYS, STORE_BUDGET_GB_DEFAULT, TRANSFER_BUDGET_GB_DEFAULT } from './svc-store-media.mjs';

export const SVC_VIDEO_TYPES = Object.freeze(['video/mp4', 'video/quicktime']);
export const MAX_DURATION_S = 600; // N6; the creator's own TikTok maximum is the composer's check (S7)
export const UPLOAD_TOKEN_TTL_MS = 30 * 60_000;
export const UPLOAD_STALE_MS = 2 * 3_600_000; // an upload not finished after this is settled with head()
export const SETTLE_PER_REQUEST = 3;
export const PREVIEW_CHUNK_BYTES = 8 * 1024 * 1024;
export const UPLOAD_OPS_BUDGET_DEFAULT = 500; // of Hobby's 2,000 advanced operations a month (the panel uses the rest)
export const GB = 1_000_000_000; // decimal GB: the smaller reading of "1 GB", so the guard errs low
const API_LIMIT = { bucket: 'svc-api', limit: 60, windowSec: 60 };
// Each preview piece is one Blob read (a simple operation on a cache miss;
// Hobby gives 10k a month for the whole account). A full 100 MB watch is
// ~13 pieces, so 60 per 10 minutes is plenty for a person and caps a loop.
export const PREVIEW_LIMIT = Object.freeze({ bucket: 'svc-preview', limit: 60, windowSec: 600 });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RANGE_RE = /^bytes=(\d+)-(\d*)$/;

const MSG = {
  noBlob: 'Uploads are not available right now. Try again later.',
  db: 'Quarry Studio cannot reach its database right now. Try again in a minute.',
  type: 'Only MP4 or MOV videos can be uploaded.',
  size: 'The video size is missing.',
  tooBig: 'Videos can be up to 100 MB in the free beta.',
  length: 'The video length could not be read.',
  tooLong: 'Videos can be up to 10 minutes long.',
  waiting: `You have ${MEDIA_MAX_WAITING} videos waiting. Post or delete one first.`,
  per30: `You have reached ${MEDIA_MAX_PER_30_DAYS} uploads in 30 days. Try again later.`,
  inFlight: 'Finish your other upload first (or remove it), then try again.',
  storeFull: 'Quarry Studio storage is full right now. Try again after some posts go out.',
  transfer: 'Quarry Studio has reached its monthly limit for video previews and uploads. Posts already scheduled still go out.',
  monthOps: 'Quarry Studio has reached its upload limit for this month. Try again next month.',
  rate: 'Too many requests. Wait a minute and try again.',
  notFound: 'Video not found.',
  notFinished: 'The upload has not finished yet.',
  rejected: 'This file is not a video Quarry Studio can post (MP4 or MOV, up to 100 MB).',
  inUse: 'This video is used by a scheduled post. Cancel the post first.',
  notReady: 'This video is not ready yet.',
  range: 'Requested range not satisfiable.',
  waitlisted: 'your account is on the waitlist',
  suspended: 'account suspended',
  signedOut: 'sign in at /app/sign-in',
};

const out = (status, body) => ({ status, body });
const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);
const isBlobNotFound = (e) => e?.name === 'BlobNotFoundError' || /does not exist|not found/i.test(String(e?.message || ''));

/** D6: the svc store's token — never the panel's BLOB_READ_WRITE_TOKEN. null = refuse. */
export function svcBlobToken(env = process.env) {
  const t = String(env?.SVC_BLOB_READ_WRITE_TOKEN ?? '').trim();
  return /^vercel_blob_rw_[A-Za-z0-9]+_\S+$/.test(t) ? t : null;
}

const posNum = (v, dflt) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 && String(v ?? '').trim() !== '' ? n : dflt;
};

/** The Hobby guards' budgets, in bytes / uploads, from env (with the spec's defaults). */
export function mediaBudgets(env = process.env) {
  return {
    storeBytes: Math.floor(posNum(env?.SVC_STORE_BUDGET_GB, STORE_BUDGET_GB_DEFAULT) * GB),
    transferBytes: Math.floor(posNum(env?.SVC_TRANSFER_BUDGET_GB, TRANSFER_BUDGET_GB_DEFAULT) * GB),
    uploadsPerMonth: Math.floor(posNum(env?.SVC_UPLOAD_OPS_BUDGET, UPLOAD_OPS_BUDGET_DEFAULT)),
  };
}

const monthStartUtc = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));

/**
 * Two global reads the S3 store has no function for (never take request input,
 * never throw): uploads still in flight, and uploads this calendar month.
 */
export function makeMediaGuards({ dbClient }) {
  return {
    async uploadingNow(limit = 200) {
      try {
        const rows = await dbClient(
          `SELECT id, creator_id, blob_pathname, created_at FROM svc_media WHERE status = 'uploading'
           ORDER BY created_at LIMIT $1`,
          [limit],
        );
        return { ok: true, rows };
      } catch {
        return { ok: false, error: 'unavailable' };
      }
    },
    async uploadsThisMonth(now) {
      try {
        const rows = await dbClient(`SELECT count(*)::int AS n FROM svc_media WHERE created_at >= $1`, [monthStartUtc(now)]);
        return { ok: true, count: Number(rows[0]?.n || 0) };
      } catch {
        return { ok: false, error: 'unavailable' };
      }
    },
  };
}

// The real SDK, loaded only when a Blob call is really made.
async function sdkBlob() {
  const { head, get, del } = await import('@vercel/blob');
  const { generateClientTokenFromReadWriteToken } = await import('@vercel/blob/client');
  return { head, get, del, generateClientToken: generateClientTokenFromReadWriteToken };
}

function creatorGate(creator) {
  if (!creator || !isUuid(creator.id)) return out(401, { error: MSG.signedOut });
  if (creator.status === 'suspended') return out(403, { error: MSG.suspended });
  if (creator.status === 'waitlisted') return out(403, { error: MSG.waitlisted });
  if (creator.status !== 'active') return out(401, { error: MSG.signedOut });
  return null;
}

const mediaView = (m) => ({
  id: m.id,
  status: m.status,
  bytes: m.bytes == null ? null : Number(m.bytes),
  durationS: m.duration_s == null ? null : Number(m.duration_s),
  createdAt: m.created_at instanceof Date ? m.created_at.toISOString() : m.created_at,
});

const optNum = (v, max) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 && n <= max ? n : undefined; // undefined = invalid
};

export function makeSvcMedia(deps = {}) {
  const store = deps.store;
  const guards = deps.guards;
  const env = deps.env || process.env;
  const now = typeof deps.now === 'function' ? deps.now : () => new Date();
  const allowFn = deps.allowFn || allow;
  const log = deps.log || console.log;
  const newId = deps.randomUUID || nodeRandomUUID;
  let blobApi = deps.blob || null;

  /** THE only way Blob is called: the svc token is always added. */
  async function blobCall(fn, arg, opts = {}) {
    const token = svcBlobToken(env);
    if (!token) throw new Error('svc_blob_token_missing');
    if (!blobApi) blobApi = await sdkBlob();
    if (fn === 'generateClientToken') return blobApi[fn]({ ...opts, token }); // one options argument
    return blobApi[fn](arg, { ...opts, token });
  }

  async function rateLimited(creator, spec = API_LIMIT) {
    try {
      const r = await allowFn({ ...spec, key: `svc:${creator.id}` });
      return r && r.ok === false;
    } catch {
      return false; // cost guard: fail open (D10)
    }
  }

  /**
   * Check the real file in Blob and settle the row: ready with the real size,
   * or rejected (and the file deleted) when it is too big / not a video.
   * → 'ready' | 'rejected' | 'missing' | 'error'
   */
  async function settle(row, extra = {}) {
    let info;
    try {
      info = await blobCall('head', row.blob_pathname);
    } catch (e) {
      return isBlobNotFound(e) ? 'missing' : 'error';
    }
    const size = Number(info?.size);
    const type = String(info?.contentType || '').split(';')[0].trim().toLowerCase();
    if (!Number.isInteger(size) || size < 1 || size > MEDIA_MAX_BYTES || !SVC_VIDEO_TYPES.includes(type)) {
      try { await blobCall('del', row.blob_pathname); } catch { /* cleanup retries: the row is rejected below */ }
      const r = await store.markMediaRejected(row.creator_id, row.id, size > MEDIA_MAX_BYTES ? 'too_large' : 'not_a_video');
      return r.ok ? 'rejected' : 'error';
    }
    const r = await store.markMediaReady(row.creator_id, row.id, { bytes: size, ...extra });
    return r.ok ? 'ready' : 'error';
  }

  /** POST /api/svc/media/upload-token */
  async function issueUploadToken(creator, body) {
    const gate = creatorGate(creator);
    if (gate) return gate;
    if (!svcBlobToken(env)) return out(503, { error: MSG.noBlob });
    if (await rateLimited(creator)) return out(429, { error: MSG.rate });

    const b = body && typeof body === 'object' ? body : {};
    const type = String(b.type || '').toLowerCase();
    if (!SVC_VIDEO_TYPES.includes(type)) return out(422, { error: MSG.type });
    if (!Number.isInteger(b.size) || b.size < 1) return out(422, { error: MSG.size });
    if (b.size > MEDIA_MAX_BYTES) return out(422, { error: MSG.tooBig });
    if (b.durationS !== undefined && b.durationS !== null) {
      const d = Number(b.durationS);
      if (!Number.isFinite(d) || d <= 0) return out(422, { error: MSG.length });
      if (d > MAX_DURATION_S) return out(422, { error: MSG.tooLong });
    }

    // N6 quotas (fail closed)
    const q = await store.mediaQuota(creator.id);
    if (!q.ok) return out(503, { error: MSG.db });
    if (q.waiting >= MEDIA_MAX_WAITING) return out(429, { error: MSG.waiting });
    if (q.uploads30d >= MEDIA_MAX_PER_30_DAYS) return out(429, { error: MSG.per30 });

    // uploads in flight: settle the stale ones first (a few per request)
    const at = now();
    let fl = await guards.uploadingNow();
    if (!fl.ok) return out(503, { error: MSG.db });
    const stale = fl.rows.filter((r) => at.getTime() - new Date(r.created_at).getTime() > UPLOAD_STALE_MS).slice(0, SETTLE_PER_REQUEST);
    if (stale.length) {
      for (const row of stale) {
        const s = await settle(row);
        if (s === 'missing') await store.markMediaRejected(row.creator_id, row.id, 'upload_not_finished');
      }
      fl = await guards.uploadingNow();
      if (!fl.ok) return out(503, { error: MSG.db });
    }
    if (fl.rows.some((r) => r.creator_id === creator.id)) return out(429, { error: MSG.inFlight });

    // Hobby guards (fail closed)
    const budget = mediaBudgets(env);
    const stored = await store.storeBytesTotal();
    if (!stored.ok) return out(503, { error: MSG.db });
    if (stored.bytes + fl.rows.length * MEDIA_MAX_BYTES + b.size > budget.storeBytes) return out(429, { error: MSG.storeFull });
    const month = await guards.uploadsThisMonth(at);
    if (!month.ok) return out(503, { error: MSG.db });
    if (month.count >= budget.uploadsPerMonth) return out(429, { error: MSG.monthOps });
    const reads = await store.blobReadsThisMonth();
    if (!reads.ok) return out(503, { error: MSG.db });
    if (reads.bytes >= budget.transferBytes) return out(429, { error: MSG.transfer });

    // SVC-18: the server picks the id and so the path
    const mediaId = newId();
    const pathname = mediaPathname(creator.id, mediaId);
    const made = await store.createMedia(creator.id, { id: mediaId, pathname });
    if (!made.ok) return out(503, { error: MSG.db });
    let clientToken;
    try {
      clientToken = await blobCall('generateClientToken', undefined, {
        pathname,
        allowedContentTypes: [type],
        maximumSizeInBytes: b.size,
        validUntil: at.getTime() + UPLOAD_TOKEN_TTL_MS,
        addRandomSuffix: false,
        allowOverwrite: false,
      });
    } catch {
      await store.markMediaRejected(creator.id, mediaId, 'token_failed');
      return out(503, { error: MSG.noBlob });
    }
    log(`[svc-media] upload token svc:${creator.id} media ${mediaId} ${b.size} bytes`);
    return out(200, { mediaId, pathname, clientToken, maxBytes: b.size, contentType: type });
  }

  /** POST /api/svc/media/complete {id, durationS?, width?, height?} */
  async function completeUpload(creator, body) {
    const gate = creatorGate(creator);
    if (gate) return gate;
    const b = body && typeof body === 'object' ? body : {};
    if (!isUuid(b.id)) return out(404, { error: MSG.notFound });
    if (await rateLimited(creator)) return out(429, { error: MSG.rate });
    const g = await store.getMedia(creator.id, b.id);
    if (!g.ok) return g.error === 'not_found' ? out(404, { error: MSG.notFound }) : out(503, { error: MSG.db });
    const m = g.media;
    if (m.status === 'ready') return out(200, { media: { id: m.id, status: 'ready', bytes: m.bytes, durationS: m.duration_s } });
    if (m.status !== 'uploading') return out(409, { error: MSG.rejected });
    if (!svcBlobToken(env)) return out(503, { error: MSG.noBlob });
    const durationS = optNum(b.durationS, MAX_DURATION_S);
    const width = optNum(b.width, 10_000);
    const height = optNum(b.height, 10_000);
    const extra = {
      durationS: durationS === undefined ? null : durationS,
      width: width === undefined || width === null ? null : Math.round(width),
      height: height === undefined || height === null ? null : Math.round(height),
    };
    const s = await settle({ ...m, creator_id: creator.id }, extra);
    if (s === 'missing') return out(409, { error: MSG.notFinished });
    if (s === 'rejected') {
      log(`[svc-media] upload rejected svc:${creator.id} media ${m.id}`);
      return out(422, { error: MSG.rejected });
    }
    if (s !== 'ready') return out(503, { error: MSG.noBlob });
    const after = await store.getMedia(creator.id, m.id);
    if (!after.ok) return out(503, { error: MSG.db });
    log(`[svc-media] upload ready svc:${creator.id} media ${m.id} ${after.media.bytes} bytes`);
    return out(200, { media: { id: m.id, status: 'ready', bytes: after.media.bytes, durationS: after.media.duration_s } });
  }

  /** GET /api/svc/media */
  async function listForCreator(creator) {
    const gate = creatorGate(creator);
    if (gate) return gate;
    const r = await store.listMedia(creator.id);
    if (!r.ok) return out(503, { error: MSG.db });
    return out(200, { media: r.media.map(mediaView) });
  }

  /** DELETE /api/svc/media?id= — the blob goes now, by its stored path (deletes are free on Blob). */
  async function deleteForCreator(creator, id) {
    const gate = creatorGate(creator);
    if (gate) return gate;
    if (!isUuid(id)) return out(404, { error: MSG.notFound });
    if (await rateLimited(creator)) return out(429, { error: MSG.rate });
    // An upload still in flight may land in Blob AFTER this delete (the
    // browser's put is not ours to stop), so its row keeps delete_after and
    // the daily cleanup deletes the path once more.
    const before = await store.getMedia(creator.id, id);
    if (!before.ok) return before.error === 'not_found' ? out(404, { error: MSG.notFound }) : out(503, { error: MSG.db });
    const wasUploading = before.media.status === 'uploading';
    const r = await store.deleteMedia(creator.id, id);
    if (!r.ok) {
      if (r.error === 'not_found') return out(404, { error: MSG.notFound });
      if (r.error === 'in_use') return out(409, { error: MSG.inUse });
      return out(503, { error: MSG.db });
    }
    let blobGone = false;
    if (r.blobPathname) {
      try {
        await blobCall('del', r.blobPathname);
        blobGone = wasUploading ? false : (await store.markBlobDeleted(id)).ok === true;
      } catch {
        blobGone = false; // delete_after stays set: scripts/svc-cleanup.mjs removes it
      }
    }
    log(`[svc-media] deleted svc:${creator.id} media ${id} blob ${blobGone ? 'removed' : 'left for cleanup'}`);
    return out(200, { ok: true, cancelledDrafts: r.cancelledDrafts || 0 });
  }

  /**
   * GET /api/svc/media/[id]/preview → {status, body} on error, or
   * {status, stream, headers} to stream. Counted before it is sent; an open
   * range is served in PREVIEW_CHUNK_BYTES pieces so a player that stops early
   * is not charged the whole file.
   */
  async function preview(creator, id, { range } = {}) {
    const gate = creatorGate(creator);
    if (gate) return gate;
    if (!isUuid(id)) return out(404, { error: MSG.notFound });
    let wanted = null;
    if (range !== undefined && range !== null && range !== '') {
      const m = RANGE_RE.exec(String(range).trim());
      if (!m) return out(416, { error: MSG.range });
      const start = Number(m[1]);
      const last = m[2] === '' ? start + PREVIEW_CHUNK_BYTES - 1 : Math.min(Number(m[2]), start + PREVIEW_CHUNK_BYTES - 1);
      if (last < start) return out(416, { error: MSG.range });
      wanted = `bytes=${start}-${last}`;
    }
    if (await rateLimited(creator, PREVIEW_LIMIT)) return out(429, { error: MSG.rate });
    const g = await store.getMedia(creator.id, id);
    if (!g.ok) return g.error === 'not_found' ? out(404, { error: MSG.notFound }) : out(503, { error: MSG.db });
    if (g.media.status !== 'ready') return out(409, { error: MSG.notReady });
    if (!svcBlobToken(env)) return out(503, { error: MSG.noBlob });
    const reads = await store.blobReadsThisMonth();
    if (!reads.ok) return out(503, { error: MSG.db });
    if (reads.bytes >= mediaBudgets(env).transferBytes) return out(429, { error: MSG.transfer });

    let res;
    try {
      res = await blobCall('get', g.media.blob_pathname, { access: 'private', ...(wanted ? { headers: { range: wanted } } : {}) });
    } catch (e) {
      if (/\b416\b/.test(String(e?.message || ''))) return out(416, { error: MSG.range });
      return out(503, { error: MSG.noBlob });
    }
    if (!res || res.statusCode !== 200 || !res.stream) return out(404, { error: MSG.notFound });
    const len = Number(res.headers?.get?.('content-length')) || Number(res.blob?.size) || Number(g.media.bytes) || 0;
    let counted = false;
    try {
      counted = len > 0 && (await store.recordBlobRead(len)).ok === true;
    } catch {
      counted = false;
    }
    if (!counted) {
      try { await res.stream.cancel(); } catch { /* already closed */ }
      return out(503, { error: MSG.db });
    }
    const contentRange = res.headers?.get?.('content-range') || null;
    const ct = String(res.blob?.contentType || res.headers?.get?.('content-type') || '').split(';')[0].trim().toLowerCase();
    const headers = {
      'Content-Type': SVC_VIDEO_TYPES.includes(ct) ? ct : 'video/mp4',
      'Content-Length': String(len),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    };
    if (contentRange) headers['Content-Range'] = contentRange;
    log(`[svc-media] preview svc:${creator.id} media ${id} ${len} bytes`);
    return { status: contentRange ? 206 : 200, stream: res.stream, headers };
  }

  return { issueUploadToken, completeUpload, listForCreator, deleteForCreator, preview };
}

// ---------------------------------------------------------------------------
// production wiring (routes)
// ---------------------------------------------------------------------------
let defaultMedia = null;
export function svcMedia() {
  if (!defaultMedia) {
    const dbClient = dbReady && db
      ? adaptPostgres(db)
      : async () => { throw new Error('connection: DATABASE_URL not configured'); };
    defaultMedia = makeSvcMedia({ store: makeSvcMediaStore({ dbClient }), guards: makeMediaGuards({ dbClient }) });
  }
  return defaultMedia;
}

/** JSON answer for a route: never cached (creator data). */
export function mediaJson(r) {
  return Response.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}

// ---------------------------------------------------------------------------
// the HTTP layer (the route files under studio/app/api/svc/media/** only call
// these). `auth(req)` → { creator } or { error: Response }: in production the
// creator session guard with no options, so a waitlisted creator gets 403.
// ---------------------------------------------------------------------------
const MAX_JSON_BYTES = 8 * 1024;

async function readJson(req) {
  try {
    const text = await req.text();
    if (!text || text.length > MAX_JSON_BYTES) return null;
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
const badJson = () => mediaJson(out(422, { error: 'Send the details as JSON.' }));

export function makeMediaRoutes({ auth, media }) {
  return {
    /** POST /api/svc/media/upload-token {size, type, durationS?} */
    async uploadToken(req) {
      const { creator, error } = await auth(req);
      if (error) return error;
      const body = await readJson(req);
      if (!body) return badJson();
      return mediaJson(await media.issueUploadToken(creator, body));
    },
    /** POST /api/svc/media/complete {id, durationS?, width?, height?} */
    async complete(req) {
      const { creator, error } = await auth(req);
      if (error) return error;
      const body = await readJson(req);
      if (!body) return badJson();
      return mediaJson(await media.completeUpload(creator, body));
    },
    /** GET /api/svc/media */
    async list(req) {
      const { creator, error } = await auth(req);
      if (error) return error;
      return mediaJson(await media.listForCreator(creator));
    },
    /** DELETE /api/svc/media?id= */
    async remove(req) {
      const { creator, error } = await auth(req);
      if (error) return error;
      const id = new URL(req.url).searchParams.get('id');
      return mediaJson(await media.deleteForCreator(creator, id));
    },
    /** GET /api/svc/media/[id]/preview (Range aware) */
    async preview(req, id) {
      const { creator, error } = await auth(req);
      if (error) return error;
      const r = await media.preview(creator, id, { range: req.headers.get('range') });
      if (!r.stream) return mediaJson(r);
      return new Response(r.stream, { status: r.status, headers: r.headers });
    },
  };
}

let defaultRoutes = null;
export function mediaRoutes() {
  if (!defaultRoutes) defaultRoutes = makeMediaRoutes({ auth: (req) => requireCreator(req), media: svcMedia() });
  return defaultRoutes;
}
