// #132 public service, slice S8 (spec D11, SVC-37) — Meta's Data Deletion
// Request callback. Public (svc-paths.mjs lists it): Meta calls it with no
// session. POST form field signed_request (HMAC-SHA256 with META_APP_SECRET)
// → {url, confirmation_code}; 400 bad signature. Only creator-owned
// Facebook/Instagram rows are deleted; the owner's panel rows never are.
import { getSocialStore } from '@/lib/social/social-store.mjs';
import { getSvcMediaStore } from '@/lib/svc/svc-store-media.mjs';
import { handleMetaDataDeletion } from '@/lib/svc/svc-deletion.mjs';

export const dynamic = 'force-dynamic';

async function readSignedRequest(req) {
  const type = req.headers.get('content-type') || '';
  try {
    if (type.includes('application/json')) {
      const b = await req.json();
      return typeof b?.signed_request === 'string' ? b.signed_request : '';
    }
    const text = await req.text();
    return new URLSearchParams(text.slice(0, 8192)).get('signed_request') || '';
  } catch {
    return '';
  }
}

export async function POST(req) {
  const signedRequest = await readSignedRequest(req);
  const [socialStore, mediaStore] = await Promise.all([getSocialStore(), getSvcMediaStore()]);
  const r = await handleMetaDataDeletion({ signedRequest, env: process.env, socialStore, mediaStore });
  return Response.json(r.body, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
}
