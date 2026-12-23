// #132 public service, slice S8 (spec D11, SVC-36) — Delete my account.
// DELETE {confirm:'DELETE'} → {ok, code, finished}. Active and waitlisted
// creators may delete; suspended → 403 (requireCreator). The creator comes
// from the session only. Logic: lib/svc/svc-deletion.mjs; wiring (svc Blob
// token process.env.SVC_BLOB_READ_WRITE_TOKEN only): svc-deletion-wiring.mjs.
import { requireCreator, UNAVAILABLE } from '@/lib/svc/svc-auth.mjs';
import { clearSvcCookieHeader } from '@/lib/svc/svc-session.mjs';
import { handleAccountDelete } from '@/lib/svc/svc-deletion.mjs';
import { deletionDeps } from '@/lib/svc/svc-deletion-wiring.mjs';

export const dynamic = 'force-dynamic';

export async function DELETE(req) {
  const { creator, error } = await requireCreator(req, { allowWaitlisted: true });
  if (error) return error;
  const body = await req.json().catch(() => null);
  const deps = await deletionDeps(process.env);
  if (!deps) return Response.json(UNAVAILABLE, { status: 503 });
  const r = await handleAccountDelete({ creator, body, flow: deps.flow });
  const res = Response.json(r.body, { status: r.status, headers: { 'Cache-Control': 'private, no-store' } });
  // signed out on this device as well (every session row is already revoked)
  if (r.status === 200) res.headers.append('Set-Cookie', clearSvcCookieHeader());
  return res;
}
