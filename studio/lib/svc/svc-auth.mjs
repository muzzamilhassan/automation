// Public service (spec 2026-12-23, D3) — creator identity.
//
//   resolveCreator / getCreator / requireCreator   who is calling (qs_svc only)
//   googleStart / completeGoogleSignIn             creator Google sign-in
//
// This is a SEPARATE sign-in from the panel's invited-only Google login
// (app/api/auth/google/*): its own redirect URI (/api/svc/auth/google/callback),
// its own state cookie (qs_svc_gstate, Path /api/svc/auth/google), scopes
// `openid email profile` only, and it never touches users / sessions /
// qs_session. It reuses only the Google OAuth client (YOUTUBE_CLIENT_ID/SECRET).
//
// Fail closed (D3, SVC-5): if the database can't be read, nobody is signed
// in — unlike the panel's fallback, on purpose.
// The creator id always comes from the verified session, never the request.
import { db, dbReady } from '../db.mjs';
import { adaptPostgres } from '../provider-routing.js';
import { allow } from '../rate-limit.mjs';
import { makeSvcStore } from './svc-store.mjs';
import { isSvcOpen, safeSvcNext } from './svc-paths.mjs';
import {
  SVC_COOKIE, SVC_SESSION_MS, parseSvcCookie, signSvcCookie, hashSvcToken, newSvcToken, sha256Hex,
  readCookie, svcCookieHeader,
} from './svc-session.mjs';

export const GOOGLE_SCOPES = 'openid email profile';
export const GOOGLE_CALLBACK_PATH = '/api/svc/auth/google/callback';
export const GSTATE_COOKIE = 'qs_svc_gstate';
const GSTATE_PATH = '/api/svc/auth/google';
const SIGNUP_LIMIT = { bucket: 'svc-signup', limit: 5, windowSec: 3600 };

// N6 limits a creator sees on /api/svc/me (enforced by the upload slice).
export const SVC_LIMITS = Object.freeze({ media: 10, uploads30d: 30 });

const json = (body, status) => Response.json(body, { status });
export const SIGNED_OUT = { error: 'sign in at /app/sign-in' };
export const UNAVAILABLE = { error: 'Quarry Studio cannot reach its database right now. Try again in a minute.' };

// ---------------------------------------------------------------------------
// store wiring
// ---------------------------------------------------------------------------
let defaultStore = null;
export function svcStore() {
  if (!defaultStore) {
    const dbClient = dbReady && db
      ? adaptPostgres(db)
      : async () => { throw new Error('connection: DATABASE_URL not configured'); };
    defaultStore = makeSvcStore({ dbClient });
  }
  return defaultStore;
}

// ---------------------------------------------------------------------------
// who is calling
// ---------------------------------------------------------------------------
/**
 * → { creator, sessionId, reason } where reason is 'ok' | 'signed_out' | 'unavailable'.
 * Checks, in order: the cookie's signature + expiry, the session row (exists,
 * not revoked, not expired, same creator as the cookie), the creator row.
 */
export async function resolveCreator(req, deps = {}) {
  const store = deps.store || svcStore();
  const now = deps.now ? deps.now() : new Date();
  try {
    const claims = await parseSvcCookie(readCookie(req.headers.get('cookie'), SVC_COOKIE), now.getTime());
    if (!claims) return { creator: null, reason: 'signed_out' };
    const r = await store.sessionByTokenHash(await hashSvcToken(claims.t));
    if (!r.ok) return { creator: null, reason: 'unavailable' };
    const s = r.session;
    if (!s || s.revoked || !(new Date(s.expiresAt) > now) || s.creatorId !== claims.c || !s.creator) {
      return { creator: null, reason: 'signed_out' };
    }
    if (s.creator.status === 'deleting') return { creator: null, reason: 'signed_out' };
    void store.touchSession(s.id);
    return { creator: s.creator, sessionId: s.id, reason: 'ok' };
  } catch {
    return { creator: null, reason: 'unavailable' };
  }
}

// The spec's contract: the creator, or null (signed out OR database down).
export async function getCreator(req, deps = {}) {
  return (await resolveCreator(req, deps)).creator;
}

