// #132 Phase 2 (spec D1, D2, D12; EARS S2-1..S2-4, S2-17, S2-18) — Studio's
// "Connect Facebook": Facebook Login for Business with a server-side code
// exchange (the app secret never leaves the server), then one encrypted
// social_accounts row per Page (+ its linked Instagram account, + the
// long-lived user key needed to revoke on Disconnect).
//
// Pure handlers: the routes inject user, env, fetch, store, vault and audit,
// so node --test proves every rule. Nothing here returns or logs a token.
import { GRAPH_BASE, GRAPH_VERSION } from '../graph-version.mjs';
import { redactSecrets } from './social-store.mjs';

export const META_SCOPES = Object.freeze(['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'instagram_basic', 'instagram_content_publish']);
// Spec setup step 3: requested only once the owner added them to the app's use cases.
export const OPTIONAL_SCOPES = Object.freeze(['read_insights', 'instagram_manage_insights']);
export const STATE_COOKIE = 'qs_meta_oauth';
const COOKIE_PATH = '/api/social/meta';
const SLUG_RE = /^[a-z0-9-]{1,60}$/;
const STATE_RE = /^[a-f0-9]{32}$/;
const MAX_PAGE_BATCHES = 50; // 50 × 100 Pages

export function metaScopes(env = {}) {
  const extra = String(env.META_EXTRA_SCOPES || '').split(',').map((s) => s.trim()).filter((s) => OPTIONAL_SCOPES.includes(s));
  return [...META_SCOPES, ...extra];
}

const callbackUrl = (origin) => `${origin}/api/social/meta/callback`;
const secureFlag = (env) => (env.NODE_ENV === 'production' || env.VERCEL ? '; Secure' : '');

/** GET /api/social/meta/start?slug= → { status, body:{url}, cookie } */
export function handleMetaStart({ user, env = {}, origin, slug = '', randomState }) {
  if (!user) return { status: 401, body: { error: 'not signed in' } };
  if (user.role !== 'owner') return { status: 403, body: { error: 'only the owner can connect Facebook' } };
  if (!env.META_APP_ID || !env.META_APP_SECRET) return { status: 503, body: { error: 'META_APP_ID / META_APP_SECRET are not set on the server' } };
  const s = String(slug || '');
  if (s && !SLUG_RE.test(s)) return { status: 400, body: { error: 'invalid slug' } };
  const state = randomState();
  const params = new URLSearchParams({ client_id: env.META_APP_ID, redirect_uri: callbackUrl(origin), state, response_type: 'code' });
  const url = `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${params}&scope=${metaScopes(env).join(',')}`;
  return {
    status: 200,
    body: { url },
    cookie: `${STATE_COOKIE}=${state}.${s}; Path=${COOKIE_PATH}; HttpOnly; SameSite=Lax; Max-Age=600${secureFlag(env)}`,
  };
}

async function getJson(fetchFn, url, init) {
  const res = await fetchFn(url, init);
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  if (!res.ok || !body || body.error) {
    const e = (body && body.error) || {};
    throw new Error(`Meta ${res.status} error ${e.code ?? ''}`.trim());
  }
  return body;
}

/**
 * GET /api/social/meta/callback → { redirect, clearCookie }.
 * deps: { user, url: URL, cookieHeader, env, fetch, store, encrypt(obj)->string, audit(actor, action, detail) }
 */
export async function handleMetaCallback({ user, url, cookieHeader = '', env = {}, fetch: fetchFn = globalThis.fetch, store, encrypt, audit = async () => {} }) {
  const m = String(cookieHeader).match(new RegExp(`${STATE_COOKIE}=([a-f0-9]{32})\\.([a-z0-9-]{0,60})`));
  const slug = m ? m[2] : '';
  const back = slug ? `/channels/${slug}` : '/channels';
  const clearCookie = `${STATE_COOKIE}=; Path=${COOKIE_PATH}; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag(env)}`;
  const out = (q) => ({ redirect: `${back}?${q}`, clearCookie });
  const state = url.searchParams.get('state') || '';
  if (!user || user.role !== 'owner') return out('facebook=error&reason=session');
  if (!m || !STATE_RE.test(state) || state !== m[1]) return out('facebook=error&reason=state');
  if (url.searchParams.get('error')) return out('facebook=error&reason=declined');
  const code = url.searchParams.get('code');
  if (!code) return out('facebook=error&reason=nocode');
  if (!store) return out('facebook=error&reason=database');

  let pages, granted, me, longToken;
  try {
    const q = (o) => new URLSearchParams(o).toString();
    const short = await getJson(fetchFn, `${GRAPH_BASE}/oauth/access_token?${q({ client_id: env.META_APP_ID, redirect_uri: callbackUrl(url.origin), client_secret: env.META_APP_SECRET, code })}`);
    const long = await getJson(fetchFn, `${GRAPH_BASE}/oauth/access_token?${q({ grant_type: 'fb_exchange_token', client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET, fb_exchange_token: short.access_token })}`);
    longToken = long.access_token;
    const at = encodeURIComponent(longToken);
    me = await getJson(fetchFn, `${GRAPH_BASE}/me?fields=id,name&access_token=${at}`);
    const perms = await getJson(fetchFn, `${GRAPH_BASE}/me/permissions?access_token=${at}`);
    granted = (perms.data || []).filter((p) => p.status === 'granted').map((p) => p.permission);
    // Meta pages /me/accounts (100 per page). Read every page — the owner's
    // login manages 100+ Pages and the channel Pages were not in the first
    // (live 2026-12-19). Bounded, and only Graph URLs are followed.
    let next = `${GRAPH_BASE}/me/accounts?fields=id,name,access_token,tasks,instagram_business_account{id,username}&limit=100&access_token=${at}`;
    pages = [];
    for (let i = 0; next && i < MAX_PAGE_BATCHES; i++) {
      const acc = await getJson(fetchFn, next);
      pages.push(...(acc.data || []).filter((p) => p && p.id && p.access_token));
      next = acc.paging && typeof acc.paging.next === 'string' && acc.paging.next.startsWith('https://graph.facebook.com/') ? acc.paging.next : null;
    }
  } catch {
    return out('facebook=error&reason=exchange');
  }

  let encUser;
  const encPages = new Map();
  try {
    encUser = encrypt({ access_token: longToken, kind: 'user' });
    for (const p of pages) encPages.set(p.id, encrypt({ access_token: p.access_token, kind: 'page' }));
  } catch {
    return out('facebook=error&reason=vault');
  }

  // Only Pages a channel uses get a saved key (least privilege); the rest
  // are counted, not stored. A channel Page this login cannot reach is reported.
  const r = await store.destinationRefs('facebook');
  if (!r.ok) return out('facebook=error&reason=database');
  const wanted = new Set(r.refs);
  const fetched = pages;
  const found = new Set(fetched.map((p) => String(p.id)));
  pages = fetched.filter((p) => wanted.has(String(p.id)));
  const skipped = fetched.length - pages.length;
  const missing = [...wanted].filter((id) => !found.has(id)).length;
  for (const id of [...encPages.keys()]) if (!wanted.has(String(id))) encPages.delete(id);

  const by = user.email || 'owner';
  const u = await store.upsertAccount({ platform: 'facebook', externalId: String(me.id), displayName: me.name || 'Facebook user', accountType: 'user', tokenEnc: encUser, scopes: granted, connectedBy: by });
  if (!u.ok) return out('facebook=error&reason=database');
  let igCount = 0;
  for (const p of pages) {
    const a = await store.upsertAccount({ platform: 'facebook', externalId: String(p.id), displayName: p.name || '', accountType: 'page', tokenEnc: encPages.get(p.id), scopes: granted, connectedBy: by, meta: { tasks: Array.isArray(p.tasks) ? p.tasks : [] } });
    if (!a.ok) return out('facebook=error&reason=database');
    await store.linkDestinations({ platform: 'facebook', accountRef: String(p.id), accountId: a.account.id });
    await store.releaseAuthHolds(a.account.id);
    const ig = p.instagram_business_account;
    if (ig && ig.id) {
      igCount++;
      await store.upsertAccount({ platform: 'instagram', externalId: String(ig.id), handle: ig.username || null, displayName: ig.username ? `@${ig.username}` : '', accountType: 'ig_business', parentAccountId: a.account.id, tokenEnc: null, scopes: granted, connectedBy: by });
    }
  }
  // Remove keys saved earlier for Pages no channel uses (never on an empty answer).
  if (pages.length) await store.pruneUnmappedPages(pages.map((p) => String(p.id)));
  await audit(by, 'social.connect', `facebook: ${pages.length} channel Page(s), ${igCount} Instagram account(s)${skipped ? `, ${skipped} other Page(s) ignored` : ''}${missing ? `, ${missing} channel Page(s) not reachable` : ''}`);
  return out(`facebook=connected&pages=${pages.length}${skipped ? `&skipped=${skipped}` : ''}${missing ? `&missing=${missing}` : ''}`);
}

/** POST /api/social/meta/disconnect → { status, body } */
export async function handleMetaDisconnect({ user, fetch: fetchFn = globalThis.fetch, store, decrypt, audit = async () => {} }) {
  if (!user) return { status: 401, body: { error: 'not signed in' } };
  if (user.role !== 'owner') return { status: 403, body: { error: 'only the owner can disconnect Facebook' } };
  if (!store) return { status: 503, body: { error: 'database unavailable' } };
  let revokedAtMeta = false;
  const list = await store.listAccounts();
  const userRow = list.ok ? (list.accounts || []).find((a) => a.platform === 'facebook' && a.account_type === 'user' && a.status !== 'revoked') : null;
  if (userRow) {
    const t = await store.getAccountToken(userRow.id);
    const tok = t.ok ? decrypt(t.account.token_enc) : null;
    if (tok && tok.access_token) {
      try {
        const res = await fetchFn(`${GRAPH_BASE}/me/permissions?access_token=${encodeURIComponent(tok.access_token)}`, { method: 'DELETE' });
        const body = await res.json().catch(() => null);
        revokedAtMeta = res.ok && !!body && body.success === true;
      } catch { revokedAtMeta = false; }
    }
  }
  const r = await store.revokeMetaAccounts({ reason: 'disconnected by owner' });
  if (!r.ok) return { status: 500, body: { error: redactSecrets(r.error || 'could not disconnect', 120) } };
  for (const id of r.revoked) await store.holdAccountRows(id, 'account_disconnected');
  await audit(user.email || 'owner', 'social.disconnect', `facebook: ${r.revoked.length} account(s) revoked${revokedAtMeta ? '' : ' (Meta revoke not confirmed)'}`);
  return {
    status: 200,
    body: {
      ok: true, revokedAtMeta, accounts: r.revoked.length,
      note: revokedAtMeta ? '' : 'Saved keys were deleted here. Also remove Quarry Studio in Facebook → Settings & privacy → Settings → Business integrations to cut Meta\'s side.',
    },
  };
}
