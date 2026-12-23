// #132 public service S6 (spec D7, D8, D11; Phase 5 D5/D7) — the TikTok Open
// API client. Plain functions over an injectable fetch; every one returns
// { ok:true, … } or { ok:false, errorClass, errorCode, httpStatus, detail }
// and NEVER throws. Docs read 2026-12-23 (URLs in docs/qa/svc-s6-qa.md).
//
//   OAuth      buildAuthorizeUrl · pkcePair · exchangeCode · refreshAccessToken · revokeTikTokAccess
//   Display    getUserInfo
//   Posting    queryCreatorInfo · initDirectPost · uploadChunk · fetchPostStatus · planChunks
//   Errors     classifyTikTokError · failReasonClass
//
// Secrets (D12, SVC-32): no token, client secret, upload_url, open_id or raw
// TikTok body is ever put in a returned `detail` — details are fixed English
// plus TikTok's error CODE (a fixed vocabulary). The upload_url is returned
// to the caller (the adapter) only from initDirectPost and is never logged.
//
// Canonical inside studio/lib/svc so creator-zone code may import it (import
// boundary D1.3); root code (publisher, S8 cleanup) uses lib/social/tiktok-api.mjs.
import crypto from 'node:crypto';

export const AUTHORIZE_URL = 'https://www.tiktok.com/v2/auth/authorize/';
export const API_BASE = 'https://open.tiktokapis.com';
export const TIKTOK_SCOPES = Object.freeze(['user.info.basic', 'video.publish']);
export const TIKTOK_REDIRECT_URI = 'https://quarry-studio.vercel.app/api/svc/tiktok/callback';
export const USER_FIELDS = 'open_id,display_name,avatar_url';
export const UNAUDITED_TEXT = "TikTok only allows private accounts until our app's audit is done";
export const PRIVACY_LEVELS = Object.freeze(['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY']);
const DEFAULT_TIMEOUT_MS = 30_000;
const MB = 1024 * 1024;

// ---------------------------------------------------------------------------
// OAuth
// ---------------------------------------------------------------------------
/** PKCE (TikTok: S256, but the challenge is HEX sha256 of the verifier, not base64url). */
export function pkcePair() {
  const verifier = crypto.randomBytes(48).toString('base64url'); // 64 chars of [A-Za-z0-9_-]
  return { verifier, challenge: crypto.createHash('sha256').update(verifier).digest('hex') };
}

export function buildAuthorizeUrl({ clientKey, state, redirectUri = TIKTOK_REDIRECT_URI, scopes = TIKTOK_SCOPES, codeChallenge = null }) {
  const q = new URLSearchParams({
    client_key: String(clientKey || ''),
    response_type: 'code',
    scope: scopes.join(','),
    redirect_uri: redirectUri,
    state: String(state || ''),
    disable_auto_auth: '1',
  });
  if (codeChallenge) {
    q.set('code_challenge', codeChallenge);
    q.set('code_challenge_method', 'S256');
  }
  return `${AUTHORIZE_URL}?${q}`;
}

const OAUTH_AUTH = new Set(['invalid_grant', 'access_denied', 'invalid_scope', 'unauthorized_client', 'invalid_request']);
const OAUTH_RETRY = new Set(['server_error', 'temporarily_unavailable']);

function oauthFail(httpStatus, code) {
  const c = String(code || '');
  let errorClass = 'retryable';
  if (c === 'invalid_client') errorClass = 'config';
  else if (OAUTH_AUTH.has(c)) errorClass = 'auth';
  else if (OAUTH_RETRY.has(c) || httpStatus >= 500 || !httpStatus) errorClass = 'retryable';
  else if (httpStatus >= 400 && httpStatus < 500 && !c) errorClass = 'auth';
  return { ok: false, errorClass, errorCode: c || (httpStatus ? `http_${httpStatus}` : 'unknown'), httpStatus: httpStatus || null, detail: `TikTok refused the token request (${c || `HTTP ${httpStatus}`})` };
}

