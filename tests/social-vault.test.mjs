// #132 Phase 1 — social token vault (spec D2, EARS S1-7). QA row 8.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import { encryptToken, decryptToken, socialEncKey, SOCIAL_KEY_DOMAIN } from '../lib/social/social-vault.mjs';
import * as vaultStudio from '../studio/lib/social/social-vault.mjs';
import { decryptKeys as byokDecrypt, encryptKeys as byokEncrypt } from '../studio/lib/keys-vault.js';

const SAVED = process.env.MASTER_KEY;
beforeEach(() => { process.env.MASTER_KEY = 'test-master-key-' + 'a'.repeat(32); });
afterEach(() => { if (SAVED === undefined) delete process.env.MASTER_KEY; else process.env.MASTER_KEY = SAVED; });

const TOKEN = { access_token: 'EAAtest' + 'x'.repeat(40), page_id: '114550268199751', scopes: ['pages_manage_posts'] };

// YouTube-token derivation (studio/lib/channels-registry.js masterEncKey) — recomputed here so the
// test does not import the DB-backed registry module.
function ytDecrypt(s) {
  try {
    const key = crypto.createHash('sha256').update('quarry-studio-tokens-v2|' + process.env.MASTER_KEY).digest();
    const [iv, tag, ct] = String(s).split('.').map((p) => Buffer.from(p, 'base64'));
    const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
    d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(ct), d.final()]).toString('utf8'));
  } catch { return null; }
}

test('S1-7: round-trips a token object under MASTER_KEY', () => {
  const enc = encryptToken(TOKEN);
  assert.equal(typeof enc, 'string');
  assert.equal(enc.split('.').length, 3, 'iv.tag.ct format');
  assert.ok(!enc.includes('EAAtest'), 'ciphertext must not contain the token');
  assert.deepEqual(decryptToken(enc), TOKEN);
  assert.notEqual(encryptToken(TOKEN), enc, 'random IV per encryption');
});

test('S1-7: wrong MASTER_KEY → null; missing MASTER_KEY → decrypt null and encrypt refuses', () => {
  const enc = encryptToken(TOKEN);
  process.env.MASTER_KEY = 'another-key-' + 'b'.repeat(32);
  assert.equal(decryptToken(enc), null);
  delete process.env.MASTER_KEY;
  assert.equal(decryptToken(enc), null);
  assert.throws(() => encryptToken(TOKEN), /MASTER_KEY/);
});

test('S1-7: garbage input → null, never throws', () => {
  for (const bad of [null, undefined, '', 'a.b', 'not.base64.!!', 42]) assert.equal(decryptToken(bad), null);
});

test('S1-7: domain separation — social ciphertext is unreadable by BYOK and YouTube-token keys, and vice versa', () => {
  const social = encryptToken(TOKEN);
  assert.equal(byokDecrypt(social), null, 'BYOK vault must not read social tokens');
  assert.equal(ytDecrypt(social), null, 'YouTube-token key must not read social tokens');
  const byok = byokEncrypt({ gemini: 'k' });
  assert.equal(decryptToken(byok), null, 'social vault must not read BYOK rows');
  assert.equal(SOCIAL_KEY_DOMAIN, 'quarry-social-tokens-v1|');
  assert.notDeepEqual(socialEncKey(), crypto.createHash('sha256').update('quarry-channel-keys-v2|' + process.env.MASTER_KEY).digest());
});

test('root shim and Studio module are the same implementation', () => {
  assert.equal(vaultStudio.encryptToken, encryptToken);
  assert.equal(vaultStudio.decryptToken, decryptToken);
});
