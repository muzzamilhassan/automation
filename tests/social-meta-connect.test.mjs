// #132 Phase 2 — Studio "Connect Facebook" (spec D1, D2, D12; EARS S2-1..S2-4,
// S2-17, S2-18). QA rows 1, 2, 3, 4, 17, 18.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleMetaStart, handleMetaCallback, handleMetaDisconnect, metaScopes, META_SCOPES } from '../studio/lib/social/meta-connect.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';
import { GRAPH_BASE, GRAPH_VERSION } from '../lib/social/graph-version.mjs';

const ENV = { META_APP_ID: '1146131941522176', META_APP_SECRET: 'app-secret-value-xyz' };
const OWNER = { email: 'owner@x', role: 'owner' };
const ORIGIN = 'https://quarry-studio.vercel.app';
const STATE = 'a'.repeat(32);
const SHORT = 'EAAshortUserToken000000000000000';
const LONG = 'EAAlongUserToken0000000000000000000';
const PAGE_TOK = 'EAApageTokenReliq0000000000000000';
const PAGE = '114550268199751';

function fakeGraph({ failExchange = false, revokeOk = true } = {}) {
  const seen = [];
  const fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    seen.push({ method: init.method || 'GET', url: String(url) });
    const p = u.pathname.replace(`/${GRAPH_VERSION}`, '');
    const q = Object.fromEntries(u.searchParams);
    if (p === '/oauth/access_token' && q.code) {
      if (failExchange) return Response.json({ error: { code: 100, message: `bad code; client_secret=${q.client_secret}` } }, { status: 400 });
      assert.equal(q.client_secret, ENV.META_APP_SECRET);
      assert.equal(q.redirect_uri, `${ORIGIN}/api/social/meta/callback`);
      return Response.json({ access_token: SHORT, token_type: 'bearer', expires_in: 5000 });
    }
    if (p === '/oauth/access_token' && q.grant_type === 'fb_exchange_token') {
      assert.equal(q.fb_exchange_token, SHORT);
      return Response.json({ access_token: LONG, token_type: 'bearer', expires_in: 5_184_000 });
    }
    if (p === '/me' && (init.method || 'GET') === 'GET') return Response.json({ id: '9001', name: 'Owner' });
    if (p === '/me/permissions' && (init.method || 'GET') === 'GET') return Response.json({ data: [{ permission: 'pages_manage_posts', status: 'granted' }, { permission: 'pages_show_list', status: 'granted' }, { permission: 'instagram_basic', status: 'declined' }] });
    if (p === '/me/permissions' && init.method === 'DELETE') return revokeOk ? Response.json({ success: true }) : Response.json({ error: { code: 190, message: 'expired' } }, { status: 400 });
    if (p === '/me/accounts') throw new Error('listing all Pages must not happen (150 unrelated Pages; channel Pages are not in the list)');
    // Live 2026-12-19: channel Pages are only reachable BY ID (they are not in /me/accounts)
    const DIRECT = {
      [PAGE]: { id: PAGE, name: 'Reliq North', access_token: PAGE_TOK, instagram_business_account: { id: '1784', username: 'quotequarry8' } },
      '555': { id: '555', name: 'Unmapped Page', access_token: 'EAAother000000000000000000' },
    };
    if (/^\/\d+$/.test(p) && (init.method || 'GET') === 'GET' && p !== '/me') {
      assert.equal(q.access_token, LONG);
      assert.match(q.fields, /access_token/);
      const hit = DIRECT[p.slice(1)];
      return hit ? Response.json(hit) : Response.json({ error: { code: 100, message: 'Unsupported get request' } }, { status: 400 });
    }
    return Response.json({ error: { message: 'no route ' + p } }, { status: 404 });
  };
  return { fetch, seen };
}

async function storeWithDest() {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  return { db, store };
}
const encrypt = (o) => `enc(${o.access_token.slice(0, 6)})`;

