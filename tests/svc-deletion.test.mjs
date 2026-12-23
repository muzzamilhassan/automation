// #132 public service, slice S8 — account deletion (SVC-36), the Meta
// data-deletion callback (SVC-37) and the account route. The flow runs on the
// REAL svc media store and social store over the in-memory fake db (which
// checks every statement's tenant filter); TikTok revoke and Blob delete are
// fakes. QA: docs/qa/svc-s8-qa.md rows 1–10.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHmac } from 'node:crypto';
import {
  makeSvcOps, makeDeletionFlow, deletionCode, parseSignedRequest, handleMetaDataDeletion, handleAccountDelete, isCreatorBlobPath, CODE_RE,
} from '../studio/lib/svc/svc-deletion.mjs';
import { makeSvcMediaStore, mediaPathname } from '../studio/lib/svc/svc-store-media.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { normalizeDeletionCode } from '../studio/lib/svc/svc-legal.mjs';
import { isSvcPublicPath } from '../studio/lib/svc/svc-paths.mjs';
import { makeSvcOpsFakeDb, fakeSvcStore } from './fixtures/svc-ops-fake-sql.mjs';

const T0 = new Date('2026-12-23T10:00:00Z');
const C1 = 'c1111111-1111-4111-8111-111111111111';
const C2 = 'c2222222-2222-4222-8222-222222222222';
const A1 = 'b1111111-1111-4111-8111-111111111111';
const A2 = 'b2222222-2222-4222-8222-222222222222';
const M1 = 'a1111111-1111-4111-8111-111111111111';
const M2 = 'a2222222-2222-4222-8222-222222222222';
const M3 = 'a3333333-3333-4333-8333-333333333333';
const PANEL_FB = 'f1111111-1111-4111-8111-111111111111';
const ENV = { MASTER_KEY: 'master-key-for-tests', SVC_TIKTOK_CLIENT_KEY: 'ck', SVC_TIKTOK_CLIENT_SECRET: 'cs-secret' };
const BLOB_TOKEN = 'vercel_blob_rw_svcstore_TEST';
// source without comments (a comment may name the panel's token to say it is never used)
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');

