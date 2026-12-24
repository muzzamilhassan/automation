// #132 public service, slice S8 — the daily svc cleanup (spec N2 Hobby
// guards, D6 retention, SVC-36 leftovers, D12 public logs). runSvcCleanup on
// the REAL svc media store over the in-memory fake db; the script and the
// workflow by running/reading them. QA: docs/qa/svc-s8-qa.md rows 11–14.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { makeSvcOps, makeDeletionFlow, runSvcCleanup } from '../studio/lib/svc/svc-deletion.mjs';
import { makeSvcMediaStore, mediaPathname } from '../studio/lib/svc/svc-store-media.mjs';
import { makeSocialStore } from '../lib/social/social-store.mjs';
import { makeSvcOpsFakeDb, fakeSvcStore } from './fixtures/svc-ops-fake-sql.mjs';

const T0 = new Date('2026-12-23T03:00:00Z');
const H = 3_600_000;
const D = 24 * H;
const C1 = 'c1111111-1111-4111-8111-111111111111';
const C2 = 'c2222222-2222-4222-8222-222222222222';
const CDEL = 'cdddddd1-1111-4111-8111-111111111111';
const id = (n) => `a${String(n).padStart(7, '0')}-1111-4111-8111-111111111111`;
const TOKEN = 'vercel_blob_rw_svc_TEST';

function world({ tables = {}, blobFails = false } = {}) {
  const db = makeSvcOpsFakeDb(tables);
  const t = db.tables;
  const now = () => T0;
  const ops = makeSvcOps({ dbClient: db.client, now, warn: () => {} });
  const mediaStore = makeSvcMediaStore({ dbClient: db.client, now, warn: () => {} });
  const socialStore = makeSocialStore({ dbClient: db.client, now, warn: () => {} });
  if (t.svc_creators) {
    t.svc_creators.push(
      { id: C1, email: 'one@example.com', status: 'active', created_at: T0 },
      { id: C2, email: 'two@example.com', status: 'active', created_at: T0 },
      { id: CDEL, email: 'gone@example.com', status: 'deleting', created_at: T0 },
    );
  }
  const media = (n, creator_id, status, created_at, extra = {}) => t.svc_media.push({ id: id(n), creator_id, blob_pathname: mediaPathname(creator_id, id(n)), status, bytes: '10', created_at, delete_after: null, ...extra });
  media(1, C1, 'deleted', new Date(+T0 - 2 * H), { delete_after: new Date(+T0 - H) }); // creator deleted it → due
  media(2, C1, 'ready', new Date(+T0 - 4 * D)); // never scheduled, 4 days → due (3-day guard)
  media(3, C1, 'ready', new Date(+T0 - 2 * D)); // never scheduled, 2 days → keep
  media(4, C2, 'ready', new Date(+T0 - 5 * D)); // queued post uses it → keep
  media(5, C2, 'ready', new Date(+T0 - 5 * D)); // post published 30 h ago → due (24 h after terminal)
  media(6, C2, 'ready', new Date(+T0 - 5 * D)); // post published 3 h ago → keep
  media(7, CDEL, 'ready', new Date(+T0 - H)); // creator being deleted (step 1 takes it)
  const pub = (pid, media_id, creator_id, status, updated_at) => t.publications.push({ id: pid, dedupe_key: pid, origin: 'svc', platform: 'tiktok', creator_id, media_id, status, updated_at, created_at: updated_at, consented_at: updated_at, attempts: 0 });
  pub('p4', id(4), C2, 'queued', new Date(+T0 - D));
  pub('p5', id(5), C2, 'published', new Date(+T0 - 30 * H));
  pub('p6', id(6), C2, 'published', new Date(+T0 - 3 * H));
  t.publications.push({ id: 'pipe', dedupe_key: 'pipe', origin: 'pipeline', channel_slug: 'quotequarry', creator_id: null, platform: 'facebook', status: 'queued', updated_at: T0, attempts: 0 });
  t.svc_sessions.push(
    { id: 1, creator_id: C1, revoked: false, expires_at: new Date(+T0 - H), last_used: new Date(+T0 - 2 * D) }, // expired
    { id: 2, creator_id: C1, revoked: true, expires_at: new Date(+T0 + 9 * D), last_used: new Date(+T0 - 2 * D) }, // revoked 2 days ago
    { id: 3, creator_id: C1, revoked: true, expires_at: new Date(+T0 + 9 * D), last_used: new Date(+T0 - H) }, // revoked just now → keep a day
    { id: 4, creator_id: C2, revoked: false, expires_at: new Date(+T0 + 9 * D), last_used: T0 }, // live
  );
  const blobCalls = [];
  const blobDel = async (paths, opts) => { blobCalls.push({ paths: [...paths], opts }); if (blobFails) throw new Error('blob store down'); };
  const flowLogs = [];
  const flow = makeDeletionFlow({ ops, svcStore: fakeSvcStore(t), mediaStore, socialStore, env: { MASTER_KEY: 'k' }, revoke: async () => ({ ok: true }), blobDel, blobToken: TOKEN, log: (m) => flowLogs.push(m) });
  const logs = [];
  const run = (apply) => runSvcCleanup({ ops, mediaStore, flow, blobDel, blobToken: TOKEN, apply, log: (m) => logs.push(m) });
  return { db, t, run, blobCalls, logs, flowLogs };
}

