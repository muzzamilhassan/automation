// #132 Phase 3 (spec D6, D7, D8; EARS S3-3..S3-6, S3-8, S3-9) — posts one clip
// as an Instagram Reel through the resumable container flow.
//
//   fresh row : loadMedia → POST /{ig}/media (REELS, resumable, caption,
//               is_ai_generated when the channel says so) → markUploading
//               (container id) → rupload → status until FINISHED →
//               POST /{ig}/media_publish → GET permalink
//   with handle: read the container and continue —
//               IN_PROGRESS + upload unfinished → resume at
//                 video_status.uploading_phase.bytes_transferred (same file only)
//               IN_PROGRESS otherwise → check again later
//               FINISHED  → look for the post among the newest first (an
//                 earlier publish whose answer was lost), else media_publish
//               PUBLISHED → the earlier answer was lost: find the post, record it
//               EXPIRED / ERROR (never published) → ONE fresh container
//                 (replaceHandle), a second time → terminal_media
//
// One container can become at most one post, media_publish is never sent for
// a container Meta reports PUBLISHED, and a fresh container is only made for
// one Meta reports EXPIRED/ERROR (never published) — so a row ends with at most
// one Instagram post (D7). The rupload address is derived from the container
// id (never stored or logged). Every failure is returned classified, redacted
// and truncated; no raw Meta body, token or upload address leaves this module.
import { GRAPH_BASE, GRAPH_VERSION } from '../graph-version.mjs';
import { redactSecrets } from '../social-store.mjs';
import { buildCaption } from '../caption.mjs';
import { classifyMetaError, uploadUnpublishedPhoto } from './facebook.mjs';

export const name = 'instagram';
export const RESUME_POLL_MS = 15 * 60_000;
// Meta: "query a container's status once per minute, for no more than 5 minutes".
// A run checks a few times; later runs (every 20 min) continue (spec D6.4).
const DEFAULT_POLL_TRIES = 3;
const DEFAULT_POLL_MS = 60_000;
export const IG_MIN_S = 3;
export const IG_MAX_S = 15 * 60;
export const IG_MAX_BYTES = 300 * 1024 * 1024;
const UPLOAD_DONE = new Set(['complete', 'completed']);
// Instagram subcodes (Meta's IG Graph error-code list; confirmed live as they appear — QA file).
const SUB_QUOTA = 2207042; // the account's API publishing limit was reached
const SUB_NOT_READY = 2207027; // the container isn't ready to publish yet
const SUB_BAD_MEDIA = new Set([2207026]); // unsupported video format
const notVisibleYet = (r) => r && r.errorCode === '100/33';
const STILL_PROCESSING = (handle, detail = 'Instagram is still processing the Reel') => ({ phase: 'poll', status: 'processing', externalHandle: handle, retryInMs: RESUME_POLL_MS, detail });

export const igRuploadUrl = (handle) => `https://rupload.facebook.com/ig-api-upload/${GRAPH_VERSION}/${encodeURIComponent(handle)}`;

/** S3-6: Instagram's Reels rules, checked locally before anything is sent. */
export function checkInstagramReelSpec({ duration, width, height, size, isMp4 } = {}) {
  const d = Number(duration), w = Number(width), h = Number(height);
  if (!Number.isFinite(d) || !Number.isFinite(w) || !Number.isFinite(h)) return { ok: false, detail: 'could not read the clip\'s length or size' };
  if (isMp4 === false) return { ok: false, detail: 'the clip is not an MP4 file' };
  if (Number.isFinite(Number(size)) && Number(size) > IG_MAX_BYTES) return { ok: false, detail: `clip is ${(Number(size) / 1048576).toFixed(0)} MB; Instagram Reels allow at most 300 MB` };
  if (d < IG_MIN_S || d > IG_MAX_S) return { ok: false, detail: `clip is ${d.toFixed(1)} s; Instagram Reels allow 3 s–15 min` };
  if (!(h > w)) return { ok: false, detail: `clip is ${w}×${h}; Reels must be vertical` };
  return { ok: true };
}

