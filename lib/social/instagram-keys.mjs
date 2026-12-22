// #132 Phase 3 (spec D1; EARS S3-9) — which saved key publishes to an
// Instagram account, and the rollout step-B probe that settles it.
//
// An Instagram row has no key of its own (token_enc NULL): it posts with its
// parent Facebook Page's key ('page') or the Facebook user's long-lived key
// ('user'). Meta's documentation contradicts itself on which one works for
// Facebook-Login apps, so IG_KEY_SOURCE is settled by probeInstagram, which
// only CREATES containers (never uploads, never publishes; an unpublished
// container expires after 24 h). Nothing here logs a key or a container id.
import { GRAPH_BASE } from './graph-version.mjs';

// Settled by the step-B probe on 2026-12-22 (run 51128163833, QA row L1):
// BOTH keys created a container on all 4 accounts. The Page key is used — it
// is what Studio stores per channel and doesn't depend on the owner's login.
export const IG_KEY_SOURCE = 'page';

/**
 * Phase 3 (D1): the key that publishes to an Instagram account. The IG row has
 * no key of its own — it posts with its parent Page's key ('page') or the
 * Facebook user's key ('user'). Same classes as Facebook's: a deliberate
 * Disconnect holds without an alert; anything else broken is auth.
 */
export function makeInstagramKeyResolver({ store, decrypt, source = IG_KEY_SOURCE }) {
  const keyOf = async (id, what) => {
    const t = await store.getAccountToken(id);
    if (!t.ok) return t.error === 'not_found' ? { ok: false, errorClass: 'auth', detail: `the ${what} was removed` } : { ok: false, errorClass: 'retryable', detail: 'could not read the account' };
    if (t.account.status === 'revoked') return { ok: false, errorClass: 'account_disconnected', detail: 'Facebook was disconnected in Studio' };
    if (t.account.status !== 'connected') return { ok: false, errorClass: 'auth', detail: `the ${what} is ${t.account.status}` };
    const k = decrypt(t.account.token_enc);
    if (!k || !k.access_token) return { ok: false, errorClass: 'auth', detail: 'the saved key could not be decrypted' };
    return { ok: true, token: k.access_token };
  };
  return async (pub) => {
    if (!pub || !pub.social_account_id) return { ok: false, errorClass: 'auth', detail: 'no Instagram account is linked to this channel' };
    const a = await store.getAccount(pub.social_account_id);
    if (!a.ok) return a.error === 'not_found' ? { ok: false, errorClass: 'auth', detail: 'the linked Instagram account was removed' } : { ok: false, errorClass: 'retryable', detail: 'could not read the account' };
    if (a.account.status === 'revoked') return { ok: false, errorClass: 'account_disconnected', detail: 'Facebook was disconnected in Studio' };
    if (a.account.status !== 'connected') return { ok: false, errorClass: 'auth', detail: `the Instagram account is ${a.account.status}` };
    if (source === 'user') {
      const l = await store.listAccounts();
      if (!l.ok) return { ok: false, errorClass: 'retryable', detail: 'could not read the accounts' };
      const u = (l.accounts || []).find((x) => x.platform === 'facebook' && x.account_type === 'user' && x.status !== 'revoked');
      return u ? keyOf(u.id, 'Facebook login') : { ok: false, errorClass: 'auth', detail: 'no saved Facebook login key' };
    }
    return a.account.parent_account_id ? keyOf(a.account.parent_account_id, 'Facebook Page') : { ok: false, errorClass: 'auth', detail: 'the Instagram account has no linked Facebook Page' };
  };
}

/**
 * Rollout step B: per connected Instagram account, try to CREATE a container
 * (REELS, resumable, no bytes) with the Page key, then the user key. Never
 * uploads, never publishes — an unpublished container expires after 24 h.
 * Prints only the IG account id and ok / err <code>.
 */
export async function probeInstagram({ store, decrypt, fetch: fetchFn = globalThis.fetch, log = console.log }) {
  const l = await store.listAccounts();
  if (!l.ok) { log('[probe-instagram] could not read the accounts'); return { ok: false, results: [] }; }
  const igs = (l.accounts || []).filter((a) => a.platform === 'instagram' && a.status !== 'revoked');
  const results = [];
  for (const a of igs) {
    const r = { ig: String(a.external_id) };
    for (const source of ['page', 'user']) {
      const key = await makeInstagramKeyResolver({ store, decrypt, source })({ social_account_id: a.id });
      if (!key.ok) { r[source] = `no key (${key.errorClass})`; continue; }
      try {
        const res = await fetchFn(`${GRAPH_BASE}/${encodeURIComponent(a.external_id)}/media`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ media_type: 'REELS', upload_type: 'resumable', caption: 'step-B key check (never published)', access_token: key.token }),
        });
        const body = await res.json().catch(() => null);
        if (res.ok && body && body.id && !body.error) r[source] = 'ok';
        else {
          const e = (body && body.error) || {};
          const code = Number.isFinite(Number(e.code)) ? `${e.code}${e.error_subcode ? `/${e.error_subcode}` : ''}` : `http ${res.status}`;
          r[source] = `err ${code}`;
        }
      } catch {
        r[source] = 'err network';
      }
    }
    results.push(r);
    log(`[probe-instagram] ${r.ig}: page key: ${r.page}`);
    log(`[probe-instagram] ${r.ig}: user key: ${r.user}`);
  }
  if (!igs.length) log('[probe-instagram] no connected Instagram accounts');
  return { ok: true, results };
}

