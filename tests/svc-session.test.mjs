// Public service S1 — creator identity (spec 2026-12-23, D3; SVC-5, SVC-7,
// SVC-8, SVC-9, SVC-10). The qs_svc cookie, the creators/sessions store and
// the separate creator Google sign-in, all with injected fakes (no network,
// no database). The real SQL ran once against Neon in a rolled-back
// transaction (docs/qa/svc-s1-qa.md).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

process.env.MASTER_KEY = 'master-key-for-tests';
process.env.STUDIO_PASSWORD = 'panel-password-for-tests';

const sess = await import('../studio/lib/svc/svc-session.mjs');
const { makeSvcStore } = await import('../studio/lib/svc/svc-store.mjs');
const auth = await import('../studio/lib/svc/svc-auth.mjs');
const panel = await import('../studio/lib/session.js');

const CID = '6f1d2c3b-4a5e-4f60-8a7b-9c0d1e2f3a4b';
const DAY = 86400000;

// ---------------------------------------------------------------- cookie
test('D3: qs_svc round-trips its claims and is hex(json).hmac', async () => {
  const t = sess.newSvcToken();
  assert.match(t, /^[0-9a-f]{64}$/);
  const x = Date.now() + DAY;
  const v = await sess.signSvcCookie({ t, c: CID, x });
  assert.match(v, /^[0-9a-f]+\.[0-9a-f]{64}$/);
  assert.deepEqual(await sess.parseSvcCookie(v), { t, c: CID, x });
});

test('D3: expired, tampered or malformed qs_svc → null', async () => {
  const t = sess.newSvcToken();
  const good = await sess.signSvcCookie({ t, c: CID, x: Date.now() + DAY });
  assert.equal(await sess.parseSvcCookie(await sess.signSvcCookie({ t, c: CID, x: Date.now() - 1 })), null);
  const [body, mac] = good.split('.');
  const other = body.replace(/^7b/, '7c');
  for (const v of [`${other}.${mac}`, `${body}.${'0'.repeat(64)}`, `${body}`, '', null, 'zz.zz', `${body}.${mac}x`]) {
    assert.equal(await sess.parseSvcCookie(v), null, String(v).slice(0, 30));
  }
  await assert.rejects(sess.signSvcCookie({ t: 'short', c: CID, x: 1 }));
  await assert.rejects(sess.signSvcCookie({ t, c: 'not-a-uuid', x: 1 }));
});

test('D3: the zones never accept each other\'s cookie, even if MASTER_KEY equals STUDIO_PASSWORD', async () => {
  const saved = process.env.MASTER_KEY;
  process.env.MASTER_KEY = process.env.STUDIO_PASSWORD;
  try {
    const t = sess.newSvcToken();
    const x = Date.now() + DAY;
    const svc = await sess.signSvcCookie({ t, c: CID, x });
    const pnl = await panel.signSessionCookie({ t, e: 'owner@example.com', r: 'owner', n: 'O', x });
    assert.equal(await panel.parseSessionCookie(svc), null, 'a creator cookie is not a panel session');
    assert.equal(await sess.parseSvcCookie(pnl), null, 'a panel cookie is not a creator session');
  } finally {
    process.env.MASTER_KEY = saved;
  }
});

test('D3/SVC-5: no MASTER_KEY → cannot sign, every parse is null (fail closed)', async () => {
  const t = sess.newSvcToken();
  const v = await sess.signSvcCookie({ t, c: CID, x: Date.now() + DAY });
  const saved = process.env.MASTER_KEY;
  delete process.env.MASTER_KEY;
  try {
    assert.equal(await sess.parseSvcCookie(v), null);
    await assert.rejects(sess.signSvcCookie({ t, c: CID, x: Date.now() + DAY }), /MASTER_KEY/);
  } finally {
    process.env.MASTER_KEY = saved;
  }
});

