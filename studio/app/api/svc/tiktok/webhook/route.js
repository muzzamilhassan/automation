// #132 public service S6 (spec D11, SVC-16) — TikTok's webhook. Public (no
// cookie; listed in lib/svc/svc-paths.mjs isSvcPublicPath). Always 200, so
// TikTok does not retry what we chose to ignore. The signature
// (TikTok-Signature, HMAC-SHA256 with our client secret) is checked, and
// TikTok is asked again before an account is disconnected.
import { handleTikTokWebhook } from '@/lib/svc/svc-tiktok-connect.mjs';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  let rawBody = '';
  try { rawBody = await req.text(); } catch { rawBody = ''; }
  const r = await handleTikTokWebhook({ rawBody, signature: req.headers.get('tiktok-signature') || '' });
  return Response.json(r.body, { status: 200, headers: { 'Cache-Control': 'no-store' } });
}
