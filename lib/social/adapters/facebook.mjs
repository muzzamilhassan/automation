// #132 Phase 2 (spec D8, D10, D11; EARS S2-10..S2-12, S2-14, S2-17) — posts
// one clip as a Facebook Page Reel through /{page-id}/video_reels.
//
//   fresh row : loadMedia → start → markUploading(handle) → rupload → finish
//               (PUBLISHED, built caption) → poll status
//   with handle: read the video's status and continue — resume the upload at
//               status.uploading_phase.bytes_transfered, send finish if
//               publishing never started, or just poll. NEVER a second start:
//               one publication row → at most one Facebook video.
//
// The rupload URL is derived from the handle (never stored or logged). Every
// failure is returned as { phase, errorClass, detail, ... } — classified,
// redacted, truncated; the publisher turns classes into statuses. No raw Meta
// body, token or upload URL ever leaves this module.
import { GRAPH_BASE, GRAPH_VERSION } from '../graph-version.mjs';
import { redactSecrets } from '../social-store.mjs';
import { buildCaption } from '../caption.mjs';

export const name = 'facebook';
export const RESUME_POLL_MS = 15 * 60_000;
const RATE_LIMIT_DEFAULT_MS = 60 * 60_000;
const RATE_LIMIT_MIN_MS = 5 * 60_000;
const UPLOAD_DONE = new Set(['complete', 'completed']);
const VIDEO_DEAD = new Set(['error', 'expired', 'upload_failed']);
// Live 2026-12-22: right after finish Meta can answer 100/33 ("object does not
// exist … or missing permissions") for the new video for a while — the Reel
// was in fact published. That means "not readable yet", never a failed try.
const notVisibleYet = (r) => r && r.errorCode === '100/33';
const STILL_PROCESSING = (handle) => ({ phase: 'poll', status: 'processing', externalHandle: handle, retryInMs: RESUME_POLL_MS, detail: 'Facebook is still processing the Reel' });

export const ruploadUrl = (handle) => `https://rupload.facebook.com/video-upload/${GRAPH_VERSION}/${encodeURIComponent(handle)}`;

/** S2-12: Meta's Reels rules, checked locally before anything is sent. */
export function checkReelSpec({ duration, width, height } = {}) {
  const d = Number(duration), w = Number(width), h = Number(height);
  if (!Number.isFinite(d) || !Number.isFinite(w) || !Number.isFinite(h)) return { ok: false, detail: 'could not read the clip\'s length or size' };
  if (d < 3 || d > 90) return { ok: false, detail: `clip is ${d.toFixed(1)} s; Reels allow 3–90 s` };
  if (!(h > w)) return { ok: false, detail: `clip is ${w}×${h}; Reels must be vertical` };
  if (w < 540 || h < 960) return { ok: false, detail: `clip is ${w}×${h}; Reels need at least 540×960` };
  return { ok: true };
}

function regainMs(headers = {}) {
  const get = (k) => (typeof headers.get === 'function' ? headers.get(k) : headers[k] ?? headers[k.toLowerCase()]);
  let best = null;
  for (const k of ['x-business-use-case-usage', 'x-page-usage', 'x-app-usage']) {
    const raw = get(k);
    if (!raw) continue;
    try {
      const walk = (v) => {
        if (Array.isArray(v)) v.forEach(walk);
        else if (v && typeof v === 'object') {
          const m = Number(v.estimated_time_to_regain_access);
          if (Number.isFinite(m)) best = Math.max(best ?? 0, m);
          Object.values(v).forEach(walk);
        }
      };
      walk(JSON.parse(raw));
    } catch { /* malformed header: fall back to the default */ }
  }
  return best == null ? RATE_LIMIT_DEFAULT_MS : Math.max(RATE_LIMIT_MIN_MS, best * 60_000);
}