test('S2-1: start → Meta dialog URL with app id, Studio callback, random state, only the configured scopes; state cookie set', () => {
  const r = handleMetaStart({ user: OWNER, env: ENV, origin: ORIGIN, slug: 'quotequarry', randomState: () => STATE });
  assert.equal(r.status, 200);
  const u = new URL(r.body.url);
  assert.equal(`${u.origin}${u.pathname}`, `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`);
  assert.equal(u.searchParams.get('client_id'), ENV.META_APP_ID);
  assert.equal(u.searchParams.get('redirect_uri'), `${ORIGIN}/api/social/meta/callback`);
  assert.equal(u.searchParams.get('state'), STATE);
  assert.equal(u.searchParams.get('response_type'), 'code');
  assert.deepEqual(u.searchParams.get('scope').split(','), META_SCOPES);
  assert.ok(!r.body.url.includes(ENV.META_APP_SECRET));
  assert.match(r.cookie, new RegExp(`^qs_meta_oauth=${STATE}\\.quotequarry; Path=/api/social/meta; HttpOnly; SameSite=Lax; Max-Age=600`));
});

test('S2-1: extra insight scopes only when listed in META_EXTRA_SCOPES (and only known ones)', () => {
  assert.deepEqual(metaScopes({}), META_SCOPES);
  assert.deepEqual(metaScopes({ META_EXTRA_SCOPES: 'read_insights, instagram_manage_insights,business_management' }), [...META_SCOPES, 'read_insights', 'instagram_manage_insights']);
});

test('S2-1: not the owner → 401 / 403, no URL; missing app config → 503', () => {
  assert.equal(handleMetaStart({ user: null, env: ENV, origin: ORIGIN }).status, 401);
  for (const role of ['staff', 'client']) {
    const r = handleMetaStart({ user: { email: 'x', role }, env: ENV, origin: ORIGIN });
    assert.equal(r.status, 403);
    assert.equal(r.body.url, undefined);
  }
  assert.equal(handleMetaStart({ user: OWNER, env: {}, origin: ORIGIN }).status, 503);
  assert.equal(handleMetaStart({ user: OWNER, env: ENV, origin: ORIGIN, slug: '../evil' }).status, 400);
});

const cb = (qs) => new URL(`${ORIGIN}/api/social/meta/callback?${qs}`);
const cookie = `qs_session=s; qs_meta_oauth=${STATE}.quotequarry`;

test('S2-2: state mismatch, no cookie, or not signed in as owner → nothing exchanged, "start again" redirect', async () => {
  for (const [user, ck, qs] of [
    [OWNER, cookie, `code=abc&state=${'b'.repeat(32)}`],
    [OWNER, 'qs_session=s', `code=abc&state=${STATE}`],
    [null, cookie, `code=abc&state=${STATE}`],
    [{ email: 's', role: 'staff' }, cookie, `code=abc&state=${STATE}`],
  ]) {
    const g = fakeGraph();
    const { store } = await storeWithDest();
    const r = await handleMetaCallback({ user, url: cb(qs), cookieHeader: ck, env: ENV, fetch: g.fetch, store, encrypt, audit: async () => {} });
    assert.equal(g.seen.length, 0, 'no Meta call');
    assert.match(r.redirect, /facebook=error/);
    assert.match(r.redirect, /reason=(state|session)/);
  }
});

test('S2-2: the owner declined on Meta → error redirect, nothing exchanged', async () => {
  const g = fakeGraph();
  const { store } = await storeWithDest();
  const r = await handleMetaCallback({ user: OWNER, url: cb(`error=access_denied&state=${STATE}`), cookieHeader: cookie, env: ENV, fetch: g.fetch, store, encrypt, audit: async () => {} });
  assert.equal(g.seen.length, 0);
  assert.equal(r.redirect, '/channels/quotequarry?facebook=error&reason=declined');
});

