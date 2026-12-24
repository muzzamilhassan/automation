// #132 public service, slice S3 (spec D4, D5, data model; ADR-B; EARS SVC-4,
// SVC-6, SVC-12, SVC-13, SVC-14, SVC-15, SVC-29). The owner's rows (creator_id
// NULL) behave exactly as before; a creator's rows are never touched by the
// panel's global functions and never reachable by another creator.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { makeSocialStore, PUBLICATION_STATUSES, SVC_PER_CREATOR_PER_RUN } from '../lib/social/social-store.mjs';
import { encryptToken, tokenAad } from '../lib/social/social-vault.mjs';
import { makeSocialFakeDb } from './fixtures/social-fake-db.mjs';

const SAVED = process.env.MASTER_KEY;
beforeEach(() => { process.env.MASTER_KEY = 'tenancy-test-key-' + 'e'.repeat(32); });
afterEach(() => { if (SAVED === undefined) delete process.env.MASTER_KEY; else process.env.MASTER_KEY = SAVED; });

const T0 = new Date('2026-12-23T10:00:00Z');
const C1 = 'c1111111-1111-4111-8111-111111111111';
const C2 = 'c2222222-2222-4222-8222-222222222222';
const PAGE = '114550268199751';
const mk = () => {
  const db = makeSocialFakeDb();
  let now = T0;
  const store = makeSocialStore({ dbClient: db.client, warn: () => {}, now: () => now });
  return { db, store, setNow: (d) => { now = d; } };
};
const v2For = (id) => encryptToken({ access_token: 'act.' + 'a'.repeat(30), refresh_token: 'rft.' + 'b'.repeat(30) }, { aad: tokenAad(id) });

/** Connect a TikTok account for a creator the way the connect flow will: reserve the id, bind the token to it, upsert. */
async function connectCreator(store, creatorId, externalId, extra = {}) {
  const r = await store.reserveAccountId('tiktok', externalId, creatorId);
  if (!r.ok) return r;
  return store.upsertCreatorAccount({ creatorId, id: r.id, platform: 'tiktok', externalId, displayName: 'tt ' + externalId, tokenEnc: v2For(r.id), scopes: ['user.info.basic', 'video.publish'], ...extra });
}

// ---------------------------------------------------------------- schema
test('data model: tenancy DDL is additive — new nullable columns, constant default, IF NOT EXISTS, guarded constraints', async () => {
  const { db, store } = mk();
  await store.ensureSchema();
  const ddl = db.calls.map((c) => c.sql).join('\n');
  assert.match(ddl, /ALTER TABLE social_accounts ADD COLUMN IF NOT EXISTS creator_id uuid;/);
  assert.match(ddl, /ALTER TABLE social_accounts ADD COLUMN IF NOT EXISTS refresh_lease_until timestamptz;/);
  assert.match(ddl, /CREATE INDEX IF NOT EXISTS social_accounts_creator_idx ON social_accounts \(creator_id, platform\)/);
  assert.match(ddl, /ALTER TABLE publications ADD COLUMN IF NOT EXISTS creator_id uuid;/);
  assert.match(ddl, /ALTER TABLE publications ADD COLUMN IF NOT EXISTS origin text NOT NULL DEFAULT 'pipeline' CHECK \(origin IN \('pipeline', 'svc'\)\);/);
  assert.match(ddl, /ALTER TABLE publications ADD COLUMN IF NOT EXISTS media_id uuid;/);
  assert.match(ddl, /ALTER TABLE publications ADD COLUMN IF NOT EXISTS consented_at timestamptz;/);
  assert.match(ddl, /ALTER TABLE publications ALTER COLUMN channel_slug DROP NOT NULL;/);
  assert.match(ddl, /ADD CONSTRAINT publications_tenant_check CHECK \(\(origin = 'pipeline' AND channel_slug IS NOT NULL\) OR \(origin = 'svc' AND creator_id IS NOT NULL AND media_id IS NOT NULL\)\)/);
  assert.match(ddl, /ADD CONSTRAINT publications_status_check CHECK \(status IN \('draft', 'queued', 'awaiting_confirm', 'uploading', 'processing', 'scheduled', 'published', 'held', 'failed', 'cancelled'\)\)/);
  assert.match(ddl, /CREATE INDEX IF NOT EXISTS publications_creator_idx ON publications \(creator_id, created_at DESC\)/);
  // a lock wait is capped, so a busy table never queues the live publisher behind the migration
  assert.match(ddl, /set_config\('lock_timeout', '10s', true\)/);
  // never destructive: nothing dropped except the status CHECK being widened, nothing tightened, no type change
  assert.doesNotMatch(ddl, /DROP TABLE|DROP COLUMN|SET NOT NULL|ALTER COLUMN \w+ TYPE|TRUNCATE|DELETE FROM/);
  assert.deepEqual([...ddl.matchAll(/DROP CONSTRAINT IF EXISTS (\w+)/g)].map((m) => m[1]), ['publications_status_check']);
  assert.ok(PUBLICATION_STATUSES.includes('draft'));
});

