// #132 public service S7 — the posts API (studio/lib/svc/svc-posts.mjs) on the
// real svc media store over the in-memory Neon stand-in, and the REAL route
// files under studio/app/api/svc/posts/** (spec D7, D8, contracts; EARS
// SVC-4, SVC-24, SVC-25). No TikTok call: creator_info is injected.
// QA: docs/qa/svc-s7-qa.md rows 24–27, 29.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { registerStudioProxyHooks } from './fixtures/studio-proxy-hooks.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

registerStudioProxyHooks();
process.env.STUDIO_PASSWORD = process.env.STUDIO_PASSWORD || 'panel-password-for-tests';
process.env.MASTER_KEY = process.env.MASTER_KEY || 'master-key-for-tests';

let makePostsApi, makePostsRoutes, DISPATCH_LIMIT, makeSvcMediaStore, mediaPathname, makeSocialStore, encryptToken, tokenAad, TEXT;
let routes = {};
before(async () => {
  ({ makePostsApi, makePostsRoutes, DISPATCH_LIMIT } = await import('../studio/lib/svc/svc-posts.mjs'));
  ({ makeSvcMediaStore, mediaPathname } = await import('../studio/lib/svc/svc-store-media.mjs'));
  ({ makeSocialStore } = await import('../studio/lib/social/social-store.mjs'));
  ({ encryptToken, tokenAad } = await import('../studio/lib/social/social-vault.mjs'));
  ({ TEXT } = await import('../studio/lib/svc/svc-compose.mjs'));
  routes.list = await import('../studio/app/api/svc/posts/route.js');
  routes.one = await import('../studio/app/api/svc/posts/[id]/route.js');
});

const NOW = new Date('2026-12-24T10:00:00Z');
const C1 = { id: '11111111-1111-4111-8111-111111111111', status: 'active' };
const C2 = { id: '22222222-2222-4222-8222-222222222222', status: 'active' };
const INFO = { nickname: 'N', avatarUrl: '', privacyOptions: ['SELF_ONLY'], commentDisabled: false, duetDisabled: false, stitchDisabled: false, maxDurationSec: 60, canPost: true, tiktokAudited: false };

async function rig({ env = {}, allowOk = () => true, info = () => ({ status: 200, body: INFO }) } = {}) {
  const db = makeSocialFakeDb({ svcCreators: true });
  db.tables.svc_creators.push({ id: C1.id, status: 'active' }, { id: C2.id, status: 'active' });
  const now = () => NOW;
  const media = makeSvcMediaStore({ dbClient: db.client, warn: () => {}, now });
  const social = makeSocialStore({ dbClient: db.client, warn: () => {}, now });
  const acct = {};
  for (const c of [C1, C2]) {
    const id = crypto.randomUUID();
    const up = await social.upsertCreatorAccount({ creatorId: c.id, id, platform: 'tiktok', externalId: 'open-' + c.id.slice(0, 4), displayName: 'TT ' + c.id.slice(0, 4), tokenEnc: encryptToken({ access_token: 'act.' + 'a'.repeat(30) }, { aad: tokenAad(id) }) });
    assert.equal(up.ok, true);
    acct[c.id] = id;
  }
  const upload = async (c, { durationS = 30 } = {}) => {
    const id = crypto.randomUUID();
    await media.createMedia(c.id, { id, pathname: mediaPathname(c.id, id) });
    await media.markMediaReady(c.id, id, { bytes: 1000, durationS });
    return id;
  };
  const infoCalls = [];
  const allowCalls = [];
  const fetches = [];
  const api = makePostsApi({
    media, env, now,
    creatorInfo: async (a) => { infoCalls.push(a); return info(a); },
    allowFn: async (spec) => { allowCalls.push(spec); return { ok: allowOk(spec) }; },
    dispatchFetch: async (url, init) => { fetches.push({ url, init }); return new Response(null, { status: 204 }); },
  });
  const row = (id) => db.tables.publications.find((p) => p.id === id);
  return { db, media, api, acct, upload, infoCalls, allowCalls, fetches, row };
}
const goodBody = (o = {}) => ({ caption: 'hi', consent: true, when: 'now', tiktok: { privacyLevel: 'SELF_ONLY' }, ...o });

