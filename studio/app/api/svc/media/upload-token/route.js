// #132 public service S4 — a one-file upload token for the private svc Blob
// store, after every check (EARS SVC-17/18, the Hobby guards in spec D6).
// The browser then puts the file straight into Blob; the bytes never pass
// through here. Logic: lib/svc/svc-media.mjs.
import { mediaRoutes } from '@/lib/svc/svc-media.mjs';

export const dynamic = 'force-dynamic';

export function POST(req) {
  return mediaRoutes().uploadToken(req);
}
