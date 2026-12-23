// #132 public service, slice S3 (spec D6, D11, data model, store contract;
// EARS SVC-4, SVC-15, SVC-18, SVC-19, SVC-24, SVC-36) — the media / posts /
// deletion part of the svc store. Every function takes creatorId first and
// filters by it; another creator's object is not_found, never revealed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSvcMediaStore, newDeletionCode, MEDIA_MAX_BYTES, mediaPathname, UNSCHEDULED_KEEP_DAYS, STORE_BUDGET_GB_DEFAULT, TRANSFER_BUDGET_GB_DEFAULT, blobReadMonth } from '../studio/lib/svc/svc-store-media.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const T0 = new Date('2026-12-23T10:00:00Z');
const C1 = 'c1111111-1111-4111-8111-111111111111';
const C2 = 'c2222222-2222-4222-8222-222222222222';
const M1 = 'a1111111-1111-4111-8111-111111111111';
const M2 = 'a2222222-2222-4222-8222-222222222222';
const A1 = 'b1111111-1111-4111-8111-111111111111';
const A2 = 'b2222222-2222-4222-8222-222222222222';

function mk({ svcCreators = true } = {}) {
  const db = makeSocialFakeDb({ svcCreators });
  let now = T0;
  const clock = () => now;
  const svc = makeSvcMediaStore({ dbClient: db.client, warn: () => {}, now: clock });
  const social = makeSocialStore({ dbClient: db.client, warn: () => {}, now: clock });
  if (svcCreators) {
    db.tables.svc_creators.push({ id: C1, status: 'active' }, { id: C2, status: 'active' });
  }
  // a connected TikTok account per creator (v2 token shape; content irrelevant here)
  const acct = (id, creator_id, external_id) => db.tables.social_accounts.push({ id, platform: 'tiktok', external_id, creator_id, status: 'connected', display_name: 'tt-' + external_id, token_enc: 'v2.a.b.c', token_rev: 0 });
  acct(A1, C1, 'open-1');
  acct(A2, C2, 'open-2');
  return { db, svc, social, setNow: (d) => { now = d; } };
}

async function readyMedia(w, creatorId, id, bytes = 1000) {
  assert.equal((await w.svc.createMedia(creatorId, { id, pathname: mediaPathname(creatorId, id) })).ok, true);
  assert.equal((await w.svc.markMediaReady(creatorId, id, { bytes, durationS: 12.5 })).ok, true);
}

// ---------------------------------------------------------------- schema
test('data model: svc_media and svc_deletion_requests are created IF NOT EXISTS; social_accounts.creator_id gets its FK only once svc_creators exists', async () => {
  const w = mk();
  assert.equal((await w.svc.ensureSchema()).ok, true);
  const ddl = w.db.calls.map((c) => c.sql).join('\n');
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS svc_media \( id uuid PRIMARY KEY, creator_id uuid NOT NULL REFERENCES svc_creators \(id\) ON DELETE CASCADE/);
  assert.match(ddl, /status text NOT NULL CHECK \(status IN \('uploading', 'ready', 'rejected', 'deleted'\)\)/);
  assert.match(ddl, /CREATE INDEX IF NOT EXISTS svc_media_creator_idx ON svc_media \(creator_id, created_at DESC\)/);
  assert.match(ddl, /CREATE INDEX IF NOT EXISTS svc_media_cleanup_idx ON svc_media \(status, delete_after\)/);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS svc_deletion_requests \( code text PRIMARY KEY CHECK \(code ~ '\^\[A-Z0-9\]\{16\}\$'\)/);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS svc_blob_reads \( month text PRIMARY KEY CHECK \(month ~ '\^\[0-9\]\{4\}-\[0-9\]\{2\}\$'\), bytes bigint NOT NULL DEFAULT 0/);
  assert.match(ddl, /ADD CONSTRAINT social_accounts_creator_fk FOREIGN KEY \(creator_id\) REFERENCES svc_creators \(id\) ON DELETE CASCADE/);
  assert.ok(ddl.indexOf('DO $svc$') < ddl.indexOf('svc_media'), 'the social tenancy columns exist before anything references them');
  assert.doesNotMatch(ddl, /DROP TABLE|DROP COLUMN|TRUNCATE/);
});

