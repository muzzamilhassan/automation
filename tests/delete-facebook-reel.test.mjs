import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idsOf, refusal, removeOne } from '../scripts/delete-facebook-reel.mjs';

const id = '99e5c38a-7bda-4c42-9fb1-720381bc3667';
const row = (o = {}) => ({ id, platform: 'facebook', origin: 'pipeline', status: 'published', title: 'GO AND EARN IT - Motivational Speech', external_post_id: '123', ...o });
const meta = (live, del = { success: true }) => { const calls = []; const f = async (u, o = {}) => { calls.push(o.method || 'GET'); const j = o.method === 'DELETE' ? del : live; return { ok: !j.error, status: 200, json: async () => j }; }; return { f, calls }; };
const go = async (r, m, apply) => { const marked = []; const out = await removeOne(r, { token: 't', apply, fetchFn: m.f, gone: async (x) => marked.push(x), sleep: async () => {} }); return { out, marked }; };

test('only clean id lists', () => {
  assert.deepEqual(idsOf(` ${id} `), [id]);
  for (const bad of ['', 'x', `${id},${id}`, "1' or 1=1"]) assert.throws(() => idsOf(bad));
});
test('only our own published Facebook posts', () => {
  assert.equal(refusal(row()), null);
  for (const o of [{ platform: 'instagram' }, { origin: 'svc' }, { status: 'queued' }, { external_post_id: null }, { title: '' }]) assert.ok(refusal(row(o)));
  assert.ok(refusal(undefined));
});
test('look-only never deletes; another text is never deleted', async () => {
  const m = meta({ id: '123', description: 'GO AND EARN IT - Motivational Speech\n\nNobody owes you' });
  assert.deepEqual(await go(row(), m, false), { out: 'would delete', marked: [] }); assert.deepEqual(m.calls, ['GET']);
  const other = meta({ id: '123', description: 'Another post' });
  await assert.rejects(go(row(), other, true), /another text/); assert.deepEqual(other.calls, ['GET']);
});
test('our record changes only when Facebook says it is deleted', async () => {
  const live = { id: '123', description: 'GO AND EARN IT - Motivational Speech' };
  assert.deepEqual((await go(row(), meta(live), true)).marked, [id]);
  await assert.rejects(go(row(), meta(live, { error: { code: 10 } }), true), /refused \(error 10\)/);
});
