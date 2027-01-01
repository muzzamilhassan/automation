// One folder per channel (docs/superpowers/specs/2026-12-31-channel-folders-yt-bot.md): channels/<slug>/ holds what belongs
// to one channel. A channel that has not moved yet still has its rows in the shared files, so both places are read.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../../..');
const SHARED = path.join(ROOT, 'yt-brands', 'rivals.json');
const CHANNELS = path.join(ROOT, 'channels');
const okSlug = (s) => /^[a-z0-9][a-z0-9-]*$/.test(String(s || ''));

/** The channels that have their own folder. */
function channelFolders(dir = CHANNELS) {
  try { return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && okSlug(e.name)).map((e) => e.name).sort(); } catch { return []; }
}
/** Rivals and search words of all channels: { searchNot, channels }. A channel's own rivals.json wins over its row in the shared file. A broken file throws: a silent skip would hide a channel from the daily check. */
export function allRivals({ shared = SHARED, dir = CHANNELS } = {}) {
  const j = JSON.parse(fs.readFileSync(shared, 'utf8')); const rows = new Map(j.channels.map((c) => [c.slug, c]));
  for (const slug of channelFolders(dir)) {
    const f = path.join(dir, slug, 'rivals.json');
    if (fs.existsSync(f)) rows.set(slug, { ...JSON.parse(fs.readFileSync(f, 'utf8')), slug });
  }
  return { ...j, channels: [...rows.values()] };
}

