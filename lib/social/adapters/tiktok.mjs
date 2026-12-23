// #132 public service S6 (spec D7, D8; Phase 5 D5/D7; EARS SVC-24, SVC-27,
// SVC-28, SVC-30, SVC-32) — posts one video to the creator's TikTok with the
// Content Posting API, Direct Post, FILE_UPLOAD. Same contract as the
// Facebook/Instagram adapters: process(pub) never throws and returns a
// classified, redacted outcome; the publisher (S7) turns it into a status.
//
//   fresh row : consent? → token → creator_info re-check (D7: privacy still
//               offered, not too long, private-only before the audit) →
//               load media → init → SAVE publish_id (markUploading) → PUT
//               chunks → poll status/fetch
//   with handle: status/fetch and continue. Init again AT MOST ONCE, and only
//               when TikTok says the earlier upload never completed (FAILED
//               internal, or PROCESSING_UPLOAD with fewer bytes than the
//               file): an unfinished upload never becomes a post, so this
//               cannot make a second post (SVC-28).
//
// Why "fewer bytes" instead of Phase 5's "older than 70 minutes": the row
// keeps no init time, and social-publish.yml runs one job at a time
// (concurrency group, 20-minute timeout), so a row found mid-upload belongs
// to a dead run whose upload_url is gone. Every byte received → just wait.
//
// The upload_url is held only in memory for this run. No token, upload_url,
// open_id, caption or raw TikTok body is ever put in an outcome (D12).
import {
  queryCreatorInfo, initDirectPost, uploadChunk, fetchPostStatus, planChunks, failReasonClass, PRIVACY_LEVELS,
} from '../tiktok-api.mjs';

export const name = 'tiktok';
export const SETTINGS_CHANGED_TEXT = 'TikTok settings changed — open and confirm again';
export const RESUME_POLL_MS = 15 * 60_000;
export const CAPTION_MAX = 2200; // UTF-16 units = JS string length

/** TikTok's media rules we can check locally (D5, N6: ≤600 s). A failure is terminal_media. */
export function checkTikTokSpec({ duration, width, height, size, isMp4 } = {}) {
  const d = Number(duration), w = Number(width), h = Number(height), s = Number(size);
  if (!Number.isFinite(d) || !Number.isFinite(w) || !Number.isFinite(h)) return { ok: false, detail: 'could not read the video\'s length or size' };
  if (isMp4 === false) return { ok: false, detail: 'TikTok takes MP4 or MOV videos' };
  if (d < 1 || d > 600) return { ok: false, detail: `video is ${d.toFixed(1)} s; Quarry Studio posts 1–600 s` };
  if (Math.min(w, h) < 360 || Math.max(w, h) > 4096) return { ok: false, detail: `video is ${w}×${h}; TikTok needs each side between 360 and 4096 px` };
  if (Number.isFinite(s) && s > 4 * 1024 ** 3) return { ok: false, detail: 'video is larger than 4 GB' };
  return { ok: true };
}

/**
 * D7 at post time: are the creator's stored choices still allowed?
 * → { ok:true } | { ok:false, reason, detail }
 */
export function recheckCreatorInfo(choice = {}, info = {}, { durationSec = null, audited = false } = {}) {
  const p = choice.privacy_level;
  if (!PRIVACY_LEVELS.includes(p)) return { ok: false, reason: 'settings_missing', detail: SETTINGS_CHANGED_TEXT };
  if (!audited && p !== 'SELF_ONLY') return { ok: false, reason: 'private_only', detail: SETTINGS_CHANGED_TEXT };
  if (!Array.isArray(info.privacyOptions) || !info.privacyOptions.includes(p)) return { ok: false, reason: 'privacy_not_offered', detail: SETTINGS_CHANGED_TEXT };
  if (choice.brand_content_toggle === true && p === 'SELF_ONLY') return { ok: false, reason: 'brand_private', detail: SETTINGS_CHANGED_TEXT };
  const max = Number(info.maxDurationSec);
  if (Number.isFinite(Number(durationSec)) && Number(durationSec) > 0 && max > 0 && Number(durationSec) > max) {
    return { ok: false, reason: 'too_long', detail: `the video is too long for this TikTok account (max ${max} s) — open and confirm again` };
  }
  return { ok: true };
}

/** post_info from the creator's stored choices; TikTok's own "disabled" flags always win. */
export function buildPostInfo(pub, info = {}) {
  const o = (pub && pub.options && pub.options.tiktok) || {};
  const pi = { privacy_level: o.privacy_level };
  const caption = String((pub && pub.caption) || '').trim();
  if (caption) pi.title = caption.slice(0, CAPTION_MAX);
  pi.disable_comment = o.disable_comment === true || info.commentDisabled === true;
  pi.disable_duet = o.disable_duet === true || info.duetDisabled === true;
  pi.disable_stitch = o.disable_stitch === true || info.stitchDisabled === true;
  pi.brand_content_toggle = o.brand_content_toggle === true;
  pi.brand_organic_toggle = o.brand_organic_toggle === true;
  if (o.is_aigc === true) pi.is_aigc = true;
  return pi;
}

