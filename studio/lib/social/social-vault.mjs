// #132 Phase 1 (spec D2) — encryption for social-platform OAuth tokens
// (Facebook Pages, Instagram, TikTok).
//
// Deliberately SEPARATE from the two existing vaults:
//   BYOK provider keys : sha256('quarry-channel-keys-v2|' + MASTER_KEY)   (keys-vault.js)
//   YouTube tokens     : sha256('quarry-studio-tokens-v2|' + MASTER_KEY)  (channels-registry.js)
//   social tokens      : sha256('quarry-social-tokens-v1|' + MASTER_KEY)  (this file)
// Domain separation means a bug or leak in one never decrypts another.
//
// Same format as the house vaults (AES-256-GCM, random 12-byte IV,
// "iv.tag.ct" base64). Unlike them there is NO legacy fallback: this domain
// is new, so encryption refuses without MASTER_KEY and decryption fails
// closed (null, never garbage, never a throw).
//
// Canonical inside studio/ so Studio routes can import it (next build);
// root scripts use the shim lib/social/social-vault.mjs.
import crypto from 'node:crypto';

export const SOCIAL_KEY_DOMAIN = 'quarry-social-tokens-v1|';

export function socialEncKey() {
  const master = process.env.MASTER_KEY;
  if (!master) return null;
  return crypto.createHash('sha256').update(SOCIAL_KEY_DOMAIN + master).digest();
}

/** Encrypt a token object. Throws when MASTER_KEY is not configured. */
export function encryptToken(obj) {
  const key = socialEncKey();
  if (!key) throw new Error('social vault: MASTER_KEY is not set — refusing to store a token');
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return [iv.toString('base64'), c.getAuthTag().toString('base64'), ct.toString('base64')].join('.');
}

/** Decrypt a stored token. Returns null on any failure (wrong/missing key, tampering, garbage). */
export function decryptToken(enc) {
  try {
    const key = socialEncKey();
    if (!key || typeof enc !== 'string') return null;
    const parts = enc.split('.');
    if (parts.length !== 3) return null;
    const [iv, tag, ct] = parts.map((p) => Buffer.from(p, 'base64'));
    const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
    d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(ct), d.final()]).toString('utf8'));
  } catch {
    return null;
  }
}
