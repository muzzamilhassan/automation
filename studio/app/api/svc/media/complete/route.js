// #132 public service S4 — "my upload finished": the real file is checked in
// Blob (one head) and the video becomes ready with its real size. This takes
// the place of Vercel's onUploadCompleted callback, which arrives without the
// creator cookie (spec D6; docs/qa/svc-s4-qa.md). Logic: lib/svc/svc-media.mjs.
import { mediaRoutes } from '@/lib/svc/svc-media.mjs';

export const dynamic = 'force-dynamic';

export function POST(req) {
  return mediaRoutes().complete(req);
}
