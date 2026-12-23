// #132 public service S6 — rotation-safe TikTok access tokens (Phase 5 D2,
// EARS S5-4/S5-5, SVC-13, SVC-14). Shared by the publisher (via the root shim
// lib/social/tiktok-token.mjs) and the creator zone (creator-info, disconnect,
// webhook re-check).
//
// TikTok rotates the refresh token on EVERY refresh and the old one dies at
// once, so two processes refreshing the same account must never both win:
//   1. read the row; an access token valid > MIN_VALID_MS is used as is;
//   2. take the row's refresh lease at the token_rev we read (S3
//      takeRefreshLease) — a loser waits and re-reads (the winner's token);
//   3. refresh, then SAVE the new pair at once with a compare-and-set on
//      token_rev (S3 rotateToken) before returning it to anyone;
//   4. a refused refresh re-reads the row first: token_rev moved → someone
//      else refreshed, use theirs. Only an unchanged token_rev marks the
//      account needs_relogin.
// Tokens are always written as vault v2 bound to the row id (D5). A creator
// row never accepts v1. `invalid_client` (our own keys are wrong) or a
// network error never marks an account broken.
//
// Never throws; never logs a token, open_id or the client secret.
import { encryptToken, decryptToken, tokenAad } from '../social/social-vault.mjs';
import { refreshAccessToken } from './tiktok-api.mjs';

export const MIN_VALID_MS = 10 * 60_000;
export const LEASE_WAIT_MS = 2_000;
export const LEASE_TRIES = 5;
const SAVE_TRIES = 3;
const RELOGIN_TEXT = 'TikTok refused the token refresh — reconnect TikTok';

const fail = (errorClass, detail, extra = {}) => ({ ok: false, errorClass, detail, ...extra });

/** Decrypt a TikTok row's token: v2 bound to the row; v1 only on a panel row (creator_id NULL). */
export function decryptAccountToken(account) {
  if (!account || !account.token_enc) return null;
  // decryptToken reads v2 with the row's aad, and (unless requireV2) a legacy v1
  return decryptToken(account.token_enc, { aad: tokenAad(account.id), requireV2: Boolean(account.creator_id) });
}

const expiryFrom = (nowMs, sec) => (Number(sec) > 0 ? new Date(nowMs + Number(sec) * 1000) : null);

/**
 * deps: { store (social-store), clientKey, clientSecret, fetchImpl, now, sleep, warn,
 *         minValidMs, leaseWaitMs, leaseTries }
 * → { getAccessToken(accountId, { force }) }
 *   ok   → { ok:true, accessToken, openId, tokenRev, refreshed:boolean }
 *   fail → { ok:false, errorClass: auth|account_disconnected|retryable|config, detail, needsRelogin? }
 */
