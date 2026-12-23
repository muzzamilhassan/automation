// #132 public service S6 — the creator's connected TikTok accounts for
// /app/accounts: { accounts:[{id, displayName, avatarUrl, status,
// needsReconnect, reconnectBy, connectedAt}], configured, audited, notice? }.
// Never a token or open_id. Only this creator's rows (SVC-4).
import { requireCreator } from '@/lib/svc/svc-auth.mjs';
import { listTikTokAccounts } from '@/lib/svc/svc-tiktok-connect.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const { creator, error } = await requireCreator(req);
  if (error) return error;
  const r = await listTikTokAccounts(creator.id);
  return Response.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
}