test('D3: cookie flags are HttpOnly; Secure; SameSite=Lax; Path=/ for 30 days', () => {
  assert.equal(sess.svcCookieHeader('v'), 'qs_svc=v; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000');
  assert.equal(sess.clearSvcCookieHeader(), 'qs_svc=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
  assert.equal(sess.readCookie('a=1; qs_svc=abc.def; qs_session=zz', 'qs_svc'), 'abc.def');
  assert.equal(sess.readCookie('xqs_svc=1', 'qs_svc'), '');
});

// ---------------------------------------------------------------- store (scripted db)
function scriptedDb(handler) {
  const calls = [];
  const fn = async (sql, params) => {
    calls.push({ sql, params });
    if (/^\s*CREATE /.test(sql)) return [];
    return handler(sql, params) ?? [];
  };
  fn.calls = calls;
  return fn;
}

test('store: DDL is additive only (CREATE … IF NOT EXISTS) and runs once', async () => {
  const db = scriptedDb(() => []);
  const store = makeSvcStore({ dbClient: db, warn: () => {} });
  await store.getCreator(CID);
  await store.getCreator(CID);
  const ddl = db.calls.filter((c) => /^\s*CREATE /.test(c.sql));
  assert.equal(ddl.length, 4);
  for (const c of ddl) assert.match(c.sql, /^\s*CREATE (UNIQUE )?(TABLE|INDEX) IF NOT EXISTS /);
  const src = fs.readFileSync('studio/lib/svc/svc-store.mjs', 'utf8');
  assert.doesNotMatch(src, /\b(DROP|TRUNCATE|ALTER TABLE \w+ DROP)\b/);
});

test('store: never throws — a dead database degrades to { ok:false } with no email in the warning', async () => {
  const warns = [];
  const store = makeSvcStore({ dbClient: async () => { throw new Error('connect ECONNREFUSED for someone@example.com'); }, warn: (m) => warns.push(m) });
  for (const r of [
    await store.getCreator(CID), await store.creatorByGoogleSub('sub'), await store.sessionByTokenHash('a'.repeat(64)),
    await store.createOrGetCreator({ email: 'a@b.c', googleSub: 's' }), await store.revokeCreatorSessions(CID),
    await store.createSession({ creatorId: CID, tokenHash: 'a'.repeat(64), expiresAt: new Date() }),
    await store.revokeSession('a'.repeat(64)), await store.setCreatorStatus(CID, 'suspended', 'owner'),
  ]) {
    assert.equal(r.ok, false);
  }
  assert.equal(warns.length, 1, 'one warning per error class');
  assert.doesNotMatch(warns.join(' '), /@/);
});

test('SVC-7/SVC-8: createOrGetCreator decides status inside one INSERT … ON CONFLICT (google_sub)', async () => {
  const db = scriptedDb((sql) => (/INSERT INTO svc_creators/.test(sql)
    ? [{ id: CID, email: 'a@b.c', name: 'A', status: 'waitlisted', is_operator: false, tos_version: 'v1', created: true }] : []));
  const store = makeSvcStore({ dbClient: db, warn: () => {} });
  const r = await store.createOrGetCreator({ email: 'A@B.C', googleSub: 'g-1', name: 'A', isOperatorEmail: false, maxCreators: 50, open: false, tosVersion: 'v1' });
  assert.equal(r.ok, true);
  assert.equal(r.created, true);
  assert.equal(r.creator.status, 'waitlisted');
  const ins = db.calls.find((c) => /INSERT INTO svc_creators/.test(c.sql));
  assert.match(ins.sql, /ON CONFLICT \(google_sub\) DO UPDATE/);
  assert.match(ins.sql, /WHEN \$5::boolean THEN 'active'/, 'the operator is always active');
  assert.match(ins.sql, /WHEN NOT \$6::boolean THEN 'waitlisted'/, 'closed sign-up → waitlisted');
  assert.match(ins.sql, /count\(\*\) FROM svc_creators WHERE status = 'active'\) >= \$7::int THEN 'waitlisted'/, 'cap → waitlisted');
  assert.deepEqual(ins.params.slice(1), ['a@b.c', 'g-1', 'A', false, false, 50, 'v1'], 'email lower-cased, legal version recorded');
});