/**
 * Route guard. → { creator, sessionId } or { error: Response }.
 *   no session 401 · database down 503 · suspended 403 'account suspended'
 *   waitlisted 403 unless allowWaitlisted (only /api/svc/me and account deletion)
 */
export async function requireCreator(req, { allowWaitlisted = false } = {}, deps = {}) {
  const r = await resolveCreator(req, deps);
  if (r.reason === 'unavailable') return { error: json(UNAVAILABLE, 503) };
  if (!r.creator) return { error: json(SIGNED_OUT, 401) };
  if (r.creator.status === 'suspended') return { error: json({ error: 'account suspended' }, 403) };
  if (r.creator.status === 'waitlisted' && !allowWaitlisted) {
    return { error: json({ error: 'your account is on the waitlist' }, 403) };
  }
  if (r.creator.status !== 'active' && r.creator.status !== 'waitlisted') return { error: json(SIGNED_OUT, 401) };
  return { creator: r.creator, sessionId: r.sessionId };
}

// What /api/svc/me returns (never tokens, never other creators).
export function creatorView(creator, env = process.env) {
  return {
    id: creator.id,
    name: creator.name || '',
    email: creator.email,
    status: creator.status,
    isOperator: creator.isOperator === true,
    limits: { ...SVC_LIMITS },
    tiktokAudited: String(env?.SVC_TIKTOK_AUDITED ?? '').trim().toLowerCase() === 'on',
  };
}

// ---------------------------------------------------------------------------
// Google sign-in
// ---------------------------------------------------------------------------
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const unb64 = (s) => {
  try { return JSON.parse(Buffer.from(String(s || ''), 'base64url').toString('utf8')); } catch { return null; }
};