function world({ revoke, blobFails = false, blobToken = BLOB_TOKEN, sessionsFail = false } = {}) {
  const db = makeSvcOpsFakeDb();
  const t = db.tables;
  const now = () => T0;
  const ops = makeSvcOps({ dbClient: db.client, now, warn: () => {} });
  const mediaStore = makeSvcMediaStore({ dbClient: db.client, now, warn: () => {} });
  const socialStore = makeSocialStore({ dbClient: db.client, now, warn: () => {} });
  t.svc_creators.push(
    { id: C1, email: 'one@example.com', status: 'active', is_operator: false, created_at: T0 },
    { id: C2, email: 'two@example.com', status: 'active', is_operator: false, created_at: T0 },
  );
  t.svc_sessions.push(
    { id: 1, creator_id: C1, revoked: false, expires_at: new Date(+T0 + 86_400_000), last_used: T0 },
    { id: 2, creator_id: C1, revoked: false, expires_at: new Date(+T0 + 86_400_000), last_used: T0 },
    { id: 3, creator_id: C2, revoked: false, expires_at: new Date(+T0 + 86_400_000), last_used: T0 },
  );
  t.social_accounts.push(
    { id: A1, platform: 'tiktok', external_id: 'open-1', creator_id: C1, status: 'connected', display_name: 'tt1', token_enc: `v2.tok.for.${A1}`, token_rev: 0 },
    { id: A2, platform: 'tiktok', external_id: 'open-2', creator_id: C2, status: 'connected', display_name: 'tt2', token_enc: `v2.tok.for.${A2}`, token_rev: 0 },
    // the owner's live Facebook Page (panel-owned): must never change
    { id: PANEL_FB, platform: 'facebook', external_id: '1234567890', creator_id: null, status: 'connected', display_name: 'Owner Page', token_enc: 'a.b.c', token_rev: 0 },
  );
  const media = (id, creator_id, status = 'ready', extra = {}) => t.svc_media.push({ id, creator_id, blob_pathname: mediaPathname(creator_id, id), status, bytes: '1000', created_at: T0, delete_after: null, ...extra });
  media(M1, C1);
  media(M2, C1, 'deleted', { delete_after: T0 }); // creator deleted it; blob pending
  media(M3, C2);
  const pub = (id, extra) => t.publications.push({ id, dedupe_key: id, platform: 'tiktok', attempts: 0, updated_at: T0, created_at: T0, ...extra });
  pub('p-svc-queued', { origin: 'svc', creator_id: C1, social_account_id: A1, media_id: M1, status: 'queued' });
  pub('p-svc-draft', { origin: 'svc', creator_id: C1, social_account_id: A1, media_id: M1, status: 'draft' });
  pub('p-svc-sent', { origin: 'svc', creator_id: C1, social_account_id: A1, media_id: M1, status: 'published', external_handle: 'h1' });
  pub('p-svc-other', { origin: 'svc', creator_id: C2, social_account_id: A2, media_id: M3, status: 'queued' });
  // the owner's live Facebook pipeline rows (creator_id NULL)
  pub('p-pipe-fb', { origin: 'pipeline', channel_slug: 'quotequarry', creator_id: null, social_account_id: PANEL_FB, platform: 'facebook', status: 'queued' });
  pub('p-pipe-fb2', { origin: 'pipeline', channel_slug: 'quotequarry', creator_id: null, social_account_id: PANEL_FB, platform: 'facebook', status: 'published', external_handle: 'x' });
  t.publication_attempts.push({ id: 1, publication_id: 'p-svc-sent', phase: 'upload' }, { id: 2, publication_id: 'p-pipe-fb2', phase: 'upload' });

  const revokeCalls = [];
  const blobCalls = [];
  const logs = [];
  const flow = makeDeletionFlow({
    ops, mediaStore, socialStore, env: ENV,
    svcStore: fakeSvcStore(t, { fail: sessionsFail }),
    revoke: revoke === null ? undefined : async (a) => { revokeCalls.push(a); return revoke ? revoke(a) : { ok: true }; },
    decrypt: (enc, { aad, requireV2 }) => (requireV2 && enc === `v2.tok.for.${aad.split(':')[1]}` ? { access_token: `act.${aad.split(':')[1]}` } : null),
    tokenAad: (id) => 'social_accounts:' + id,
    blobDel: async (paths, opts) => { blobCalls.push({ paths, opts }); if (blobFails) throw new Error('blob down'); },
    blobToken,
    log: (m) => logs.push(m),
  });
  const snapshot = (id) => JSON.stringify(t.publications.find((p) => p.id === id));
  return { db, t, ops, mediaStore, socialStore, flow, revokeCalls, blobCalls, logs, snapshot };
}

