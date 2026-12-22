// #132 Phase 4 (spec D9, EARS S4-15) — the Analytics "Facebook & Instagram"
// card: per channel, views gained over 7/28/90 days on YouTube (the nightly
// snapshots, same as the leaderboard), Facebook and Instagram, plus Reels
// posted. Neon only — no live YouTube or Meta call. Clients see only their
// own channels (fail-closed: an unreadable registry means no channels).
// All logic lives in the pure handler (tests/social-metrics-view.test.mjs).
import { getUser } from '@/lib/route-auth';
import { slugsForUser } from '@/lib/access';
import { getAnalyticsStore } from '@/lib/analytics-store.mjs';
import { getSocialMetricsStore } from '@/lib/social/social-metrics-store.mjs';
import { handleSocialAnalyticsGet } from '@/lib/social/metrics-view.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const user = await getUser(req).catch(() => null);
  const { status, body } = await handleSocialAnalyticsGet({
    user,
    days: new URL(req.url).searchParams.get('days'),
    slugsForUser: (u) => slugsForUser(u).catch(() => []),
    getStore: () => getSocialMetricsStore(),
    getYouTube: async (days) => (await getAnalyticsStore()).leaderboardWindow(days),
  });
  return Response.json(body, { status });
}