async function send(fetchImpl, url, init, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const f = fetchImpl || globalThis.fetch;
  let res;
  try {
    const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined;
    res = await f(url, signal ? { ...init, signal } : init);
  } catch {
    return { network: true };
  }
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  return { res, body, status: res.status };
}

const form = (o) => new URLSearchParams(Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''))).toString();
const FORM_HEADERS = { 'Content-Type': 'application/x-www-form-urlencoded' };

function normToken(b) {
  return {
    accessToken: String(b.access_token),
    refreshToken: String(b.refresh_token || ''),
    openId: String(b.open_id || ''),
    scopes: String(b.scope || '').split(',').map((s) => s.trim()).filter(Boolean),
    expiresIn: Number(b.expires_in) || 0,
    refreshExpiresIn: Number(b.refresh_expires_in) || 0,
  };
}

async function tokenCall(fetchImpl, fields, timeoutMs) {
  const r = await send(fetchImpl, `${API_BASE}/v2/oauth/token/`, { method: 'POST', headers: FORM_HEADERS, body: form(fields) }, timeoutMs);
  if (r.network) return { ok: false, errorClass: 'retryable', errorCode: 'network', httpStatus: null, detail: 'could not reach TikTok' };
  const b = r.body || {};
  const errCode = typeof b.error === 'string' ? b.error : (b.error && typeof b.error === 'object' && b.error.code !== 'ok' ? b.error.code : '');
  if (r.status === 200 && !errCode && b.access_token) return { ok: true, token: normToken(b) };
  return oauthFail(r.status, errCode);
}

/** Login Kit step 2: code → tokens (server side; the client secret never leaves the server). */
export function exchangeCode({ clientKey, clientSecret, code, redirectUri = TIKTOK_REDIRECT_URI, codeVerifier = null, fetchImpl, timeoutMs } = {}) {
  if (!clientKey || !clientSecret) return Promise.resolve({ ok: false, errorClass: 'config', errorCode: 'not_configured', httpStatus: null, detail: "TikTok isn't set up yet" });
  return tokenCall(fetchImpl, { client_key: clientKey, client_secret: clientSecret, code, grant_type: 'authorization_code', redirect_uri: redirectUri, code_verifier: codeVerifier }, timeoutMs);
}

/** Every refresh returns a NEW refresh token and kills the old one (rotation). */
export function refreshAccessToken({ clientKey, clientSecret, refreshToken, fetchImpl, timeoutMs } = {}) {
  if (!clientKey || !clientSecret) return Promise.resolve({ ok: false, errorClass: 'config', errorCode: 'not_configured', httpStatus: null, detail: "TikTok isn't set up yet" });
  if (!refreshToken) return Promise.resolve({ ok: false, errorClass: 'auth', errorCode: 'no_refresh_token', httpStatus: null, detail: 'no refresh token is stored' });
  return tokenCall(fetchImpl, { client_key: clientKey, client_secret: clientSecret, grant_type: 'refresh_token', refresh_token: refreshToken }, timeoutMs);
}

/**
 * Agreed interface for S8 (deletion): revoke a user's authorization.
 * → { ok:true } | { ok:false, reason } — reason ∈ not_configured, no_token,
 * network, http_<status>, or TikTok's OAuth error code. Never throws.
 */
export async function revokeTikTokAccess({ accessToken, clientKey, clientSecret, fetchImpl, timeoutMs } = {}) {
  try {
    if (!clientKey || !clientSecret) return { ok: false, reason: 'not_configured' };
    if (!accessToken) return { ok: false, reason: 'no_token' };
    const r = await send(fetchImpl, `${API_BASE}/v2/oauth/revoke/`, { method: 'POST', headers: FORM_HEADERS, body: form({ client_key: clientKey, client_secret: clientSecret, token: accessToken }) }, timeoutMs);
    if (r.network) return { ok: false, reason: 'network' };
    const b = r.body;
    const errCode = b && typeof b.error === 'string' ? b.error : (b && b.error && typeof b.error === 'object' && b.error.code && b.error.code !== 'ok' ? String(b.error.code) : '');
    if (r.status === 200 && !errCode) return { ok: true };
    if (errCode && /^[a-z_]{1,64}$/.test(errCode)) return { ok: false, reason: errCode };
    return { ok: false, reason: `http_${r.status}` };
  } catch {
    return { ok: false, reason: 'network' };
  }
}

