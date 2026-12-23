// #132 public service, slice S8 (spec D14, SVC-39) — the operator console's
// API. Owner only: the proxy's route-roles OWNER rule is the first gate, and
// both handlers re-check the panel user's role here. Never tokens or videos.
//   GET   → { ready, creators:[{id,email,status,isOperator,createdAt,lastSeenAt,accounts,media}] }
//   PATCH { id, status:'active'|'suspended' } → { ok, changed, ... } (audited as svc:<id>)
// Suspend revokes the creator's sessions and holds their queued posts;
// Reactivate releases them; Approve = waitlisted → active.
import { getUser } from '@/lib/route-auth';
import { appendAudit } from '@/lib/audit';
import { db, dbReady } from '@/lib/db.mjs';
import { adaptPostgres } from '@/lib/provider-routing';
import { svcStore } from '@/lib/svc/svc-auth.mjs';
import { makeSvcOps, handleAdminList, handleAdminPatch } from '@/lib/svc/svc-deletion.mjs';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' };
const reply = (r) => Response.json(r.body, { status: r.status, headers: NO_STORE });
const ops = () => (dbReady && db ? makeSvcOps({ dbClient: adaptPostgres(db) }) : null);

export async function GET(req) {
  const user = await getUser(req);
  if (user?.role !== 'owner') return Response.json({ error: 'owner only' }, { status: 403 });
  const o = ops();
  if (!o) return Response.json({ error: 'database not configured on this server' }, { status: 503 });
  return reply(await handleAdminList({ ops: o }));
}

export async function PATCH(req) {
  const user = await getUser(req);
  if (user?.role !== 'owner') return Response.json({ error: 'owner only' }, { status: 403 });
  const o = ops();
  if (!o) return Response.json({ error: 'database not configured on this server' }, { status: 503 });
  const body = await req.json().catch(() => null);
  return reply(await handleAdminPatch({ body, actor: user.email, ops: o, svcStore: svcStore(), audit: appendAudit }));
}
