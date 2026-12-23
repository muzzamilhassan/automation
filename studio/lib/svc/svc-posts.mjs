// #132 public service S7 — the posts API behind /api/svc/posts/** (spec D7,
// D8, D10; interface contracts; EARS SVC-4, SVC-20..SVC-25). The route files
// only call these. Every function takes the SESSION's creator (never an id
// from the request body) and every store call is scoped by it (SVC-4):
// another creator's post answers 404.
//
//   GET    /api/svc/posts            → { posts:[{id,platform,accountName,status,label,scheduledFor,permalink,reason}] }
//   POST   /api/svc/posts            {mediaId, accountId} → { id, status:'draft' }; 409 duplicate
//   GET    /api/svc/posts/[id]       → { post } (the composer's row; never sent to TikTok)
//   PATCH  /api/svc/posts/[id]       {caption, tiktok, when, consent:true} → { ok, status:'queued', scheduledFor }
//                                    422 with a plain reason (svc-compose.mjs, against a FRESH creator_info)
//   DELETE /api/svc/posts/[id]       → cancels draft/queued/awaiting_confirm before TikTok has it; 409 otherwise
//
// Nothing here calls TikTok's posting API: only creator_info (through S6)
// at confirm time, so the server re-checks what the page showed (SVC-24/25).
// "Post now" dispatches social-publish.yml at most once per 2 minutes across
// everyone (D8) — only when SVC_DISPATCH_TOKEN is set; otherwise the next
// scheduled run (every 20 minutes) picks the post up.
import { allow } from '../rate-limit.mjs';
import { requireCreator } from './svc-auth.mjs';
import { getSvcMediaStore } from './svc-store-media.mjs';
import { tiktokCreatorInfo, API_LIMIT } from './svc-tiktok-connect.mjs';
import { SVC_LEGAL_VERSION } from './svc-legal.mjs';
import { validateCompose, postLabel, COMPOSABLE, CANCELLABLE, TEXT } from './svc-compose.mjs';

export const DISPATCH_LIMIT = Object.freeze({ bucket: 'svc-dispatch', key: 'global', limit: 1, windowSec: 120 });
export const DISPATCH_WORKFLOW = 'social-publish.yml';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v) => typeof v === 'string' && UUID_RE.test(v);
const MSG = Object.freeze({
  db: 'Quarry Studio cannot reach its database right now. Try again in a minute.',
  notFound: 'post not found',
  rate: 'Too many requests. Try again in a minute.',
  duplicate: 'This video already has a post for this TikTok account.',
  notReady: 'Pick one of your uploaded videos and a connected TikTok account.',
  notComposable: 'This post can no longer be changed.',
  notCancellable: 'This post can no longer be cancelled: TikTok already has it, or it is finished.',
});
const out = (status, body) => ({ status, body });
const iso = (v) => (v ? new Date(v).toISOString() : null);

/** The composer's row, as the page may see it (no token, no blob path, no open_id). */
export function postView(p) {
  const { label, reason } = postLabel(p.status, p.last_error_class);
  return {
    id: p.id,
    platform: p.platform,
    status: p.status,
    label,
    reason,
    origin: p.origin,
    accountId: p.social_account_id || null,
    mediaId: p.media_id || null,
    hasPreview: Boolean(p.media_id) && p.media_status === 'ready',
    durationS: p.media_duration_s == null ? null : Number(p.media_duration_s),
    caption: p.caption || '',
    scheduledFor: iso(p.scheduled_for),
    consentedAt: iso(p.consented_at),
    permalink: p.permalink || null,
    composable: COMPOSABLE.includes(p.status) && !p.external_handle,
  };
}

/**
 * deps: { media (svc media store), creatorInfo({creatorId, accountId}) → {status, body},
 *         allowFn, dispatchFetch, env, now }
 */