// ---------------------------------------------------------------------------
// Errors (Phase 5 D7, adapted to Direct Post)
// ---------------------------------------------------------------------------
const AUTH_CODES = new Set(['access_token_invalid', 'scope_not_authorized']);
const QUOTA_CODES = new Set(['spam_risk_too_many_posts', 'reached_active_user_cap', 'spam_risk_too_many_pending_share']);
const TERMINAL_CONFIG = new Set(['url_ownership_unverified', 'invalid_publish_id', 'token_not_authorized_for_specified_publish_id']);
const PLAIN = {
  access_token_invalid: 'TikTok no longer accepts the saved sign-in',
  scope_not_authorized: 'TikTok permission to post was not granted',
  spam_risk_too_many_posts: 'TikTok\'s daily posting limit for this account was reached',
  reached_active_user_cap: 'TikTok\'s daily limit of posting users for our app was reached',
  spam_risk_too_many_pending_share: 'too many unfinished uploads on this TikTok account',
  spam_risk_user_banned_from_posting: 'TikTok has blocked posting on this account',
  privacy_level_option_mismatch: 'TikTok settings changed — open and confirm again',
  invalid_param: 'TikTok refused the post settings or the video',
  rate_limit_exceeded: 'TikTok asked us to slow down',
};

/** A TikTok API answer → { errorClass, errorCode, httpStatus, detail, retryInMs? }. */
export function classifyTikTokError({ httpStatus = 0, code = '', networkError = null } = {}) {
  if (networkError) return { errorClass: 'retryable', errorCode: 'network', httpStatus: null, detail: 'could not reach TikTok' };
  const c = /^[a-z0-9_]{1,80}$/.test(String(code || '')) ? String(code) : '';
  const errorCode = c || (httpStatus ? `http_${httpStatus}` : 'unknown');
  const base = { errorCode, httpStatus: httpStatus || null, detail: `${PLAIN[c] || 'TikTok answered with an error'} (${errorCode})` };
  if (c === 'unaudited_client_can_only_post_to_private_accounts') return { ...base, errorClass: 'unaudited_private_only', detail: UNAUDITED_TEXT };
  if (c === 'rate_limit_exceeded' || httpStatus === 429) return { ...base, errorClass: 'rate_limited', retryInMs: 2 * 60_000 };
  if (QUOTA_CODES.has(c)) return { ...base, errorClass: 'quota' };
  if (AUTH_CODES.has(c)) return { ...base, errorClass: 'auth' };
  if (c.startsWith('spam_risk')) return { ...base, errorClass: 'account_blocked' };
  if (c === 'privacy_level_option_mismatch') return { ...base, errorClass: 'settings_changed' };
  if (c === 'invalid_param') return { ...base, errorClass: 'terminal_media' };
  if (TERMINAL_CONFIG.has(c)) return { ...base, errorClass: 'terminal_config' };
  if (httpStatus === 401 && !c) return { ...base, errorClass: 'auth' };
  return { ...base, errorClass: 'retryable' }; // 5xx, internal_error, unknown 4xx (attempts bound it)
}

