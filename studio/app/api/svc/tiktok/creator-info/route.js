// #132 public service S6 (spec D7, contracts) — what the composer may offer
// right now for one of the creator's TikTok accounts. GET ?account=<id> →
// { nickname, avatarUrl, privacyOptions[], commentDisabled, duetDisabled,
// stitchDisabled, maxDurationSec, canPost, tiktokAudited, reason? };
// 404 not yours · 409 needs_relogin · 429 (20/min per creator) · 503.
import { requireCreator } from '@/lib/svc/svc-auth.mjs';
import { tiktokCreatorInfo } from '@/lib/svc/svc-tiktok-connect.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const { creator, error } = await requireCreator(req);
  if (error) return error;
  const accountId = new URL(req.url).searchParams.get('account') || '';
  const r = await tiktokCreatorInfo({ creatorId: creator.id, accountId });
  const headers = { 'Cache-Control': 'private, no-store' };
  if (r.retryAfterSec) headers['Retry-After'] = String(r.retryAfterSec);
  return Response.json(r.body, { status: r.status, headers });
}
