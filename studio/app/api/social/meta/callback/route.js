// #132 Phase 2 (spec D1, D2; EARS S2-2, S2-3) — Meta redirects here after the
// owner picks Pages. Checks state + owner session, exchanges the code on the
// server, stores encrypted Page keys, links channels, then redirects back to
// the channel page. Logic: lib/social/meta-connect.mjs.
import { getUser } from '@/lib/route-auth';
import { getSocialStore } from '@/lib/social/social-store.mjs';
import { encryptToken } from '@/lib/social/social-vault.mjs';
import { appendAudit } from '@/lib/audit';
import { handleMetaCallback } from '@/lib/social/meta-connect.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const url = new URL(req.url);
  const r = await handleMetaCallback({
    user: await getUser(req),
    url,
    cookieHeader: req.headers.get('cookie') || '',
    env: process.env,
    store: await getSocialStore(),
    encrypt: encryptToken,
    audit: appendAudit,
  });
  return new Response(null, { status: 302, headers: { Location: `${url.origin}${r.redirect}`, 'Set-Cookie': r.clearCookie } });
}