export function makePostsApi(deps = {}) {
  const env = deps.env || process.env;
  const nowOf = () => (typeof deps.now === 'function' ? deps.now() : new Date());
  const allowFn = deps.allowFn || allow;
  const creatorInfo = deps.creatorInfo || ((a) => tiktokCreatorInfo(a));
  const mediaOf = async () => deps.media || (await getSvcMediaStore());

  async function limited(creatorId) {
    try {
      const r = await allowFn({ bucket: API_LIMIT.bucket, key: creatorId, limit: API_LIMIT.limit, windowSec: API_LIMIT.windowSec });
      return Boolean(r && r.ok === false);
    } catch { return false; } // a cost guard: fail open
  }

  /** D8: dispatch the publisher at most once per 2 min globally. Never throws. → { dispatched, reason? } */
  async function dispatchNow() {
    const token = String(env.SVC_DISPATCH_TOKEN || '').trim();
    if (!token) return { dispatched: false, reason: 'not_configured' };
    try {
      const r = await allowFn({ bucket: DISPATCH_LIMIT.bucket, key: DISPATCH_LIMIT.key, limit: DISPATCH_LIMIT.limit, windowSec: DISPATCH_LIMIT.windowSec });
      if (r && r.ok === false) return { dispatched: false, reason: 'recently_dispatched' };
    } catch { /* fail open: GitHub's concurrency group keeps it to one run */ }
    const repo = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(env.SVC_DISPATCH_REPO || '')) ? env.SVC_DISPATCH_REPO : 'muzzamilhassan/automation';
    try {
      const doFetch = deps.dispatchFetch || globalThis.fetch;
      const res = await doFetch(`https://api.github.com/repos/${repo}/actions/workflows/${DISPATCH_WORKFLOW}/dispatches`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'quarry-studio-svc', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref: 'main', inputs: { limit: '20', probe: 'none' } }),
      });
      return res.status === 204 ? { dispatched: true } : { dispatched: false, reason: `github_${res.status}` };
    } catch {
      return { dispatched: false, reason: 'network' };
    }
  }

  async function list(creator, { limit = 50 } = {}) {
    const media = await mediaOf();
    if (!media) return out(503, { error: MSG.db });
    const r = await media.listPosts(creator.id, Math.max(1, Math.min(50, Number(limit) || 50)));
    if (!r.ok) return out(503, { error: MSG.db });
    return out(200, {
      posts: r.posts.map((p) => {
        const { label, reason } = postLabel(p.status, p.last_error_class);
        return {
          id: p.id, platform: p.platform, accountName: p.account_name || '', status: p.status, label, reason,
          scheduledFor: iso(p.scheduled_for), permalink: p.permalink || null,
          composable: COMPOSABLE.includes(p.status), cancellable: CANCELLABLE.includes(p.status),
        };
      }),
    });
  }

  async function create(creator, body) {
    if (await limited(creator.id)) return out(429, { error: MSG.rate });
    const mediaId = body && body.mediaId;
    const accountId = body && body.accountId;
    if (!isUuid(mediaId) || !isUuid(accountId)) return out(422, { error: MSG.notReady });
    const media = await mediaOf();
    if (!media) return out(503, { error: MSG.db });
    const r = await media.createDraft(creator.id, { mediaId, accountId });
    if (r.ok) return out(200, { id: r.id, status: r.status });
    if (r.error === 'duplicate') return out(409, { error: MSG.duplicate, id: r.id });
    if (r.error === 'not_found') return out(404, { error: MSG.notReady });
    return out(503, { error: MSG.db });
  }

  async function get(creator, id) {
    if (!isUuid(id)) return out(404, { error: MSG.notFound });
    const media = await mediaOf();
    if (!media) return out(503, { error: MSG.db });
    const r = await media.getPost(creator.id, id);
    if (!r.ok) return r.error === 'not_found' ? out(404, { error: MSG.notFound }) : out(503, { error: MSG.db });
    return out(200, { post: postView(r.post) });
  }

  async function confirm(creator, id, body) {
    if (!isUuid(id)) return out(404, { error: MSG.notFound });
    if (await limited(creator.id)) return out(429, { error: MSG.rate });
    const media = await mediaOf();
    if (!media) return out(503, { error: MSG.db });
    const got = await media.getPost(creator.id, id);
    if (!got.ok) return got.error === 'not_found' ? out(404, { error: MSG.notFound }) : out(503, { error: MSG.db });
    const post = got.post;
    if (post.platform !== 'tiktok' || !post.social_account_id) return out(409, { error: MSG.notComposable });
    if (!COMPOSABLE.includes(post.status) || post.external_handle) return out(409, { error: MSG.notComposable });
    // SVC-25: the server asks TikTok again — the page's copy is never trusted
    const ci = await creatorInfo({ creatorId: creator.id, accountId: post.social_account_id });
    if (!ci || ci.status !== 200) return out(ci ? ci.status : 503, ci ? ci.body : { error: MSG.db });
    const v = validateCompose(body, { info: ci.body, durationSec: post.media_duration_s, now: nowOf(), legalVersion: SVC_LEGAL_VERSION });
    if (!v.ok) return out(422, { error: v.error, reason: v.reason });
    // SVC-24: consented_at is set now, in confirmPost
    const c = await media.confirmPost(creator.id, id, v.value);
    if (!c.ok) {
      if (c.error === 'not_found') return out(404, { error: MSG.notFound });
      if (c.error === 'not_allowed') return out(409, { error: MSG.notComposable });
      if (c.error === 'caption_too_long' || c.error === 'bad_time') return out(422, { error: c.error, reason: c.error });
      return out(503, { error: MSG.db });
    }
    const now = body.when === 'now';
    const d = now ? await dispatchNow() : { dispatched: false, reason: 'scheduled' };
    return out(200, {
      ok: true, status: 'queued', scheduledFor: iso(c.publication.scheduled_for), dispatched: d.dispatched === true,
      notice: now ? `${TEXT.goesOut} ${TEXT.processing}` : TEXT.processing,
    });
  }

  async function cancel(creator, id) {
    if (!isUuid(id)) return out(404, { error: MSG.notFound });
    if (await limited(creator.id)) return out(429, { error: MSG.rate });
    const media = await mediaOf();
    if (!media) return out(503, { error: MSG.db });
    const r = await media.cancelPost(creator.id, id);
    if (r.ok) return out(200, { ok: true, status: 'cancelled' });
    if (r.error === 'not_found') return out(404, { error: MSG.notFound });
    if (r.error === 'not_allowed') return out(409, { error: MSG.notCancellable });
    return out(503, { error: MSG.db });
  }

  return { list, create, get, confirm, cancel, dispatchNow };
}