test('S2-3: a good callback looks up each CHANNEL Page by id, stores only those (encrypted) + their Instagram + the user key, links the channel, audits, returns no token', async () => {
  const g = fakeGraph();
  const { db, store } = await storeWithDest();
  const audits = [];
  const r = await handleMetaCallback({ user: OWNER, url: cb(`code=abc&state=${STATE}`), cookieHeader: cookie, env: ENV, fetch: g.fetch, store, encrypt, audit: async (a, b, c) => audits.push([a, b, c]) });
  assert.equal(r.redirect, '/channels/quotequarry?facebook=connected&pages=1');
  assert.match(r.clearCookie, /^qs_meta_oauth=; Path=\/api\/social\/meta; .*Max-Age=0/);
  const accs = db.tables.social_accounts;
  const page = accs.find((a) => a.external_id === PAGE);
  assert.equal(page.platform, 'facebook');
  assert.equal(page.account_type, 'page');
  assert.equal(page.token_enc, 'enc(EAApag)');
  assert.deepEqual(page.scopes, ['pages_manage_posts', 'pages_show_list'], 'granted only');
  assert.ok(!accs.some((a) => a.external_id === '555' || a.external_id === '9999'), 'a Page no channel uses (and its Instagram) is not stored');
  assert.equal(accs.filter((a) => a.account_type === 'page').length, 1);
  const ig = accs.find((a) => a.platform === 'instagram');
  assert.equal(ig.handle, 'quotequarry8');
  assert.equal(ig.parent_account_id, page.id);
  assert.equal(ig.token_enc, null, 'Instagram posts with the Page token; no separate secret');
  const userRow = accs.find((a) => a.account_type === 'user');
  assert.equal(userRow.token_enc, 'enc(EAAlon)');
  assert.equal(db.tables.channel_destinations[0].social_account_id, page.id);
  assert.deepEqual(audits.map((a) => a[1]), ['social.connect']);
  assert.equal(audits[0][0], 'owner@x');
  const text = JSON.stringify(r) + JSON.stringify(audits);
  for (const s of [SHORT, LONG, PAGE_TOK, ENV.META_APP_SECRET]) assert.ok(!text.includes(s));
});

test('S2-3: connecting twice updates rows, never duplicates; held auth rows go back to the queue', async () => {
  const { db, store } = await storeWithDest();
  const go = () => handleMetaCallback({ user: OWNER, url: cb(`code=abc&state=${STATE}`), cookieHeader: cookie, env: ENV, fetch: fakeGraph().fetch, store, encrypt, audit: async () => {} });
  await go();
  const n = db.tables.social_accounts.length;
  const pageId = db.tables.social_accounts.find((a) => a.external_id === PAGE).id;
  await store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE, sourceKind: 'clip', sourceVideoId: 'v', socialAccountId: pageId, options: { shadow: false } });
  await store.holdAccountRows(pageId, 'auth');
  await go();
  assert.equal(db.tables.social_accounts.length, n);
  assert.equal(db.tables.publications[0].status, 'queued');
});

test('S2-17: a failed exchange redirects with a reason and never echoes the secret or Meta\'s body', async () => {
  const { store } = await storeWithDest();
  const r = await handleMetaCallback({ user: OWNER, url: cb(`code=abc&state=${STATE}`), cookieHeader: cookie, env: ENV, fetch: fakeGraph({ failExchange: true }).fetch, store, encrypt, audit: async () => {} });
  assert.equal(r.redirect, '/channels/quotequarry?facebook=error&reason=exchange');
  assert.ok(!JSON.stringify(r).includes(ENV.META_APP_SECRET));
});

test('S2-3: vault unavailable (no MASTER_KEY) → error redirect, no account rows', async () => {
  const { db, store } = await storeWithDest();
  const r = await handleMetaCallback({ user: OWNER, url: cb(`code=abc&state=${STATE}`), cookieHeader: cookie, env: ENV, fetch: fakeGraph().fetch, store, encrypt: () => { throw new Error('MASTER_KEY is not set'); }, audit: async () => {} });
  assert.equal(r.redirect, '/channels/quotequarry?facebook=error&reason=vault');
  assert.equal(db.tables.social_accounts.length, 0);
});