export function stateCookieHeader(value, maxAgeSec = 600) {
  return `${GSTATE_COOKIE}=${value}; Path=${GSTATE_PATH}; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

/**
 * GET /api/svc/auth/google/start?accept=<legal version>&next=/app/...
 * → { status, body, setCookie? }. The visitor must have ticked "I agree" to
 * the CURRENT Terms/Privacy version; the version and the safe next page ride
 * in the HttpOnly state cookie to the callback.
 */
export function googleStart({ url, env = process.env, legalVersion }) {
  const clientId = env.YOUTUBE_CLIENT_ID;
  if (!clientId) return { status: 503, body: { error: 'Google sign-in is not configured on this server.' } };
  const q = new URL(url);
  if (!legalVersion || q.searchParams.get('accept') !== legalVersion) {
    return { status: 422, body: { error: 'Please accept the Terms and the Privacy Policy first.' } };
  }
  const state = newSvcToken().slice(0, 32);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${q.origin}${GOOGLE_CALLBACK_PATH}`,
    response_type: 'code',
    scope: GOOGLE_SCOPES,
    state,
    prompt: 'select_account',
  });
  const cookie = b64({ s: state, v: legalVersion, n: safeSvcNext(q.searchParams.get('next')) });
  return {
    status: 200,
    body: { url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` },
    setCookie: stateCookieHeader(cookie),
  };
}

const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

// id_token → { email, sub, name } only for a verified email issued to OUR client.
export async function verifyGoogleIdToken(idToken, { clientId, fetchImpl = fetch }) {
  if (!idToken || !clientId) return null;
  try {
    const r = await fetchImpl(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!r.ok) return null;
    const d = await r.json();
    if (d.aud !== clientId) return null;
    if (!GOOGLE_ISSUERS.has(d.iss)) return null;
    if (d.email_verified !== true && d.email_verified !== 'true') return null;
    if (!d.sub || !d.email) return null;
    return { email: String(d.email).toLowerCase(), sub: String(d.sub), name: String(d.name || '') };
  } catch {
    return null;
  }
}

export const ipHashOf = (ip, env = process.env) => sha256Hex(`${String(ip || '')}${env.SVC_IP_SALT || ''}`);

/**
 * GET /api/svc/auth/google/callback → { location, setCookies[] }.
 * Error codes for /app/sign-in?error=: google_expired (state), google_failed
 * (Google said no / unverified email), signup_limited (5 new sign-ups per IP
 * hash per hour), unavailable (database), deleting (account being deleted).
 * deps: { store, fetchImpl, allowFn, env, now, legalVersion, log }
 */
export async function completeGoogleSignIn({ url, cookieHeader = '', ip = '', userAgent = '' }, deps = {}) {
  const env = deps.env || process.env;
  const store = deps.store || svcStore();
  const fetchImpl = deps.fetchImpl || fetch;
  const allowFn = deps.allowFn || allow;
  const now = deps.now ? deps.now() : new Date();
  const log = deps.log || console.log;
  const u = new URL(url);
  const clearState = stateCookieHeader('', 0);
  const back = (code) => ({ location: `${u.origin}/app/sign-in?error=${code}`, setCookies: [clearState] });

  const code = u.searchParams.get('code');
  const state = u.searchParams.get('state') || '';
  const saved = unb64(readCookie(cookieHeader, GSTATE_COOKIE));
  if (!code || !/^[0-9a-f]{32}$/.test(state) || !saved || saved.s !== state) return back('google_expired');
  if (!deps.legalVersion || saved.v !== deps.legalVersion) return back('google_expired');

  const clientId = env.YOUTUBE_CLIENT_ID;
  const clientSecret = env.YOUTUBE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return back('google_failed');
  let who = null;
  try {
    const r = await fetchImpl('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${u.origin}${GOOGLE_CALLBACK_PATH}`,
        grant_type: 'authorization_code',
      }),
    });
    const d = await r.json().catch(() => ({}));
    who = d.id_token ? await verifyGoogleIdToken(d.id_token, { clientId, fetchImpl }) : null;
  } catch {
    who = null;
  }
  if (!who) return back('google_failed');

  const existing = await store.creatorByGoogleSub(who.sub);
  if (!existing.ok) return back('unavailable');
  if (!existing.creator) {
    const key = await ipHashOf(ip, env);
    const lim = await allowFn({ ...SIGNUP_LIMIT, key });
    if (!lim.ok) return back('signup_limited');
  }
  const operatorEmail = String(env.SVC_OPERATOR_EMAIL || '').trim().toLowerCase();
  const maxRaw = Number(env.SVC_MAX_CREATORS);
  const made = await store.createOrGetCreator({
    email: who.email,
    googleSub: who.sub,
    name: who.name,
    isOperatorEmail: operatorEmail.length > 0 && operatorEmail === who.email,
    maxCreators: Number.isInteger(maxRaw) && maxRaw >= 0 ? maxRaw : 50,
    open: isSvcOpen(env),
    tosVersion: saved.v,
  });
  if (!made.ok) return back('unavailable');
  const creator = made.creator;
  if (creator.status === 'deleting') return back('deleting');

  const token = newSvcToken();
  const expMs = now.getTime() + SVC_SESSION_MS;
  const sess = await store.createSession({
    creatorId: creator.id,
    tokenHash: await hashSvcToken(token),
    ipHash: ip ? await ipHashOf(ip, env) : null,
    userAgent,
    expiresAt: new Date(expMs),
  });
  if (!sess.ok) return back('unavailable');
  let cookie;
  try {
    cookie = await signSvcCookie({ t: token, c: creator.id, x: expMs });
  } catch {
    return back('unavailable');
  }
  log(`[svc] sign-in svc:${creator.id} ${made.created ? 'new' : 'returning'} ${creator.status}`);
  const dest = creator.status === 'waitlisted' ? '/app?waitlisted=1' : safeSvcNext(saved.n);
  return { location: `${u.origin}${dest}`, setCookies: [clearState, svcCookieHeader(cookie)] };
}

/**
 * POST /api/svc/logout (SVC-10): revoke THIS device's session row, then the
 * route clears the cookie. Never fails — a half-valid cookie must always be
 * clearable. → { revoked: boolean }
 */
export async function signOut(req, deps = {}) {
  const store = deps.store || svcStore();
  try {
    const claims = await parseSvcCookie(readCookie(req.headers.get('cookie'), SVC_COOKIE));
    if (!claims) return { revoked: false };
    const r = await store.revokeSession(await hashSvcToken(claims.t));
    if (r.ok && r.revoked) (deps.log || console.log)(`[svc] sign-out svc:${claims.c}`);
    return { revoked: r.ok === true && r.revoked > 0 };
  } catch {
    return { revoked: false };
  }
}