test('data model: the old three-part CREATE TABLE text is untouched, so a fresh database ends in the same shape', async () => {
  const { db, store } = mk();
  await store.ensureSchema();
  const create = db.calls.find((c) => c.sql.startsWith('CREATE TABLE IF NOT EXISTS publications')).sql;
  assert.match(create, /channel_slug text NOT NULL/);
});

// ---------------------------------------------------------------- SVC-6
test('SVC-6: listAccounts lists only panel rows (creator_id NULL)', async () => {
  const { store } = mk();
  await store.upsertAccount({ platform: 'facebook', externalId: PAGE, displayName: 'Reliq North', tokenEnc: 'e' });
  await connectCreator(store, C1, 'open-c1');
  const r = await store.listAccounts();
  assert.equal(r.ok, true);
  assert.deepEqual(r.accounts.map((a) => a.external_id), [PAGE]);
});

test('SVC-6: revokeMetaAccounts revokes every panel Meta row and never a creator row', async () => {
  const { db, store } = mk();
  await store.upsertAccount({ platform: 'facebook', externalId: PAGE, tokenEnc: 'e1' });
  await store.upsertAccount({ platform: 'instagram', externalId: 'ig1', tokenEnc: null });
  const c = await store.reserveAccountId('facebook', '999', C1);
  await store.upsertCreatorAccount({ creatorId: C1, id: c.id, platform: 'facebook', externalId: '999', tokenEnc: v2For(c.id) });
  const r = await store.revokeMetaAccounts({ reason: 'disconnected by owner' });
  assert.equal(r.revoked.length, 2);
  const creatorRow = db.tables.social_accounts.find((a) => a.creator_id === C1);
  assert.equal(creatorRow.status, 'connected');
  assert.ok(creatorRow.token_enc.startsWith('v2.'));
});

test('SVC-6: pruneUnmappedPages deletes only unmapped panel Pages and their Instagram rows, never a creator row', async () => {
  const { db, store } = mk();
  const keep = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, accountType: 'page', tokenEnc: 'e' });
  const drop = await store.upsertAccount({ platform: 'facebook', externalId: '222', accountType: 'page', tokenEnc: 'e' });
  await store.upsertAccount({ platform: 'instagram', externalId: 'ig-drop', parentAccountId: drop.account.id });
  const c = await store.reserveAccountId('facebook', '333', C1);
  await store.upsertCreatorAccount({ creatorId: C1, id: c.id, platform: 'facebook', externalId: '333', accountType: 'page', tokenEnc: v2For(c.id) });
  const r = await store.pruneUnmappedPages([PAGE]);
  assert.deepEqual([r.deletedPages, r.deletedInstagram], [1, 1]);
  assert.deepEqual(db.tables.social_accounts.map((a) => a.external_id).sort(), ['333', PAGE].sort());
  assert.ok(keep.ok);
});

test('SVC-6: destinationRefs reads channel_destinations only (no tenant data lives there)', async () => {
  const { db, store } = mk();
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  const r = await store.destinationRefs('facebook');
  assert.deepEqual(r.refs, [PAGE]);
  const q = db.calls.find((c) => c.sql.startsWith('SELECT DISTINCT account_ref')).sql;
  assert.doesNotMatch(q, /social_accounts/);
});