test('SVC-4: session and creator lookups are keyed by the given hash / id only', async () => {
  const db = scriptedDb(() => []);
  const store = makeSvcStore({ dbClient: db, warn: () => {} });
  await store.sessionByTokenHash('b'.repeat(64));
  await store.revokeCreatorSessions(CID);
  const q = db.calls.filter((c) => !/^\s*CREATE /.test(c.sql));
  assert.match(q[0].sql, /WHERE s\.token_hash = \$1/);
  assert.deepEqual(q[0].params, ['b'.repeat(64)]);
  assert.match(q[1].sql, /WHERE creator_id = \$1 AND revoked = false/);
  assert.deepEqual(q[1].params, [CID]);
  // malformed input never reaches SQL
  const n = db.calls.length;
  assert.deepEqual(await store.sessionByTokenHash("x' OR 1=1 --"), { ok: true, session: null });
  assert.deepEqual(await store.getCreator('nope'), { ok: true, creator: null });
  assert.equal(db.calls.length, n);
});

// ---------------------------------------------------------------- auth (in-memory store)
function memStore({ down = false } = {}) {
  const creators = new Map();
  const sessions = new Map();
  let nextId = 1;
  const fail = async () => ({ ok: false, error: 'connection' });
  if (down) {
    return { creatorByGoogleSub: fail, createOrGetCreator: fail, getCreator: fail, createSession: fail, sessionByTokenHash: fail,
      touchSession: fail, revokeSession: fail, revokeCreatorSessions: fail, creators, sessions };
  }
  const uuid = () => `00000000-0000-4000-8000-${String(nextId++).padStart(12, '0')}`;
  return {
    creators, sessions,
    async creatorByGoogleSub(sub) { return { ok: true, creator: [...creators.values()].find((c) => c.sub === sub) || null }; },
    async createOrGetCreator({ email, googleSub, name, isOperatorEmail, maxCreators, open, tosVersion }) {
      const found = [...creators.values()].find((c) => c.sub === googleSub);
      if (found) { if (tosVersion) found.tosVersion = tosVersion; return { ok: true, creator: found, created: false }; }
      const active = [...creators.values()].filter((c) => c.status === 'active').length;
      const status = isOperatorEmail ? 'active' : !open ? 'waitlisted' : active >= maxCreators ? 'waitlisted' : 'active';
      const c = { id: uuid(), sub: googleSub, email, name, status, isOperator: !!isOperatorEmail, tosVersion };
      creators.set(c.id, c);
      return { ok: true, creator: c, created: true };
    },
    async getCreator(id) { return { ok: true, creator: creators.get(id) || null }; },
    async createSession({ creatorId, tokenHash, expiresAt }) {
      sessions.set(tokenHash, { id: sessions.size + 1, creatorId, expiresAt, revoked: false });
      return { ok: true, id: sessions.size };
    },
    async sessionByTokenHash(h) {
      const s = sessions.get(h);
      return { ok: true, session: s ? { ...s, creator: creators.get(s.creatorId) } : null };
    },
    async touchSession() { return { ok: true }; },
    async revokeSession(h) { const s = sessions.get(h); if (s) s.revoked = true; return { ok: true, revoked: s ? 1 : 0 }; },
    async revokeCreatorSessions(id) { let n = 0; for (const s of sessions.values()) if (s.creatorId === id && !s.revoked) { s.revoked = true; n++; } return { ok: true, revoked: n }; },
  };
}

const ORIGIN = 'https://quarry-studio.vercel.app';
const LEGAL = '2026-12-23';
const ENV = (extra = {}) => ({ YOUTUBE_CLIENT_ID: 'cid.apps.googleusercontent.com', YOUTUBE_CLIENT_SECRET: 'sec', SVC_IP_SALT: 'salt', ...extra });