test('S2-4: disconnect → Meta revoke with the user key, every Meta token wiped, queued rows held, audited', async () => {
  const { db, store } = await storeWithDest();
  await handleMetaCallback({ user: OWNER, url: cb(`code=abc&state=${STATE}`), cookieHeader: cookie, env: ENV, fetch: fakeGraph().fetch, store, encrypt, audit: async () => {} });
  const pageId = db.tables.social_accounts.find((a) => a.external_id === PAGE).id;
  await store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE, sourceKind: 'clip', sourceVideoId: 'v', socialAccountId: pageId, options: { shadow: false } });
  const g = fakeGraph();
  const audits = [];
  const r = await handleMetaDisconnect({ user: OWNER, fetch: g.fetch, store, decrypt: (e) => (e === 'enc(EAAlon)' ? { access_token: LONG } : null), audit: async (a, b) => audits.push(b) });
  assert.equal(r.status, 200);
  assert.equal(r.body.revokedAtMeta, true);
  const del = g.seen.find((s) => s.method === 'DELETE');
  assert.ok(del && del.url.startsWith(`${GRAPH_BASE}/me/permissions`));
  for (const a of db.tables.social_accounts) { assert.equal(a.status, 'revoked'); assert.equal(a.token_enc, null); }
  assert.equal(db.tables.publications[0].status, 'held');
  assert.equal(db.tables.publications[0].last_error_class, 'account_disconnected');
  assert.deepEqual(audits, ['social.disconnect']);
});

test('S2-4: Meta revoke fails (expired user key) → still wiped locally, and the owner is told to remove the app on Facebook', async () => {
  const { db, store } = await storeWithDest();
  await handleMetaCallback({ user: OWNER, url: cb(`code=abc&state=${STATE}`), cookieHeader: cookie, env: ENV, fetch: fakeGraph().fetch, store, encrypt, audit: async () => {} });
  const r = await handleMetaDisconnect({ user: OWNER, fetch: fakeGraph({ revokeOk: false }).fetch, store, decrypt: () => ({ access_token: LONG }), audit: async () => {} });
  assert.equal(r.body.revokedAtMeta, false);
  assert.match(r.body.note, /Business integrations/);
  assert.ok(db.tables.social_accounts.every((a) => a.token_enc === null));
});

test('S2-18: disconnect is owner-only', async () => {
  const { store } = await storeWithDest();
  assert.equal((await handleMetaDisconnect({ user: null, store })).status, 401);
  assert.equal((await handleMetaDisconnect({ user: { email: 's', role: 'staff' }, store })).status, 403);
});

test('S2-18: route-roles — connect/disconnect and the Page switch are owner-only at the front door; publications stay open to signed-in roles (the route checks)', async () => {
  const { allowedRoles } = await import('../studio/lib/route-roles.js');
  for (const p of ['/api/social/meta/start', '/api/social/meta/callback', '/api/social/meta/disconnect', '/api/social/destinations']) {
    assert.deepEqual(allowedRoles(p), ['owner'], p);
  }
  assert.equal(allowedRoles('/api/social/publications'), null);
});

test('S2-2 (review #6): the Meta callback passes the proxy so a missing session gets "start again", not raw JSON; start/disconnect stay gated', async () => {
  const { isPublicPath } = await import('../studio/lib/public-paths.js');
  assert.equal(isPublicPath('/api/social/meta/callback'), true);
  assert.equal(isPublicPath('/api/social/meta/start'), false);
  assert.equal(isPublicPath('/api/social/meta/disconnect'), false);
  assert.equal(isPublicPath('/api/social/destinations'), false);
});

test('connect fix: Page keys saved earlier for Pages no channel uses are deleted (with their Instagram rows); channel Pages stay', async () => {
  const { db, store } = await storeWithDest();
  const old = await store.upsertAccount({ platform: 'facebook', externalId: '777', accountType: 'page', displayName: 'Old unmapped', tokenEnc: 'enc-old' });
  await store.upsertAccount({ platform: 'instagram', externalId: '7771', accountType: 'ig_business', parentAccountId: old.account.id });
  const r = await handleMetaCallback({ user: OWNER, url: cb(`code=abc&state=${STATE}`), cookieHeader: cookie, env: ENV, fetch: fakeGraph().fetch, store, encrypt, audit: async () => {} });
  assert.match(r.redirect, /facebook=connected&pages=1/);
  const ids = db.tables.social_accounts.map((a) => a.external_id).sort();
  assert.deepEqual(ids, ['1784', '9001', PAGE].sort());
});