/** D11 / S2-14: Meta answer → error class. Unknown 4xx stays retryable (MAX_ATTEMPTS bounds it). */
export function classifyMetaError({ httpStatus = 0, body = null, headers = {}, networkError = null } = {}) {
  if (networkError) return { errorClass: 'retryable', errorCode: 'network', detail: `network error: ${redactSecrets(networkError, 160)}` };
  const e = (body && body.error) || {};
  const code = Number(e.code);
  const sub = Number(e.error_subcode);
  const errorCode = Number.isFinite(code) ? (Number.isFinite(sub) && sub ? `${code}/${sub}` : String(code)) : String(httpStatus || 'unknown');
  // Meta's own plain explanation, when it sends one: "Invalid parameter" alone says nothing (first Instagram picture post, 26 Dec 2026)
  const why = redactSecrets([...new Set([e.error_user_title, e.error_user_msg].filter((x) => typeof x === 'string' && x.trim()))].join(': '), 200);
  const detail = `Meta ${httpStatus || ''} error ${errorCode}: ${redactSecrets(e.message || e.type || 'no message', 160)}${why ? ` (${why})` : ''}`.replace(/\s+/g, ' ');
  const in1363 = (n) => n >= 1363000 && n < 1364000;
  if ([190, 102, 10].includes(code) || (code >= 200 && code < 300)) return { errorClass: 'auth', errorCode, detail };
  if ([4, 17, 32, 613, 80001].includes(code) || httpStatus === 429) return { errorClass: 'rate_limited', errorCode, detail, retryInMs: regainMs(headers) };
  if (in1363(code) || in1363(sub)) return { errorClass: 'terminal_media', errorCode, detail };
  return { errorClass: 'retryable', errorCode, detail };
}

/**
 * Slide posts (docs/superpowers/specs/2026-12-26-slide-posts.md SL8, SL9): one JPEG → an UNPUBLISHED photo on the token's
 * own Page (Facebook deletes it after about 24 h unless a post uses it). withUrl also reads its public address.
 * call(url, init) is the adapter's own classified call. → { ok, id, url? } or the failed call.
 */
