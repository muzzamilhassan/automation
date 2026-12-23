// #132 public service S6 (spec contracts, SVC-11) — Connect TikTok, step 1.
// → { url } (TikTok's consent screen: user.info.basic,video.publish,
// disable_auto_auth=1, state, PKCE) + the qs_svc_tt state cookie.
// Keys unset → 503 "TikTok isn't set up yet". Active creators only.
import { requireCreator } from '@/lib/svc/svc-auth.mjs';
import { startTikTokConnect } from '@/lib/svc/svc-tiktok-connect.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const { creator, error } = await requireCreator(req);
  if (error) return error;
  const r = startTikTokConnect({ creatorId: creator.id });
  const res = Response.json(r.body, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
  if (r.setCookie) res.headers.append('Set-Cookie', r.setCookie);
  return res;
}
