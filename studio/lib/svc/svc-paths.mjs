// Public service (spec 2026-12-23, D2) — which paths belong to the creator
// zone, which are public, and the sign-up switch. Pure and dependency-free:
// the proxy, safe-next (panel AppShell, browser bundle) and creator pages all
// import it. Tested by tests/svc-proxy.test.mjs.
//
// Creator zone = /app, /app/* (pages) and /api/svc/* (APIs). The proxy gives
// that zone its own front door, which honours ONLY the qs_svc cookie.

const PUBLIC_PAGES = new Set(['/welcome', '/privacy', '/terms', '/data-deletion']);
const DELETION_STATUS = /^\/data-deletion\/status\/[A-Za-z0-9]{1,64}$/;

const PUBLIC_EXACT = new Set([
  ...PUBLIC_PAGES,
  '/app/sign-in',
  '/api/svc/auth/google/start',
  '/api/svc/auth/google/callback',
  '/api/svc/tiktok/webhook',
  '/api/svc/meta/data-deletion',
]);

// TikTok URL-property signature files sit in studio/public/: at the site root, or
// (docs/qa/tiktok-verify-root-prefix-qa.md V4) directly inside one of the four fixed
// folders of the URLs TikTok must verify — TikTok keeps a host-only prefix literal
// ("https://host/ /"), so each app URL is verified as a path prefix with its own file.
// Only these exact shapes are accepted, so a mis-set env value can never open a panel
// route or the rest of the creator zone.
const VERIFY_FILE = /^\/(?:(?:terms|privacy|welcome|api\/svc\/tiktok)\/)?[A-Za-z0-9_-]+\.txt$/;

const str = (p) => typeof p === 'string' && p.length > 0;

export function isSvcZone(p) {
  return str(p) && (p === '/app' || p.startsWith('/app/') || p.startsWith('/api/svc/'));
}

// The public product pages (rendered without the panel frame).
export function isSvcPublicPage(p) {
  return str(p) && (PUBLIC_PAGES.has(p) || DELETION_STATUS.test(p));
}

export function verifyFiles(env = process.env) {
  return String(env?.SVC_VERIFY_FILES || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => VERIFY_FILE.test(s));
}

export function isSvcPublicPath(p, env = process.env) {
  if (!str(p)) return false;
  return PUBLIC_EXACT.has(p) || DELETION_STATUS.test(p) || (VERIFY_FILE.test(p) && verifyFiles(env).includes(p));
}

// docs/qa/tiktok-verify-root-prefix-qa.md: TikTok's portal stores a host-only URL prefix as
// "https://host/ /" and its checker then asks for "/%20/<file>.txt" (no redirects followed).
// Exactly that shape, for a file already listed in SVC_VERIFY_FILES, maps to the top-level file;
// everything else → null (other folders, nesting, double encoding, dot-segments never match).
const VERIFY_ALIAS = /^\/(?:%20| )(\/[A-Za-z0-9_-]+\.txt)$/;
export function svcVerifyAlias(p, env = process.env) {
  if (!str(p)) return null;
  const m = VERIFY_ALIAS.exec(p);
  return m && verifyFiles(env).includes(m[1]) ? m[1] : null;
}

// N7/D10 kill switch: sign-up is open only when SVC_OPEN is exactly "on".
// Unset (the default after deploy) = closed: new creators are waitlisted and
// the signed-out home stays the panel login.
export function isSvcOpen(env = process.env) {
  return String(env?.SVC_OPEN ?? '').trim().toLowerCase() === 'on';
}

// Where a creator may be sent after sign-in: a creator page only, written in
// plain path characters (no query, no encoding, no dot segments, no '//').
// Stricter than the panel's safeNextPath on purpose; anything else → /app.
const SVC_NEXT = /^\/app(\/[A-Za-z0-9_-]+)*$/;
export function safeSvcNext(next) {
  if (typeof next !== 'string' || next.length > 200 || !SVC_NEXT.test(next)) return '/app';
  if (next === '/app/sign-in') return '/app';
  return next;
}
