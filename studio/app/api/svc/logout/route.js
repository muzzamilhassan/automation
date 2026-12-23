// Public service S1 (spec 2026-12-23, SVC-10) — sign this device out:
// revoke its svc_sessions row and clear qs_svc. Always { ok: true }.
import { signOut } from '@/lib/svc/svc-auth.mjs';
import { clearSvcCookieHeader } from '@/lib/svc/svc-session.mjs';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  await signOut(req);
  const res = Response.json({ ok: true });
  res.headers.append('Set-Cookie', clearSvcCookieHeader());
  return res;
}
