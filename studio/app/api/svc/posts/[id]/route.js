// #132 public service S7 — one of the signed-in creator's posts (spec D7, D8,
// contracts; EARS SVC-24, SVC-25). GET is the composer's row. PATCH is Post
// now / Schedule: every choice is re-validated against a fresh creator_info
// (422 with a plain reason) and consented_at is set at that moment. DELETE
// cancels a post TikTok doesn't have yet. Another creator's id is 404.
// Logic: lib/svc/svc-posts.mjs.
import { postsRoutes } from '@/lib/svc/svc-posts.mjs';

export const dynamic = 'force-dynamic';

export async function GET(req, { params }) {
  const { id } = await params;
  return postsRoutes().get(req, id);
}

export async function PATCH(req, { params }) {
  const { id } = await params;
  return postsRoutes().confirm(req, id);
}

export async function DELETE(req, { params }) {
  const { id } = await params;
  return postsRoutes().cancel(req, id);
}
