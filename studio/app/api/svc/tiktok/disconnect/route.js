// #132 public service S6 (spec contracts, D4, SVC-15) — Disconnect TikTok.
// POST {accountId} → { ok, revokedAtTikTok, cancelledPosts }; 404 not yours.
// Revokes at TikTok, deletes the row, cancels posts that never reached TikTok.
import { requireCreator } from '@/lib/svc/svc-auth.mjs';
import { disconnectTikTok } from '@/lib/svc/svc-tiktok-connect.mjs';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const { creator, error } = await requireCreator(req);
  if (error) return error;
  let body = {};
  try { body = await req.json(); } catch { body = {}; }
  const r = await disconnectTikTok({ creatorId: creator.id, accountId: body && typeof body.accountId === 'string' ? body.accountId : '' });
  const headers = { 'Cache-Control': 'no-store' };
  if (r.retryAfterSec) headers['Retry-After'] = String(r.retryAfterSec);
  return Response.json(r.body, { status: r.status, headers });
}