// ---------------------------------------------------------------------------
// HTTP layer (route files call only these)
// ---------------------------------------------------------------------------
const MAX_JSON_BYTES = 16 * 1024;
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
export const postsJson = (r) => Response.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
const badJson = () => postsJson(out(422, { error: 'Send the post details as JSON.', reason: 'bad_request' }));

export function makePostsRoutes({ auth, api }) {
  return {
    async list(req) {
      const { creator, error } = await auth(req);
      if (error) return error;
      const limit = new URL(req.url).searchParams.get('limit');
      return postsJson(await api.list(creator, { limit }));
    },
    async create(req) {
      const { creator, error } = await auth(req);
      if (error) return error;
      const body = await readJson(req);
      if (!body) return badJson();
      return postsJson(await api.create(creator, body));
    },
    async get(req, id) {
      const { creator, error } = await auth(req);
      if (error) return error;
      return postsJson(await api.get(creator, id));
    },
    async confirm(req, id) {
      const { creator, error } = await auth(req);
      if (error) return error;
      const body = await readJson(req);
      if (!body) return badJson();
      return postsJson(await api.confirm(creator, id, body));
    },
    async cancel(req, id) {
      const { creator, error } = await auth(req);
      if (error) return error;
      return postsJson(await api.cancel(creator, id));
    },
  };
}

let defaultRoutes = null;
export function postsRoutes() {
  if (!defaultRoutes) defaultRoutes = makePostsRoutes({ auth: (req) => requireCreator(req), api: makePostsApi() });
  return defaultRoutes;
}
