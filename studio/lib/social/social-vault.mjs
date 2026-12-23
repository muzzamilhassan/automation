// #132 Phase 1 (spec D2) — encryption for social-platform OAuth tokens
// (Facebook Pages, Instagram, TikTok).
//
// Deliberately SEPARATE from the two existing vaults:
//   BYOK provider keys : sha256('quarry-channel-keys-v2|' + MASTER_KEY)   (keys-vault.js)
//   YouTube tokens     : sha256('quarry-studio-tokens-v2|' + MASTER_KEY)  (channels-registry.js)
//   social tokens      : sha256('quarry-social-tokens-v1|' + MASTER_KEY)  (this file)
// Domain separation means a bug or leak in one never decrypts another.
//
// Two formats, one key (public-service spec D5, EARS SVC-13):
//   v1  "iv.tag.ct"     (base64) — the owner's existing rows; no row binding.
//   v2  "v2.iv.tag.ct"  — GCM additional data = tokenAad(accountId), so a
//                         ciphertext copied to another row does not decrypt.
// encryptToken(obj) still writes v1 (callers that pass no aad are unchanged);
// encryptToken(obj, { aad }) writes v2. decryptToken reads both; a v2 token
// needs the matching aad, and { requireV2:true } refuses v1 (creator rows).
// Nothing here re-encrypts an existing row.
//
// Encryption refuses without MASTER_KEY and decryption fails closed (null,
// never garbage, never a throw).
//
// Canonical inside studio/ so Studio routes can import it (next build);
// root scripts use the shim lib/social/social-vault.mjs.
import crypto from 'node:crypto';

export const SOCIAL_KEY_DOMAIN = 'quarry-social-tokens-v1|';
const V2 = 'v2';

export function socialEncKey() {
  const master = process.env.MASTER_KEY;
  if (!master) return null;
  return crypto.createHash('sha256').update(SOCIAL_KEY_DOMAIN + master).digest();
}

/** D5: the additional data that binds a v2 ciphertext to its social_accounts row. */
export function tokenAad(accountId) {
  return 'social_accounts:' + accountId;
}

/** True when a stored token is in the row-bound v2 format. */
export function isV2Token(enc) {
  return typeof enc === 'string' && enc.startsWith(V2 + '.') && enc.split('.').length === 4;
}

/**
 * Encrypt a token object. Throws when MASTER_KEY is not configured.
 * With { aad } → v2 bound to that string (use tokenAad(accountId)); without → v1.
 */
export function encryptToken(obj, { aad } = {}) {
  const key = socialEncKey();
  if (!key) throw new Error('social vault: MASTER_KEY is not set — refusing to store a token');
  const bound = aad !== undefined && aad !== null;
  if (bound && (typeof aad !== 'string' || !aad)) throw new Error('social vault: aad must be a non-empty string');
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  if (bound) c.setAAD(Buffer.from(aad, 'utf8'));
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  const parts = [iv.toString('base64'), c.getAuthTag().toString('base64'), ct.toString('base64')];
  return (bound ? [V2, ...parts] : parts).join('.');
}

/**
 * Decrypt a stored token. Returns null on any failure (wrong/missing key,
 * tampering, wrong or missing aad for v2, v1 when requireV2, garbage).
 */
export function decryptToken(enc, { aad, requireV2 = false } = {}) {
  try {
    const key = socialEncKey();
    if (!key || typeof enc !== 'string') return null;
    let parts = enc.split('.');
    let bound = false;
    if (parts.length === 4) {
      if (parts[0] !== V2 || typeof aad !== 'string' || !aad) return null;
      parts = parts.slice(1);
      bound = true;
    } else if (parts.length !== 3 || requireV2) {
      return null;
    }
    const [iv, tag, ct] = parts.map((p) => Buffer.from(p, 'base64'));
    // v2 pins the full 16-byte tag (a short tag would be forgeable); v1 reads exactly as before.
    const d = bound ? crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 }) : crypto.createDecipheriv('aes-256-gcm', key, iv);
    if (bound) d.setAAD(Buffer.from(aad, 'utf8'));
    d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(ct), d.final()]).toString('utf8'));
  } catch {
    return null;
  }
}
