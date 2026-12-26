// Put custom thumbnails on videos that are already uploaded. Changes nothing else about a video.
//   node scripts/set-thumbnails.mjs <slug> <folder> [--apply]      folder: one <videoId>.jpg per video
// Without --apply it only reads. Needs YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET and YT_TOKEN_<SLUG>
// (workflow set-thumbnails.yml passes them). QA: docs/qa/set-thumbnails-qa.md
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const MAX_BYTES = 2 * 1024 * 1024; // YouTube's limit

/** One row per picture: ok, or why it is left alone. `videos` = videos.list items, `ownChannelId` = the signed-in channel. */
export function planThumbnails({ files, videos, ownChannelId }) {
  return files.map(({ name, bytes }) => {
    const id = /^([\w-]{11})\.jpg$/.exec(name)?.[1];
    if (!id) return { name, ok: false, reason: 'the file name is not a video id' };
    const v = videos.find((x) => x.id === id);
    if (!v) return { name, id, ok: false, reason: 'video not found (deleted?)' };
    const row = { name, id, title: v.snippet?.title, privacy: v.status?.privacyStatus };
    if (!ownChannelId || v.snippet?.channelId !== ownChannelId) return { ...row, ok: false, reason: 'the video belongs to another channel' };
    if (!(bytes > 0 && bytes <= MAX_BYTES)) return { ...row, ok: false, reason: 'the picture is empty or over 2 MB' };
    return { ...row, ok: true };
  });
}

async function main([slug, dir, ...flags]) {
  if (!/^[a-z0-9-]+$/.test(slug || '') || !dir) throw new Error('usage: set-thumbnails.mjs <slug> <folder> [--apply]');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.jpg')).map((name) => ({ name, bytes: fs.statSync(path.join(dir, name)).size }));
  if (!files.length) throw new Error('no .jpg files');
  const { google } = await import('googleapis');
  const raw = process.env[`YT_TOKEN_${slug.toUpperCase().replace(/-/g, '_')}`];
  if (!raw) throw new Error(`no sign-in for ${slug}`);
  const auth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: JSON.parse(raw).refresh_token });
  const yt = google.youtube({ version: 'v3', auth });
  const own = (await yt.channels.list({ part: ['id', 'snippet', 'status'], mine: true })).data.items?.[0];
  const ownChannelId = own?.id;
  // 'allowed' = the channel is phone-verified; 'eligible' / 'disallowed' = it is not, and custom thumbnails are refused too
  console.log(`[thumbs] signed in as "${own?.snippet?.title}" (${own?.snippet?.customUrl}), long uploads: ${own?.status?.longUploadsStatus}`);
  const videos = (await yt.videos.list({ part: ['snippet', 'status'], id: files.map((f) => f.name.slice(0, -4)) })).data.items || [];
  let failed = 0;
  for (const r of planThumbnails({ files, videos, ownChannelId })) {
    const label = `${r.id || r.name} "${r.title || ''}" ${r.privacy || ''}`;
    if (!r.ok) { console.log(`::warning::${label}: skipped, ${r.reason}`); continue; }
    if (!flags.includes('--apply')) { console.log(`[thumbs] ${label}: would be set (read only; add --apply)`); continue; }
    try {
      await yt.thumbnails.set({ videoId: r.id, media: { mimeType: 'image/jpeg', body: fs.createReadStream(path.join(dir, r.name)) } });
      console.log(`::notice::${label}: thumbnail set`);
    } catch (e) { failed++; console.log(`::error::${label}: ${String(e.message || e).slice(0, 200)}`); }
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => { console.error(`::error::${String(e.message || e).slice(0, 200)}`); process.exit(1); });
}
