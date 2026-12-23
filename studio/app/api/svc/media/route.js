// #132 public service S4 — a creator's videos (spec D6, Interface contracts).
// GET lists the signed-in creator's videos; DELETE ?id= removes one (409 if a
// queued post uses it, 404 if it is not theirs). Logic: lib/svc/svc-media.mjs.
import { mediaRoutes } from '@/lib/svc/svc-media.mjs';

export const dynamic = 'force-dynamic';

export function GET(req) {
  return mediaRoutes().list(req);
}

export function DELETE(req) {
  return mediaRoutes().remove(req);
}
