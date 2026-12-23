// #132 public service, slice S8 — the operator console (spec D14, D10 kill
// switch "Suspend", D12; EARS SVC-39). Handlers on makeSvcOps over the
// in-memory fake db; the route/page/role wiring by reading the files.
// QA: docs/qa/svc-s8-qa.md rows 15–18.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeSvcOps, handleAdminList, handleAdminPatch } from '../studio/lib/svc/svc-deletion.mjs';
import { allowedRoles } from '../studio/lib/route-roles.js';
import { isSvcZone, isSvcPublicPath } from '../studio/lib/svc/svc-paths.mjs';
import { makeSvcOpsFakeDb, fakeSvcStore } from './fixtures/svc-ops-fake-sql.mjs';

const T0 = new Date('2026-12-23T10:00:00Z');
const C1 = 'c1111111-1111-4111-8111-111111111111';
const C2 = 'c2222222-2222-4222-8222-222222222222';
const OP = 'c0000000-0000-4000-8000-000000000000';
const CW = 'c3333333-3333-4333-8333-333333333333';
const CD = 'c4444444-4444-4444-8444-444444444444';

function world(opts) {
  const db = makeSvcOpsFakeDb(opts);
  const t = db.tables;
  const ops = makeSvcOps({ dbClient: db.client, now: () => T0, warn: () => {} });
  if (t.svc_creators) {
    t.svc_creators.push(
      { id: C1, email: 'one@example.com', google_sub: 'g-1', status: 'active', is_operator: false, created_at: new Date(+T0 - 3000), last_seen_at: T0 },
      { id: C2, email: 'two@example.com', google_sub: 'g-2', status: 'active', is_operator: false, created_at: new Date(+T0 - 2000), last_seen_at: null },
      { id: OP, email: 'owner@example.com', google_sub: 'g-op', status: 'active', is_operator: true, created_at: new Date(+T0 - 9000) },
      { id: CW, email: 'wait@example.com', google_sub: 'g-w', status: 'waitlisted', is_operator: false, created_at: new Date(+T0 - 1000) },
      { id: CD, email: 'gone@example.com', google_sub: 'g-d', status: 'deleting', is_operator: false, created_at: new Date(+T0 - 500) },
    );
  }
  t.svc_sessions.push(
    { id: 1, creator_id: C1, revoked: false }, { id: 2, creator_id: C1, revoked: false }, { id: 3, creator_id: C2, revoked: false },
  );
  t.social_accounts.push(
    { id: 'b1', platform: 'tiktok', external_id: 'open-1', creator_id: C1, status: 'connected', token_enc: 'v2.SECRET.x.y', token_rev: 0 },
    { id: 'bp', platform: 'facebook', external_id: 'page', creator_id: null, status: 'connected', token_enc: 'a.b.c', token_rev: 0 },
  );
  t.svc_media.push(
    { id: 'm1', creator_id: C1, status: 'ready', blob_pathname: 'svc/x/m1.mp4' },
    { id: 'm2', creator_id: C1, status: 'deleted', blob_pathname: 'svc/x/m2.mp4' },
  );
  const pub = (id, creator_id, status, extra = {}) => t.publications.push({ id, dedupe_key: id, origin: 'svc', platform: 'tiktok', creator_id, status, attempts: 0, ...extra });
  pub('q1', C1, 'queued');
  pub('q2', C1, 'queued');
  pub('d1', C1, 'draft');
  pub('u1', C1, 'uploading', { external_handle: 'h' });
  pub('h-other', C1, 'held', { last_error_class: 'auth' });
  pub('q-other', C2, 'queued');
  t.publications.push({ id: 'pipe', dedupe_key: 'pipe', origin: 'pipeline', channel_slug: 'qq', creator_id: null, platform: 'facebook', status: 'queued', attempts: 0 });
  const audits = [];
  const deps = { ops, svcStore: fakeSvcStore(t), audit: async (...a) => audits.push(a), actor: 'owner@panel' };
  const st = (id) => t.publications.find((p) => p.id === id).status;
  return { db, t, ops, deps, audits, st };
}