/**
 * D8: Meta answer → error class. Facebook's classes (shared) plus Instagram's:
 * 9 / 80002 rate limits, the publishing limit (quota: wait for the next UTC
 * day, no attempt used), bad media, and "not ready yet" (notReady).
 */
export function classifyInstagramError({ httpStatus = 0, body = null, headers = {}, networkError = null } = {}) {
  const base = classifyMetaError({ httpStatus, body, headers, networkError });
  if (networkError) return base;
  const e = (body && body.error) || {};
  const code = Number(e.code);
  const sub = Number(e.error_subcode);
  if (sub === SUB_QUOTA) return { ...base, errorClass: 'quota', retryInMs: undefined };
  if (SUB_BAD_MEDIA.has(sub)) return { ...base, errorClass: 'terminal_media', retryInMs: undefined };
  if (sub === SUB_NOT_READY) return { ...base, errorClass: 'retryable', notReady: true };
  if (base.errorClass !== 'auth' && [9, 80002].includes(code)) {
    // Facebook's table doesn't list these; reuse its wait-time reading (usage headers, default 1 h)
    return { ...base, errorClass: 'rate_limited', retryInMs: classifyMetaError({ httpStatus: 429, headers }).retryInMs };
  }
  return base;
}

const normCaption = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/**
 * deps: { fetch, getToken(pub) -> {ok, token}|{ok:false, errorClass, detail},
 *         loadMedia(pub) -> {ok, bytes, sha256}|{ok:false, errorClass, detail},
 *         markUploading(id, handle, sha) -> {ok}|{ok:false, error},
 *         replaceHandle(id, oldHandle, newHandle, sha) -> {ok}|{ok:false, error},
 *         aiLabel(pub) -> boolean (owner decision 3), sleep(ms), pollTries, pollMs }
 */