test('D4: linkDestinations links a panel row as today, refuses a creator row, and allows only the operator\'s own row', async () => {
  const { db, store } = mk();
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'tiktok', accountRef: 'open-op' });
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE });
  const panel = await store.upsertAccount({ platform: 'facebook', externalId: PAGE, tokenEnc: 'e' });
  assert.deepEqual((await store.linkDestinations({ platform: 'facebook', accountRef: PAGE, accountId: panel.account.id })).linked, ['quotequarry']);
  const op = await connectCreator(store, C1, 'open-op');
  assert.deepEqual((await store.linkDestinations({ platform: 'tiktok', accountRef: 'open-op', accountId: op.account.id })).linked, [], 'a creator row is never linked without the operator id');
  assert.deepEqual((await store.linkDestinations({ platform: 'tiktok', accountRef: 'open-op', accountId: op.account.id, operatorId: C2 })).linked, [], 'another creator id does not unlock it');
  assert.deepEqual((await store.linkDestinations({ platform: 'tiktok', accountRef: 'open-op', accountId: op.account.id, operatorId: C1 })).linked, ['quotequarry']);
  assert.equal(db.tables.channel_destinations.find((d) => d.platform === 'tiktok').social_account_id, op.account.id);
});

test('SVC-6: seedInstagramDestinations ignores creator-owned Pages and Instagram rows', async () => {
  const { db, store } = mk();
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: '444' });
  const c = await store.reserveAccountId('facebook', '444', C1);
  await store.upsertCreatorAccount({ creatorId: C1, id: c.id, platform: 'facebook', externalId: '444', accountType: 'page', tokenEnc: v2For(c.id) });
  db.tables.channel_destinations[0].social_account_id = c.id; // even if a destination somehow pointed at it
  const ig = await store.reserveAccountId('instagram', 'ig-c1', C1);
  await store.upsertCreatorAccount({ creatorId: C1, id: ig.id, platform: 'instagram', externalId: 'ig-c1', parentAccountId: c.id, tokenEnc: v2For(ig.id) });
  const r = await store.seedInstagramDestinations();
  assert.equal(r.created, 0);
  assert.equal(db.tables.channel_destinations.filter((d) => d.platform === 'instagram').length, 0);
});

// ---------------------------------------------------------------- SVC-12 / SVC-13
test('SVC-12: a creator connects, reconnects (same row, token_rev+1); another creator or the panel is refused owned_by_other', async () => {
  const { db, store } = mk();
  const a = await connectCreator(store, C1, 'open-1');
  assert.equal(a.ok, true);
  assert.equal(db.tables.social_accounts[0].creator_id, C1);
  const again = await connectCreator(store, C1, 'open-1', { displayName: 'renamed' });
  assert.equal(again.account.id, a.account.id);
  assert.equal(db.tables.social_accounts.length, 1);
  assert.equal(db.tables.social_accounts[0].token_rev, 1);
  assert.equal(db.tables.social_accounts[0].display_name, 'renamed');
  const before = JSON.stringify(db.tables.social_accounts);
  assert.equal((await connectCreator(store, C2, 'open-1')).error, 'owned_by_other');
  // even skipping reserveAccountId, the upsert itself refuses to overwrite another tenant's row
  assert.equal((await store.upsertCreatorAccount({ creatorId: C2, id: a.account.id, platform: 'tiktok', externalId: 'open-1', tokenEnc: v2For(a.account.id) })).error, 'owned_by_other');
  assert.equal(JSON.stringify(db.tables.social_accounts), before, 'nothing saved');
});

