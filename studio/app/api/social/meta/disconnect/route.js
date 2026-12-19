// #132 Phase 2 (spec D12, EARS S2-4) — owner-only: revoke at Meta, wipe every
// saved Meta key, hold queued posts. Logic: lib/social/meta-connect.mjs.
import { getUser } from '@/lib/route-auth';
import { getSocialStore } from '@/lib/social/social-store.mjs';
import { decryptToken } from '@/lib/social/social-vault.mjs';
import { appendAudit } from '@/lib/audit';
import { handleMetaDisconnect } from '@/lib/social/meta-connect.mjs';

export const dynamic = 'force-dynamic';

export async function POST(req) {
  const r = await handleMetaDisconnect({
    user: await getUser(req),
    store: await getSocialStore(),
    decrypt: decryptToken,
    audit: appendAudit,
  });
  return Response.json(r.body, { status: r.status });
}
