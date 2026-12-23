// #132 public service S4 — stream one of the signed-in creator's own videos
// (EARS SVC-18). Another creator's id is 404. Every piece sent is counted
// against the monthly Blob transfer budget first (SVC-17); answers are
// private, never cached. Logic: lib/svc/svc-media.mjs.
import { mediaRoutes } from '@/lib/svc/svc-media.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req, { params }) {
  const { id } = await params;
  return mediaRoutes().preview(req, id);
}
