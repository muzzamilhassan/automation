// #132 Phase 4 (spec D8, EARS S4-13, S4-14) — per-Reel numbers for the channel
// page's Distribution card. Read from Neon only (the nightly social-metrics job
// fills it); no live Meta call. Signed-in users only; a client only for their
// own channels — the same access as /api/social/publications.
// All logic lives in the pure handler (tests/social-metrics-view.test.mjs).
import { getUser } from '@/lib/route-auth';
import { canAccessChannelSlug } from '@/lib/access';
import { getSocialMetricsStore } from '@/lib/social/social-metrics-store.mjs';
import { handleSocialMetricsGet } from '@/lib/social/metrics-view.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const user = await getUser(req);
  const slug = new URL(req.url).searchParams.get('slug') || '';
  const { status, body } = await handleSocialMetricsGet({
    user,
    slug,
    canAccess: canAccessChannelSlug,
    getStore: () => getSocialMetricsStore(),
  });
  return Response.json(body, { status });
}
