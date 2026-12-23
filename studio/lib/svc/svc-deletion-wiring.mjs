// #132 public service, slice S8 — production wiring for svc-deletion.mjs:
// the real database, stores, Blob delete and token decryption. Kept apart so
// svc-deletion.mjs stays dependency-free for plain `node --test`.
//
// Blob: ONLY the svc store's token (SVC_BLOB_READ_WRITE_TOKEN), passed
// explicitly as `token`. The panel's store uses the default
// BLOB_READ_WRITE_TOKEN; it is never read here.
//
// TikTok revoke: slice S6 exports revokeTikTokAccess({ accessToken,
// clientKey, clientSecret, fetchImpl }) → { ok } | { ok:false, reason }.
// S7 WIRING: when S6's module is on main, import it here and pass it as
// `revoke` below. Until then every revoke is recorded as
// 'revoke_unavailable' and the cleanup job's final pass finishes the
// deletion (the creator can remove the app in TikTok's settings).
import { del } from '@vercel/blob';
import { db, dbReady } from '../db.mjs';
import { adaptPostgres } from '../provider-routing.js';
import { getSocialStore } from '../social/social-store.mjs';
import { decryptToken, tokenAad } from '../social/social-vault.mjs';
import { getSvcMediaStore } from './svc-store-media.mjs';
import { svcStore } from './svc-auth.mjs';
import { makeSvcOps, makeDeletionFlow } from './svc-deletion.mjs';

export const svcBlobDel = (pathnames, { token }) => del(pathnames, { token });

/** → { ops, flow, mediaStore, socialStore } or null when Neon is not configured. */
export async function deletionDeps(env = process.env) {
  if (!dbReady || !db) return null;
  const [mediaStore, socialStore] = await Promise.all([getSvcMediaStore(), getSocialStore()]);
  if (!mediaStore || !socialStore) return null;
  const ops = makeSvcOps({ dbClient: adaptPostgres(db) });
  const flow = makeDeletionFlow({
    ops, svcStore: svcStore(), mediaStore, socialStore, env,
    revoke: undefined, // S7 WIRING: revokeTikTokAccess from S6
    decrypt: decryptToken, tokenAad,
    blobDel: svcBlobDel, blobToken: env.SVC_BLOB_READ_WRITE_TOKEN || '',
  });
  return { ops, flow, mediaStore, socialStore };
}