test('data model: without svc_creators (S1 schema not run yet) the store refuses cleanly instead of half-creating', async () => {
  const w = mk({ svcCreators: false });
  const r = await w.svc.listMedia(C1);
  assert.deepEqual([r.ok, r.error], [false, 'svc_creators_missing']);
  assert.ok(!w.db.calls.some((c) => c.sql.includes('CREATE TABLE IF NOT EXISTS svc_media')));
});

// ---------------------------------------------------------------- media
test('N2 Hobby guards: 100 MB files, 0.3 GB store (the 1 GB Hobby Blob limit is per account; the panel uses ~385 MB), 8 GB monthly reads, unscheduled uploads kept 3 days', () => {
  assert.equal(MEDIA_MAX_BYTES, 104_857_600);
  assert.equal(STORE_BUDGET_GB_DEFAULT, 0.3);
  assert.equal(TRANSFER_BUDGET_GB_DEFAULT, 8);
  assert.equal(UNSCHEDULED_KEEP_DAYS, 3);
});

test('SVC-17 Hobby guard: recordBlobRead adds to this UTC month\'s total; blobReadsThisMonth reads it; a new month starts at 0', async () => {
  const w = mk();
  assert.equal(blobReadMonth(new Date('2026-12-31T23:59:59Z')), '2026-12');
  assert.equal(blobReadMonth(new Date('2027-01-01T00:00:00Z')), '2027-01');
  assert.equal((await w.svc.blobReadsThisMonth()).bytes, 0);
  assert.equal((await w.svc.recordBlobRead(MEDIA_MAX_BYTES)).bytes, MEDIA_MAX_BYTES);
  assert.equal((await w.svc.recordBlobRead(1000)).bytes, MEDIA_MAX_BYTES + 1000);
  assert.equal((await w.svc.blobReadsThisMonth()).bytes, MEDIA_MAX_BYTES + 1000);
  for (const bad of [0, -1, 1.5, '10', null]) assert.equal((await w.svc.recordBlobRead(bad)).error, 'bad_bytes');
  w.setNow(new Date('2027-01-02T00:00:00Z'));
  assert.equal((await w.svc.blobReadsThisMonth()).bytes, 0);
});

test('SVC-18: createMedia accepts only the path svc/<creatorId>/<mediaId>.mp4', async () => {
  const w = mk();
  assert.equal(mediaPathname(C1, M1), `svc/${C1}/${M1}.mp4`);
  assert.equal((await w.svc.createMedia(C1, { id: M1, pathname: `svc/${C2}/${M1}.mp4` })).error, 'bad_pathname');
  assert.equal((await w.svc.createMedia(C1, { id: M1, pathname: `svc/${C1}/../x.mp4` })).error, 'bad_pathname');
  const r = await w.svc.createMedia(C1, { id: M1, pathname: mediaPathname(C1, M1) });
  assert.equal(r.ok, true);
  assert.deepEqual([w.db.tables.svc_media[0].status, w.db.tables.svc_media[0].creator_id], ['uploading', C1]);
  assert.equal((await w.svc.createMedia(C1, { id: M1, pathname: mediaPathname(C1, M1) })).error, 'duplicate');
});

