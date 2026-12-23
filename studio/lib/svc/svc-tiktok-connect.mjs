// #132 public service S6 (spec D3, D4/D5, D7, D11, D12; interface contracts
// /api/svc/tiktok/**; EARS SVC-11..SVC-16) — a creator's TikTok connection.
//
//   tiktokConfig / isTikTokAudited      env → keys, sandbox|production, audit flag
//   startTikTokConnect                  GET  /api/svc/tiktok/start
//   completeTikTokConnect               GET  /api/svc/tiktok/callback
//   listTikTokAccounts                  GET  /api/svc/tiktok/accounts
//   disconnectTikTok                    POST /api/svc/tiktok/disconnect
//   tiktokCreatorInfo                   GET  /api/svc/tiktok/creator-info?account=
//   handleTikTokWebhook                 POST /api/svc/tiktok/webhook (no session)
//
// Every function returns plain data ({ status, body } or { location, setCookies })
// and never throws; the route files only translate it into a Response.
//
// Rules this file keeps:
//   - only SVC_TIKTOK_CLIENT_KEY / SVC_TIKTOK_CLIENT_SECRET are read. The
//     rejected 'autoposts' app's TIKTOK_CLIENT_KEY/SECRET never are.
//   - keys unset → connect answers 503 "TikTok isn't set up yet", the webhook
//     ignores events, nothing reaches TikTok.
//   - the creator id always comes from the session (the caller passes it).
//   - tokens are vault v2 bound to the row id (D5); the browser never gets one.
//   - logs name a creator as svc:<id> and an account by its first 8 id chars —
//     never a token, open_id, code, client secret or upload_url (D12).
import crypto from 'node:crypto';
import { allow } from '../rate-limit.mjs';
import { getSocialStore } from '../social/social-store.mjs';
import { encryptToken, decryptToken, tokenAad } from '../social/social-vault.mjs';
import {
  buildAuthorizeUrl, pkcePair, exchangeCode, getUserInfo, queryCreatorInfo, revokeTikTokAccess, TIKTOK_SCOPES,
} from './tiktok-api.mjs';
import { makeTikTokTokens } from './tiktok-token.mjs';

export const NOT_SET_UP = "TikTok isn't set up yet";
export const TT_STATE_COOKIE = 'qs_svc_tt';
const TT_COOKIE_PATH = '/api/svc/tiktok';
const STATE_TTL_SEC = 600;
const ACCOUNTS_PAGE = '/app/accounts';
export const RECONNECT_WARN_MS = 14 * 86400_000;
export const INFO_LIMIT = Object.freeze({ bucket: 'svc-tiktok-info', limit: 20, windowSec: 60 });
export const API_LIMIT = Object.freeze({ bucket: 'svc-api', limit: 60, windowSec: 60 });
// TikTok retries a webhook for 72 h; a signed delivery older than that (plus slack) is stale.
export const WEBHOOK_MAX_AGE_SEC = 73 * 3600;
const WEBHOOK_FUTURE_SEC = 300;
const WEBHOOK_MAX_BYTES = 64 * 1024;
const TRY_LATER = "TikTok says this account can't post right now — try again later";
const BLOCKED = 'TikTok has blocked posting on this account';
const UNAVAILABLE = 'Quarry Studio cannot reach its database right now. Try again in a minute.';

const ENVS = new Set(['sandbox', 'production']);

/** SVC_TIKTOK_* only. A mistyped SVC_TIKTOK_ENV is "not configured", never silently production. */
export function tiktokConfig(env = process.env) {
  const clientKey = String(env?.SVC_TIKTOK_CLIENT_KEY ?? '').trim();
  const clientSecret = String(env?.SVC_TIKTOK_CLIENT_SECRET ?? '').trim();
  const rawEnv = String(env?.SVC_TIKTOK_ENV ?? '').trim().toLowerCase() || 'sandbox';
  const pkce = String(env?.SVC_TIKTOK_PKCE ?? '').trim().toLowerCase() !== 'off';
  return { configured: Boolean(clientKey && clientSecret && ENVS.has(rawEnv)), clientKey, clientSecret, env: rawEnv, pkce };
}

/** Before TikTok's content audit only SELF_ONLY posts are allowed. Unset = not audited. */
export function isTikTokAudited(env = process.env) {
  return String(env?.SVC_TIKTOK_AUDITED ?? '').trim().toLowerCase() === 'on';
}

