// #132 — the channel page's Distribution card.
// GET  (Phase 1, spec D8, S1-9; Phase 2 S2-19): rows, the Page switch, the
//      connection summary (owner) and what this user may do. Signed-in users
//      only; client-role users only for their own channels.
// POST (Phase 2, spec D12, S2-18): { id, action: 'cancel' | 'retry' } —
//      owner/staff, checked in the handler; audited.
// All logic lives in the pure handlers (tests/social-publications-*.test.mjs).
import { getUser } from '@/lib/route-auth';
import { canAccessChannelSlug } from '@/lib/access';
import { getSocialStore } from '@/lib/social/social-store.mjs';
import { appendAudit } from '@/lib/audit';
import { handlePublicationsGet, handlePublicationAction } from '@/lib/social/publications-view.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const user = await getUser(req);
  const slug = new URL(req.url).searchParams.get('slug') || '';
  const { status, body } = await handlePublicationsGet({
    user,
    slug,
    canAccess: canAccessChannelSlug,
    getStore: () => getSocialStore(),
  });
  return Response.json(body, { status });
}

export async function POST(req) {
  const user = await getUser(req);
  const body = await req.json().catch(() => ({}));
  const r = await handlePublicationAction({
    user,
    body,
    canAccess: canAccessChannelSlug,
    getStore: () => getSocialStore(),
    audit: appendAudit,
  });
  return Response.json(r.body, { status: r.status });
}