/** status/fetch FAILED fail_reason → outcome class (and status where it is not a plain failure). */
export function failReasonClass(reason) {
  const r = String(reason || '');
  const d = (text) => `${text} (${/^[a-z_]{1,64}$/.test(r) ? r : 'unknown'})`;
  switch (r) {
    case 'internal': return { errorClass: 'retryable', detail: d('TikTok had an internal problem') };
    case 'auth_removed': return { errorClass: 'auth', detail: d('TikTok access was removed during the upload') };
    case 'duration_check_failed':
    case 'file_format_check_failed':
    case 'frame_rate_check_failed':
    case 'picture_size_check_failed':
      return { errorClass: 'terminal_media', detail: d('TikTok refused the video file') };
    case 'publish_cancelled': return { status: 'cancelled', errorClass: 'owner_skipped', detail: d('the post was cancelled on TikTok') };
    case 'spam_risk_too_many_posts': return { errorClass: 'quota', detail: d('TikTok\'s daily posting limit for this account was reached') };
    case 'spam_risk_user_banned_from_posting': return { errorClass: 'account_blocked', detail: d('TikTok has blocked posting on this account') };
    case 'spam_risk':
    case 'spam_risk_text':
      return { errorClass: 'terminal_content', detail: d('TikTok flagged the post as risky and will not take it') };
    case 'video_pull_failed':
    case 'photo_pull_failed':
      return { errorClass: 'retryable', detail: d('TikTok could not fetch the video') };
    default: return { errorClass: 'terminal_media', detail: d('TikTok could not post the video') };
  }
}