function fakeGoogle({ email = 'Maker@Example.com', sub = 'g-sub-1', verified = true, aud = 'cid.apps.googleusercontent.com', idToken = 'idtok' } = {}) {
  const calls = [];
  const fetchImpl = async (u, init) => {
    calls.push({ url: String(u), init });
    if (String(u) === 'https://oauth2.googleapis.com/token') return Response.json(idToken ? { id_token: idToken } : { error: 'invalid_grant' });
    if (String(u).startsWith('https://oauth2.googleapis.com/tokeninfo')) {
      return Response.json({ aud, iss: 'https://accounts.google.com', email, email_verified: verified ? 'true' : 'false', sub, name: 'Maker' });
    }
    throw new Error(`unexpected fetch ${u}`);
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

function startFlow(env = ENV(), next = '/app/compose/abc') {
  const r = auth.googleStart({ url: `${ORIGIN}/api/svc/auth/google/start?accept=${LEGAL}&next=${encodeURIComponent(next)}`, env, legalVersion: LEGAL });
  const state = new URL(r.body.url).searchParams.get('state');
  const cookie = r.setCookie.split(';')[0];
  return { r, state, cookie };
}

const allowAll = async () => ({ ok: true });
const getSet = (out, name) => out.setCookies.find((c) => c.startsWith(`${name}=`));

test('D3: creator Google start asks for openid email profile only, its own redirect URI and state cookie', () => {
  const { r, state } = startFlow();
  assert.equal(r.status, 200);
  const u = new URL(r.body.url);
  assert.equal(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(u.searchParams.get('scope'), 'openid email profile');
  assert.equal(u.searchParams.get('redirect_uri'), `${ORIGIN}/api/svc/auth/google/callback`);
  assert.match(state, /^[0-9a-f]{32}$/);
  assert.match(r.setCookie, /^qs_svc_gstate=[A-Za-z0-9_-]+; Path=\/api\/svc\/auth\/google; HttpOnly; Secure; SameSite=Lax; Max-Age=600$/);
  assert.doesNotMatch(r.setCookie, /qs_gstate=/, 'never the panel state cookie');
});

test('D3: start refuses without accepting the current legal version, or without a Google client', () => {
  assert.equal(auth.googleStart({ url: `${ORIGIN}/api/svc/auth/google/start`, env: ENV(), legalVersion: LEGAL }).status, 422);
  assert.equal(auth.googleStart({ url: `${ORIGIN}/api/svc/auth/google/start?accept=old`, env: ENV(), legalVersion: LEGAL }).status, 422);
  assert.equal(auth.googleStart({ url: `${ORIGIN}/api/svc/auth/google/start?accept=${LEGAL}`, env: {}, legalVersion: LEGAL }).status, 503);
});

test('D3: a missing or mismatched state exchanges nothing (google_expired)', async () => {
  const { state, cookie } = startFlow();
  for (const [q, c] of [[`code=c&state=${'0'.repeat(32)}`, cookie], [`code=c&state=${state}`, ''], [`state=${state}`, cookie], [`code=c&state=${state}`, 'qs_gstate=' + state]]) {
    const g = fakeGoogle();
    const out = await auth.completeGoogleSignIn({ url: `${ORIGIN}/api/svc/auth/google/callback?${q}`, cookieHeader: c }, { store: memStore(), fetchImpl: g, allowFn: allowAll, env: ENV({ SVC_OPEN: 'on' }), legalVersion: LEGAL, log: () => {} });
    assert.equal(out.location, `${ORIGIN}/app/sign-in?error=google_expired`, q);
    assert.equal(g.calls.length, 0, 'no call to Google');
    assert.equal(getSet(out, 'qs_svc'), undefined);
  }
});

async function signIn({ store = memStore(), env = ENV({ SVC_OPEN: 'on' }), google = fakeGoogle(), allowFn = allowAll, ip = '203.0.113.9', next = '/app' } = {}) {
  const { state, cookie } = startFlow(env, next);
  const out = await auth.completeGoogleSignIn(
    { url: `${ORIGIN}/api/svc/auth/google/callback?code=abc&state=${state}`, cookieHeader: `${cookie}; qs_session=panel`, ip, userAgent: 'UA' },
    { store, fetchImpl: google, allowFn, env, legalVersion: LEGAL, log: () => {} },
  );
  return { out, store, google };
}

test('SVC-7: a verified Google user\'s first sign-in creates ONE creator with the legal version; the second reuses it', async () => {
  const store = memStore();
  const a = await signIn({ store, next: '/app/compose/abc' });
  assert.equal(a.out.location, `${ORIGIN}/app/compose/abc`);
  assert.equal(store.creators.size, 1);
  const c = [...store.creators.values()][0];
  assert.equal(c.email, 'maker@example.com');
  assert.equal(c.tosVersion, LEGAL);
  assert.equal(c.status, 'active');
  const set = getSet(a.out, 'qs_svc');
  assert.match(set, /; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000$/);
  const claims = await sess.parseSvcCookie(set.split(';')[0].slice('qs_svc='.length));
  assert.equal(claims.c, c.id);
  assert.ok(store.sessions.has(await sess.hashSvcToken(claims.t)), 'only the token hash is stored');
  assert.ok(![...store.sessions.keys()].includes(claims.t));
  assert.match(getSet(a.out, 'qs_svc_gstate'), /Max-Age=0/, 'state cookie cleared');
  const b = await signIn({ store });
  assert.equal(store.creators.size, 1, 'reused');
  assert.equal(b.out.location, `${ORIGIN}/app`);
  // exchange used the creator callback and the code
  const tokenCall = a.google.calls.find((x) => x.url === 'https://oauth2.googleapis.com/token');
  assert.equal(tokenCall.init.body.get('redirect_uri'), `${ORIGIN}/api/svc/auth/google/callback`);
});

test('D3: an unverified email or a token for another client is refused (google_failed), nothing saved', async () => {
  for (const google of [fakeGoogle({ verified: false }), fakeGoogle({ aud: 'someone-else' }), fakeGoogle({ idToken: null })]) {
    const { out, store } = await signIn({ google });
    assert.equal(out.location, `${ORIGIN}/app/sign-in?error=google_failed`);
    assert.equal(store.creators.size, 0);
  }
});

test('SVC-8: with SVC_OPEN unset/off a new creator is waitlisted; at the cap too; the operator is always active', async () => {
  const closed = await signIn({ env: ENV() });
  assert.equal(closed.out.location, `${ORIGIN}/app?waitlisted=1`);
  assert.equal([...closed.store.creators.values()][0].status, 'waitlisted');

  const store = memStore();
  await signIn({ store, env: ENV({ SVC_OPEN: 'on', SVC_MAX_CREATORS: '1' }), google: fakeGoogle({ sub: 's1', email: 'one@x.io' }) });
  const second = await signIn({ store, env: ENV({ SVC_OPEN: 'on', SVC_MAX_CREATORS: '1' }), google: fakeGoogle({ sub: 's2', email: 'two@x.io' }) });
  assert.equal(second.out.location, `${ORIGIN}/app?waitlisted=1`);

  const op = await signIn({ env: ENV({ SVC_OPERATOR_EMAIL: 'Owner@X.io' }), google: fakeGoogle({ email: 'owner@x.io' }) });
  const oc = [...op.store.creators.values()][0];
  assert.equal(oc.status, 'active');
  assert.equal(oc.isOperator, true);
});

test('SVC-9: a new sign-up over the per-IP-hash limit is refused (signup_limited); returning creators are not throttled', async () => {
  const keys = [];
  const deny = async (spec) => { keys.push(spec); return { ok: false }; };
  const { out, store } = await signIn({ allowFn: deny });
  assert.equal(out.location, `${ORIGIN}/app/sign-in?error=signup_limited`);
  assert.equal(store.creators.size, 0);
  assert.equal(keys[0].bucket, 'svc-signup');
  assert.equal(keys[0].limit, 5);
  assert.equal(keys[0].windowSec, 3600);
  assert.match(keys[0].key, /^[0-9a-f]{64}$/, 'the IP is hashed, never stored raw');
  assert.notEqual(keys[0].key, '203.0.113.9');
  const s2 = memStore();
  await signIn({ store: s2 });
  const again = await signIn({ store: s2, allowFn: deny });
  assert.equal(again.out.location, `${ORIGIN}/app`, 'returning creator skips the sign-up throttle');
});

test('SVC-5: database down during sign-in → no cookie (unavailable)', async () => {
  const { out } = await signIn({ store: memStore({ down: true }) });
  assert.equal(out.location, `${ORIGIN}/app/sign-in?error=unavailable`);
  assert.equal(getSet(out, 'qs_svc'), undefined);
});

// ---------------------------------------------------------------- requireCreator
async function cookieFor(store, status = 'active') {
  const { out } = await signIn({ store });
  const c = [...store.creators.values()].at(-1);
  c.status = status;
  return getSet(out, 'qs_svc').split(';')[0];
}
const req = (cookie) => new Request(`${ORIGIN}/api/svc/me`, { headers: cookie ? { cookie } : {} });

test('SVC-5: creator authentication fails closed when the database is unreachable (503, never a creator)', async () => {
  const store = memStore();
  const cookie = await cookieFor(store);
  const down = memStore({ down: true });
  assert.equal(await auth.getCreator(req(cookie), { store: down }), null);
  const r = await auth.requireCreator(req(cookie), {}, { store: down });
  assert.equal(r.error.status, 503);
  assert.equal(r.creator, undefined);
});

test('D3: requireCreator — active passes; waitlisted only where allowed; suspended 403; no/forged cookie 401', async () => {
  const store = memStore();
  const active = await cookieFor(store, 'active');
  assert.equal((await auth.requireCreator(req(active), {}, { store })).creator.status, 'active');
  const wl = await cookieFor(store, 'waitlisted');
  assert.equal((await auth.requireCreator(req(wl), {}, { store })).error.status, 403);
  assert.equal((await auth.requireCreator(req(wl), { allowWaitlisted: true }, { store })).creator.status, 'waitlisted');
  const sus = await cookieFor(store, 'suspended');
  const r = await auth.requireCreator(req(sus), { allowWaitlisted: true }, { store });
  assert.equal(r.error.status, 403);
  assert.deepEqual(await r.error.json(), { error: 'account suspended' });
  const del = await cookieFor(store, 'deleting');
  assert.equal((await auth.requireCreator(req(del), { allowWaitlisted: true }, { store })).error.status, 401);
  assert.equal((await auth.requireCreator(req(''), {}, { store })).error.status, 401);
  assert.equal((await auth.requireCreator(req('qs_session=whatever'), {}, { store })).error.status, 401, 'a panel cookie is not a creator');
});

test('SVC-4: the creator comes from the session row, and a cookie whose creator differs from its session is refused', async () => {
  const store = memStore();
  const cookie = await cookieFor(store);
  const claims = await sess.parseSvcCookie(cookie.slice('qs_svc='.length));
  // a validly signed cookie naming ANOTHER creator but carrying this token
  const forged = await sess.signSvcCookie({ t: claims.t, c: '00000000-0000-4000-8000-000000000099', x: claims.x });
  assert.equal(await auth.getCreator(req(`qs_svc=${forged}`), { store }), null);
  const me = await auth.getCreator(new Request(`${ORIGIN}/api/svc/me?creator=someone-else`, { headers: { cookie } }), { store });
  assert.equal(me.id, claims.c);
});

test('SVC-10: a revoked session (logout) is unauthenticated on the very next request', async () => {
  const store = memStore();
  const cookie = await cookieFor(store);
  assert.ok(await auth.getCreator(req(cookie), { store }));
  const claims = await sess.parseSvcCookie(cookie.slice('qs_svc='.length));
  await store.revokeSession(await sess.hashSvcToken(claims.t));
  assert.equal(await auth.getCreator(req(cookie), { store }), null);
  const c2 = await cookieFor(store);
  await store.revokeCreatorSessions((await sess.parseSvcCookie(c2.slice(7))).c);
  assert.equal(await auth.getCreator(req(c2), { store }), null);
});

test('/api/svc/me view: no secrets, N6 limits, TikTok audit flag off by default', () => {
  const v = auth.creatorView({ id: CID, name: 'A', email: 'a@b.c', status: 'active', isOperator: false, tosVersion: 'v', sub: 'secret' }, {});
  assert.deepEqual(v, { id: CID, name: 'A', email: 'a@b.c', status: 'active', isOperator: false, limits: { media: 10, uploads30d: 30 }, tiktokAudited: false });
  assert.equal(auth.creatorView({ id: CID, status: 'active' }, { SVC_TIKTOK_AUDITED: 'on' }).tiktokAudited, true);
});

test('SVC-10: signOut revokes THIS device\'s session; other devices of the creator stay signed in', async () => {
  const store = memStore();
  const a = await cookieFor(store);
  const b = await cookieFor(store);
  assert.deepEqual(await auth.signOut(req(a), { store, log: () => {} }), { revoked: true });
  assert.equal(await auth.getCreator(req(a), { store }), null);
  assert.ok(await auth.getCreator(req(b), { store }));
  assert.deepEqual(await auth.signOut(req(''), { store }), { revoked: false });
  assert.deepEqual(await auth.signOut(req('qs_svc=forged.cookie'), { store }), { revoked: false });
  assert.deepEqual(await auth.signOut(req(b), { store: memStore({ down: true }) }), { revoked: false }, 'never throws');
});