test('SVC-4: media reads and writes are scoped — another creator gets not_found and changes nothing', async () => {
  const w = mk();
  await w.svc.createMedia(C1, { id: M1, pathname: mediaPathname(C1, M1) });
  assert.equal((await w.svc.markMediaReady(C2, M1, { bytes: 10 })).error, 'not_found');
  assert.equal(w.db.tables.svc_media[0].status, 'uploading');
  assert.equal((await w.svc.markMediaReady(C1, M1, { bytes: MEDIA_MAX_BYTES + 1 })).error, 'bad_bytes');
  assert.equal((await w.svc.markMediaReady(C1, M1, { bytes: 5000, durationS: 31.2, width: 1080, height: 1920 })).ok, true);
  assert.equal((await w.svc.markMediaReady(C1, M1, { bytes: 5000 })).ok, true, 'the upload-completed callback may repeat');
  assert.deepEqual((await w.svc.listMedia(C2)).media, []);
  const l = await w.svc.listMedia(C1);
  assert.deepEqual(l.media.map((m) => [m.id, m.status, m.bytes, m.duration_s]), [[M1, 'ready', 5000, 31.2]]);
  assert.equal((await w.svc.getMedia(C2, M1)).error, 'not_found');
  assert.equal((await w.svc.getMedia(C1, M1)).media.blob_pathname, mediaPathname(C1, M1));
  assert.equal((await w.svc.deleteMedia(C2, M1)).error, 'not_found');
  assert.equal((await w.svc.markMediaRejected(C2, M1, 'too long')).error, 'not_found');
});

test('N6 / SVC-17 inputs: mediaQuota counts waiting media and uploads in 30 days; storeBytesTotal sums what still has a blob', async () => {
  const w = mk();
  await readyMedia(w, C1, M1, 1000);
  await w.svc.createMedia(C1, { id: M2, pathname: mediaPathname(C1, M2) });
  w.db.tables.svc_media.push({ id: 'old', creator_id: C1, blob_pathname: 'x', bytes: 7, status: 'deleted', delete_after: null, created_at: new Date(T0 - 40 * 86_400_000) });
  const q = await w.svc.mediaQuota(C1);
  assert.deepEqual([q.waiting, q.uploads30d], [2, 2]);
  assert.deepEqual([(await w.svc.mediaQuota(C2)).waiting, (await w.svc.mediaQuota(C2)).uploads30d], [0, 0]);
  assert.equal((await w.svc.storeBytesTotal()).bytes, 1000);
});

test('deleteMedia: refused (in_use) while a queued post uses it; otherwise marks it deleted, cancels drafts and returns the blob path', async () => {
  const w = mk();
  await readyMedia(w, C1, M1);
  const d = await w.svc.createDraft(C1, { mediaId: M1, accountId: A1 });
  await w.svc.confirmPost(C1, d.id, { caption: 'hi', tiktok: { privacy_level: 'SELF_ONLY' } });
  assert.equal((await w.svc.deleteMedia(C1, M1)).error, 'in_use');
  assert.equal(w.db.tables.svc_media[0].status, 'ready');
  await w.svc.cancelPost(C1, d.id);
  await readyMedia(w, C1, M2);
  const d2 = await w.svc.createDraft(C1, { mediaId: M2, accountId: A1 });
  const r = await w.svc.deleteMedia(C1, M2);
  assert.deepEqual([r.ok, r.blobPathname, r.cancelledDrafts], [true, mediaPathname(C1, M2), 1]);
  assert.equal(w.db.tables.publications.find((p) => p.id === d2.id).status, 'cancelled');
  assert.deepEqual((await w.svc.listMedia(C1)).media.map((m) => m.id), [M1]);
});

// ---------------------------------------------------------------- posts
test('SVC-4: createDraft needs the creator\'s own ready media and own connected account; writes an svc draft row', async () => {
  const w = mk();
  await readyMedia(w, C1, M1);
  await readyMedia(w, C2, M2);
  assert.equal((await w.svc.createDraft(C1, { mediaId: M2, accountId: A1 })).error, 'not_found', 'another creator\'s media');
  assert.equal((await w.svc.createDraft(C1, { mediaId: M1, accountId: A2 })).error, 'not_found', 'another creator\'s account');
  const r = await w.svc.createDraft(C1, { mediaId: M1, accountId: A1 });
  assert.equal(r.ok, true);
  const row = w.db.tables.publications.find((p) => p.id === r.id);
  assert.deepEqual(
    [row.status, row.origin, row.creator_id, row.media_id, row.channel_slug, row.platform, row.source_kind, row.dedupe_key, row.account_ref, row.social_account_id],
    ['draft', 'svc', C1, M1, null, 'tiktok', 'upload', `tiktok:open-1:${M1}:default`, 'open-1', A1],
  );
  assert.deepEqual(row.source_asset, { kind: 'blob', pathname: mediaPathname(C1, M1) });
  const dup = await w.svc.createDraft(C1, { mediaId: M1, accountId: A1 });
  assert.deepEqual([dup.ok, dup.error, dup.id], [false, 'duplicate', r.id]);
  assert.equal((await w.social.claimDue({ limit: 10 })).claimed.length, 0, 'a draft is never claimed');
});