// ------------------------------------------------------------------ SVC-36
test('SVC-36: deleting an account signs out, revokes at TikTok, deletes blobs, accounts, media, svc posts and the creator; other tenants and pipeline rows untouched', async () => {
  const w = world();
  const pipeBefore = [w.snapshot('p-pipe-fb'), w.snapshot('p-pipe-fb2')];
  const r = await w.flow.deleteCreator(C1);
  assert.equal(r.ok, true);
  assert.equal(r.finished, true);
  assert.deepEqual(r.pending, []);
  assert.match(r.code, CODE_RE);
  // sessions
  assert.deepEqual(w.t.svc_sessions.filter((s) => s.creator_id === C1).map((s) => s.revoked), [true, true]);
  assert.equal(w.t.svc_sessions.find((s) => s.id === 3).revoked, false);
  // TikTok revoke with the decrypted access token and the svc client credentials
  assert.deepEqual(w.revokeCalls, [{ accessToken: `act.${A1}`, clientKey: 'ck', clientSecret: 'cs-secret' }]);
  // blobs: both of C1's (including the one deleted earlier), by pathname, with the svc token only
  assert.equal(w.blobCalls.length, 1);
  assert.deepEqual(w.blobCalls[0].paths.sort(), [mediaPathname(C1, M1), mediaPathname(C1, M2)].sort());
  assert.deepEqual(w.blobCalls[0].opts, { token: BLOB_TOKEN });
  // rows
  assert.equal(w.t.svc_creators.some((c) => c.id === C1), false);
  assert.equal(w.t.social_accounts.some((a) => a.creator_id === C1), false);
  assert.equal(w.t.svc_media.some((m) => m.creator_id === C1), false);
  assert.equal(w.t.publications.some((p) => p.creator_id === C1), false);
  assert.equal(w.t.publication_attempts.some((a) => a.publication_id === 'p-svc-sent'), false);
  // the record says done (no personal data in it)
  const rec = w.t.svc_deletion_requests.find((x) => x.code === r.code);
  assert.deepEqual([rec.source, rec.status], ['creator', 'done']);
  // the other creator and the owner's pipeline rows
  assert.ok(w.t.svc_creators.some((c) => c.id === C2 && c.status === 'active'));
  assert.equal(w.t.publications.find((p) => p.id === 'p-svc-other').status, 'queued');
  assert.ok(w.t.svc_media.some((m) => m.id === M3));
  assert.deepEqual([w.snapshot('p-pipe-fb'), w.snapshot('p-pipe-fb2')], pipeBefore);
  assert.ok(w.t.social_accounts.some((a) => a.id === PANEL_FB && a.status === 'connected'));
  assert.ok(w.t.publication_attempts.some((a) => a.publication_id === 'p-pipe-fb2'));
});

test('SVC-36: every statement is tenant-scoped — no S8 statement touches a row without a creator filter', async () => {
  const w = world();
  await w.flow.deleteCreator(C1);
  for (const c of w.db.calls) {
    if (/^(UPDATE|DELETE)/.test(c.sql) || /^WITH/.test(c.sql)) {
      assert.match(c.sql, /creator_id = \$1|creator_id IN \(SELECT id FROM c\)|id = \$1|creator_id = \$2|WHERE id = \$1/, c.sql.slice(0, 120));
      assert.ok(c.params.includes(C1), `statement bound to the deleting creator: ${c.sql.slice(0, 80)}`);
    }
  }
});

test('SVC-36: a failed TikTok revoke does not block deletion — everything else goes, that account (with its token) stays for cleanup, and the final pass deletes it', async () => {
  const w = world({ revoke: () => ({ ok: false, reason: 'access_token_invalid' }) });
  const r = await w.flow.deleteCreator(C1);
  assert.equal(r.ok, true);
  assert.equal(r.finished, false);
  assert.deepEqual(r.pending, ['revoke']);
  assert.equal(r.counts.revokeFailed, 1);
  // signed out, posts not yet sent are cancelled, blobs deleted
  assert.ok(w.t.svc_sessions.filter((s) => s.creator_id === C1).every((s) => s.revoked));
  assert.equal(w.t.publications.find((p) => p.id === 'p-svc-queued').status, 'cancelled');
  assert.equal(w.t.publications.find((p) => p.id === 'p-svc-draft').status, 'cancelled');
  assert.equal(w.t.publications.find((p) => p.id === 'p-svc-sent').status, 'published');
  assert.equal(w.blobCalls.length, 1);
  // creator stays 'deleting' with the account (token kept for the retry)
  assert.equal(w.t.svc_creators.find((c) => c.id === C1).status, 'deleting');
  assert.equal(w.t.social_accounts.find((a) => a.id === A1).token_enc, `v2.tok.for.${A1}`);
  assert.equal(w.t.svc_deletion_requests.find((x) => x.code === r.code).status, 'received');
  // cleanup's final pass: revoke tried again, then everything goes anyway
  const again = await w.flow.deleteCreator(C1, { final: true });
  assert.equal(w.revokeCalls.length, 2);
  assert.equal(again.finished, true);
  assert.equal(again.code, r.code, 'the same code, so the record is marked done');
  assert.equal(w.t.svc_creators.some((c) => c.id === C1), false);
  assert.equal(w.t.social_accounts.some((a) => a.id === A1), false);
  assert.equal(w.t.svc_deletion_requests.find((x) => x.code === r.code).status, 'done');
});

