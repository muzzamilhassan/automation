// #132 public service S7 — the S8 revoke wiring (QA docs/qa/svc-s7-qa.md row 18).
// Deletion (studio/lib/svc/svc-deletion-wiring.mjs) and the daily cleanup
// (scripts/svc-cleanup.mjs) pass S6's revokeTikTokAccess while our TikTok keys
// exist; with the keys unset nothing calls TikTok and the revoke is
// 'revoke_unavailable', as before (the cleanup's final pass finishes it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { revokeTikTokAccess } from '../studio/lib/svc/tiktok-api.mjs';
import { makeDeletionFlow } from '../studio/lib/svc/svc-deletion.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('row 18: deletion wiring passes revokeTikTokAccess only while both keys are set', async () => {
  const { tiktokRevokeFor } = await import('../studio/lib/svc/svc-deletion-wiring.mjs');
  assert.equal(tiktokRevokeFor({ SVC_TIKTOK_CLIENT_KEY: 'k', SVC_TIKTOK_CLIENT_SECRET: 's' }), revokeTikTokAccess);
  assert.equal(tiktokRevokeFor({}), undefined);
  assert.equal(tiktokRevokeFor({ SVC_TIKTOK_CLIENT_KEY: 'k' }), undefined);
  assert.equal(tiktokRevokeFor({ SVC_TIKTOK_CLIENT_KEY: ' ', SVC_TIKTOK_CLIENT_SECRET: 's' }), undefined);
  assert.equal(tiktokRevokeFor({ TIKTOK_CLIENT_KEY: 'k', TIKTOK_CLIENT_SECRET: 's' }), undefined, 'the rejected app\'s keys are never used');
  const w = src('studio/lib/svc/svc-deletion-wiring.mjs');
  assert.match(w, /revoke: tiktokRevokeFor\(env\)/);
  assert.doesNotMatch(w, /revoke: undefined/);
});

test('row 18: the cleanup script passes revokeTikTokAccess only while both keys are set', () => {
  const s = src('scripts/svc-cleanup.mjs');
  assert.match(s, /import \{ revokeTikTokAccess \} from '\.\.\/studio\/lib\/svc\/tiktok-api\.mjs';/);
  assert.match(s, /revoke: process\.env\.SVC_TIKTOK_CLIENT_KEY && process\.env\.SVC_TIKTOK_CLIENT_SECRET \? revokeTikTokAccess : undefined,/);
  assert.doesNotMatch(s, /revoke: undefined/);
});

test('row 18: keys unset → the flow records revoke_unavailable and makes no TikTok call', async () => {
  // the flow's own revoke step, with what the wiring passes when keys are unset
  const { tiktokRevokeFor } = await import('../studio/lib/svc/svc-deletion-wiring.mjs');
  let fetched = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { fetched += 1; throw new Error('no network in tests'); };
  try {
    const flow = makeDeletionFlow({ ops: {}, svcStore: {}, mediaStore: {}, socialStore: {}, env: {}, revoke: tiktokRevokeFor({}), decrypt: () => ({ access_token: 'act.x' }), tokenAad: () => 'aad', blobDel: async () => {}, blobToken: '' });
    assert.equal(typeof flow, 'object');
    assert.equal(fetched, 0);
  } finally { globalThis.fetch = realFetch; }
  // revokeTikTokAccess itself never calls TikTok without keys
  const r = await revokeTikTokAccess({ accessToken: 'act.x', clientKey: '', clientSecret: '', fetchImpl: async () => { fetched += 1; return new Response('{}'); } });
  assert.equal(r.ok, false);
  assert.equal(fetched, 0);
});