test('SVC-12: the panel upsert never takes over a creator-owned row; a creator never takes over a panel row', async () => {
  const { db, store } = mk();
  await connectCreator(store, C1, 'open-1');
  const r = await store.upsertAccount({ platform: 'tiktok', externalId: 'open-1', tokenEnc: 'panel-enc' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'owned_by_other');
  assert.equal(db.tables.social_accounts[0].creator_id, C1);
  assert.ok(db.tables.social_accounts[0].token_enc.startsWith('v2.'));
  await store.upsertAccount({ platform: 'facebook', externalId: PAGE, tokenEnc: 'e' });
  assert.equal((await store.reserveAccountId('facebook', PAGE, C1)).error, 'owned_by_other');
});

test('SVC-13: creator rows take only v2 tokens; a reconnect race that changed the row id is reported, never saved', async () => {
  const { db, store } = mk();
  const r = await store.reserveAccountId('tiktok', 'open-9', C1);
  assert.equal(r.existing, false);
  const v1 = encryptToken({ access_token: 'x' });
  assert.equal((await store.upsertCreatorAccount({ creatorId: C1, id: r.id, platform: 'tiktok', externalId: 'open-9', tokenEnc: v1 })).error, 'token_must_be_v2');
  assert.equal(db.tables.social_accounts.length, 0);
  await store.upsertCreatorAccount({ creatorId: C1, id: r.id, platform: 'tiktok', externalId: 'open-9', tokenEnc: v2For(r.id) });
  const stale = '0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f';
  const x = await store.upsertCreatorAccount({ creatorId: C1, id: stale, platform: 'tiktok', externalId: 'open-9', tokenEnc: v2For(stale) });
  assert.equal(x.error, 'id_changed', 'a token bound to another id must never land in this row');
  assert.equal((await store.reserveAccountId('tiktok', 'open-9', C1)).id, r.id);
});

test('SVC-4: creator account reads are scoped — another creator gets not_found', async () => {
  const { store } = mk();
  const a = await connectCreator(store, C1, 'open-1');
  await connectCreator(store, C2, 'open-2');
  const l = await store.listCreatorAccounts(C1);
  assert.deepEqual(l.accounts.map((x) => x.external_id), ['open-1']);
  assert.ok(!('token_enc' in l.accounts[0]));
  const t = await store.getCreatorAccountToken(C1, a.account.id);
  assert.ok(t.account.token_enc.startsWith('v2.'));
  assert.equal((await store.getCreatorAccountToken(C2, a.account.id)).error, 'not_found');
  assert.equal((await store.listCreatorAccounts('not-a-uuid')).error, 'creator_id_required');
  const f = await store.findAccountByExternalId('tiktok', 'open-1');
  assert.deepEqual([f.account.id, f.account.creator_id], [a.account.id, C1]);
  assert.ok(!('token_enc' in f.account));
});

// ---------------------------------------------------------------- SVC-15
test('SVC-15: deleteCreatorAccount deletes the row, cancels its posts that have no external_handle, unlinks destinations; another creator gets not_found', async () => {
  const { db, store } = mk();
  const a = await connectCreator(store, C1, 'open-1');
  await store.seedDestination({ channelSlug: 'quotequarry', platform: 'tiktok', accountRef: 'open-1' });
  await store.linkDestinations({ platform: 'tiktok', accountRef: 'open-1', accountId: a.account.id, operatorId: C1 });
  const mkRow = (id, status, handle = null) => db.tables.publications.push({ id, dedupe_key: id, platform: 'tiktok', social_account_id: a.account.id, status, external_handle: handle, origin: 'svc', creator_id: C1, media_id: 'm', updated_at: T0, created_at: T0 });
  mkRow('p-draft', 'draft'); mkRow('p-queued', 'queued'); mkRow('p-wait', 'awaiting_confirm'); mkRow('p-held', 'held');
  mkRow('p-sent', 'processing', 'pub-1'); mkRow('p-done', 'published', 'pub-2');
  assert.equal((await store.deleteCreatorAccount(C2, a.account.id)).error, 'not_found');
  assert.equal(db.tables.social_accounts.length, 1);
  const r = await store.deleteCreatorAccount(C1, a.account.id);
  assert.deepEqual([r.ok, r.cancelledPosts], [true, 4]);
  assert.equal(db.tables.social_accounts.length, 0);
  const st = Object.fromEntries(db.tables.publications.map((p) => [p.id, p.status]));
  assert.deepEqual(st, { 'p-draft': 'cancelled', 'p-queued': 'cancelled', 'p-wait': 'cancelled', 'p-held': 'cancelled', 'p-sent': 'processing', 'p-done': 'published' });
  assert.equal(db.tables.channel_destinations[0].social_account_id, null);
  assert.equal((await store.deleteCreatorAccount(C1, a.account.id)).error, 'not_found', 'repeat is harmless');
});

// ---------------------------------------------------------------- SVC-14 (store half)
test('SVC-14: rotateToken is a compare-and-set on token_rev — exactly one of two racers wins', async () => {
  const { db, store } = mk();
  const a = await connectCreator(store, C1, 'open-1');
  const id = a.account.id;
  const t = await store.getAccountToken(id);
  assert.equal(t.account.token_rev, 0);
  const exp = { accessExpiresAt: new Date(T0.getTime() + 86_400_000), refreshExpiresAt: new Date(T0.getTime() + 365 * 86_400_000) };
  const [x, y] = await Promise.all([store.rotateToken(id, 0, v2For(id), exp), store.rotateToken(id, 0, v2For(id), exp)]);
  assert.deepEqual([x.rotated, y.rotated].sort(), [false, true]);
  assert.equal(db.tables.social_accounts[0].token_rev, 1);
  assert.equal(new Date(db.tables.social_accounts[0].access_expires_at).toISOString(), exp.accessExpiresAt.toISOString());
  assert.equal((await store.rotateToken(id, 1, encryptToken({ a: 1 }))).error, 'token_must_be_v2', 'a creator row never gets a v1 token');
});

test('SVC-14: the refresh lease goes to one taker until it expires or the token rotates', async () => {
  const { store, setNow } = mk();
  const a = await connectCreator(store, C1, 'open-1');
  const id = a.account.id;
  assert.equal((await store.takeRefreshLease(id, 0)).leased, true);
  assert.equal((await store.takeRefreshLease(id, 0)).leased, false);
  setNow(new Date(T0.getTime() + 61_000));
  assert.equal((await store.takeRefreshLease(id, 0)).leased, true, 'an expired lease can be retaken');
  assert.equal((await store.takeRefreshLease(id, 5)).leased, false, 'a stale token_rev never gets the lease');
});

test('rotateToken on a panel row keeps today\'s format rules (v1 allowed)', async () => {
  const { store } = mk();
  const p = await store.upsertAccount({ platform: 'tiktok', externalId: 'panel-tt', tokenEnc: 'e' });
  const r = await store.rotateToken(p.account.id, 0, encryptToken({ a: 1 }));
  assert.equal(r.rotated, true);
});

// ---------------------------------------------------------------- claimDue fairness (SVC-29) + pipeline rows
test('SVC-29: claimDue takes at most 3 svc rows per creator per run, oldest first; pipeline rows and drafts as before', async () => {
  const { db, store } = mk();
  assert.equal(SVC_PER_CREATOR_PER_RUN, 3);
  await store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE, sourceKind: 'clip', sourceVideoId: 'pipe-1' });
  const svc = (id, creator, status = 'queued', i = 0) => db.tables.publications.push({ id, dedupe_key: id, platform: 'tiktok', status, origin: 'svc', creator_id: creator, media_id: 'm-' + id, attempts: 0, next_attempt_at: null, scheduled_for: null, external_handle: null, created_at: new Date(T0.getTime() - 100_000 + i), updated_at: T0 });
  for (let i = 0; i < 5; i++) svc('a' + i, C1, 'queued', i);
  svc('b0', C2, 'queued', 10);
  svc('d0', C2, 'draft', 11);
  const c = await store.claimDue({ limit: 20 });
  const ids = c.claimed.map((r) => r.id).sort();
  // C1's rows picked by creator, not by id prefix: the pipeline row's id is a
  // random UUID and starts with 'a' one run in 16 (CI runs 51384561514, 51618196855)
  assert.deepEqual(c.claimed.filter((r) => r.creator_id === C1).map((r) => r.id).sort(), ['a0', 'a1', 'a2']);
  assert.ok(ids.includes('b0'));
  assert.ok(!ids.includes('d0'), 'a draft is never claimable');
  assert.equal(c.claimed.filter((r) => r.source_video_id === 'pipe-1').length, 1);
  const next = await store.claimDue({ limit: 20 });
  assert.deepEqual(next.claimed.map((r) => r.id).sort(), ['a3', 'a4']);
});

