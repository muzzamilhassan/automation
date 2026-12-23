// Public service (spec 2026-12-23, D3) — the creator session cookie.
//   qs_svc = hex(json{ t, c, x }).hmac(hexjson)
//   t = 64-hex opaque token (only sha256(t) is stored, in svc_sessions)
//   c = creator id (uuid) · x = expiry ms (30 days)
// HMAC key = sha256('quarry-svc-session-v1|' + MASTER_KEY): its own key
// domain, never the panel's (qs_session is keyed by STUDIO_PASSWORD), so a
// cookie signed for one zone can never verify in the other. No MASTER_KEY →
// every sign fails and every parse returns null (fail closed).
//
// Web Crypto only (globalThis.crypto) and no imports, so the proxy and route
// handlers share it. Tested by tests/svc-session.test.mjs.

export const SVC_COOKIE = 'qs_svc';
export const SVC_SESSION_DAYS = 30;
export const SVC_SESSION_MS = SVC_SESSION_DAYS * 86400000;

const KEY_DOMAIN = 'quarry-svc-session-v1|';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN = /^[0-9a-f]{64}$/;
const COOKIE_SHAPE = /^([0-9a-f]{2,2048})\.([0-9a-f]{64})$/;

const enc = new TextEncoder();
const toHex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (h) => {
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < h.length; i += 2) out[i / 2] = parseInt(h.slice(i, i + 2), 16);
  return out;
};

async function hmacKey(usage) {
  const master = process.env.MASTER_KEY;
  if (!master) return null;
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(KEY_DOMAIN + master));
  return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
}

export async function sha256Hex(s) {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(String(s))));
}

// The only form of the token that ever reaches the database.
export const hashSvcToken = (token) => sha256Hex(token);

export function newSvcToken() {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

const validClaims = (c) =>
  c && typeof c === 'object' && TOKEN.test(String(c.t)) && UUID.test(String(c.c)) && Number.isFinite(Number(c.x));

export async function signSvcCookie(claims) {
  if (!validClaims(claims)) throw new Error('svc session: bad claims');
  const key = await hmacKey('sign');
  if (!key) throw new Error('MASTER_KEY not configured — creator sign-in is unavailable');
  const body = toHex(enc.encode(JSON.stringify({ t: claims.t, c: claims.c, x: Number(claims.x) })));
  return `${body}.${toHex(await crypto.subtle.sign('HMAC', key, enc.encode(body)))}`;
}

// → { t, c, x } when the signature is ours and x is in the future; else null.
export async function parseSvcCookie(val, nowMs = Date.now()) {
  try {
    const m = COOKIE_SHAPE.exec(String(val || ''));
    if (!m || m[1].length % 2) return null;
    const key = await hmacKey('verify');
    if (!key) return null;
    // crypto.subtle.verify compares in constant time
    if (!(await crypto.subtle.verify('HMAC', key, fromHex(m[2]), enc.encode(m[1])))) return null;
    const claims = JSON.parse(new TextDecoder().decode(fromHex(m[1])));
    if (!validClaims(claims)) return null;
    if (!(Number(claims.x) > nowMs)) return null;
    return { t: claims.t, c: claims.c, x: Number(claims.x) };
  } catch {
    return null;
  }
}

// One cookie from a raw Cookie header (route handlers get no cookie jar).
export function readCookie(header, name) {
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}

// D3 flags: HttpOnly; Secure; SameSite=Lax; Path=/ (Secure always — browsers
// accept it on http://localhost too).
export function svcCookieHeader(value, maxAgeSec = SVC_SESSION_DAYS * 86400) {
  return `${SVC_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

export function clearSvcCookieHeader() {
  return `${SVC_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}