export async function uploadUnpublishedPhoto(call, token, bytes, { alt = '', withUrl = false } = {}) {
  const form = new FormData();
  form.append('published', 'false');
  if (alt) form.append('alt_text_custom', String(alt).slice(0, 500));
  form.append('access_token', token);
  form.append('source', new Blob([bytes], { type: 'image/jpeg' }), 'slide.jpg');
  const r = await call(`${GRAPH_BASE}/me/photos`, { method: 'POST', body: form });
  if (!r.ok) return r;
  const id = r.body && r.body.id ? String(r.body.id) : '';
  if (!/^\d+$/.test(id)) return { ok: false, errorClass: 'retryable', detail: 'Facebook did not return a photo id' };
  if (!withUrl) return { ok: true, id };
  const g = await call(`${GRAPH_BASE}/${id}?fields=images&access_token=${encodeURIComponent(token)}`, { method: 'GET' });
  if (!g.ok) return g;
  const best = ((g.body && g.body.images) || []).filter((x) => /^https:\/\//.test(String(x && x.source))).sort((a, b) => (b.width || 0) - (a.width || 0))[0];
  return best ? { ok: true, id, url: String(best.source) } : { ok: false, errorClass: 'retryable', detail: 'Facebook gave no address for the picture' };
}
const SLIDES_HANDLE = /^photos:(\d+(?:,\d+)*)$/;
const oneLine = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/**
 * deps: { fetch, getPageToken(pub) -> {ok, token}|{ok:false, errorClass, detail},
 *         loadMedia(pub) -> {ok, bytes}|{ok:false, errorClass, detail},
 *         markUploading(id, handle) -> {ok}, sleep(ms), pollTries, pollMs }
 */
export function makeFacebookAdapter(deps = {}) {
  const fetchFn = deps.fetch || globalThis.fetch;
  const sleep = deps.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const pollTries = deps.pollTries ?? 10;
  const pollMs = deps.pollMs ?? 30_000;

  async function call(url, init) {
    let res;
    try {
      res = await fetchFn(url, init);
    } catch (networkError) {
      return { ok: false, ...classifyMetaError({ networkError }) };
    }
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    if (res.ok && !(body && body.error)) return { ok: true, body };
    return { ok: false, httpStatus: res.status, ...classifyMetaError({ httpStatus: res.status, body, headers: res.headers }) };
  }

  const graphPost = (path, payload) => call(`${GRAPH_BASE}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const getStatus = (handle, token) => call(`${GRAPH_BASE}/${encodeURIComponent(handle)}?fields=status,permalink_url&access_token=${encodeURIComponent(token)}`, { method: 'GET' });
  const fail = (phase, r, extra = {}) => ({ phase, errorClass: r.errorClass, errorCode: r.errorCode || null, httpStatus: r.httpStatus || null, detail: r.detail, retryInMs: r.retryInMs, ...extra });

  const permalinkOf = (p, handle) => {
    const s = String(p || '');
    if (/^https:\/\/(www\.)?facebook\.com\//.test(s)) return s;
    if (s.startsWith('/')) return `https://www.facebook.com${s}`;
    return `https://www.facebook.com/reel/${handle}/`;
  };

  /** A status answer → a final outcome (published / dead), or null while Meta is still working. */
  function interpretStatus(body, handle) {
    const st = (body && body.status) || {};
    const pp = st.publishing_phase || {};
    if (pp.publish_status === 'published') {
      return { phase: 'poll', status: 'published', externalHandle: handle, externalPostId: handle, permalink: permalinkOf(body.permalink_url, handle) };
    }
    if (VIDEO_DEAD.has(st.video_status)) return { phase: 'poll', errorClass: 'terminal_media', detail: `Facebook reported the video as ${st.video_status}`, externalHandle: handle };
    // review #5: a publish Meta refused never finishes on its own
    if (pp.status === 'error' || pp.publish_status === 'error') return { phase: 'poll', errorClass: 'terminal_media', detail: 'Facebook refused to publish the video', externalHandle: handle };
    return null;
  }

  async function poll(handle, token, tries = pollTries) {
    for (let i = 0; i < tries; i++) {
      if (i > 0) await sleep(pollMs);
      const r = await getStatus(handle, token);
      if (!r.ok && notVisibleYet(r)) continue;
      if (!r.ok) return fail('poll', r, { externalHandle: handle });
      const done = interpretStatus(r.body, handle);
      if (done) return done;
    }
    return STILL_PROCESSING(handle);
  }

  async function finish(pub, handle, token, { resumed = false } = {}) {
    const r = await graphPost(`/${encodeURIComponent(pub.account_ref)}/video_reels`, {
      upload_phase: 'finish', video_id: handle, video_state: 'PUBLISHED',
      description: buildCaption({ title: pub.title, caption: pub.caption }), access_token: token,
    });
    if (!r.ok) {
      // review #14: a repeated finish may be refused because the first one
      // landed — look at the video once before calling it a failure.
      if (resumed && r.errorClass !== 'auth') {
        const p = await poll(handle, token, 1);
        if (p.status === 'published' || p.errorClass === 'terminal_media') return p;
      }
      return fail('finalize', r, { externalHandle: handle });
    }
    return poll(handle, token); // real work was just done: the full check budget
  }

  async function uploadFrom(pub, handle, token, bytes, offset, opts = {}) {
    const start = Math.max(0, Math.min(Number(offset) || 0, bytes.length));
    const r = await call(ruploadUrl(handle), {
      method: 'POST',
      headers: { Authorization: `OAuth ${token}`, offset: String(start), file_size: String(bytes.length) },
      body: bytes.subarray(start),
    });
    if (!r.ok) return fail('upload', r, { externalHandle: handle });
    return finish(pub, handle, token, opts);
  }

  async function resume(pub, token) {
    const handle = String(pub.external_handle);
    const r = await getStatus(handle, token);
    if (!r.ok && notVisibleYet(r)) return STILL_PROCESSING(handle);
    if (!r.ok) return fail('poll', r, { externalHandle: handle });
    const done = interpretStatus(r.body, handle);
    if (done) return done;
    const st = (r.body && r.body.status) || {};
    const up = st.uploading_phase || {};
    if (!UPLOAD_DONE.has(up.status)) {
      const media = await deps.loadMedia(pub);
      if (!media.ok) return { phase: 'prepare', errorClass: media.errorClass || 'retryable', detail: media.detail, externalHandle: handle };
      const offset = Number(up.bytes_transfered ?? up.bytes_transferred ?? 0) || 0;
      // review #7: never splice a different file onto a half-sent one
      if (offset > 0 && pub.content_hash && media.sha256 && media.sha256 !== pub.content_hash) {
        return { phase: 'upload', errorClass: 'terminal_media', detail: 'the archived clip changed after its upload started — not resuming', externalHandle: handle };
      }
      return uploadFrom(pub, handle, token, media.bytes, offset, { resumed: true });
    }
    if (!st.publishing_phase || st.publishing_phase.status === 'not_started') return finish(pub, handle, token, { resumed: true });
    // review #5: Meta is still working on it — the status above was this run's one check
    return STILL_PROCESSING(handle);
  }

  // ---- slide posts (SL8): photos first, their ids saved, then ONE post ----
  const slidesMessage = (pub) => buildCaption({ title: pub.title, caption: pub.caption });

  async function findSlidesPost(pub, token) {
    const r = await call(`${GRAPH_BASE}/${encodeURIComponent(pub.account_ref)}/feed?fields=id,message,permalink_url,created_time&limit=15&access_token=${encodeURIComponent(token)}`, { method: 'GET' });
    if (!r.ok) return { ok: false, r };
    const want = oneLine(slidesMessage(pub));
    const since = new Date(pub.created_at || 0).getTime() - 3_600_000;
    return { ok: true, post: ((r.body && r.body.data) || []).find((p) => oneLine(p.message) === want && !(new Date(p.created_time).getTime() < since)) || null };
  }
  const slidesDone = (handle, id, link) => ({ phase: 'finalize', status: 'published', externalHandle: handle, externalPostId: String(id), permalink: /^https:\/\/(www\.)?facebook\.com\//.test(String(link || '')) ? String(link) : `https://www.facebook.com/${id}` });

  async function postSlides(pub, handle, token) {
    const ids = handle.match(SLIDES_HANDLE)[1].split(',');
    const r = await graphPost(`/${encodeURIComponent(pub.account_ref)}/feed`, { message: slidesMessage(pub), attached_media: ids.map((id) => ({ media_fbid: id })), access_token: token });
    if (r.ok && r.body && r.body.id) return slidesDone(handle, r.body.id);
    // no clear answer: the post may exist — the next run looks for it before doing anything
    if (r.ok || r.errorCode === 'network' || r.httpStatus >= 500) return { phase: 'finalize', status: 'processing', externalHandle: handle, retryInMs: RESUME_POLL_MS, detail: 'Facebook did not answer the post — the next run checks before anything else' };
    return fail('finalize', r, { externalHandle: handle });
  }

  async function processSlides(pub, token) {
    if (pub.external_handle) {
      const handle = String(pub.external_handle);
      if (!SLIDES_HANDLE.test(handle)) return { phase: 'prepare', errorClass: 'terminal_media', detail: 'the saved photo ids are not readable — check the Page', externalHandle: handle };
      const f = await findSlidesPost(pub, token);
      if (!f.ok) return fail('poll', f.r, { externalHandle: handle });
      return f.post ? slidesDone(handle, f.post.id, f.post.permalink_url) : postSlides(pub, handle, token);
    }
    const media = await deps.loadMedia(pub);
    if (!media.ok) return { phase: 'prepare', errorClass: media.errorClass || 'retryable', detail: redactSecrets(media.detail || 'could not load the pictures', 200) };
    const alts = (pub.options && pub.options.alts) || [];
    const ids = [];
    for (let i = 0; i < media.images.length; i++) {
      const p = await uploadUnpublishedPhoto(call, token, media.images[i], { alt: alts[i] });
      if (!p.ok) return fail('upload', p);
      ids.push(p.id);
    }
    const handle = `photos:${ids.join(',')}`;
    const mk = await deps.markUploading(pub.id, handle, media.sha256 || null);
    if (mk && mk.error === 'handle_already_set') return { skip: true, detail: 'another run is already posting this — left alone' };
    if (!mk || !mk.ok) return { phase: 'upload', errorClass: 'retryable', detail: `could not save the photo ids (${(mk && mk.error) || 'unknown'}) — nothing was posted` };
    return postSlides(pub, handle, token);
  }

  async function process(pub) {
    const tok = await deps.getPageToken(pub);
    if (!tok || !tok.ok) return { phase: 'prepare', errorClass: (tok && tok.errorClass) || 'auth', detail: redactSecrets((tok && tok.detail) || 'no usable Page token', 200) };
    const token = tok.token;
    if (pub.source_kind === 'slides') return processSlides(pub, token);
    if (pub.external_handle) return resume(pub, token);

    const media = await deps.loadMedia(pub);
    if (!media.ok) return { phase: 'prepare', errorClass: media.errorClass || 'retryable', detail: redactSecrets(media.detail || 'could not load the clip', 200) };

    const s = await graphPost(`/${encodeURIComponent(pub.account_ref)}/video_reels`, { upload_phase: 'start', access_token: token });
    if (!s.ok) return fail('upload', s);
    const handle = s.body && s.body.video_id ? String(s.body.video_id) : '';
    if (!handle) return { phase: 'upload', errorClass: 'retryable', detail: 'Facebook did not return a video id' };
    // S2-10: the handle is saved before a single byte is sent.
    const mk = await deps.markUploading(pub.id, handle, media.sha256 || null);
    // review #10: another run already owns this row — leave it to that run
    if (mk && mk.error === 'handle_already_set') return { skip: true, detail: 'another run is already posting this — left alone' };
    if (!mk || !mk.ok) return { phase: 'upload', errorClass: 'retryable', detail: `could not save the Facebook video id (${(mk && mk.error) || 'unknown'}) — nothing was uploaded` };
    return uploadFrom(pub, handle, token, media.bytes, 0);
  }

  return { name, process };
}