test('SVC-24: confirmPost stores the choices, sets consented_at at that moment and queues; another creator gets not_found', async () => {
  const w = mk();
  await readyMedia(w, C1, M1);
  const d = await w.svc.createDraft(C1, { mediaId: M1, accountId: A1 });
  const tiktok = { privacy_level: 'SELF_ONLY', disable_comment: true, disable_duet: true, disable_stitch: true, brand_content_toggle: false, brand_organic_toggle: false, is_aigc: false, consent_text: "By posting, you agree to TikTok's Music Usage Confirmation", legal_version: '1' };
  assert.equal((await w.svc.confirmPost(C2, d.id, { caption: 'x', tiktok })).error, 'not_found');
  assert.equal((await w.svc.confirmPost(C1, d.id, { caption: 'x'.repeat(2201), tiktok })).error, 'caption_too_long');
  assert.equal((await w.svc.confirmPost(C1, d.id, { caption: 'x', tiktok: null })).error, 'tiktok_options_required');
  const at = new Date(T0.getTime() + 3_600_000);
  const r = await w.svc.confirmPost(C1, d.id, { caption: 'my post', tiktok, scheduledFor: at });
  assert.equal(r.ok, true);
  const row = w.db.tables.publications.find((p) => p.id === d.id);
  assert.deepEqual([row.status, row.caption, new Date(row.scheduled_for).toISOString(), new Date(row.consented_at).toISOString()], ['queued', 'my post', at.toISOString(), T0.toISOString()]);
  assert.deepEqual(row.options.tiktok, tiktok);
  assert.equal((await w.svc.confirmPost(C1, d.id, { caption: 'again', tiktok })).error, 'not_allowed', 'already queued');
});

test('D9: confirmPost also confirms the operator\'s pipeline awaiting_confirm row, keeping its pipeline options; Post now = scheduled now', async () => {
  const w = mk();
  const e = await w.social.enqueuePublication({ channelSlug: 'quotequarry', platform: 'tiktok', accountRef: 'open-1', socialAccountId: A1, sourceKind: 'clip', sourceVideoId: 'yt1', status: 'awaiting_confirm', creatorId: C1, options: { shadow: false } });
  const r = await w.svc.confirmPost(C1, e.publication.id, { caption: 'clip', tiktok: { privacy_level: 'PUBLIC_TO_EVERYONE' } });
  assert.equal(r.ok, true);
  const row = w.db.tables.publications[0];
  assert.deepEqual(row.options, { shadow: false, tiktok: { privacy_level: 'PUBLIC_TO_EVERYONE' } });
  assert.equal(new Date(row.scheduled_for).toISOString(), T0.toISOString());
  assert.equal(row.status, 'queued');
});

test('cancelPost: draft/queued/awaiting_confirm without external_handle only; otherwise not_allowed; another creator not_found', async () => {
  const w = mk();
  await readyMedia(w, C1, M1);
  await readyMedia(w, C1, M2);
  const a = await w.svc.createDraft(C1, { mediaId: M1, accountId: A1 });
  const b = await w.svc.createDraft(C1, { mediaId: M2, accountId: A1 });
  assert.equal((await w.svc.cancelPost(C2, a.id)).error, 'not_found');
  assert.equal((await w.svc.cancelPost(C1, a.id)).ok, true);
  assert.equal(w.db.tables.publications.find((p) => p.id === a.id).status, 'cancelled');
  const rowB = w.db.tables.publications.find((p) => p.id === b.id);
  rowB.status = 'processing'; rowB.external_handle = 'pub-1';
  assert.equal((await w.svc.cancelPost(C1, b.id)).error, 'not_allowed');
  // a cancelled draft can be drafted again (same video, same account)
  const again = await w.svc.createDraft(C1, { mediaId: M1, accountId: A1 });
  assert.deepEqual([again.ok, again.id], [true, a.id]);
  assert.equal(w.db.tables.publications.find((p) => p.id === a.id).status, 'draft');
  assert.match(w.db.calls.find((c) => c.sql.startsWith('INSERT INTO publications') && c.sql.includes('FROM svc_media m')).sql, /social_account_id = EXCLUDED\.social_account_id, source_asset = EXCLUDED\.source_asset/, 'a revived draft points at the account as connected now');
});

