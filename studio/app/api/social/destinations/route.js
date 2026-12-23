// #132 Phase 2 (spec D3, EARS S2-18) — the per-Page "Post to Facebook"
// switch. Owner only (route-roles + handler); audited. Logic:
// lib/social/publications-view.mjs handleDestinationToggle.
// Public service S9 (spec D9): the TikTok account picker, owner only.
//   GET  ?slug=                                   → the operator's TikTok accounts + this channel's pick
//   POST { slug, platform:'tiktok', accountId }   → link (uuid) or clear (null)
// Logic: lib/social/tiktok-destination.mjs. Every other POST body goes to the
// Facebook/Instagram switch exactly as before.
import { getUser } from '@/lib/route-auth';
import { getSocialStore } from '@/lib/social/social-store.mjs';
import { appendAudit } from '@/lib/audit';
import { handleDestinationToggle } from '@/lib/social/publications-view.mjs';
import { handleTikTokPickerGet, handleTikTokPickerPost, getTikTokDestinationDb } from '@/lib/social/tiktok-destination.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const user = await getUser(req);
  const slug = new URL(req.url).searchParams.get('slug') || '';
  const r = await handleTikTokPickerGet({ user, slug, getDb: getTikTokDestinationDb });
  return Response.json(r.body, { status: r.status });
}

export async function POST(req) {
  const user = await getUser(req);
  const body = await req.json().catch(() => ({}));
  if (body && body.platform === 'tiktok' && Object.prototype.hasOwnProperty.call(body, 'accountId')) {
    const t = await handleTikTokPickerPost({ user, body, getDb: getTikTokDestinationDb, getStore: () => getSocialStore(), audit: appendAudit });
    return Response.json(t.body, { status: t.status });
  }
  const r = await handleDestinationToggle({ user, body, getStore: () => getSocialStore(), audit: appendAudit });
  return Response.json(r.body, { status: r.status });
}
