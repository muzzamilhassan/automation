// The owner locked the style of a channel (docs/superpowers/specs/2027-01-02-strong-channel-lock.md). Pure apart from reading files.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { REGISTRY_META } from '../studio/lib/template-registry.data.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const sha = (t) => createHash('sha256').update(t.replace(/\r\n/g, '\n')).digest('hex').slice(0, 16);

/** Everything that decides how the channel's videos are written, sound and look → { part: fingerprint }. */
export function fingerprints({ slug, template, files, channel, rivals }) {
  const c = json('yt-mcp/studio-channels.json').channels.find((x) => x.slug === slug) || {}; const all = json('yt-brands/rivals.json');
  const row = (all.channels || all)[slug] || (Array.isArray(all.channels || all) ? (all.channels || all).find((x) => x.slug === slug) : null) || {};
  const some = (o, keys) => JSON.stringify(keys.map((k) => [k, k.split('.').reduce((v, p) => v?.[p], o) ?? null]));
  return { ...Object.fromEntries(files.map((f) => [f, fs.existsSync(path.join(ROOT, f)) ? sha(fs.readFileSync(path.join(ROOT, f), 'utf8')) : 'gone'])),
    [`template ${template}`]: sha(JSON.stringify(REGISTRY_META[template] ?? null)), 'channel settings': sha(some(c, channel)), 'topic search': sha(some(row, rivals)) };
}
/** What is not as the owner locked it: [part]. */
export function lockChanges(lock) { const now = fingerprints(lock); return [...new Set([...Object.keys(lock.parts), ...Object.keys(now)])].filter((k) => now[k] !== lock.parts[k]); }