export function makeTikTokTokens(deps = {}) {
  const { store, clientKey, clientSecret } = deps;
  const fetchImpl = deps.fetchImpl;
  const now = typeof deps.now === 'function' ? deps.now : () => new Date();
  const sleep = typeof deps.sleep === 'function' ? deps.sleep : (ms) => new Promise((r) => setTimeout(r, ms));
  const warn = typeof deps.warn === 'function' ? deps.warn : console.warn;
  const minValidMs = deps.minValidMs ?? MIN_VALID_MS;
  const leaseWaitMs = deps.leaseWaitMs ?? LEASE_WAIT_MS;
  const leaseTries = deps.leaseTries ?? LEASE_TRIES;

  async function read(accountId) {
    const r = await store.getAccountToken(accountId);
    if (!r.ok) return r.error === 'not_found' ? { stop: fail('account_disconnected', 'the TikTok account is no longer connected') } : { stop: fail('retryable', 'could not read the TikTok account') };
    const a = r.account;
    if (a.platform !== 'tiktok') return { stop: fail('account_disconnected', 'not a TikTok account') };
    if (a.status === 'revoked' || a.status === 'disabled') return { stop: fail('account_disconnected', 'TikTok was disconnected') };
    if (a.status !== 'connected') return { stop: fail('auth', 'TikTok needs reconnecting', { needsRelogin: true }) };
    const tok = decryptAccountToken(a);
    if (!tok || !tok.access_token) {
      await store.setAccountStatus(a.id, { status: 'needs_relogin', lastError: 'the saved TikTok sign-in could not be read — reconnect TikTok' });
      return { stop: fail('auth', 'the saved TikTok sign-in could not be read', { needsRelogin: true }) };
    }
    return { account: a, tok, rev: Number(a.token_rev) || 0 };
  }

  const valid = (a, ms) => a.access_expires_at && new Date(a.access_expires_at).getTime() - now().getTime() > ms;
  const okOf = (a, tok, rev, refreshed) => ({ ok: true, accessToken: String(tok.access_token), openId: String(tok.open_id || a.external_id || ''), tokenRev: rev, refreshed });

  async function save(a, rev, t) {
    let enc;
    try {
      enc = encryptToken({ access_token: t.accessToken, refresh_token: t.refreshToken, open_id: t.openId || a.external_id }, { aad: tokenAad(a.id) });
    } catch {
      return { ok: false };
    }
    const at = now().getTime();
    for (let i = 0; i < SAVE_TRIES; i++) {
      const r = await store.rotateToken(a.id, rev, enc, { accessExpiresAt: expiryFrom(at, t.expiresIn), refreshExpiresAt: expiryFrom(at, t.refreshExpiresIn) });
      if (r.ok) return r;
    }
    return { ok: false };
  }

  async function getAccessToken(accountId, { force = false } = {}) {
    try {
      if (!clientKey || !clientSecret) {
        // no keys: a still-valid token can be used, nothing can be refreshed
        const first = await read(accountId);
        if (first.stop) return first.stop;
        if (!force && valid(first.account, minValidMs)) return okOf(first.account, first.tok, first.rev, false);
        return fail('config', "TikTok isn't set up yet");
      }
      let forced = force;
      let seenRev = null;
      for (let i = 0; i <= leaseTries; i++) {
        const cur = await read(accountId);
        if (cur.stop) return cur.stop;
        const { account: a, tok, rev } = cur;
        // forced refresh: a rev change since our first look means someone else just refreshed
        if (forced && seenRev !== null && rev !== seenRev) forced = false;
        if (seenRev === null) seenRev = rev;
        if (!forced && valid(a, minValidMs)) return okOf(a, tok, rev, false);

        const lease = await store.takeRefreshLease(a.id, rev);
        if (!lease.ok) return fail('retryable', 'could not reserve the TikTok token refresh');
        if (!lease.leased) {
          if (i < leaseTries) { await sleep(leaseWaitMs); continue; }
          return fail('retryable', 'another TikTok token refresh is still running');
        }

        const r = await refreshAccessToken({ clientKey, clientSecret, refreshToken: tok.refresh_token, fetchImpl });
        if (r.ok) {
          const saved = await save(a, rev, r.token);
          if (!saved.ok) {
            warn(`[tiktok-token] could not save a refreshed token for account ${String(a.id).slice(0, 8)} — retry later`);
            return fail('retryable', 'could not save the refreshed TikTok token');
          }
          if (saved.rotated) return { ok: true, accessToken: r.token.accessToken, openId: r.token.openId || String(a.external_id || ''), tokenRev: saved.tokenRev, refreshed: true };
          forced = false; // lost the compare-and-set: re-read and use the stored one
          continue;
        }
        if (r.errorClass === 'auth') {
          const again = await read(accountId);
          if (again.stop) return again.stop;
          if (again.rev !== rev) { forced = false; seenRev = again.rev; continue; } // someone else refreshed: use theirs
          await store.setAccountStatus(a.id, { status: 'needs_relogin', lastError: RELOGIN_TEXT });
          warn(`[tiktok-token] account ${String(a.id).slice(0, 8)} → needs_relogin (${r.errorCode})`);
          return fail('auth', RELOGIN_TEXT, { needsRelogin: true });
        }
        if (r.errorClass === 'config') {
          warn('[tiktok-token] TikTok refused our app keys (invalid_client) — check SVC_TIKTOK_CLIENT_KEY/SECRET');
          return fail('config', 'TikTok refused our app keys');
        }
        return fail('retryable', 'could not refresh the TikTok token right now');
      }
      return fail('retryable', 'could not get a TikTok token right now');
    } catch {
      return fail('retryable', 'could not get a TikTok token right now');
    }
  }

  return { getAccessToken };
}