/**
 * deps: { getToken(pub, {force}) -> {ok, accessToken}|{ok:false, errorClass, detail},
 *         loadMedia(pub) -> {ok, bytes, sha256, duration?, contentType?}|{ok:false, errorClass, detail},
 *         markUploading(id, handle, sha) -> {ok}|{ok:false, error},
 *         replaceHandle(id, oldHandle, newHandle, sha) -> {ok}|{ok:false, error},
 *         audited: boolean | () => boolean, fetch, sleep, pollTries, pollMs }
 */
export function makeTiktokAdapter(deps = {}) {
  const fetchImpl = deps.fetch || globalThis.fetch;
  const sleep = deps.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const pollTries = deps.pollTries ?? 6;
  const pollMs = deps.pollMs ?? 20_000;
  const audited = () => (typeof deps.audited === 'function' ? deps.audited() === true : deps.audited === true);

  const fail = (phase, r, extra = {}) => ({ phase, errorClass: r.errorClass || 'retryable', errorCode: r.errorCode || null, httpStatus: r.httpStatus || null, detail: r.detail || 'TikTok error', ...(r.retryInMs ? { retryInMs: r.retryInMs } : {}), ...extra });
  const awaiting = (errorClass, detail) => ({ phase: 'prepare', status: 'awaiting_confirm', errorClass, detail });
  const processing = (handle) => ({ phase: 'poll', status: 'processing', externalHandle: handle, retryInMs: RESUME_POLL_MS, detail: 'TikTok is still processing the video' });

  /** Run a TikTok call; on access_token_invalid refresh ONCE (forced) and run it again. */
  async function authed(ctx, fn) {
    const r = await fn(ctx.token);
    if (r.ok || r.errorClass !== 'auth' || r.errorCode !== 'access_token_invalid' || ctx.forced) return r;
    ctx.forced = true;
    const t = await deps.getToken(ctx.pub, { force: true });
    if (!t || !t.ok) return { ok: false, errorClass: (t && t.errorClass) || 'auth', errorCode: 'access_token_invalid', detail: (t && t.detail) || 'TikTok no longer accepts the saved sign-in' };
    ctx.token = t.accessToken;
    return fn(ctx.token);
  }

  async function permalinkFor(ctx, postIds) {
    if (!postIds.length) return null;
    let username = ctx.username;
    if (!username) {
      const ci = await authed(ctx, (token) => queryCreatorInfo({ accessToken: token, fetchImpl }));
      username = ci.ok ? ci.info.username : '';
    }
    return /^[A-Za-z0-9._-]{1,64}$/.test(username || '') ? `https://www.tiktok.com/@${username}/video/${postIds[0]}` : null;
  }

  /** A status answer → final outcome, or null while TikTok is still working. */
  async function interpret(ctx, s, handle) {
    if (s.status === 'PUBLISH_COMPLETE') {
      const permalink = await permalinkFor(ctx, s.postIds);
      const priv = ((ctx.pub.options || {}).tiktok || {}).privacy_level === 'SELF_ONLY';
      const detail = permalink ? 'Posted on TikTok' : priv ? 'Posted on TikTok (only me — private)' : 'Posted on TikTok; the public link appears after TikTok\'s review';
      return { phase: 'poll', status: 'published', externalHandle: handle, externalPostId: s.postIds[0] || handle, permalink, detail };
    }
    if (s.status === 'FAILED') {
      const f = failReasonClass(s.failReason);
      return { phase: 'poll', ...f, externalHandle: handle };
    }
    return null;
  }

  async function poll(ctx, handle) {
    for (let i = 0; i < pollTries; i++) {
      if (i > 0) await sleep(pollMs);
      const s = await authed(ctx, (token) => fetchPostStatus({ accessToken: token, publishId: handle, fetchImpl }));
      if (!s.ok) return fail('poll', s, { externalHandle: handle });
      const done = await interpret(ctx, s, handle);
      if (done) return done;
    }
    return processing(handle);
  }

  async function upload(handle, uploadUrl, media, plan) {
    const total = media.bytes.length;
    const contentType = ['video/mp4', 'video/quicktime', 'video/webm'].includes(media.contentType) ? media.contentType : 'video/mp4';
    for (const [a, b] of plan.ranges) {
      const r = await uploadChunk({ uploadUrl, bytes: media.bytes.subarray(a, b + 1), start: a, end: b, total, contentType, fetchImpl });
      if (!r.ok) return fail('upload', r, { externalHandle: handle });
    }
    return null;
  }

  async function fresh(ctx, replacing = null) {
    const { pub } = ctx;
    const choice = (pub.options && pub.options.tiktok) || {};
    if (!PRIVACY_LEVELS.includes(choice.privacy_level)) return awaiting('settings_changed', SETTINGS_CHANGED_TEXT);
    const ci = await authed(ctx, (token) => queryCreatorInfo({ accessToken: token, fetchImpl }));
    if (!ci.ok) return fail('prepare', ci, replacing ? { externalHandle: replacing } : {});
    ctx.username = ci.info.username;

    const media = await deps.loadMedia(pub);
    if (!media || !media.ok) return { phase: 'prepare', errorClass: (media && media.errorClass) || 'retryable', detail: (media && media.detail) || 'could not load the video', ...(replacing ? { externalHandle: replacing } : {}) };
    if (!media.bytes || !media.bytes.length) return { phase: 'prepare', errorClass: 'terminal_media', detail: 'the video is empty' };
    if (replacing && pub.content_hash && media.sha256 && media.sha256 !== pub.content_hash) {
      return { phase: 'prepare', errorClass: 'terminal_media', detail: 'the video changed after its upload started — not sending it again', externalHandle: replacing };
    }
    const chk = recheckCreatorInfo(choice, ci.info, { durationSec: media.duration, audited: audited() });
    if (!chk.ok) return { ...awaiting('settings_changed', chk.detail), ...(replacing ? { externalHandle: replacing } : {}) };

    let plan;
    try { plan = planChunks(media.bytes.length); } catch { return { phase: 'prepare', errorClass: 'terminal_media', detail: 'the video is too large for TikTok' }; }
    const postInfo = buildPostInfo(pub, ci.info);
    const init = await authed(ctx, (token) => initDirectPost({ accessToken: token, postInfo, videoSize: media.bytes.length, chunkSize: plan.chunkSize, totalChunkCount: plan.totalChunkCount, fetchImpl }));
    const keep = replacing ? { externalHandle: replacing } : {};
    if (!init.ok) {
      if (init.errorClass === 'settings_changed') return { ...awaiting('settings_changed', SETTINGS_CHANGED_TEXT), ...keep };
      if (init.errorClass === 'unaudited_private_only') return { ...fail('upload', init, keep), status: 'failed' };
      return fail('upload', init, keep);
    }
    const handle = init.publishId;
    // SVC-28: the publish_id is saved before a single byte is sent
    const mk = replacing
      ? await deps.replaceHandle(pub.id, replacing, handle, media.sha256 || null)
      : await deps.markUploading(pub.id, handle, media.sha256 || null);
    if (mk && (mk.error === 'handle_already_set' || mk.error === 'handle_changed')) return { skip: true, detail: 'another run is already posting this — left alone' };
    if (!mk || !mk.ok) return { phase: 'upload', errorClass: 'retryable', detail: 'could not save the TikTok upload id — nothing was uploaded', ...keep };
    const up = await upload(handle, init.uploadUrl, media, plan);
    if (up) return up;
    return poll(ctx, handle);
  }

  async function resume(ctx) {
    const { pub } = ctx;
    const handle = String(pub.external_handle);
    const s = await authed(ctx, (token) => fetchPostStatus({ accessToken: token, publishId: handle, fetchImpl }));
    if (!s.ok) return fail('poll', s, { externalHandle: handle });
    const reinit = () => {
      const replaced = Array.isArray(pub.options && pub.options.replaced_handles) ? pub.options.replaced_handles : [];
      if (replaced.length >= 1) {
        return { phase: 'upload', errorClass: 'terminal_media', detail: 'the upload did not finish twice — not trying again; post it again from Quarry Studio', externalHandle: handle };
      }
      return fresh(ctx, handle);
    };
    if (s.status === 'FAILED' && failReasonClass(s.failReason).errorClass === 'retryable') return reinit();
    const done = await interpret(ctx, s, handle);
    if (done) return done;
    if (s.status === 'PROCESSING_UPLOAD' && s.uploadedBytes !== null) {
      const media = await deps.loadMedia(pub);
      if (!media || !media.ok) return { phase: 'prepare', errorClass: (media && media.errorClass) || 'retryable', detail: (media && media.detail) || 'could not load the video', externalHandle: handle };
      if (s.uploadedBytes < media.bytes.length) return reinit();
    }
    return processing(handle);
  }

  async function process(pub) {
    try {
      if (!pub.external_handle && !pub.consented_at) return awaiting('consent_required', 'nothing was sent: open the post and confirm it');
      const t = await deps.getToken(pub, { force: false });
      if (!t || !t.ok) return { phase: 'prepare', errorClass: (t && t.errorClass) || 'auth', detail: (t && t.detail) || 'no usable TikTok sign-in', ...(pub.external_handle ? { externalHandle: pub.external_handle } : {}) };
      const ctx = { pub, token: t.accessToken, forced: false, username: '' };
      return pub.external_handle ? await resume(ctx) : await fresh(ctx);
    } catch {
      return { phase: 'prepare', errorClass: 'adapter_error', detail: 'the TikTok adapter hit an unexpected error', ...(pub && pub.external_handle ? { externalHandle: pub.external_handle } : {}) };
    }
  }

  return { name, process };
}