test('row 26: POST makes a draft (nothing sent); a second for the same video + account → 409 with the id; another creator\'s video or account → 404; bad ids → 422', async () => {
  const r = await rig();
  const m = await r.upload(C1);
  const a = await r.api.create(C1, { mediaId: m, accountId: r.acct[C1.id] });
  assert.equal(a.status, 200);
  assert.equal(a.body.status, 'draft');
  assert.equal(r.row(a.body.id).consented_at, null, 'no consent yet');
  const dup = await r.api.create(C1, { mediaId: m, accountId: r.acct[C1.id] });
  assert.deepEqual([dup.status, dup.body.id], [409, a.body.id]);
  assert.equal((await r.api.create(C2, { mediaId: m, accountId: r.acct[C2.id] })).status, 404, 'C1\'s video');
  assert.equal((await r.api.create(C1, { mediaId: m, accountId: r.acct[C2.id] })).status, 404, 'C2\'s account');
  assert.equal((await r.api.create(C1, { mediaId: 'x', accountId: r.acct[C1.id] })).status, 422);
  assert.equal(r.infoCalls.length, 0, 'making a draft does not even ask TikTok');
});

test('row 26 (SVC-4): GET one — the owner sees the composer row (no blob path, no open_id); another creator gets 404', async () => {
  const r = await rig();
  const m = await r.upload(C1);
  const { body: { id } } = await r.api.create(C1, { mediaId: m, accountId: r.acct[C1.id] });
  const g = await r.api.get(C1, id);
  assert.equal(g.status, 200);
  assert.deepEqual(Object.keys(g.body.post).sort(), ['accountId', 'caption', 'composable', 'consentedAt', 'durationS', 'hasPreview', 'id', 'label', 'mediaId', 'origin', 'permalink', 'platform', 'reason', 'scheduledFor', 'status']);
  assert.equal(g.body.post.composable, true);
  assert.equal(g.body.post.durationS, 30);
  assert.ok(!JSON.stringify(g.body).includes('svc/'), 'no blob path');
  assert.ok(!JSON.stringify(g.body).includes('open-'), 'no open_id');
  assert.equal((await r.api.get(C2, id)).status, 404);
  assert.equal((await r.api.get(C1, 'nope')).status, 404);
});

test('row 24/25: PATCH re-asks creator_info with the SESSION creator and the post\'s account, validates, sets consented_at now and queues', async () => {
  const r = await rig();
  const m = await r.upload(C1);
  const { body: { id } } = await r.api.create(C1, { mediaId: m, accountId: r.acct[C1.id] });
  const at = new Date(NOW.getTime() + 3_600_000).toISOString();
  const res = await r.api.confirm(C1, id, goodBody({ when: at, tiktok: { privacyLevel: 'SELF_ONLY', isAigc: true } }));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual([res.body.ok, res.body.status, res.body.scheduledFor, res.body.dispatched], [true, 'queued', at, false]);
  assert.equal(res.body.notice, TEXT.processing);
  assert.deepEqual(r.infoCalls, [{ creatorId: C1.id, accountId: r.acct[C1.id] }]);
  const p = r.row(id);
  assert.equal(p.status, 'queued');
  assert.equal(new Date(p.consented_at).toISOString(), NOW.toISOString(), 'consent recorded at the press');
  assert.equal(p.options.tiktok.privacy_level, 'SELF_ONLY');
  assert.equal(p.options.tiktok.is_aigc, true);
  assert.equal(p.options.tiktok.consent_text, TEXT.consentMusic);
  assert.match(p.options.tiktok.legal_version, /^\d{4}-\d{2}-\d{2}$/);
  // already queued → can't be changed any more
  assert.equal((await r.api.confirm(C1, id, goodBody())).status, 409);
  // another creator → 404, and TikTok is not asked for them
  assert.equal((await r.api.confirm(C2, id, goodBody())).status, 404);
  assert.equal(r.infoCalls.length, 2 - 1, 'no creator_info for the 409/404 cases');
});

