// Public service S1 (spec 2026-12-23, "Interface contracts") — who is the
// signed-in creator? Readable while waitlisted; suspended → 403; database
// down → 503 (creator auth fails closed). The creator comes from the
// session only — no id is ever read from the request.
import { requireCreator, creatorView } from '@/lib/svc/svc-auth.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const { creator, error } = await requireCreator(req, { allowWaitlisted: true });
  if (error) return error;
  return Response.json(creatorView(creator), { headers: { 'Cache-Control': 'private, no-store' } });
}