test('connect fix: a channel Page this Facebook login cannot reach is reported (missing=N)', async () => {
  const { store } = await storeWithDest();
  await store.seedDestination({ channelSlug: 'money-rulebook', platform: 'facebook', accountRef: '1077306835630491' });
  const r = await handleMetaCallback({ user: OWNER, url: cb(`code=abc&state=${STATE}`), cookieHeader: cookie, env: ENV, fetch: fakeGraph().fetch, store, encrypt, audit: async () => {} });
  assert.equal(r.redirect, '/channels/quotequarry?facebook=connected&pages=1&missing=1');
});

test('connect fix: Pages no channel uses are never fetched (no listing of all Pages)', async () => {
  const { store } = await storeWithDest();
  const g = fakeGraph();
  const r = await handleMetaCallback({ user: OWNER, url: cb(`code=abc&state=${STATE}`), cookieHeader: cookie, env: ENV, fetch: g.fetch, store, encrypt, audit: async () => {} });
  assert.equal(r.redirect, '/channels/quotequarry?facebook=connected&pages=1');
  assert.ok(!g.seen.some((x) => /\/555\?/.test(x.url) || /\/me\/accounts/.test(x.url)));
});

test('connect fix: no channel Page reachable → nothing pruned, missing reported', async () => {
  const db = makeSocialFakeDb();
  const store = makeSocialStore({ dbClient: db.client, warn: () => {} });
  await store.seedDestination({ channelSlug: 'money-rulebook', platform: 'facebook', accountRef: '1077306835630491' });
  await store.upsertAccount({ platform: 'facebook', externalId: '777', accountType: 'page', tokenEnc: 'e' });
  const r = await handleMetaCallback({ user: OWNER, url: cb(`code=abc&state=${STATE}`), cookieHeader: `qs_meta_oauth=${STATE}.money-rulebook`, env: ENV, fetch: fakeGraph().fetch, store, encrypt, audit: async () => {} });
  assert.equal(r.redirect, '/channels/money-rulebook?facebook=connected&pages=0&missing=1');
  assert.ok(db.tables.social_accounts.some((a) => a.external_id === '777'), 'an empty result never prunes');
});

// #132 Phase 3 (spec D2; EARS S3-1) — QA row 1.
const igConnect = (store) => handleMetaCallback({ user: OWNER, url: cb(`code=abc&state=${STATE}`), cookieHeader: cookie, env: ENV, fetch: fakeGraph().fetch, store, encrypt, audit: async () => {} });

test('S3-1: connect keeps one disabled instagram destination for a channel whose Page has an Instagram account; reconnecting never duplicates it or switches it', async () => {
  const { db, store } = await storeWithDest();
  await igConnect(store);
  let ig = db.tables.channel_destinations.filter((d) => d.platform === 'instagram');
  assert.equal(ig.length, 1);
  const igRow = db.tables.social_accounts.find((a) => a.platform === 'instagram');
  assert.deepEqual({ slug: ig[0].channel_slug, ref: ig[0].account_ref, acc: ig[0].social_account_id, on: ig[0].enabled }, { slug: 'quotequarry', ref: '1784', acc: igRow.id, on: false });
  await store.setDestinationEnabled({ channelSlug: 'quotequarry', platform: 'instagram', enabled: true });
  await igConnect(store);
  ig = db.tables.channel_destinations.filter((d) => d.platform === 'instagram');
  assert.equal(ig.length, 1);
  assert.equal(ig[0].enabled, true, 'a reconnect keeps the owner\'s switch');
});

test('S3-9: a reconnect puts Instagram rows held for auth back in the queue (same as the Page\'s)', async () => {
  const { db, store } = await storeWithDest();
  await igConnect(store);
  const igId = db.tables.social_accounts.find((a) => a.platform === 'instagram').id;
  await store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'instagram', accountRef: '1784', sourceKind: 'clip', sourceVideoId: 'v', socialAccountId: igId, options: { shadow: false } });
  await store.setAccountStatus(igId, { status: 'needs_relogin' });
  await store.holdAccountRows(igId, 'auth');
  await igConnect(store);
  assert.equal(db.tables.publications[0].status, 'queued');
  assert.equal(db.tables.social_accounts.find((a) => a.id === igId).status, 'connected');
});
