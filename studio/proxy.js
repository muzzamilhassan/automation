import { NextResponse } from 'next/server';
import { parseSessionCookie } from '@/lib/session';
import { isPublicPath } from '@/lib/public-paths';
import { allowedRoles } from '@/lib/route-roles';
import { isSvcZone, isSvcPublicPath, isSvcOpen, svcVerifyAlias } from '@/lib/svc/svc-paths.mjs';
import { SVC_COOKIE, parseSvcCookie } from '@/lib/svc/svc-session.mjs';

// 10-08 ROLE-BASED ACCESS — the site's front door.
// Identity: qs_session only (signed per-person, Google or password login;
// carries the revocable opaque session token). #117: the legacy qs_key
// cookie is no longer accepted anywhere — it was a password-equivalent
// owner credential with no revocation path. Then the route→role matrix.
// Best practice: this is the FIRST gate — mutating API routes re-check the
// role server-side in lib/route-auth.js (never trust the UI alone).

// Public service (spec 2026-12-23, D2): a SECOND, separate front door for the
// creator zone (/app, /app/*, /api/svc/*). It honours ONLY the qs_svc cookie
// (own key domain, lib/svc/svc-session.mjs) and runs before everything else,
// with no dev bypass. The panel zone below honours ONLY qs_session and is
// otherwise unchanged (tests/svc-route-isolation.test.mjs pins it against a
// frozen copy of the previous proxy).
async function creatorGate(req, pathname) {
  const claims = await parseSvcCookie(req.cookies.get(SVC_COOKIE)?.value);
  if (claims) return NextResponse.next();
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'sign in at /app/sign-in' }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = '/app/sign-in';
  url.search = '';
  url.searchParams.set('next', pathname);
  return NextResponse.redirect(url);
}

// Dev convenience: no STUDIO_PASSWORD set outside Vercel → studio stays open.
// On Vercel the gate is always on (fail closed).
export default async function proxy(req) {
  const { pathname } = req.nextUrl;
  const verifyAlias = svcVerifyAlias(pathname); // TikTok's "/%20/<file>.txt" for a root URL prefix
  if (verifyAlias) {
    const url = req.nextUrl.clone();
    url.pathname = verifyAlias;
    return NextResponse.rewrite(url);
  }
  if (isSvcPublicPath(pathname)) return NextResponse.next();
  if (isSvcZone(pathname)) return creatorGate(req, pathname);

  const password = process.env.STUDIO_PASSWORD;
  if (!password && !process.env.VERCEL) return NextResponse.next();

  if (isPublicPath(pathname)) return NextResponse.next();

  // resolve the role — the A1 cookie's signed claims only. #117: no qs_key
  // fallback; an expired/absent session is simply unauthenticated.
  let role = null;
  const sessCookie = req.cookies.get('qs_session')?.value;
  const claims = await parseSessionCookie(sessCookie);
  if (claims && Number(claims.x) > Date.now()) role = claims.r;
  if (!role) {
    // D2.2: once sign-up is open (SVC_OPEN=on) the signed-out home is the
    // product site. Off (the default) → unchanged: /login as before.
    if (pathname === '/' && isSvcOpen()) {
      const home = req.nextUrl.clone();
      home.pathname = '/welcome';
      home.search = '';
      return NextResponse.redirect(home);
    }
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'locked — sign in at /login first' }, { status: 401 });
    }
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }

  // route → role matrix: studio/lib/route-roles.js (tested; first match wins,
  // unlisted = any signed-in role)
  const roles = allowedRoles(pathname);
  if (roles && !roles.includes(role)) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'your role does not allow this' }, { status: 403 });
    }
    return NextResponse.redirect(new URL('/', req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.svg$|.*\\.png$|.*\\.ico$).*)'],
};