test('D9: enqueuePublication records the account\'s creator for an operator TikTok row born awaiting_confirm; default stays pipeline/NULL', async () => {
  const { db, store } = mk();
  const r = await store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'tiktok', accountRef: 'open-op', sourceKind: 'clip', sourceVideoId: 'v1', status: 'awaiting_confirm', creatorId: C1 });
  assert.equal(r.ok, true);
  assert.equal(r.publication.status, 'awaiting_confirm');
  assert.equal(db.tables.publications[0].creator_id, C1);
  assert.equal(db.tables.publications[0].origin, 'pipeline');
  await store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE, sourceKind: 'clip', sourceVideoId: 'v1' });
  assert.equal(db.tables.publications[1].creator_id, null);
  assert.equal((await store.enqueuePublication({ channelSlug: 'quotequarry', platform: 'facebook', accountRef: PAGE, sourceKind: 'clip', sourceVideoId: 'v2', creatorId: 'nope' })).error, 'invalid_creator_id');
});

test('getAccountToken / getAccount expose creator_id (publisher tenant check) and token_rev, never more token material', async () => {
  const { store } = mk();
  const a = await connectCreator(store, C1, 'open-1');
  const t = await store.getAccountToken(a.account.id);
  assert.equal(t.account.creator_id, C1);
  assert.equal(t.account.token_rev, 0);
  const g = await store.getAccount(a.account.id);
  assert.equal(g.account.creator_id, C1);
  assert.ok(!('token_enc' in g.account));
});
