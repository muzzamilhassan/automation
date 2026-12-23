// #132 public service S6 (spec contracts, SVC-11..SVC-13) — Connect TikTok,
// step 2. TikTok sends the creator back here with code + state. The state
// cookie must match and name this creator, or nothing is exchanged.
// → 302 /app/accounts?tiktok=connected | error&reason=state|declined|scopes|
//   owned_by_other|exchange|database|account. Signed out → sign-in page.
import { resolveCreator } from '@/lib/svc/svc-auth.mjs';
import { completeTikTokConnect } from '@/lib/svc/svc-tiktok-connect.mjs';

export const dynamic = 'force-dynamic';

const redirect = (location, cookies = []) => {
  const res = new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store' } });
  for (const c of cookies) res.headers.append('Set-Cookie', c);
  return res;
};

export async function GET(req) {
  const origin = new URL(req.url).origin;
  const who = await resolveCreator(req);
  if (who.reason === 'unavailable') return redirect(`${origin}/app/accounts?tiktok=error&reason=database`);
  if (!who.creator) return redirect(`${origin}/app/sign-in?next=/app/accounts`);
  // waitlisted or suspended creators cannot connect accounts (SVC-8, SVC-39)
  if (who.creator.status !== 'active') return redirect(`${origin}/app/accounts?tiktok=error&reason=account`);
  const out = await completeTikTokConnect({ url: req.url, cookieHeader: req.headers.get('cookie') || '', creator: who.creator });
  return redirect(out.location, out.setCookies);
}
