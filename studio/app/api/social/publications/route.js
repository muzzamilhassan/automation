// #132 Phase 1 (spec D8, EARS S1-9) — read-only list of a channel's social
// distribution rows. Signed-in users only; client-role users only for their
// own channels (the same canAccessChannelSlug rule as the other channel routes).
// All logic lives in the pure handler (tests/social-publications-view.test.mjs).
import { getUser } from '@/lib/route-auth';
import { canAccessChannelSlug } from '@/lib/access';
import { getSocialStore } from '@/lib/social/social-store.mjs';
import { handlePublicationsGet } from '@/lib/social/publications-view.mjs';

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
