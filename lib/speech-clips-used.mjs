// Which stock clips the last speech videos of a channel showed (docs/superpowers/specs/2026-12-27-dark-speech-template.md DS21).
// A small file per channel that the daily run saves with the rest of its state. Missing or broken = nothing is known, never an error.
import fs from 'node:fs';
import path from 'node:path';

const KEEP = 14; // videos
const fileOf = (slug, root) => path.join(root, 'yt-mcp', 'state', 'asset-usage', 'speech-clips', `${slug}.json`);
const read = (slug, root) => { try { const a = JSON.parse(fs.readFileSync(fileOf(slug, root), 'utf8')); return Array.isArray(a) ? a.filter((v) => Array.isArray(v?.clips)) : []; } catch { return []; } };
const safe = (slug) => /^[a-z0-9-]+$/.test(String(slug || ''));

/** Map(clip id → how many videos ago it was last shown, 1 = the video before this one). */
export function clipsUsed(slug, { root = '.' } = {}) {
  const out = new Map();
  if (safe(slug)) read(slug, root).reverse().forEach((v, i) => v.clips.forEach((id) => { if (!out.has(id)) out.set(id, i + 1); }));
  return out;
}
/** Write down the clips of a finished video. Never stops a video. */
export function rememberClips(slug, ids, { root = '.', at = new Date().toISOString(), log = console.log } = {}) {
  if (!safe(slug) || !ids?.length) return false;
  try {
    const f = fileOf(slug, root); fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, `${JSON.stringify([...read(slug, root), { at, clips: [...new Set(ids)] }].slice(-KEEP), null, 1)}\n`);
    return true;
  } catch (e) { log(`[speech] the clips of this video were not written down: ${String(e.message).slice(0, 80)}`); return false; }
}
/** Clips not shown lately come first, in their old order; then the shown ones, the longest ago first. */
export const restedFirst = (clips, used) => (used?.size ? [...clips.filter((c) => !used.has(c.id)), ...clips.filter((c) => used.has(c.id)).sort((a, b) => used.get(b.id) - used.get(a.id))] : clips);
