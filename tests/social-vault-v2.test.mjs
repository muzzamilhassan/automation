// #132 public service (spec D5, EARS SVC-13) — social token vault v2: AES-256-GCM
// with the row id bound as additional authenticated data. v1 rows (the owner's
// live Facebook/Instagram tokens) must keep decrypting exactly as before.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import { encryptToken, decryptToken, tokenAad, SOCIAL_KEY_DOMAIN, isV2Token } from '../lib/social/social-vault.mjs';
import * as vaultStudio from '../studio/lib/social/social-vault.mjs';

const SAVED = process.env.MASTER_KEY;
beforeEach(() => { process.env.MASTER_KEY = 'test-master-key-' + 'c'.repeat(32); });
afterEach(() => { if (SAVED === undefined) delete process.env.MASTER_KEY; else process.env.MASTER_KEY = SAVED; });

const TOKEN = { access_token: 'act.' + 'x'.repeat(40), refresh_token: 'rft.' + 'y'.repeat(40), open_id: 'open-1' };
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

// A v1 ciphertext made the way the Phase 1 vault made it (frozen copy of the old
// encryptToken), so the test proves compatibility with rows already in Neon.
function legacyV1(obj) {
  const key = crypto.createHash('sha256').update('quarry-social-tokens-v1|' + process.env.MASTER_KEY).digest();
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return [iv.toString('base64'), c.getAuthTag().toString('base64'), ct.toString('base64')].join('.');
}

test('SVC-13: tokenAad binds to the social_accounts row id', () => {
  assert.equal(tokenAad(A), 'social_accounts:' + A);
  assert.equal(SOCIAL_KEY_DOMAIN, 'quarry-social-tokens-v1|', 'same key domain (D5: no key rotation)');
});

test('SVC-13: encryptToken with an aad writes v2.<iv>.<tag>.<ct> and round-trips with the same aad', () => {
  const enc = encryptToken(TOKEN, { aad: tokenAad(A) });
  const parts = enc.split('.');
  assert.equal(parts.length, 4);
  assert.equal(parts[0], 'v2');
  assert.equal(isV2Token(enc), true);
  assert.ok(!enc.includes('act.x'), 'ciphertext must not contain the token');
  assert.deepEqual(decryptToken(enc, { aad: tokenAad(A) }), TOKEN);
});

test('SVC-13: a v2 ciphertext copied to another row does not decrypt', () => {
  const enc = encryptToken(TOKEN, { aad: tokenAad(A) });
  assert.equal(decryptToken(enc, { aad: tokenAad(B) }), null);
});

test('SVC-13: a v2 ciphertext without an aad, or read by the old 3-part reader, does not decrypt', () => {
  const enc = encryptToken(TOKEN, { aad: tokenAad(A) });
  assert.equal(decryptToken(enc), null);
  assert.equal(decryptToken(enc, {}), null);
});

test('SVC-13: tampering with any v2 part → null, never a throw', () => {
  const enc = encryptToken(TOKEN, { aad: tokenAad(A) });
  const [v, iv, tag, ct] = enc.split('.');
  const flip = (s) => { const b = Buffer.from(s, 'base64'); b[0] ^= 1; return b.toString('base64'); };
  for (const bad of [[v, flip(iv), tag, ct], [v, iv, flip(tag), ct], [v, iv, tag, flip(ct)], ['v3', iv, tag, ct]]) {
    assert.equal(decryptToken(bad.join('.'), { aad: tokenAad(A) }), null);
  }
});

test('backward compatibility: a legacy v1 row still decrypts, with or without an aad', () => {
  const v1 = legacyV1(TOKEN);
  assert.equal(v1.split('.').length, 3);
  assert.equal(isV2Token(v1), false);
  assert.deepEqual(decryptToken(v1), TOKEN);
  assert.deepEqual(decryptToken(v1, { aad: tokenAad(A) }), TOKEN, 'existing rows carry no aad — reading them with one must still work');
});

test('backward compatibility: encryptToken without an aad still writes v1 (owner Meta connect unchanged)', () => {
  const enc = encryptToken(TOKEN);
  assert.equal(enc.split('.').length, 3);
  assert.deepEqual(decryptToken(enc), TOKEN);
});

test('SVC-13: requireV2 refuses a v1 ciphertext (creator rows are always v2)', () => {
  const v1 = legacyV1(TOKEN);
  assert.equal(decryptToken(v1, { aad: tokenAad(A), requireV2: true }), null);
  const v2 = encryptToken(TOKEN, { aad: tokenAad(A) });
  assert.deepEqual(decryptToken(v2, { aad: tokenAad(A), requireV2: true }), TOKEN);
});

test('v2: wrong MASTER_KEY → null; missing MASTER_KEY → encrypt refuses; a bad aad is refused', () => {
  const enc = encryptToken(TOKEN, { aad: tokenAad(A) });
  process.env.MASTER_KEY = 'another-' + 'd'.repeat(32);
  assert.equal(decryptToken(enc, { aad: tokenAad(A) }), null);
  delete process.env.MASTER_KEY;
  assert.throws(() => encryptToken(TOKEN, { aad: tokenAad(A) }), /MASTER_KEY/);
  process.env.MASTER_KEY = 'test-master-key-' + 'c'.repeat(32);
  assert.throws(() => encryptToken(TOKEN, { aad: '' }), /aad/);
  assert.throws(() => encryptToken(TOKEN, { aad: 42 }), /aad/);
});

test('v2: root shim and Studio module are the same implementation', () => {
  assert.equal(vaultStudio.tokenAad, tokenAad);
  assert.equal(vaultStudio.isV2Token, isV2Token);
});

test('SVC-13: a v2 token with a truncated auth tag is refused', () => {
  const enc = encryptToken(TOKEN, { aad: tokenAad(A) });
  const [v, iv, tag, ct] = enc.split('.');
  const short = Buffer.from(tag, 'base64').subarray(0, 4).toString('base64');
  assert.equal(decryptToken([v, iv, short, ct].join('.'), { aad: tokenAad(A) }), null);
});