const statuses = (t) => Object.fromEntries(t.svc_media.map((m) => [m.id.slice(0, 8), m.status]));

test('N2 / D6: the dry run (the default) only counts — no blob deleted, no row changed', async () => {
  const w = world();
  const before = JSON.stringify(w.t);
  const r = await w.run(false);
  assert.equal(r.ok, true);
  assert.equal(r.apply, false);
  assert.deepEqual([r.deletions, r.blobs, r.sessions], [1, 3, 2]);
  assert.equal(w.blobCalls.length, 0);
  assert.equal(JSON.stringify(w.t), before);
  assert.ok(!w.db.calls.some((c) => /^(UPDATE|DELETE|INSERT|WITH)/.test(c.sql)), 'dry run writes nothing');
});

test('N2 / D6 / SVC-36: --apply finishes pending deletions, deletes due blobs by pathname with the svc token, marks rows, removes dead sessions', async () => {
  const w = world();
  const r = await w.run(true);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual([r.deletions, r.deletionsFinished, r.blobs, r.blobsDeleted, r.sessions, r.errors], [1, 1, 3, 3, 2, 0]);
  // the deleting creator is gone, with its media and blob
  assert.equal(w.t.svc_creators.some((c) => c.id === CDEL), false);
  assert.equal(w.t.svc_media.some((m) => m.creator_id === CDEL), false);
  assert.deepEqual(w.blobCalls[0].paths, [mediaPathname(CDEL, id(7))]);
  // due blobs: 1 (creator-deleted), 2 (unscheduled 4 days), 5 (24 h after its post finished)
  const cleanupCall = w.blobCalls[1];
  assert.deepEqual(cleanupCall.paths.sort(), [mediaPathname(C1, id(1)), mediaPathname(C1, id(2)), mediaPathname(C2, id(5))].sort());
  assert.deepEqual(cleanupCall.opts, { token: TOKEN });
  const s = statuses(w.t);
  assert.deepEqual([s[id(1).slice(0, 8)], s[id(2).slice(0, 8)], s[id(5).slice(0, 8)]], ['deleted', 'deleted', 'deleted']);
  assert.deepEqual([s[id(3).slice(0, 8)], s[id(4).slice(0, 8)], s[id(6).slice(0, 8)]], ['ready', 'ready', 'ready']);
  assert.equal(w.t.svc_media.find((m) => m.id === id(1)).delete_after, null);
  // sessions: expired + revoked-a-day-ago go; fresh revoked + live stay
  assert.deepEqual(w.t.svc_sessions.map((x) => x.id).sort(), [3, 4]);
  // the owner's pipeline row untouched
  assert.equal(w.t.publications.find((p) => p.id === 'pipe').status, 'queued');
  // a second run has nothing left
  w.blobCalls.length = 0;
  const again = await w.run(true);
  assert.deepEqual([again.deletions, again.blobs, again.sessions, w.blobCalls.length], [0, 0, 0, 0]);
});

