// #132 Phase 2 (spec D1, EARS S2-1) — owner-only: returns the Meta login URL
// and sets the short-lived state cookie. Logic: lib/social/meta-connect.mjs.
import { getUser } from '@/lib/route-auth';
import { handleMetaStart } from '@/lib/social/meta-connect.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const user = await getUser(req);
  const u = new URL(req.url);
  const r = handleMetaStart({
    user,
    env: process.env,
    origin: u.origin,
    slug: u.searchParams.get('slug') || '',
    randomState: () => crypto.randomUUID().replace(/-/g, ''),
  });
  const res = Response.json(r.body, { status: r.status });
  if (r.cookie) res.headers.append('Set-Cookie', r.cookie);
  return res;
}