export function makeInstagramAdapter(deps = {}) {
  const fetchFn = deps.fetch || globalThis.fetch;
  const sleep = deps.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const pollTries = deps.pollTries ?? DEFAULT_POLL_TRIES;
  const pollMs = deps.pollMs ?? DEFAULT_POLL_MS;
  const aiLabel = typeof deps.aiLabel === 'function' ? deps.aiLabel : () => false;

  async function call(url, init) {
    let res;
    try {
      res = await fetchFn(url, init);
    } catch (networkError) {
      return { ok: false, network: true, ...classifyInstagramError({ networkError }) };
    }
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    if (res.ok && !(body && body.error)) return { ok: true, body };
    return { ok: false, httpStatus: res.status, ...classifyInstagramError({ httpStatus: res.status, body, headers: res.headers }) };
  }

  const at = (token) => `access_token=${encodeURIComponent(token)}`;
  const graphPost = (path, payload) => call(`${GRAPH_BASE}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const graphGet = (pathAndQuery, token) => call(`${GRAPH_BASE}${pathAndQuery}${pathAndQuery.includes('?') ? '&' : '?'}${at(token)}`, { method: 'GET' });
  // video_status exists only for videos: asked of a picture post, Instagram refuses the whole question (100/2207065, first real post 26 Dec 2026)
  const getStatus = (pub, handle, token) => graphGet(`/${encodeURIComponent(handle)}?fields=id,status,status_code${pub.source_kind === 'slides' ? '' : ',video_status'}`, token);
  const fail = (phase, r, extra = {}) => ({ phase, errorClass: r.errorClass, errorCode: r.errorCode || null, httpStatus: r.httpStatus || null, detail: r.detail, retryInMs: r.retryInMs, ...extra });
  const captionOf = (pub) => buildCaption({ title: pub.title, caption: pub.caption }, { platform: 'instagram' });
  const igUser = (pub) => encodeURIComponent(pub.account_ref);
  const replacedCount = (pub) => (pub.options && Array.isArray(pub.options.replaced_handles) ? pub.options.replaced_handles.length : 0);

  const permalinkOk = (p) => (/^https:\/\/(www\.)?instagram\.com\//.test(String(p || '')) ? String(p) : null);

  async function permalinkFor(mediaId, token) {
    for (let i = 0; i < 3; i++) {
      if (i > 0) await sleep(Math.min(pollMs, 10_000));
      const r = await graphGet(`/${encodeURIComponent(mediaId)}?fields=permalink`, token);
      if (r.ok) return permalinkOk(r.body && r.body.permalink);
      if (!notVisibleYet(r)) return null;
    }
    return null;
  }

  /** D7: the newest posts on the account, matched by caption and time. */
  async function findPost(pub, token) {
    const r = await graphGet(`/${igUser(pub)}/media?fields=id,caption,permalink,timestamp&limit=10`, token);
    if (!r.ok) return { ok: false, r };
    const want = normCaption(captionOf(pub));
    const since = new Date(pub.created_at || 0).getTime() - 3_600_000;
    const hit = ((r.body && r.body.data) || []).find((m) => normCaption(m.caption) === want && !(new Date(m.timestamp).getTime() < since));
    return { ok: true, media: hit || null };
  }

  async function recordPublished(pub, handle, token) {
    const f = await findPost(pub, token);
    if (!f.ok) return fail('finalize', f.r, { externalHandle: handle });
    if (f.media) return { phase: 'finalize', status: 'published', externalHandle: handle, externalPostId: String(f.media.id), permalink: permalinkOk(f.media.permalink) };
    // Meta says the container IS published — never publish again; the link may be missing.
    return { phase: 'finalize', status: 'published', externalHandle: handle, detail: 'Instagram reports the Reel as published; its link could not be found' };
  }

  async function publish(pub, handle, token, { resumed = false } = {}) {
    if (resumed) {
      // an earlier publish may have landed with its answer lost: look first
      const f = await findPost(pub, token);
      if (f.ok && f.media) return { phase: 'finalize', status: 'published', externalHandle: handle, externalPostId: String(f.media.id), permalink: permalinkOk(f.media.permalink) };
    }
    const p = await graphPost(`/${igUser(pub)}/media_publish`, { creation_id: handle, access_token: token });
    if (p.ok && p.body && p.body.id) {
      const mediaId = String(p.body.id);
      return { phase: 'finalize', status: 'published', externalHandle: handle, externalPostId: mediaId, permalink: await permalinkFor(mediaId, token) };
    }
    if (p.ok) return STILL_PROCESSING(handle, 'Instagram gave no post id — checking the container again');
    if (p.notReady) return STILL_PROCESSING(handle, 'Instagram is not ready to publish the Reel yet');
    // no answer or a server error: it may have published — the next run reads the container first
    if (p.network || (p.httpStatus >= 500 && p.errorClass === 'retryable')) return STILL_PROCESSING(handle, 'Instagram did not answer the publish — the next run checks before anything else');
    return fail('finalize', p, { externalHandle: handle });
  }

  /** Read the container until it settles (tries), then act on it. */
  async function settle(pub, handle, token, media, tries) {
    for (let i = 0; i < tries; i++) {
      if (i > 0) await sleep(pollMs);
      const s = await getStatus(pub, handle, token);
      if (!s.ok && notVisibleYet(s)) continue;
      if (!s.ok) return fail('poll', s, { externalHandle: handle });
      const code = String((s.body && s.body.status_code) || '');
      if (code === 'FINISHED') return publish(pub, handle, token, { resumed: false });
      if (code === 'PUBLISHED') return recordPublished(pub, handle, token);
      if (code === 'EXPIRED' || code === 'ERROR') return replaceOrFail(pub, handle, token, s.body, media);
    }
    return STILL_PROCESSING(handle);
  }

  async function uploadFrom(pub, handle, token, media, offset) {
    const bytes = media.bytes;
    const start = Math.max(0, Math.min(Number(offset) || 0, bytes.length));
    const r = await call(igRuploadUrl(handle), {
      method: 'POST',
      headers: { Authorization: `OAuth ${token}`, offset: String(start), file_size: String(bytes.length) },
      body: bytes.subarray(start),
    });
    if (!r.ok) return fail('upload', r, { externalHandle: handle });
    return settle(pub, handle, token, media, pollTries);
  }

  /**
   * Slide posts (docs/superpowers/specs/2026-12-26-slide-posts.md SL9): one container per picture, then ONE carousel
   * container — its id is saved and followed exactly like a Reel's. Instagram only reads pictures from a public address,
   * so each one is an unpublished photo on the channel's own Page (the same Page key).
   */
  async function createCarousel(pub, token, media, oldHandle) {
    const keep = oldHandle ? { externalHandle: oldHandle } : {};
    const alts = (pub.options && pub.options.alts) || [];
    const children = [];
    for (let i = 0; i < media.images.length; i++) {
      const p = await uploadUnpublishedPhoto(call, token, media.images[i], { withUrl: true });
      if (!p.ok) return fail('upload', p, keep);
      const c = await graphPost(`/${igUser(pub)}/media`, { image_url: p.url, is_carousel_item: true, ...(alts[i] ? { alt_text: String(alts[i]).slice(0, 1000) } : {}), access_token: token });
      if (!c.ok) return fail('upload', c, keep);
      if (!c.body || !c.body.id) return { phase: 'upload', errorClass: 'retryable', detail: 'Instagram did not return a container id', ...keep };
      children.push(String(c.body.id));
    }
    const payload = { media_type: 'CAROUSEL', children: children.join(','), caption: captionOf(pub), access_token: token };
    if (aiLabel(pub) === true) payload.is_ai_generated = true;
    const c = await graphPost(`/${igUser(pub)}/media`, payload);
    if (!c.ok) return fail('upload', c, keep);
    const handle = c.body && c.body.id ? String(c.body.id) : '';
    if (!handle) return { phase: 'upload', errorClass: 'retryable', detail: 'Instagram did not return a container id', ...keep };
    const mk = oldHandle ? await deps.replaceHandle(pub.id, oldHandle, handle, media.sha256 || null) : await deps.markUploading(pub.id, handle, media.sha256 || null);
    if (mk && (mk.error === 'handle_already_set' || mk.error === 'handle_changed')) return { skip: true, detail: 'another run is already posting this — left alone' };
    if (!mk || !mk.ok) return { phase: 'upload', errorClass: 'retryable', detail: `could not save the Instagram container id (${(mk && mk.error) || 'unknown'}) — nothing was posted`, ...keep };
    const next = oldHandle ? { ...pub, external_handle: handle, options: { ...(pub.options || {}), replaced_handles: [...((pub.options && pub.options.replaced_handles) || []), oldHandle] } } : pub;
    return settle(next, handle, token, media, pollTries);
  }

  /** A new container; oldHandle set = the one allowed replacement (D7). */
  async function createAndUpload(pub, token, media, oldHandle = null) {
    if (pub.source_kind === 'slides') return createCarousel(pub, token, media, oldHandle);
    const payload = { media_type: 'REELS', upload_type: 'resumable', caption: captionOf(pub), access_token: token };
    if (aiLabel(pub) === true) payload.is_ai_generated = true; // owner decision 3
    const c = await graphPost(`/${igUser(pub)}/media`, payload);
    const keep = oldHandle ? { externalHandle: oldHandle } : {};
    if (!c.ok) return fail('upload', c, keep);
    const handle = c.body && c.body.id ? String(c.body.id) : '';
    if (!handle) return { phase: 'upload', errorClass: 'retryable', detail: 'Instagram did not return a container id', ...keep };
    // S3-3: the container id is saved before a single byte is sent.
    const mk = oldHandle
      ? await deps.replaceHandle(pub.id, oldHandle, handle, media.sha256 || null)
      : await deps.markUploading(pub.id, handle, media.sha256 || null);
    if (mk && (mk.error === 'handle_already_set' || mk.error === 'handle_changed')) return { skip: true, detail: 'another run is already posting this — left alone' };
    if (!mk || !mk.ok) return { phase: 'upload', errorClass: 'retryable', detail: `could not save the Instagram container id (${(mk && mk.error) || 'unknown'}) — nothing was uploaded`, ...keep };
    const next = oldHandle ? { ...pub, external_handle: handle, options: { ...(pub.options || {}), replaced_handles: [...((pub.options && pub.options.replaced_handles) || []), oldHandle] } } : pub;
    return uploadFrom(next, handle, token, media, 0);
  }

  async function replaceOrFail(pub, handle, token, body, media) {
    const code = String((body && body.status_code) || '');
    const text = String((body && body.status) || '');
    const sub = Number((text.match(/\b(2207\d{3})\b/) || [])[1]);
    if (SUB_BAD_MEDIA.has(sub)) return { phase: 'poll', errorClass: 'terminal_media', errorCode: String(sub), detail: `Instagram refused the video (${sub})`, externalHandle: handle };
    if (replacedCount(pub) >= 1) return { phase: 'poll', errorClass: 'terminal_media', detail: `Instagram reported the upload as ${code} again after one fresh try`, externalHandle: handle };
    let m = media;
    if (!m) {
      m = await deps.loadMedia(pub);
      if (!m.ok) return { phase: 'prepare', errorClass: m.errorClass || 'retryable', detail: redactSecrets(m.detail || 'could not load the clip', 200), externalHandle: handle };
    }
    // nothing was ever published from this container: one fresh container is allowed (D7)
    return createAndUpload(pub, token, m, handle);
  }

  async function resume(pub, token) {
    const handle = String(pub.external_handle);
    const s = await getStatus(pub, handle, token);
    if (!s.ok && notVisibleYet(s)) return STILL_PROCESSING(handle);
    if (!s.ok) return fail('poll', s, { externalHandle: handle });
    const code = String((s.body && s.body.status_code) || '');
    if (code === 'PUBLISHED') return recordPublished(pub, handle, token);
    if (code === 'FINISHED') return publish(pub, handle, token, { resumed: true });
    if (code === 'EXPIRED' || code === 'ERROR') return replaceOrFail(pub, handle, token, s.body, null);
    const up = (s.body && s.body.video_status && s.body.video_status.uploading_phase) || null;
    if (!up || UPLOAD_DONE.has(up.status)) return STILL_PROCESSING(handle);
    const media = await deps.loadMedia(pub);
    if (!media.ok) return { phase: 'prepare', errorClass: media.errorClass || 'retryable', detail: redactSecrets(media.detail || 'could not load the clip', 200), externalHandle: handle };
    const offset = Number(up.bytes_transferred ?? up.bytes_transfered ?? 0) || 0;
    // never splice a different file onto a half-sent one
    if (offset > 0 && pub.content_hash && media.sha256 && media.sha256 !== pub.content_hash) {
      return { phase: 'upload', errorClass: 'terminal_media', detail: 'the archived clip changed after its upload started — not resuming', externalHandle: handle };
    }
    return uploadFrom(pub, handle, token, media, offset);
  }

  async function process(pub) {
    const tok = await deps.getToken(pub);
    if (!tok || !tok.ok) return { phase: 'prepare', errorClass: (tok && tok.errorClass) || 'auth', detail: redactSecrets((tok && tok.detail) || 'no usable Instagram key', 200) };
    const token = tok.token;
    if (pub.external_handle) return resume(pub, token);
    const media = await deps.loadMedia(pub);
    if (!media.ok) return { phase: 'prepare', errorClass: media.errorClass || 'retryable', detail: redactSecrets(media.detail || 'could not load the clip', 200) };
    return createAndUpload(pub, token, media, null);
  }

  return { name, process };
}