test('SVC-36: a revoke that throws, and no revoke wired at all, are both recorded failures, not crashes', async () => {
  const w = world({ revoke: () => { throw new Error('network act.SECRET'); } });
  const r = await w.flow.deleteCreator(C1);
  assert.deepEqual([r.ok, r.finished, r.pending.join()], [true, false, 'revoke']);
  const w2 = world({ revoke: null });
  const r2 = await w2.flow.deleteCreator(C1);
  assert.deepEqual([r2.ok, r2.finished, r2.pending.join()], [true, false, 'revoke']);
  assert.ok(!w.logs.join('\n').includes('SECRET'));
});

test('SVC-36: an account whose token cannot be read is deleted without calling TikTok', async () => {
  const w = world();
  w.t.social_accounts.find((a) => a.id === A1).token_enc = 'v1.not.bound';
  const r = await w.flow.deleteCreator(C1);
  assert.equal(r.finished, true);
  assert.equal(w.revokeCalls.length, 0);
});

test('SVC-36: blob delete failure (or no SVC_BLOB_READ_WRITE_TOKEN) keeps every row that points to a blob — nothing is orphaned', async () => {
  for (const opts of [{ blobFails: true }, { blobToken: '' }]) {
    const w = world(opts);
    const r = await w.flow.deleteCreator(C1);
    assert.equal(r.finished, false);
    assert.ok(r.pending.includes('blobs'));
    assert.ok(w.t.svc_media.some((m) => m.id === M1) && w.t.svc_media.some((m) => m.id === M2));
    assert.equal(w.t.svc_creators.find((c) => c.id === C1).status, 'deleting');
  }
});

test('SVC-36: a creator with no blobs needs no Blob token; a re-run after completion is a clean not_allowed', async () => {
  const w = world({ blobToken: '' });
  w.t.svc_media = w.t.svc_media.filter((m) => m.creator_id !== C1);
  const r = await w.flow.deleteCreator(C1);
  assert.equal(r.finished, true);
  assert.equal(w.blobCalls.length, 0);
  const again = await w.flow.deleteCreator(C1);
  assert.deepEqual([again.ok, again.error], [false, 'not_allowed']);
});

test('SVC-36: only paths of the one creator shape are ever deleted', async () => {
  const w = world();
  w.t.svc_media.find((m) => m.id === M1).blob_pathname = 'thumbs/panel-asset.png';
  const r = await w.flow.deleteCreator(C1);
  assert.deepEqual(w.blobCalls[0].paths, [mediaPathname(C1, M2)]);
  assert.equal(r.counts.blobsSkipped, 1); // reported (never deleted), so a stray path is visible in the log
  assert.ok(w.logs.some((l) => /blobs_skipped=1/.test(l)), w.logs.join('\n'));
  assert.equal(isCreatorBlobPath(C1, M1, `svc/${C2}/${M1}.mp4`), false);
  assert.equal(isCreatorBlobPath(C1, M1, `svc/${C1}/${M1}.mp4`), true);
  assert.equal(isCreatorBlobPath(C1, M1, `svc/${C1}/${M1}.mp4/../x`), false);
});

