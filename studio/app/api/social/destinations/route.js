// #132 Phase 2 (spec D3, EARS S2-18) — the per-Page "Post to Facebook"
// switch. Owner only (route-roles + handler); audited. Logic:
// lib/social/publications-view.mjs handleDestinationToggle.
import { getUser } from '@/lib/route-auth';
import { getSocialStore } from '@/lib/social/social-store.mjs';
import { appendAudit } from '@/lib/audit';
import { handleDestinationToggle } from '@/lib/social/publications-view.mjs';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const user = await getUser(req);
  const body = await req.json().catch(() => ({}));
  const r = await handleDestinationToggle({ user, body, getStore: () => getSocialStore(), audit: appendAudit });
  return Response.json(r.body, { status: r.status });
}