test('row 25 (SVC-25): PATCH answers 422 with a plain reason, and nothing is queued', async () => {
  const r = await rig({ info: () => ({ status: 200, body: { ...INFO, maxDurationSec: 20 } }) });
  const long = await r.upload(C1, { durationS: 45 });
  const longId = (await r.api.create(C1, { mediaId: long, accountId: r.acct[C1.id] })).body.id;
  const tl = await r.api.confirm(C1, longId, goodBody());
  assert.deepEqual([tl.status, tl.body.reason], [422, 'too_long']);
  const m = await r.upload(C1, { durationS: 10 });
  const { body: { id } } = await r.api.create(C1, { mediaId: m, accountId: r.acct[C1.id] });
  for (const [b, reason] of [
    [goodBody({ consent: false }), 'consent_required'],
    [goodBody({ tiktok: { privacyLevel: 'PUBLIC_TO_EVERYONE' } }), 'privacy_not_offered'],
    [goodBody({ tiktok: { privacyLevel: 'SELF_ONLY', commercial: true, brandedContent: true } }), 'brand_private'],
    [goodBody({ when: new Date(NOW.getTime() + 60_000).toISOString() }), 'bad_time'],
  ]) {
    const res = await r.api.confirm(C1, id, b);
    assert.equal(res.status, 422, reason);
    assert.equal(res.body.reason, reason);
    assert.ok(res.body.error && !/_/.test(res.body.error), 'plain English');
  }
  assert.equal(r.row(id).status, 'draft');
  assert.equal(r.row(id).consented_at, null);
});

test('row 25: creator_info failures pass through (409 needs_relogin, 503) and nothing is queued', async () => {
  for (const ans of [{ status: 409, body: { error: 'needs_relogin', message: 'TikTok needs reconnecting.' } }, { status: 503, body: { error: "TikTok isn't set up yet" } }]) {
    const r = await rig({ info: () => ans });
    const m = await r.upload(C1);
    const { body: { id } } = await r.api.create(C1, { mediaId: m, accountId: r.acct[C1.id] });
    const res = await r.api.confirm(C1, id, goodBody());
    assert.deepEqual([res.status, res.body], [ans.status, ans.body]);
    assert.equal(r.row(id).status, 'draft');
  }
});

test('row 27 (D8): Post now dispatches social-publish.yml at most once per 2 min globally; without SVC_DISPATCH_TOKEN nothing is dispatched', async () => {
  // no token: no limiter call for dispatch, no fetch
  let r = await rig();
  let m = await r.upload(C1);
  let { body: { id } } = await r.api.create(C1, { mediaId: m, accountId: r.acct[C1.id] });
  let res = await r.api.confirm(C1, id, goodBody());
  assert.equal(res.status, 200);
  assert.equal(res.body.dispatched, false);
  assert.equal(res.body.notice, `${TEXT.goesOut} ${TEXT.processing}`);
  assert.equal(r.fetches.length, 0);
  assert.ok(!r.allowCalls.some((s) => s.bucket === 'svc-dispatch'));
  // with a token: one dispatch, then the 2-minute bucket says no
  let used = 0;
  r = await rig({ env: { SVC_DISPATCH_TOKEN: 'ghp_test' }, allowOk: (s) => (s.bucket === 'svc-dispatch' ? used++ === 0 : true) });
  const ids = [];
  for (let i = 0; i < 2; i++) {
    m = await r.upload(C1);
    ({ body: { id } } = await r.api.create(C1, { mediaId: m, accountId: r.acct[C1.id] }));
    ids.push(id);
  }
  assert.equal((await r.api.confirm(C1, ids[0], goodBody())).body.dispatched, true);
  assert.equal((await r.api.confirm(C1, ids[1], goodBody())).body.dispatched, false);
  assert.equal(r.fetches.length, 1);
  assert.equal(r.fetches[0].url, 'https://api.github.com/repos/muzzamilhassan/automation/actions/workflows/social-publish.yml/dispatches');
  assert.deepEqual(JSON.parse(r.fetches[0].init.body), { ref: 'main', inputs: { limit: '20', probe: 'none' } });
  assert.equal(r.fetches[0].init.headers.Authorization, 'Bearer ghp_test');
  assert.deepEqual(r.allowCalls.filter((s) => s.bucket === 'svc-dispatch')[0], { bucket: DISPATCH_LIMIT.bucket, key: 'global', limit: 1, windowSec: 120 });
  // a scheduled post never dispatches
  m = await r.upload(C1);
  ({ body: { id } } = await r.api.create(C1, { mediaId: m, accountId: r.acct[C1.id] }));
  const s = await r.api.confirm(C1, id, goodBody({ when: new Date(NOW.getTime() + 3_600_000).toISOString() }));
  assert.equal(s.body.dispatched, false);
  assert.equal(r.fetches.length, 1);
});