test('SVC-36: a suspended creator cannot start deletion here; a database outage is unavailable', async () => {
  const w = world();
  w.t.svc_creators.find((c) => c.id === C1).status = 'suspended';
  assert.deepEqual(await w.flow.deleteCreator(C1), { ok: false, error: 'not_allowed' });
  assert.equal(w.revokeCalls.length, 0);
  const dead = makeSvcOpsFakeDb({ fail: true });
  const ops = makeSvcOps({ dbClient: dead.client, warn: () => {} });
  const flow = makeDeletionFlow({ ops, svcStore: fakeSvcStore(dead.tables), mediaStore: {}, socialStore: {}, env: ENV, log: () => {} });
  assert.deepEqual(await flow.deleteCreator(C1), { ok: false, error: 'unavailable' });
});

test('SVC-36 / D12: the deletion log line has only an 8-character id prefix and counts', async () => {
  const w = world();
  await w.flow.deleteCreator(C1);
  const text = w.logs.join('\n');
  assert.match(text, /svc:c1111111 finished/);
  for (const bad of [C1, 'one@example.com', 'open-1', 'svc/', 'act.', BLOB_TOKEN]) assert.ok(!text.includes(bad), bad);
});

test('SVC-36: the confirmation code fits the status page, is stable per request, and has no personal data', () => {
  const a = deletionCode('creator', C1, ENV);
  assert.match(a, CODE_RE);
  assert.equal(normalizeDeletionCode(a), a);
  assert.ok(isSvcPublicPath(`/data-deletion/status/${a}`));
  assert.equal(deletionCode('creator', C1, ENV), a);
  assert.notEqual(deletionCode('creator', C2, ENV), a);
  assert.notEqual(deletionCode('meta', C1, ENV), a);
  assert.notEqual(deletionCode('creator', C1, { MASTER_KEY: 'other' }), a);
  assert.match(deletionCode('creator', C1, {}), CODE_RE); // no MASTER_KEY → random, still valid
});

// ------------------------------------------------------------ account route
test('DELETE /api/svc/account: needs {confirm:"DELETE"}; signed out 401; answers {ok, code}', async () => {
  const w = world();
  const creator = { id: C1, status: 'active' };
  assert.equal((await handleAccountDelete({ creator: null, body: { confirm: 'DELETE' }, flow: w.flow })).status, 401);
  for (const body of [null, {}, { confirm: 'delete' }, { confirm: 'yes' }]) {
    assert.equal((await handleAccountDelete({ creator, body, flow: w.flow })).status, 422);
  }
  assert.equal(w.t.svc_creators.find((c) => c.id === C1).status, 'active', 'nothing happened before the confirmation');
  const r = await handleAccountDelete({ creator, body: { confirm: 'DELETE' }, flow: w.flow });
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.body).sort(), ['code', 'finished', 'ok']);
  assert.match(r.body.code, CODE_RE);
});