// ---------------------------------------------------------------------------
// state cookie: base64url(JSON {s, v, c, x, h}) — h = HMAC over the rest, keyed
// by a hash of OUR client secret, so a cookie is only valid for this app.
// ---------------------------------------------------------------------------
const stateKey = (secret) => crypto.createHash('sha256').update('quarry-svc-tiktok-state-v1|' + secret).digest();
const macOf = (secret, o) => crypto.createHmac('sha256', stateKey(secret)).update(`${o.s}|${o.v}|${o.c}|${o.x}`).digest('hex');

function stateCookie(value, maxAgeSec) {
  return `${TT_STATE_COOKIE}=${value}; Path=${TT_COOKIE_PATH}; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

function readCookie(header, name) {
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}

function openState(raw, secret, nowMs) {
  try {
    if (!raw || !/^[A-Za-z0-9_-]{1,2000}$/.test(raw)) return null;
    const o = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!o || typeof o !== 'object' || typeof o.h !== 'string' || !/^[0-9a-f]{64}$/.test(o.h)) return null;
    const want = Buffer.from(macOf(secret, o), 'hex');
    if (!crypto.timingSafeEqual(want, Buffer.from(o.h, 'hex'))) return null;
    if (!(Number(o.x) > nowMs)) return null;
    return o;
  } catch {
    return null;
  }
}

const nowOf = (deps) => (typeof deps.now === 'function' ? deps.now() : new Date());
const short = (id) => String(id || '').slice(0, 8);

async function storeOf(deps) {
  if (deps.store) return deps.store;
  return getSocialStore({ warn: deps.warn });
}

async function limited(deps, spec, key) {
  const allowFn = deps.allowFn || allow;
  try {
    const r = await allowFn({ bucket: spec.bucket, key, limit: spec.limit, windowSec: spec.windowSec });
    if (r && r.ok === false) {
      const wait = Math.max(1, Number(r.retryAfterSec) || 60);
      return { status: 429, body: { error: `Too many requests. Try again in ${wait}s.` }, retryAfterSec: wait };
    }
  } catch { /* the limiter is a cost guard, not an auth gate: fail open */ }
  return null;
}

function tokensFor(deps, cfg, store) {
  return makeTikTokTokens({
    store,
    clientKey: cfg.clientKey,
    clientSecret: cfg.clientSecret,
    fetchImpl: deps.fetchImpl,
    now: deps.now,
    warn: deps.warn || console.warn,
  });
}

// ---------------------------------------------------------------------------
// connect
// ---------------------------------------------------------------------------
/** GET /api/svc/tiktok/start → { status, body:{url}|{error}, setCookie? } (SVC-11). */
export function startTikTokConnect({ creatorId, env = process.env, now = new Date() } = {}) {
  const cfg = tiktokConfig(env);
  if (!cfg.configured) return { status: 503, body: { error: NOT_SET_UP } };
  const state = crypto.randomBytes(16).toString('hex');
  const pk = cfg.pkce ? pkcePair() : null;
  const o = { s: state, v: pk ? pk.verifier : '', c: String(creatorId || ''), x: now.getTime() + STATE_TTL_SEC * 1000 };
  o.h = macOf(cfg.clientSecret, o);
  const value = Buffer.from(JSON.stringify(o)).toString('base64url');
  return {
    status: 200,
    body: { url: buildAuthorizeUrl({ clientKey: cfg.clientKey, state, codeChallenge: pk ? pk.challenge : null }) },
    setCookie: stateCookie(value, STATE_TTL_SEC),
  };
}

/**
 * GET /api/svc/tiktok/callback → { location, setCookies[] }.
 * reason ∈ state | declined | scopes | owned_by_other | exchange | database.
 * A bad state makes ZERO calls to TikTok. deps: { store, env, fetchImpl, now, log, warn }
 */
export async function completeTikTokConnect({ url, cookieHeader = '', creator } = {}, deps = {}) {
  const env = deps.env || process.env;
  const log = deps.log || console.log;
  const u = new URL(url);
  const setCookies = [stateCookie('', 0)];
  const back = (reason) => ({
    location: `${u.origin}${ACCOUNTS_PAGE}?${reason ? `tiktok=error&reason=${reason}` : 'tiktok=connected'}`,
    setCookies,
  });
  try {
    const cfg = tiktokConfig(env);
    const creatorId = creator && creator.id;
    if (!creatorId) return back('state');
    if (!cfg.configured) return back('exchange');
    const state = u.searchParams.get('state') || '';
    const saved = openState(readCookie(cookieHeader, TT_STATE_COOKIE), cfg.clientSecret, nowOf(deps).getTime());
    if (!/^[0-9a-f]{32}$/.test(state) || !saved || saved.s !== state || saved.c !== creatorId) return back('state');
    if (u.searchParams.get('error')) return back(u.searchParams.get('error') === 'access_denied' ? 'declined' : 'exchange');
    const code = u.searchParams.get('code');
    if (!code) return back('exchange');

    const ex = await exchangeCode({ clientKey: cfg.clientKey, clientSecret: cfg.clientSecret, code, codeVerifier: saved.v || null, fetchImpl: deps.fetchImpl });
    if (!ex.ok) {
      log(`[svc] tiktok connect svc:${creatorId} exchange refused (${ex.errorCode})`);
      return back('exchange');
    }
    const t = ex.token;
    // Nothing is saved without posting permission. The token is NOT revoked:
    // revoke ends every grant of this TikTok user, including one already in use.
    if (!TIKTOK_SCOPES.every((s) => t.scopes.includes(s))) return back('scopes');
    const me = await getUserInfo({ accessToken: t.accessToken, fetchImpl: deps.fetchImpl });
    if (!me.ok || (t.openId && me.user.openId !== t.openId)) return back('exchange');
    const openId = me.user.openId;

    const store = await storeOf(deps);
    if (!store) return back('database');
    const at = nowOf(deps).getTime();
    const expiry = (sec) => (Number(sec) > 0 ? new Date(at + Number(sec) * 1000) : null);
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await store.reserveAccountId('tiktok', openId, creatorId);
      if (!res.ok) return back(res.error === 'owned_by_other' ? 'owned_by_other' : 'database');
      let tokenEnc;
      try {
        tokenEnc = encryptToken({ access_token: t.accessToken, refresh_token: t.refreshToken, open_id: openId }, { aad: tokenAad(res.id) });
      } catch {
        return back('database');
      }
      const up = await store.upsertCreatorAccount({
        creatorId,
        id: res.id,
        platform: 'tiktok',
        externalId: openId,
        displayName: me.user.displayName.slice(0, 120) || null,
        accountType: 'user',
        tokenEnc,
        scopes: t.scopes,
        connectedBy: `svc:${creatorId}`,
        meta: me.user.avatarUrl ? { avatarUrl: me.user.avatarUrl.slice(0, 1000) } : null,
        accessExpiresAt: expiry(t.expiresIn),
        refreshExpiresAt: expiry(t.refreshExpiresIn),
      });
      if (up.ok) {
        // S9 fix: posts the publisher held for 'auth' go back in the queue after a reconnect
        if (typeof store.releaseAuthHolds === 'function') await store.releaseAuthHolds(up.account.id);
        log(`[svc] tiktok connected svc:${creatorId} account ${short(up.account.id)}`);
        return back(null);
      }
      if (up.error === 'owned_by_other') {
        log(`[svc] tiktok connect svc:${creatorId} refused: account owned by someone else`);
        return back('owned_by_other');
      }
      if (up.error !== 'id_changed') return back('database');
    }
    return back('database');
  } catch {
    return back('exchange');
  }
}

// ---------------------------------------------------------------------------
// accounts list (for /app/accounts)
// ---------------------------------------------------------------------------
/** → { status, body:{ accounts:[…], configured, audited, notice? } } — never token material or open_id. */
export async function listTikTokAccounts(creatorId, deps = {}) {
  const env = deps.env || process.env;
  const cfg = tiktokConfig(env);
  const store = await storeOf(deps);
  if (!store) return { status: 503, body: { error: UNAVAILABLE } };
  const r = await store.listCreatorAccounts(creatorId);
  if (!r.ok) return { status: 503, body: { error: UNAVAILABLE } };
  const nowMs = nowOf(deps).getTime();
  const accounts = r.accounts
    .filter((a) => a.platform === 'tiktok')
    .map((a) => {
      const rx = a.refresh_expires_at ? new Date(a.refresh_expires_at) : null;
      const soon = rx && !Number.isNaN(rx.getTime()) && rx.getTime() - nowMs < RECONNECT_WARN_MS;
      const avatar = a.meta && typeof a.meta.avatarUrl === 'string' && a.meta.avatarUrl.startsWith('https://') ? a.meta.avatarUrl : '';
      return {
        id: a.id,
        platform: 'tiktok',
        displayName: a.display_name || 'TikTok account',
        avatarUrl: avatar,
        status: a.status,
        needsReconnect: a.status !== 'connected' || Boolean(rx && rx.getTime() <= nowMs),
        reconnectBy: soon ? rx.toISOString() : null,
        connectedAt: a.connected_at ? new Date(a.connected_at).toISOString() : null,
      };
    });
  const body = { accounts, configured: cfg.configured, audited: isTikTokAudited(env) };
  if (!cfg.configured) body.notice = NOT_SET_UP;
  return { status: 200, body };
}

// ---------------------------------------------------------------------------
// disconnect (SVC-15)
// ---------------------------------------------------------------------------
async function revokeAtTikTok(account, cfg, store, deps) {
  if (!cfg.configured) return false;
  const tok = decryptToken(account.token_enc, { aad: tokenAad(account.id), requireV2: true });
  if (!tok || !tok.access_token) return false;
  const base = { clientKey: cfg.clientKey, clientSecret: cfg.clientSecret, fetchImpl: deps.fetchImpl };
  const first = await revokeTikTokAccess({ ...base, accessToken: tok.access_token });
  if (first.ok) return true;
  if (first.reason === 'network' || first.reason === 'not_configured' || first.reason === 'invalid_client' || /^http_5/.test(first.reason)) return false;
  // the access token may have expired: one forced refresh, then revoke again
  const fresh = await tokensFor(deps, cfg, store).getAccessToken(account.id, { force: true });
  if (!fresh.ok) return false;
  const again = await revokeTikTokAccess({ ...base, accessToken: fresh.accessToken });
  return again.ok === true;
}

/** POST /api/svc/tiktok/disconnect {accountId} → { ok, revokedAtTikTok, cancelledPosts }; 404 not yours. */
export async function disconnectTikTok({ creatorId, accountId } = {}, deps = {}) {
  const env = deps.env || process.env;
  const log = deps.log || console.log;
  try {
    const lim = await limited(deps, API_LIMIT, creatorId);
    if (lim) return lim;
    const store = await storeOf(deps);
    if (!store) return { status: 503, body: { error: UNAVAILABLE } };
    const got = await store.getCreatorAccountToken(creatorId, typeof accountId === 'string' ? accountId : '');
    if (!got.ok) return got.error === 'not_found' ? { status: 404, body: { error: 'account not found' } } : { status: 503, body: { error: UNAVAILABLE } };
    if (got.account.platform !== 'tiktok') return { status: 404, body: { error: 'account not found' } };
    let revoked = false;
    try { revoked = await revokeAtTikTok(got.account, tiktokConfig(env), store, deps); } catch { revoked = false; }
    const del = await store.deleteCreatorAccount(creatorId, got.account.id);
    if (!del.ok) return del.error === 'not_found' ? { status: 404, body: { error: 'account not found' } } : { status: 503, body: { error: UNAVAILABLE } };
    log(`[svc] tiktok disconnected svc:${creatorId} account ${short(got.account.id)} revoked=${revoked} cancelled=${del.cancelledPosts}`);
    return { status: 200, body: { ok: true, revokedAtTikTok: revoked, cancelledPosts: del.cancelledPosts } };
  } catch {
    return { status: 503, body: { error: UNAVAILABLE } };
  }
}

// ---------------------------------------------------------------------------
// creator info (D7) — what the composer may offer right now
// ---------------------------------------------------------------------------
const EMPTY_INFO = { nickname: '', avatarUrl: '', privacyOptions: [], commentDisabled: true, duetDisabled: true, stitchDisabled: true, maxDurationSec: 0 };

/** GET /api/svc/tiktok/creator-info?account= → D7 facts; 409 needs_relogin; 404 not yours; 429 at 20/min. */
export async function tiktokCreatorInfo({ creatorId, accountId } = {}, deps = {}) {
  const env = deps.env || process.env;
  const audited = isTikTokAudited(env);
  try {
    const lim = await limited(deps, INFO_LIMIT, creatorId);
    if (lim) return lim;
    const store = await storeOf(deps);
    if (!store) return { status: 503, body: { error: UNAVAILABLE } };
    const got = await store.getCreatorAccountToken(creatorId, typeof accountId === 'string' ? accountId : '');
    if (!got.ok) return got.error === 'not_found' ? { status: 404, body: { error: 'account not found' } } : { status: 503, body: { error: UNAVAILABLE } };
    if (got.account.platform !== 'tiktok') return { status: 404, body: { error: 'account not found' } };
    const cfg = tiktokConfig(env);
    if (!cfg.configured) return { status: 503, body: { error: NOT_SET_UP } };
    const tokens = tokensFor(deps, cfg, store);
    const relogin = { status: 409, body: { error: 'needs_relogin', message: 'TikTok needs reconnecting. Open Accounts and connect TikTok again.' } };
    const fromToken = (t) => {
      if (t.ok) return null;
      if (t.needsRelogin || t.errorClass === 'auth') return relogin;
      if (t.errorClass === 'account_disconnected') return { status: 404, body: { error: 'account not found' } };
      if (t.errorClass === 'config') return { status: 503, body: { error: NOT_SET_UP } };
      return { status: 503, body: { error: 'TikTok could not be reached. Try again in a minute.' } };
    };
    let t = await tokens.getAccessToken(got.account.id);
    if (fromToken(t)) return fromToken(t);
    let ci = await queryCreatorInfo({ accessToken: t.accessToken, fetchImpl: deps.fetchImpl });
    if (!ci.ok && ci.errorCode === 'access_token_invalid') {
      t = await tokens.getAccessToken(got.account.id, { force: true });
      if (fromToken(t)) return fromToken(t);
      ci = await queryCreatorInfo({ accessToken: t.accessToken, fetchImpl: deps.fetchImpl });
    }
    if (!ci.ok) {
      if (ci.errorClass === 'quota' || ci.errorClass === 'rate_limited') return { status: 200, body: { ...EMPTY_INFO, canPost: false, reason: TRY_LATER, tiktokAudited: audited } };
      if (ci.errorClass === 'account_blocked') return { status: 200, body: { ...EMPTY_INFO, canPost: false, reason: BLOCKED, tiktokAudited: audited } };
      if (ci.errorClass === 'auth') {
        await store.setAccountStatus(got.account.id, { status: 'needs_relogin', lastError: 'TikTok no longer accepts the saved sign-in — reconnect TikTok' });
        return relogin;
      }
      return { status: 503, body: { error: 'TikTok could not be reached. Try again in a minute.' } };
    }
    const i = ci.info;
    const privacyOptions = audited ? i.privacyOptions : i.privacyOptions.filter((p) => p === 'SELF_ONLY');
    return {
      status: 200,
      body: {
        nickname: i.nickname,
        avatarUrl: i.avatarUrl,
        privacyOptions,
        commentDisabled: i.commentDisabled,
        duetDisabled: i.duetDisabled,
        stitchDisabled: i.stitchDisabled,
        maxDurationSec: i.maxDurationSec,
        canPost: privacyOptions.length > 0,
        tiktokAudited: audited,
      },
    };
  } catch {
    return { status: 503, body: { error: 'TikTok could not be reached. Try again in a minute.' } };
  }
}

// ---------------------------------------------------------------------------
// webhook (D11, SVC-16) — no session; always 200
// ---------------------------------------------------------------------------
/** TikTok-Signature: t=<unix s>,s=<hex HMAC-SHA256(client_secret, `${t}.${rawBody}`)>. */
export function verifyTikTokSignature({ header, rawBody, clientSecret, nowMs = Date.now() }) {
  if (!clientSecret || typeof header !== 'string' || typeof rawBody !== 'string') return { ok: false, why: 'missing' };
  const parts = Object.fromEntries(header.split(',').map((p) => {
    const i = p.indexOf('=');
    return i > 0 ? [p.slice(0, i).trim(), p.slice(i + 1).trim()] : ['', ''];
  }));
  const t = parts.t;
  const s = String(parts.s || '').toLowerCase();
  if (!/^[0-9]{1,12}$/.test(String(t || '')) || !/^[0-9a-f]{64}$/.test(s)) return { ok: false, why: 'malformed' };
  const want = crypto.createHmac('sha256', clientSecret).update(`${t}.${rawBody}`).digest();
  if (!crypto.timingSafeEqual(want, Buffer.from(s, 'hex'))) return { ok: false, why: 'mismatch' };
  const age = nowMs / 1000 - Number(t);
  if (age > WEBHOOK_MAX_AGE_SEC || age < -WEBHOOK_FUTURE_SEC) return { ok: false, why: 'stale' };
  return { ok: true };
}

/**
 * POST /api/svc/tiktok/webhook. Answer is always { status:200 }; `outcome`
 * says what happened (for tests and the log). On a signed
 * `authorization.removed` for a creator's account, TikTok is asked again
 * before anything is deleted: user/info with the stored token, then one
 * refresh. Only a token TikTok refuses ends in disconnect; TikTok unreachable
 * → the account is held as needs_relogin. A repeat delivery finds no row.
 */
export async function handleTikTokWebhook({ rawBody = '', signature = '' } = {}, deps = {}) {
  const env = deps.env || process.env;
  const log = deps.log || console.log;
  const done = (outcome) => {
    log(`[svc] tiktok webhook → ${outcome}`);
    return { status: 200, body: { ok: true }, outcome };
  };
  try {
    const cfg = tiktokConfig(env);
    if (!cfg.configured) return done('not_configured');
    if (typeof rawBody !== 'string' || rawBody.length > WEBHOOK_MAX_BYTES) return done('too_large');
    const sig = verifyTikTokSignature({ header: signature, rawBody, clientSecret: cfg.clientSecret, nowMs: nowOf(deps).getTime() });
    if (!sig.ok) return done(`bad_signature:${sig.why}`);
    let ev;
    try { ev = JSON.parse(rawBody); } catch { return done('bad_json'); }
    if (!ev || typeof ev !== 'object' || ev.client_key !== cfg.clientKey) return done('wrong_app');
    if (ev.event !== 'authorization.removed') return done('ignored_event');
    const openId = typeof ev.user_openid === 'string' ? ev.user_openid : '';
    if (!openId || openId.length > 200) return done('no_user');

    const store = await storeOf(deps);
    if (!store) return done('database_unavailable');
    const found = await store.findAccountByExternalId('tiktok', openId);
    if (!found.ok) return done(found.error === 'not_found' ? 'unknown_account' : 'database_unavailable');
    const acc = found.account;
    if (!acc.creator_id) return done('panel_account_ignored');

    // re-check with TikTok before deleting anything
    const row = await store.getAccountToken(acc.id);
    if (!row.ok) return done(row.error === 'not_found' ? 'unknown_account' : 'database_unavailable');
    const tok = decryptToken(row.account.token_enc, { aad: tokenAad(acc.id), requireV2: true });
    if (tok && tok.access_token) {
      const me = await getUserInfo({ accessToken: tok.access_token, fetchImpl: deps.fetchImpl });
      if (me.ok) return done('token_alive');
      if (me.errorCode !== 'access_token_invalid') {
        await store.setAccountStatus(acc.id, { status: 'needs_relogin', lastError: 'TikTok said access was removed — reconnect TikTok' });
        return done('held');
      }
      // an expired access token is normal; only a refused refresh proves the grant is gone
      const fresh = await tokensFor(deps, cfg, store).getAccessToken(acc.id, { force: true });
      if (fresh.ok) return done('token_alive');
      if (!fresh.needsRelogin) {
        if (fresh.errorClass !== 'account_disconnected') {
          await store.setAccountStatus(acc.id, { status: 'needs_relogin', lastError: 'TikTok said access was removed — reconnect TikTok' });
          return done('held');
        }
        return done('unknown_account');
      }
    }
    const del = await store.deleteCreatorAccount(acc.creator_id, acc.id);
    if (!del.ok) return done(del.error === 'not_found' ? 'unknown_account' : 'database_unavailable');
    log(`[svc] tiktok access removed in TikTok: svc:${acc.creator_id} account ${short(acc.id)} disconnected, cancelled=${del.cancelledPosts}`);
    return done('disconnected');
  } catch {
    return done('error');
  }
}