test('D14: the console list has id, email, status, created, last seen and counts — never tokens, Google ids or videos', async () => {
  const w = world();
  const r = await handleAdminList({ ops: w.ops });
  assert.equal(r.status, 200);
  assert.equal(r.body.ready, true);
  assert.equal(r.body.creators.length, 5);
  const one = r.body.creators.find((c) => c.id === C1);
  assert.deepEqual(Object.keys(one).sort(), ['accounts', 'createdAt', 'email', 'id', 'isOperator', 'lastSeenAt', 'media', 'status']);
  assert.deepEqual([one.accounts, one.media, one.status], [1, 1, 'active']);
  const text = JSON.stringify(r.body);
  for (const bad of ['SECRET', 'g-1', 'google_sub', 'token', 'svc/x', 'blob']) assert.ok(!text.includes(bad), bad);
  // newest first
  assert.equal(r.body.creators[0].id, CD);
  assert.ok(!w.db.calls.some((c) => /^(UPDATE|DELETE|INSERT|CREATE|ALTER|DO )/.test(c.sql)), 'listing writes and creates nothing');
});

test('D14: svc tables not created yet → an empty list (ready:false), no crash, nothing created; database down → 503', async () => {
  const w = world({ svcCreators: false, svcMedia: false, svcSessions: false });
  const r = await handleAdminList({ ops: w.ops });
  assert.deepEqual([r.status, r.body.ready, r.body.creators], [200, false, []]);
  assert.equal(w.db.calls.length, 1);
  const partial = world({ svcMedia: false });
  const r2 = await handleAdminList({ ops: partial.ops });
  assert.equal(r2.body.creators.find((c) => c.id === C1).media, 0, 'svc_media not created yet → 0');
  const dead = makeSvcOpsFakeDb({ fail: true });
  const r3 = await handleAdminList({ ops: makeSvcOps({ dbClient: dead.client, warn: () => {} }) });
  assert.equal(r3.status, 503);
});

test('SVC-39: Suspend → status suspended, every session revoked, queued svc posts held; nothing else moves; audited as svc:<id>', async () => {
  const w = world();
  const r = await handleAdminPatch({ ...w.deps, body: { id: C1, status: 'suspended' } });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.ok, r.body.changed, r.body.sessionsRevoked, r.body.postsHeld], [true, true, 2, 2]);
  assert.equal(w.t.svc_creators.find((c) => c.id === C1).status, 'suspended');
  assert.ok(w.t.svc_sessions.filter((s) => s.creator_id === C1).every((s) => s.revoked));
  assert.equal(w.t.svc_sessions.find((s) => s.id === 3).revoked, false);
  assert.deepEqual(['q1', 'q2', 'd1', 'u1', 'h-other', 'q-other', 'pipe'].map(w.st), ['held', 'held', 'draft', 'uploading', 'held', 'queued', 'queued']);
  assert.equal(w.t.publications.find((p) => p.id === 'q1').last_error_class, 'creator_suspended');
  assert.deepEqual(w.audits, [['owner@panel', 'svc.creator.suspend', `svc:${C1}`]]);
  assert.ok(!JSON.stringify(w.audits).includes('one@example.com'));
});

test('SVC-39: Reactivate → active, only the posts Suspend held go back to the queue; Approve moves waitlisted → active', async () => {
  const w = world();
  await handleAdminPatch({ ...w.deps, body: { id: C1, status: 'suspended' } });
  const r = await handleAdminPatch({ ...w.deps, body: { id: C1, status: 'active' } });
  assert.deepEqual([r.status, r.body.changed, r.body.postsReleased], [200, true, 2]);
  assert.equal(w.t.svc_creators.find((c) => c.id === C1).status, 'active');
  assert.deepEqual(['q1', 'q2', 'h-other'].map(w.st), ['queued', 'queued', 'held']);
  const a = await handleAdminPatch({ ...w.deps, body: { id: CW, status: 'active' } });
  assert.deepEqual([a.status, a.body.changed], [200, true]);
  assert.equal(w.t.svc_creators.find((c) => c.id === CW).status, 'active');
  assert.equal(w.audits.length, 3);
  // repeating a change is harmless and not audited again
  const again = await handleAdminPatch({ ...w.deps, body: { id: CW, status: 'active' } });
  assert.deepEqual([again.status, again.body.changed], [200, false]);
  assert.equal(w.audits.length, 3);
});