test('N2: never a path of another shape, and never list()', async () => {
  const w = world();
  w.t.svc_media.find((m) => m.id === id(2)).blob_pathname = 'channels/quotequarry/thumb.png';
  const r = await w.run(true);
  assert.equal(r.blobsSkipped, 1);
  assert.ok(!w.blobCalls.flatMap((c) => c.paths).includes('channels/quotequarry/thumb.png'));
  assert.equal(w.t.svc_media.find((m) => m.id === id(2)).status, 'ready');
  const src = fs.readFileSync('scripts/svc-cleanup.mjs', 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(src, /\blist\(|import \{[^}]*\blist\b/);
});

test('N2: a Blob failure keeps the rows (retried next run) and the run reports an error', async () => {
  const w = world({ blobFails: true });
  const r = await w.run(true);
  assert.equal(r.ok, false);
  assert.ok(r.errors >= 1);
  assert.equal(r.blobsDeleted, 0);
  assert.deepEqual([statuses(w.t)[id(2).slice(0, 8)]], ['ready']);
  assert.ok(w.t.svc_media.some((m) => m.id === id(1) && m.delete_after !== null));
});

test('D12: cleanup logs only counts and 8-character prefixes — no email, full id or blob path', async () => {
  for (const apply of [false, true]) {
    const w = world();
    await w.run(apply);
    const text = [...w.logs, ...w.flowLogs].join('\n');
    assert.match(text, /done: deletions=1/);
    for (const bad of ['@example.com', C1, C2, CDEL, id(1), 'svc/', TOKEN]) assert.ok(!text.includes(bad), `${apply}: ${bad}`);
  }
});

test('svc tables not created yet → "nothing to clean", no statement but the presence check, no DDL', async () => {
  const db = makeSvcOpsFakeDb({ svcCreators: false, svcMedia: false, svcSessions: false });
  const logs = [];
  const ops = makeSvcOps({ dbClient: db.client, warn: () => {} });
  const mediaStore = makeSvcMediaStore({ dbClient: db.client, warn: () => {} });
  const r = await runSvcCleanup({ ops, mediaStore, flow: null, apply: true, log: (m) => logs.push(m) });
  assert.deepEqual([r.ok, r.skipped], [true, 'no_tables']);
  assert.equal(db.calls.length, 1);
  assert.match(logs.join('\n'), /not created yet/);
});

test('database down → not ok, no crash', async () => {
  const db = makeSvcOpsFakeDb({ fail: true });
  const ops = makeSvcOps({ dbClient: db.client, warn: () => {} });
  const r = await runSvcCleanup({ ops, mediaStore: null, flow: null, apply: true, log: () => {} });
  assert.equal(r.ok, false);
});

// ------------------------------------------------------------------ the script
function runScript(env, args = []) {
  const clean = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...env };
  return spawnSync(process.execPath, ['scripts/svc-cleanup.mjs', ...args], { env: clean, encoding: 'utf8', timeout: 30_000 });
}

test('N2: with no DATABASE_URL, SVC_BLOB_READ_WRITE_TOKEN or MASTER_KEY the script prints a notice and exits 0', () => {
  const a = runScript({});
  assert.equal(a.status, 0, a.stderr);
  assert.match(a.stdout, /::notice::.*DATABASE_URL/);
  const b = runScript({ DATABASE_URL: 'postgres://u:p@127.0.0.1:1/db' });
  assert.equal(b.status, 0, b.stderr);
  assert.match(b.stdout, /::notice::.*SVC_BLOB_READ_WRITE_TOKEN/);
  assert.ok(!b.stdout.includes('u:p@'));
  // no MASTER_KEY = TikTok tokens can't be read, so a revoke would be skipped silently: don't run at all
  const c = runScript({ DATABASE_URL: 'postgres://u:p@127.0.0.1:1/db', SVC_BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_x' });
  assert.equal(c.status, 0, c.stderr);
  assert.match(c.stdout, /::notice::.*MASTER_KEY/);
  assert.ok(!c.stdout.includes('vercel_blob_rw_x'));
});

test('N2: the script is a dry run unless --apply, reads only the svc Blob token and does not load .env itself', () => {
  const src = fs.readFileSync('scripts/svc-cleanup.mjs', 'utf8');
  assert.match(src, /process\.argv\.includes\('--apply'\)/);
  assert.match(src, /process\.env\.SVC_BLOB_READ_WRITE_TOKEN/);
  const code = src.replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /[^_]BLOB_READ_WRITE_TOKEN|loadEnv/);
  assert.match(src, /runSvcCleanup/);
});

test('N2: svc-cleanup.yml — manual run + daily 03:00 UTC schedule (owner switched it on 24 Dec), read-only, svc secrets only', () => {
  const y = fs.readFileSync('.github/workflows/svc-cleanup.yml', 'utf8');
  assert.match(y, /^\s*workflow_dispatch:/m);
  assert.match(y, /^ {2}schedule:\s*$/m, 'the daily schedule is on');
  assert.match(y, /^ {4}- cron: '0 3 \* \* \*'/m, 'once a day at 03:00 UTC, nothing more often');
  assert.equal((y.match(/- cron:/g) || []).length, 1, 'exactly one schedule');
  assert.match(y, /permissions:\s*\n\s*contents: read/);
  assert.match(y, /SVC_BLOB_READ_WRITE_TOKEN: \$\{\{ secrets\.SVC_BLOB_READ_WRITE_TOKEN \}\}/);
  assert.doesNotMatch(y, /secrets\.BLOB_READ_WRITE_TOKEN/);
  assert.match(y, /node scripts\/svc-cleanup\.mjs/);
  assert.match(y, /--apply/);
});