// ---------------------------------------------------------------------------
// JSON API calls (Bearer)
// ---------------------------------------------------------------------------
async function apiCall(fetchImpl, path, { method = 'POST', accessToken, body, timeoutMs } = {}) {
  const headers = { Authorization: `Bearer ${accessToken}` };
  if (method === 'POST') headers['Content-Type'] = 'application/json; charset=UTF-8';
  const r = await send(fetchImpl, `${API_BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, timeoutMs);
  if (r.network) return { ok: false, ...classifyTikTokError({ networkError: true }) };
  const b = r.body;
  const code = b && b.error && typeof b.error === 'object' ? String(b.error.code || '') : '';
  if (r.status >= 200 && r.status < 300 && b && (code === 'ok' || code === '')) return { ok: true, data: (b && b.data) || {} };
  return { ok: false, ...classifyTikTokError({ httpStatus: r.status, code: code === 'ok' ? '' : code }) };
}

export async function getUserInfo({ accessToken, fetchImpl, timeoutMs } = {}) {
  const r = await apiCall(fetchImpl, `/v2/user/info/?fields=${USER_FIELDS}`, { method: 'GET', accessToken, timeoutMs });
  if (!r.ok) return r;
  const u = (r.data && r.data.user) || {};
  if (!u.open_id) return { ok: false, errorClass: 'retryable', errorCode: 'no_open_id', httpStatus: 200, detail: 'TikTok did not say which account this is' };
  return { ok: true, user: { openId: String(u.open_id), displayName: String(u.display_name || ''), avatarUrl: typeof u.avatar_url === 'string' ? u.avatar_url : '' } };
}

/** D7: what this creator may post right now (20/min per token). */
export async function queryCreatorInfo({ accessToken, fetchImpl, timeoutMs } = {}) {
  const r = await apiCall(fetchImpl, '/v2/post/publish/creator_info/query/', { accessToken, timeoutMs });
  if (!r.ok) return r;
  const d = r.data || {};
  const opts = Array.isArray(d.privacy_level_options) ? d.privacy_level_options.filter((x) => PRIVACY_LEVELS.includes(x)) : [];
  return {
    ok: true,
    info: {
      nickname: String(d.creator_nickname || ''),
      username: String(d.creator_username || ''),
      avatarUrl: typeof d.creator_avatar_url === 'string' ? d.creator_avatar_url : '',
      privacyOptions: opts,
      commentDisabled: d.comment_disabled === true,
      duetDisabled: d.duet_disabled === true,
      stitchDisabled: d.stitch_disabled === true,
      maxDurationSec: Number(d.max_video_post_duration_sec) || 0,
    },
  };
}

/** Direct Post init (FILE_UPLOAD). → { ok, publishId, uploadUrl } — never log uploadUrl. */
export async function initDirectPost({ accessToken, postInfo, videoSize, chunkSize, totalChunkCount, fetchImpl, timeoutMs } = {}) {
  const r = await apiCall(fetchImpl, '/v2/post/publish/video/init/', {
    accessToken,
    timeoutMs,
    body: { post_info: postInfo, source_info: { source: 'FILE_UPLOAD', video_size: videoSize, chunk_size: chunkSize, total_chunk_count: totalChunkCount } },
  });
  if (!r.ok) return r;
  const publishId = r.data && r.data.publish_id ? String(r.data.publish_id) : '';
  const uploadUrl = r.data && typeof r.data.upload_url === 'string' ? r.data.upload_url : '';
  if (!publishId || !/^https:\/\//.test(uploadUrl)) return { ok: false, errorClass: 'retryable', errorCode: 'no_publish_id', httpStatus: 200, detail: 'TikTok did not return an upload' };
  return { ok: true, publishId, uploadUrl };
}

/** One chunk PUT. 206 = more to send, 201 = all bytes received. */
export async function uploadChunk({ uploadUrl, bytes, start, end, total, contentType = 'video/mp4', fetchImpl, timeoutMs = 10 * 60_000 } = {}) {
  const f = fetchImpl || globalThis.fetch;
  let res;
  try {
    const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined;
    res = await f(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType, 'Content-Length': String(bytes.length), 'Content-Range': `bytes ${start}-${end}/${total}` },
      body: bytes,
      ...(signal ? { signal } : {}),
    });
  } catch {
    return { ok: false, errorClass: 'retryable', errorCode: 'network', httpStatus: null, detail: 'the upload to TikTok was interrupted' };
  }
  if (res.status === 201 || res.status === 206) return { ok: true, httpStatus: res.status };
  const why = {
    400: 'TikTok refused the upload headers',
    403: 'the TikTok upload link expired',
    404: 'TikTok lost the upload',
    416: 'TikTok expected a different part of the file',
  }[res.status] || 'TikTok failed while receiving the video';
  return { ok: false, errorClass: res.status === 400 ? 'terminal_media' : 'retryable', errorCode: `upload_${res.status}`, httpStatus: res.status, detail: why };
}

export async function fetchPostStatus({ accessToken, publishId, fetchImpl, timeoutMs } = {}) {
  const r = await apiCall(fetchImpl, '/v2/post/publish/status/fetch/', { accessToken, timeoutMs, body: { publish_id: publishId } });
  if (!r.ok) return r;
  const d = r.data || {};
  const ids = Array.isArray(d.publicaly_available_post_id) ? d.publicaly_available_post_id : (Array.isArray(d.publicly_available_post_id) ? d.publicly_available_post_id : []);
  return {
    ok: true,
    status: String(d.status || ''),
    failReason: d.fail_reason ? String(d.fail_reason) : null,
    postIds: ids.map((x) => String(x)).filter((x) => /^[0-9]{5,30}$/.test(x)),
    uploadedBytes: Number.isFinite(Number(d.uploaded_bytes)) ? Number(d.uploaded_bytes) : null,
  };
}

/**
 * Chunk plan (send-video-file rules): under 5 MB or up to 64 MB → one chunk;
 * bigger → 10 MB chunks, count = floor(size / 10 MB), the remainder rides in
 * the last chunk (< 20 MB, well under the 128 MB cap). ranges are inclusive.
 */
export function planChunks(size) {
  const n = Number(size);
  if (!Number.isInteger(n) || n <= 0) throw new RangeError('planChunks: size must be a positive integer');
  if (n <= 64 * MB) return { chunkSize: n, totalChunkCount: 1, ranges: [[0, n - 1]] };
  const chunkSize = 10 * MB;
  const totalChunkCount = Math.floor(n / chunkSize);
  if (totalChunkCount > 1000) throw new RangeError('planChunks: file too large for TikTok');
  const ranges = [];
  for (let i = 0; i < totalChunkCount; i++) ranges.push([i * chunkSize, i === totalChunkCount - 1 ? n - 1 : (i + 1) * chunkSize - 1]);
  return { chunkSize, totalChunkCount, ranges };
}
