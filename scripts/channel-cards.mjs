// Writes channels/<slug>/channel.json for every channel that has a folder, from the panel's own files. Changes nothing else.
//   node scripts/channel-cards.mjs
import fs from 'node:fs';
import path from 'node:path';
import { CHANNELS, channelCard, channelFolders } from '../lib/channel-files.mjs';

const json = (f) => JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '..', f), 'utf8'));
const list = json('yt-mcp/studio-channels.json'), pace = json('yt-mcp/cadence.json');
const rows = Array.isArray(list) ? list : Object.values(list.channels || list);
for (const slug of channelFolders()) {
  const row = rows.find((r) => r?.slug === slug);
  if (!row) { console.log(`${slug}: not in the panel's list, left as it is`); continue; }
  fs.writeFileSync(path.join(CHANNELS, slug, 'channel.json'), `${JSON.stringify(channelCard(row, pace[slug]), null, 2)}\n`);
  console.log(`${slug}: channel.json written`);
}