test('DELETE /api/svc/account: a waitlisted creator may delete; the route allows the waitlist, refuses suspended (requireCreator), clears the cookie, and wires only the svc Blob token', async () => {
  const w = world();
  w.t.svc_creators.find((c) => c.id === C1).status = 'waitlisted';
  const r = await handleAccountDelete({ creator: { id: C1, status: 'waitlisted' }, body: { confirm: 'DELETE' }, flow: w.flow });
  assert.equal(r.status, 200);
  const src = fs.readFileSync('studio/app/api/svc/account/route.js', 'utf8');
  assert.match(src, /requireCreator\(req, \{ allowWaitlisted: true \}\)/);
  assert.match(src, /export async function DELETE/);
  assert.match(src, /clearSvcCookieHeader\(\)/);
  const wiring = fs.readFileSync('studio/lib/svc/svc-deletion-wiring.mjs', 'utf8');
  assert.match(wiring, /blobToken: env\.SVC_BLOB_READ_WRITE_TOKEN/);
  assert.match(wiring, /del\(pathnames, \{ token \}\)/);
  for (const f of [src, wiring].map(code)) assert.doesNotMatch(f, /[^_]BLOB_READ_WRITE_TOKEN|\blist\(|\bimport \{[^}]*\blist\b/);
  assert.doesNotMatch(src, /searchParams|body\.creatorId|body\.id\b/, 'the creator comes from the session only');
});

// --------------------------------------------------------------------- SVC-37
const SECRET = 'meta-app-secret-for-tests';
function signed(payload, secret = SECRET) {
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', secret).update(p).digest('base64url');
  return `${sig}.${p}`;
}

test('SVC-37: signed_request is verified with HMAC-SHA256 and META_APP_SECRET', () => {
  const good = signed({ algorithm: 'HMAC-SHA256', user_id: '987', issued_at: 1 });
  assert.equal(parseSignedRequest(good, SECRET).user_id, '987');
  assert.equal(parseSignedRequest(good, 'wrong-secret'), null);
  assert.equal(parseSignedRequest(signed({ algorithm: 'HMAC-SHA1', user_id: '987' }), SECRET), null);
  const [sig, payload] = good.split('.');
  const tampered = Buffer.from(JSON.stringify({ algorithm: 'HMAC-SHA256', user_id: '1' })).toString('base64url');
  assert.equal(parseSignedRequest(`${sig}.${tampered}`, SECRET), null);
  for (const bad of ['', 'abc', 'a.b.c', `${sig}`, `${sig}.`, `!!.${payload}`, null, 42]) assert.equal(parseSignedRequest(bad, SECRET), null, String(bad));
  assert.equal(parseSignedRequest(good, ''), null);
});

test('SVC-37: a bad signature is 400; no META_APP_SECRET is 503; nothing is looked up', async () => {
  const w = world();
  const before = w.db.calls.length;
  const env = { ...ENV, META_APP_SECRET: SECRET };
  for (const sr of [undefined, '', 'x.y', signed({ algorithm: 'HMAC-SHA256', user_id: '987' }, 'other')]) {
    const r = await handleMetaDataDeletion({ signedRequest: sr, env, socialStore: w.socialStore, mediaStore: w.mediaStore, log: () => {} });
    assert.equal(r.status, 400);
    assert.ok(r.body.error);
  }
  const r = await handleMetaDataDeletion({ signedRequest: signed({ algorithm: 'HMAC-SHA256', user_id: '987' }), env: ENV, socialStore: w.socialStore, mediaStore: w.mediaStore, log: () => {} });
  assert.equal(r.status, 503);
  assert.equal(w.db.calls.length, before);
});

test('SVC-37: a Meta user who never became a creator gets {url, confirmation_code} and a done record; panel-owned rows are never touched', async () => {
  const w = world();
  const env = { ...ENV, META_APP_SECRET: SECRET };
  const logs = [];
  // the owner's own Page id: panel-owned → left alone
  const r = await handleMetaDataDeletion({ signedRequest: signed({ algorithm: 'HMAC-SHA256', user_id: '1234567890' }), env, socialStore: w.socialStore, mediaStore: w.mediaStore, log: (m) => logs.push(m) });
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.body).sort(), ['confirmation_code', 'url']);
  assert.match(r.body.confirmation_code, CODE_RE);
  assert.equal(r.body.url, `https://quarry-studio.vercel.app/data-deletion/status/${r.body.confirmation_code}`);
  assert.equal(normalizeDeletionCode(r.body.confirmation_code), r.body.confirmation_code);
  assert.ok(w.t.social_accounts.some((a) => a.id === PANEL_FB && a.status === 'connected'));
  assert.equal(w.t.publications.find((p) => p.id === 'p-pipe-fb').status, 'queued');
  const rec = w.t.svc_deletion_requests.find((x) => x.code === r.body.confirmation_code);
  assert.deepEqual([rec.source, rec.status], ['meta', 'done']);
  assert.ok(!logs.join('\n').includes('1234567890'));
  // the same user again → the same code (Meta may retry)
  const again = await handleMetaDataDeletion({ signedRequest: signed({ algorithm: 'HMAC-SHA256', user_id: '1234567890' }), env, socialStore: w.socialStore, mediaStore: w.mediaStore, log: () => {} });
  assert.equal(again.body.confirmation_code, r.body.confirmation_code);
});

