// Public service S1 (spec 2026-12-23, D3) — creator Google sign-in, step 2.
// Checks the state cookie, verifies the Google id_token (verified email, our
// client), creates or reuses the svc_creators row and sets qs_svc. Never
// reads or writes the panel's users / sessions / qs_session.
// → 302 /app (or the saved creator page, or /app?waitlisted=1);
//   302 /app/sign-in?error=google_expired|google_failed|signup_limited|unavailable|deleting
import { completeGoogleSignIn } from '@/lib/svc/svc-auth.mjs';
import { SVC_LEGAL_VERSION } from '@/lib/svc/svc-legal.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim().slice(0, 60);
  const out = await completeGoogleSignIn(
    {
      url: req.url,
      cookieHeader: req.headers.get('cookie') || '',
      ip,
      userAgent: (req.headers.get('user-agent') || '').slice(0, 200),
    },
    { legalVersion: SVC_LEGAL_VERSION },
  );
  const res = new Response(null, { status: 302, headers: { Location: out.location, 'Cache-Control': 'no-store' } });
  for (const c of out.setCookies) res.headers.append('Set-Cookie', c);
  return res;
}