test('SVC-4: listPosts and getPost show only the creator\'s own rows (with the account name and media duration)', async () => {
  const w = mk();
  await readyMedia(w, C1, M1);
  await readyMedia(w, C2, M2);
  const a = await w.svc.createDraft(C1, { mediaId: M1, accountId: A1 });
  const b = await w.svc.createDraft(C2, { mediaId: M2, accountId: A2 });
  const l = await w.svc.listPosts(C1, 50);
  assert.deepEqual(l.posts.map((p) => [p.id, p.account_name]), [[a.id, 'tt-open-1']]);
  assert.equal((await w.svc.getPost(C1, b.id)).error, 'not_found');
  const g = await w.svc.getPost(C1, a.id);
  assert.deepEqual([g.post.id, g.post.media_duration_s, g.post.origin], [a.id, 12.5, 'svc']);
  assert.equal((await w.svc.getPost(C1, 'not-a-uuid')).error, 'not_found');
  assert.equal((await w.svc.listPosts('nope')).error, 'creator_id_required');
});

// ---------------------------------------------------------------- deletion / cleanup
test('SVC-36: deleteCreatorData removes the creator\'s svc posts + attempts, media, accounts and creator row — only while status=deleting', async () => {
  const w = mk();
  await readyMedia(w, C1, M1);
  await readyMedia(w, C2, M2);
  const a = await w.svc.createDraft(C1, { mediaId: M1, accountId: A1 });
  const b = await w.svc.createDraft(C2, { mediaId: M2, accountId: A2 });
  w.db.tables.publication_attempts.push({ id: 1, publication_id: a.id }, { id: 2, publication_id: b.id });
  // the operator's pipeline row on C1's account is cancelled and detached, never deleted
  const e = await w.social.enqueuePublication({ channelSlug: 'quotequarry', platform: 'tiktok', accountRef: 'open-1', socialAccountId: A1, sourceKind: 'clip', sourceVideoId: 'yt1', status: 'awaiting_confirm', creatorId: C1 });
  assert.equal((await w.svc.deleteCreatorData(C1)).error, 'not_deleting');
  assert.equal(w.db.tables.publications.length, 3);
  w.db.tables.svc_creators.find((c) => c.id === C1).status = 'deleting';
  const r = await w.svc.deleteCreatorData(C1);
  assert.equal(r.ok, true);
  assert.deepEqual([r.posts, r.attempts, r.media, r.accounts, r.pipelineDetached], [1, 1, 1, 1, 1]);
  assert.deepEqual(w.db.tables.svc_creators.map((c) => c.id), [C2]);
  assert.deepEqual(w.db.tables.svc_media.map((m) => m.creator_id), [C2]);
  assert.deepEqual(w.db.tables.social_accounts.map((x) => x.creator_id), [C2]);
  assert.deepEqual(w.db.tables.publication_attempts.map((x) => x.publication_id), [b.id]);
  const pipe = w.db.tables.publications.find((p) => p.id === e.publication.id);
  assert.deepEqual([pipe.status, pipe.creator_id, pipe.last_error_class], ['cancelled', null, 'account_deleted']);
  assert.equal((await w.svc.deleteCreatorData(C1)).error, 'not_deleting', 'a repeat finds nothing to do');
});