test('SVC-39: the operator cannot be suspended; a deleting account cannot be changed; bad input is 422/404', async () => {
  const w = world();
  assert.equal((await handleAdminPatch({ ...w.deps, body: { id: OP, status: 'suspended' } })).status, 409);
  assert.equal(w.t.svc_creators.find((c) => c.id === OP).status, 'active');
  for (const to of ['active', 'suspended']) {
    assert.equal((await handleAdminPatch({ ...w.deps, body: { id: CD, status: to } })).status, 409);
    assert.equal(w.t.svc_creators.find((c) => c.id === CD).status, 'deleting');
  }
  for (const status of ['deleting', 'waitlisted', 'ACTIVE', '', undefined, 'toString']) {
    assert.equal((await handleAdminPatch({ ...w.deps, body: { id: C1, status } })).status, 422, String(status));
  }
  assert.equal((await handleAdminPatch({ ...w.deps, body: { id: 'not-a-uuid', status: 'active' } })).status, 404);
  assert.equal((await handleAdminPatch({ ...w.deps, body: { id: 'c9999999-9999-4999-8999-999999999999', status: 'active' } })).status, 404);
  assert.equal((await handleAdminPatch({ ...w.deps, body: null })).status, 404);
  assert.equal(w.audits.length, 0);
});

test('SVC-39 / D14: /svc-admin and /api/svc-admin are owner-only in the panel zone, never the creator zone or public', () => {
  for (const p of ['/svc-admin', '/api/svc-admin/creators', '/api/svc-admin']) {
    assert.deepEqual(allowedRoles(p), ['owner'], p);
    assert.equal(isSvcZone(p), false, p);
    assert.equal(isSvcPublicPath(p), false, p);
  }
  assert.equal(allowedRoles('/svc-administrator'), null, 'only the exact prefix');
});

test('D14: the panel lists the console under Settings (palette + breadcrumbs only, not the sidebar) and its link is owner-only', () => {
  const src = fs.readFileSync('studio/components/shell/nav.js', 'utf8');
  const screens = src.slice(src.indexOf('const SCREENS'), src.indexOf('export const ALL_NAV_ITEMS'));
  const hrefs = [...src.matchAll(/href: '([^']+)'/g)].map((m) => m[1]);
  assert.equal(hrefs.filter((h) => h === '/svc-admin').length, 1);
  assert.match(screens, /href: '\/svc-admin'/);
  for (const h of hrefs.filter((x) => x.startsWith('/svc'))) assert.deepEqual(allowedRoles(h), ['owner'], h);
});

test('SVC-39 / D14: the API re-checks the owner role for GET and PATCH and audits with the panel user', () => {
  const src = fs.readFileSync('studio/app/api/svc-admin/creators/route.js', 'utf8');
  assert.match(src, /export async function GET/);
  assert.match(src, /export async function PATCH/);
  assert.equal((src.match(/user\?\.role !== 'owner'/g) || []).length, 2);
  assert.match(src, /appendAudit/);
  assert.match(src, /handleAdminPatch/);
  const page = fs.readFileSync('studio/app/svc-admin/page.js', 'utf8');
  assert.match(page, /\/api\/svc-admin\/creators/);
  assert.match(page, /Suspend/);
  assert.match(page, /Reactivate/);
  assert.match(page, /Approve/);
  assert.doesNotMatch(page, /token|\/api\/svc\//i);
});