test('SVC-37: a creator-owned Facebook/Instagram row with that user id is deleted (scoped to its own creator)', async () => {
  const w = world();
  const CF = 'f2222222-2222-4222-8222-222222222222';
  w.t.social_accounts.push({ id: CF, platform: 'instagram', external_id: '555', creator_id: C2, status: 'connected', token_enc: 'v2.x.y.z', token_rev: 0 });
  const r = await handleMetaDataDeletion({ signedRequest: signed({ algorithm: 'HMAC-SHA256', user_id: '555' }), env: { ...ENV, META_APP_SECRET: SECRET }, socialStore: w.socialStore, mediaStore: w.mediaStore, log: () => {} });
  assert.equal(r.status, 200);
  assert.equal(w.t.social_accounts.some((a) => a.id === CF), false);
  assert.ok(w.t.social_accounts.some((a) => a.id === A2));
});

test('SVC-37: svc tables not created yet → still a code (nothing can be stored); database down → 503 so Meta retries', async () => {
  const db = makeSvcOpsFakeDb({ svcCreators: false });
  const socialStore = makeSocialStore({ dbClient: db.client, warn: () => {} });
  const mediaStore = makeSvcMediaStore({ dbClient: db.client, warn: () => {} });
  const env = { ...ENV, META_APP_SECRET: SECRET };
  const r = await handleMetaDataDeletion({ signedRequest: signed({ algorithm: 'HMAC-SHA256', user_id: '42' }), env, socialStore, mediaStore, log: () => {} });
  assert.equal(r.status, 200);
  assert.match(r.body.confirmation_code, CODE_RE);
  assert.ok(!db.calls.some((c) => c.sql.includes('CREATE TABLE IF NOT EXISTS svc_media')), 'svc tables are not created without svc_creators');
  const dead = makeSvcOpsFakeDb({ fail: true });
  const r2 = await handleMetaDataDeletion({ signedRequest: signed({ algorithm: 'HMAC-SHA256', user_id: '42' }), env, socialStore: makeSocialStore({ dbClient: dead.client, warn: () => {} }), mediaStore: null, log: () => {} });
  assert.equal(r2.status, 503);
});

test('SVC-37 / D2: the Meta route is public (no session) and reads only its form field', () => {
  assert.ok(isSvcPublicPath('/api/svc/meta/data-deletion'));
  const src = fs.readFileSync('studio/app/api/svc/meta/data-deletion/route.js', 'utf8');
  assert.match(src, /export async function POST/);
  assert.match(src, /signed_request/);
  assert.match(src, /handleMetaDataDeletion/);
  assert.doesNotMatch(src, /requireCreator|getUser|qs_session/);
});

test('SVC-36: /app/settings asks for DELETE, calls DELETE /api/svc/account and shows the code with its status link', () => {
  const src = fs.readFileSync('studio/app/app/settings/page.js', 'utf8');
  assert.match(src, /fetch\('\/api\/svc\/account', \{\s*method: 'DELETE'/);
  assert.match(src, /JSON\.stringify\(\{ confirm: 'DELETE' \}\)/);
  assert.match(src, /disabled=\{busy \|\| typed !== 'DELETE'\}/);
  assert.match(src, /\/data-deletion\/status\/\$\{done\.code\}/);
  assert.doesNotMatch(src.replace(/^\s*\/\/.*$/gm, ''), /fetch\('\/api\/(?!svc\/)/, 'no panel API');
});
