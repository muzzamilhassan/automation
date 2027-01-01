// Which code makes a channel's videos: the old shared code, or the channel's own in channels/<slug>/code/
// (docs/superpowers/specs/2027-01-01-channels-own-code.md OC6, OC7). channels/<slug>/own-code.json:
//   { "use": "old" | "own", "only": { "templateId": "...", "shortsSource": "..." } }
// No file = old. Undo of a switch: "use": "old". Own code knows one look only, so any other look in the panel = old code.
import fs from 'node:fs';
import path from 'node:path';

const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
/** → { dir: 'channels/<slug>/code', why } with dir null for the old code. */
export function codeOf(slug, { root = process.cwd() } = {}) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(String(slug || ''))) return { dir: null, why: 'no channel' };
  const set = read(path.join(root, 'channels', slug, 'own-code.json'));
  if (!set || set.use !== 'own') return { dir: null, why: 'set to the old code' };
  const dir = `channels/${slug}/code`;
  if (!fs.existsSync(path.join(root, dir, 'channel-pipeline.mjs'))) return { dir: null, why: 'own code is missing' };
  const kit = read(path.join(root, 'yt-mcp', 'studio-channels.json'))?.channels?.find((c) => c.slug === slug)?.kit;
  const has = { templateId: kit?.templateId, shortsSource: read(path.join(root, 'yt-mcp', 'cadence.json'))?.[slug]?.shortsSource };
  for (const [k, v] of Object.entries(set.only || {})) if (has[k] !== v) return { dir: null, why: `own code is made for ${k} ${v}, the channel has ${has[k] || 'none'}` };
  return { dir, why: 'set to its own code' };
}
/** The path of a maker for this channel: the same name, old or own. */
export const makerFor = (slug, script, opts) => { const { dir } = codeOf(slug, opts); return dir ? `${dir}/${script}` : script; };
