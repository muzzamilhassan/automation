// docs/qa/warnings-real-first-qa.md — the open-alert list puts real problems
// first, so the 200-row cap can never hide one behind newer advisories.
// The store's real SQL runs on Node's built-in SQLite (a tiny adapter maps the
// Postgres-only bits: $n placeholders, ::text casts, schema DDL).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { makeWarningsStore } from '../studio/lib/warnings-store.mjs';

function sqliteClient(rows) {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE warnings (id INTEGER PRIMARY KEY, channel_id TEXT, severity TEXT, code TEXT, title TEXT, state TEXT, created_at TEXT, blocks_publishing INTEGER)`);
  const ins = db.prepare('INSERT INTO warnings (id, channel_id, severity, code, title, state, created_at, blocks_publishing) VALUES (?, ?, ?, ?, ?, ?, ?, 0)');
  for (const r of rows) ins.run(r.id, r.channel_id, r.severity, r.code, r.title || r.code, r.state || 'open', r.created_at);
  const seen = [];
  const client = async (text, params = []) => {
    const s = String(text).trim();
    if (/^(CREATE|ALTER|DO)\b/i.test(s)) return []; // the store's lazy schema
    seen.push(s);
    const sql = s.replace(/\$(\d+)::\w+/g, '?$1').replace(/\$(\d+)/g, '?$1');
    return db.prepare(sql).all(...params);
  };
  return { client, seen };
}

const day = (n) => new Date(Date.UTC(2026, 10, 1 + n)).toISOString(); // 2 Nov + n
// 200 newer advisories (the live upload_orphan flood) + 1 OLDER real alert (15 Nov)
function flood() {
  const rows = [{ id: 1, channel_id: 'quotequarry', severity: 'action_required', code: 'doc_template_foreign_format', created_at: day(13) }];
  for (let i = 0; i < 200; i++) rows.push({ id: 100 + i, channel_id: 'money-rulebook', severity: 'advisory', code: 'upload_orphan', created_at: day(20 + (i % 30)) });
  return rows;
}

test('R1: an older action_required alert is never pushed out of the 200 by newer advisories', async () => {
  const { client } = sqliteClient(flood());
  const r = await makeWarningsStore(client).listWarnings({});
  assert.equal(r.ok, true);
  assert.equal(r.rows.length, 200);
  assert.ok(r.rows.some((w) => w.code === 'doc_template_foreign_format'), 'the real alert is listed');
  assert.equal(r.rows[0].code, 'doc_template_foreign_format', 'real problems come first');
});

test('R1: real severities first (blocking, action_required, warning together), newest first inside each group, then the rest', async () => {
  const { client } = sqliteClient([
    { id: 1, channel_id: 'a', severity: 'advisory', code: 'x', created_at: day(9) },
    { id: 2, channel_id: 'a', severity: 'warning', code: 'y', created_at: day(1) },
    { id: 3, channel_id: 'a', severity: 'blocking', code: 'z', created_at: day(3) },
    { id: 4, channel_id: 'a', severity: 'informational', code: 'i', created_at: day(8) },
    { id: 5, channel_id: 'a', severity: 'action_required', code: 'q', created_at: day(2) },
    { id: 6, channel_id: 'a', severity: 'advisory', code: 'x2', created_at: day(7) },
  ]);
  const r = await makeWarningsStore(client).listWarnings({});
  assert.deepEqual(r.rows.map((w) => w.id), [3, 5, 2, 1, 4, 6]);
});

test('R2: the resolved history stays newest first with its own cap, whatever the severity', async () => {
  const rows = [
    { id: 1, channel_id: 'a', severity: 'blocking', code: 'old', state: 'resolved', created_at: day(1) },
    { id: 2, channel_id: 'a', severity: 'advisory', code: 'new', state: 'resolved', created_at: day(5) },
    { id: 3, channel_id: 'a', severity: 'warning', code: 'mid', state: 'resolved', created_at: day(3) },
    { id: 4, channel_id: 'a', severity: 'warning', code: 'open', created_at: day(4) },
  ];
  const { client } = sqliteClient(rows);
  const r = await makeWarningsStore(client).listWarnings({ resolvedOnly: true, limit: 2 });
  assert.deepEqual(r.rows.map((w) => w.id), [2, 3]);
});

test('R3: the channel filter and the cap still apply to the open list', async () => {
  const { client } = sqliteClient(flood());
  const store = makeWarningsStore(client);
  const qq = await store.listWarnings({ channelId: 'quotequarry' });
  assert.deepEqual(qq.rows.map((w) => w.id), [1]);
  const capped = await store.listWarnings({ limit: 5 });
  assert.equal(capped.rows.length, 5);
  assert.equal(capped.rows[0].id, 1);
  const huge = await store.listWarnings({ limit: 50_000 });
  assert.equal(huge.rows.length, 201, 'max 1000, so all 201 come back');
});

test('R4: a failing database still answers { ok:false } and never throws', async () => {
  const store = makeWarningsStore(async (text) => { if (/^(CREATE|ALTER|DO)\b/i.test(String(text).trim())) return []; throw new Error('db down'); });
  const r = await store.listWarnings({});
  assert.equal(r.ok, false);
  assert.ok(r.error);
});
