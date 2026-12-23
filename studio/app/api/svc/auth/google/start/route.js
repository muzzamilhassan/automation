// Public service S1 (spec 2026-12-23, D3) — creator Google sign-in, step 1.
// Separate from the panel's invited-only login (/api/auth/google/*): own
// redirect URI, own state cookie, scopes `openid email profile` only.
// GET ?accept=<legal version>&next=/app/... → { url } + qs_svc_gstate cookie.
import { googleStart } from '@/lib/svc/svc-auth.mjs';
import { SVC_LEGAL_VERSION } from '@/lib/svc/svc-legal.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const r = googleStart({ url: req.url, legalVersion: SVC_LEGAL_VERSION });
  const res = Response.json(r.body, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
  if (r.setCookie) res.headers.append('Set-Cookie', r.setCookie);
  return res;
}