test('row 26: DELETE cancels draft/queued before TikTok has it; 409 once TikTok has it; another creator → 404', async () => {
  const r = await rig();
  const ids = [];
  for (let i = 0; i < 3; i++) {
    const m = await r.upload(C1);
    ids.push((await r.api.create(C1, { mediaId: m, accountId: r.acct[C1.id] })).body.id);
  }
  assert.equal((await r.api.cancel(C2, ids[0])).status, 404);
  assert.deepEqual((await r.api.cancel(C1, ids[0])).body, { ok: true, status: 'cancelled' });
  await r.api.confirm(C1, ids[1], goodBody());
  assert.equal((await r.api.cancel(C1, ids[1])).status, 200, 'queued, not yet at TikTok');
  r.row(ids[2]).status = 'uploading'; r.row(ids[2]).external_handle = 'v_pub_x';
  assert.equal((await r.api.cancel(C1, ids[2])).status, 409);
});

test('row 26: GET list — own posts only, plain labels, composable/cancellable flags; 429 at the per-creator limit', async () => {
  const r = await rig();
  const m = await r.upload(C1);
  const { body: { id } } = await r.api.create(C1, { mediaId: m, accountId: r.acct[C1.id] });
  r.row(id).status = 'held'; r.row(id).last_error_class = 'paused';
  const l = await r.api.list(C1);
  assert.equal(l.status, 200);
  assert.equal(l.body.posts.length, 1);
  assert.deepEqual(Object.keys(l.body.posts[0]).sort(), ['accountName', 'cancellable', 'composable', 'id', 'label', 'permalink', 'platform', 'reason', 'scheduledFor', 'status']);
  assert.equal(l.body.posts[0].label, 'On hold');
  assert.match(l.body.posts[0].reason, /paused/);
  assert.equal((await r.api.list(C2)).body.posts.length, 0);
  const limited = await rig({ allowOk: () => false });
  assert.equal((await limited.api.create(C1, { mediaId: crypto.randomUUID(), accountId: crypto.randomUUID() })).status, 429);
});

test('row 29: the REAL route files — verbs, force-dynamic, 401 signed out or with only a panel cookie, bad JSON → 422', async () => {
  assert.equal(typeof routes.list.GET, 'function');
  assert.equal(typeof routes.list.POST, 'function');
  for (const v of ['GET', 'PATCH', 'DELETE']) assert.equal(typeof routes.one[v], 'function', v);
  assert.equal(routes.list.dynamic, 'force-dynamic');
  assert.equal(routes.one.dynamic, 'force-dynamic');
  const { signSessionCookie } = await import('../studio/lib/session.js');
  const panel = `qs_session=${await signSessionCookie({ t: 'o'.repeat(64), e: 'owner@example.com', r: 'owner', n: 'o', x: Date.now() + 86400000 })}`;
  const B = 'https://quarry-studio.vercel.app';
  const params = Promise.resolve({ id: crypto.randomUUID() });
  for (const cookie of ['', panel]) {
    const h = cookie ? { cookie } : {};
    assert.equal((await routes.list.GET(new Request(`${B}/api/svc/posts`, { headers: h }))).status, 401);
    assert.equal((await routes.list.POST(new Request(`${B}/api/svc/posts`, { method: 'POST', headers: h, body: '{}' }))).status, 401);
    for (const v of ['GET', 'PATCH', 'DELETE']) {
      const res = await routes.one[v](new Request(`${B}/api/svc/posts/x`, { method: v, headers: h, body: v === 'PATCH' ? '{}' : undefined }), { params });
      assert.equal(res.status, 401, `${v} ${cookie ? 'panel' : 'none'}`);
    }
  }
  // the HTTP layer: bad JSON never reaches the api
  const calls = [];
  const rt = makePostsRoutes({ auth: async () => ({ creator: C1 }), api: new Proxy({}, { get: (_, k) => async () => { calls.push(k); return { status: 200, body: {} }; } }) });
  const bad = await rt.confirm(new Request(`${B}/api/svc/posts/x`, { method: 'PATCH', body: 'not json' }), 'x');
  assert.equal(bad.status, 422);
  assert.equal(bad.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(calls, []);
});