test('SVC-19: mediaDueForCleanup — 3 days unscheduled (Hobby guard), 24 h after the last post went terminal, or deleted by the creator; never while a post is pending', async () => {
  const w = mk();
  const day = 86_400_000;
  const ids = {};
  const uid = (name) => (ids[name] ??= `e${String(Object.keys(ids).length).padStart(7, '0')}-0000-4000-8000-000000000000`);
  const nameOf = (id) => Object.keys(ids).find((k) => ids[k] === id);
  const add = (name, created, status = 'ready', delete_after = null) => w.db.tables.svc_media.push({ id: uid(name), creator_id: C1, blob_pathname: 'svc/' + name, bytes: 1, status, created_at: new Date(T0 - created), delete_after });
  add('fresh', 2 * day);
  add('stale', 4 * day);
  add('posted', 3 * day);
  add('pending', 20 * day);
  add('user-deleted', 1 * day, 'deleted', new Date(T0 - 1000));
  add('blob-gone', 30 * day, 'deleted', null);
  const pub = (name, status, updated, consented = true) => w.db.tables.publications.push({ id: 'p-' + name, media_id: uid(name), creator_id: C1, status, updated_at: new Date(T0 - updated), consented_at: consented ? new Date(T0 - updated) : null, origin: 'svc' });
  pub('posted', 'published', 2 * day);
  pub('pending', 'queued', 1000);
  const r = await w.svc.mediaDueForCleanup({ limit: 10 });
  assert.deepEqual(r.media.map((m) => nameOf(m.id)).sort(), ['posted', 'stale', 'user-deleted']);
  const m = await w.svc.markBlobDeleted(uid('stale'));
  assert.equal(m.ok, true);
  const row = w.db.tables.svc_media.find((x) => x.id === uid('stale'));
  assert.deepEqual([row.status, row.delete_after], ['deleted', null]);
  assert.deepEqual((await w.svc.listCreatorBlobs(C1)).blobs.map((b) => nameOf(b.id)).sort(), ['fresh', 'pending', 'posted', 'user-deleted']);
  assert.equal((await w.svc.markBlobDeleted('stale')).error, 'not_found');
});

test('D11: recordDeletion / getDeletion keep only a code, source and status (no PII); done never goes back to received', async () => {
  const w = mk();
  const code = newDeletionCode();
  assert.match(code, /^[A-Z0-9]{16}$/);
  assert.notEqual(newDeletionCode(), code);
  assert.equal((await w.svc.recordDeletion('bad code', 'creator', 'done')).error, 'bad_code');
  assert.equal((await w.svc.recordDeletion(code, 'someone', 'done')).error, 'bad_source');
  assert.equal((await w.svc.recordDeletion(code, 'tiktok', 'received')).ok, true);
  assert.equal((await w.svc.recordDeletion(code, 'tiktok', 'done')).ok, true);
  await w.svc.recordDeletion(code, 'tiktok', 'received');
  const g = await w.svc.getDeletion(code);
  assert.deepEqual(Object.keys(g.deletion).sort(), ['code', 'created_at', 'done_at', 'source', 'status']);
  assert.deepEqual([g.deletion.status, new Date(g.deletion.done_at).toISOString()], ['done', T0.toISOString()]);
  assert.equal((await w.svc.getDeletion('ZZZZZZZZZZZZZZZZ')).error, 'not_found');
});

test('listDeletingCreators lists only creators stuck in deleting (cleanup resumes them)', async () => {
  const w = mk();
  w.db.tables.svc_creators[0].status = 'deleting';
  assert.deepEqual((await w.svc.listDeletingCreators()).ids, [C1]);
});

test('house pattern: a dead database degrades to { ok:false } and never throws', async () => {
  const db = makeSocialFakeDb({ fail: true });
  const svc = makeSvcMediaStore({ dbClient: db.client, warn: () => {} });
  for (const r of [await svc.listMedia(C1), await svc.createDraft(C1, { mediaId: M1, accountId: A1 }), await svc.deleteCreatorData(C1), await svc.storeBytesTotal()]) assert.equal(r.ok, false);
  assert.throws(() => makeSvcMediaStore({}), /dbClient/);
});
