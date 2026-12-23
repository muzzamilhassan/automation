// #132 public service S7 — the signed-in creator's posts (spec D7, contracts).
// GET lists them (newest first, ≤50, plain labels); POST {mediaId, accountId}
// makes a draft (nothing goes to TikTok; 409 if that video already has a post
// for that account). Logic: lib/svc/svc-posts.mjs.
import { postsRoutes } from '@/lib/svc/svc-posts.mjs';

export const dynamic = 'force-dynamic';

export function GET(req) {
  return postsRoutes().list(req);
}

export function POST(req) {
  return postsRoutes().create(req);
}
